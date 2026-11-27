import { z } from 'zod'

/**
 * Shared Zod schemas for every writable entity in ClassTrack.
 * The same rules are applied to manual entry and to spreadsheet rows so a
 * teacher can never commit data that would be rejected by another screen.
 */

const trimmed = z.string().trim()
const optionalText = (max = 500) =>
  z.string().trim().max(max).nullish().transform((value) => value || '')

export const codeSchema = trimmed
  .min(2, 'Use at least 2 characters.')
  .max(24, 'Keep the code under 24 characters.')
  .regex(/^[A-Za-z0-9][A-Za-z0-9._\- ]*$/, 'Use letters, numbers, dots, dashes or underscores.')
  .transform((value) => value.toUpperCase())

export const emailSchema = trimmed
  .min(1, 'Email is required.')
  .max(254)
  .email('Enter a valid email address.')
  .transform((value) => value.toLowerCase())

export const studentNumberSchema = trimmed
  .min(3, 'Student ID is too short.')
  .max(32, 'Student ID is too long.')
  .regex(/^[A-Za-z0-9][A-Za-z0-9\-_/]*$/, 'Use letters, numbers, dashes or slashes only.')
  .transform((value) => value.toUpperCase())

const yearSchema = z.coerce
  .number({ error: 'Enter a year level between 1 and 8.' })
  .int('Year level must be a whole number.')
  .min(1, 'Year level must be between 1 and 8.')
  .max(8, 'Year level must be between 1 and 8.')

const hexColorSchema = trimmed.regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #2563EB.')

// Accept both HH:MM (form input) and HH:MM:SS (time columns from Postgres).
const timeSchema = trimmed
  .transform((value) => value.slice(0, 5))
  .pipe(trimmed.regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a valid time.'))

export const classInputSchema = z.object({
  code: codeSchema,
  title: trimmed.min(2, 'Title is required.').max(120),
  description: optionalText(1000),
  room: optionalText(80),
  expectedStudents: z.coerce.number().int().min(0).max(1000).default(0),
  color: hexColorSchema.default('#2563EB'),
  days: z.array(trimmed).max(7).default([]),
  start: timeSchema,
  end: timeSchema,
  isArchived: z.boolean().default(false),
}).refine((value) => value.end > value.start, {
  message: 'End time must be after start time.',
  path: ['end'],
})

export const moduleInputSchema = z.object({
  code: codeSchema,
  title: trimmed.min(2, 'Title is required.').max(120),
  description: optionalText(1000),
  color: hexColorSchema.default('#7C3AED'),
  classIds: z.array(z.string().min(1)).default([]),
  isArchived: z.boolean().default(false),
})

/** Student data as accepted from manual entry or a mapped spreadsheet row. */
export const studentInputSchema = z.object({
  studentNumber: studentNumberSchema,
  firstName: trimmed.min(1, 'First name is required.').max(60),
  lastName: trimmed.min(1, 'Last name is required.').max(60),
  email: emailSchema,
  program: trimmed.min(1, 'Program is required.').max(120),
  yearLevel: yearSchema,
  classId: trimmed.min(1, 'Select a class.'),
})

/** Column mapping persisted for one import session. */
export const COLUMN_FIELDS = [
  'firstName',
  'lastName',
  'fullName',
  'email',
  'studentNumber',
  'program',
  'yearLevel',
  'classCode',
  'moduleCode',
]

export const columnMappingSchema = z
  .object(
    Object.fromEntries(COLUMN_FIELDS.map((field) => [field, z.string().nullable().default(null)])),
  )
  .refine((mapping) => Boolean(mapping.firstName || mapping.fullName), {
    message: 'Map either a full-name column or first and last name columns.',
    path: ['firstName'],
  })
  .refine((mapping) => Boolean(mapping.email), {
    message: 'An email column is required.',
    path: ['email'],
  })

export function issuesFromError(error) {
  if (!error?.issues) return []
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || 'form',
    message: issue.message,
  }))
}

/**
 * Validate one mapped row. Returns parsed data plus human-readable issues.
 * Never mutates the caller's row.
 */
export function validateStudentRow(row) {
  const cleaned = {
    ...row,
    studentNumber: String(row.studentNumber ?? '').trim(),
    fullName: String(row.fullName ?? '').trim() || undefined,
  }
  const parsed = studentInputSchema.safeParse(cleaned)
  if (parsed.success) {
    return { data: parsed.data, issues: [], valid: true }
  }
  return { data: cleaned, issues: issuesFromError(parsed.error), valid: false }
}

const normalizeKey = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/** Common header spellings (English + French) used to auto-map columns. */
export const HEADER_ALIASES = {
  firstName: ['firstname', 'first', 'givenname', 'prenom', 'prénom', 'fname'],
  lastName: ['lastname', 'last', 'familyname', 'surname', 'nom', 'lname'],
  fullName: ['fullname', 'name', 'studentname', 'nomcomplet', 'nom et prénom'],
  email: ['email', 'mail', 'emailaddress', 'institutionalemail', 'adresseemail', 'courriel'],
  studentNumber: ['studentnumber', 'studentid', 'id', 'rollnumber', 'matricule', 'ine', 'numeroetudiant', 'num'],
  program: ['program', 'programme', 'major', 'specialization', 'course'],
  yearLevel: ['year', 'yearlevel', 'annee', 'année', 'niveau', 'yearofstudy'],
  classCode: ['class', 'classcode', 'classe', 'cohort', 'group', 'groupe'],
  moduleCode: ['module', 'modulecode', 'subject', 'matiere'],
}

/**
 * Guess a column mapping from a header row. Matching is exact first, then
 * substring based, so "Student Email Address" still maps to email.
 */
export function detectMapping(headers) {
  const cells = headers.map((header, index) => ({
    index,
    label: String(header ?? '').trim(),
    key: normalizeKey(header),
  }))
  const mapping = Object.fromEntries(COLUMN_FIELDS.map((field) => [field, null]))
  const used = new Set()

  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    const exact = cells.find(
      (cell) => cell.key && !used.has(cell.index) && aliases.some((alias) => normalizeKey(alias) === cell.key),
    )
    const match = exact ?? cells.find(
      (cell) =>
        cell.key &&
        !used.has(cell.index) &&
        aliases.some((alias) => alias.length > 3 && cell.key.includes(normalizeKey(alias))),
    )
    if (match) {
      mapping[field] = match.label || `Column ${match.index + 1}`
      used.add(match.index)
    }
  }

  // A "Name" column should not also claim first/last name.
  if (mapping.fullName) {
    const fullIndex = headers.indexOf(mapping.fullName)
    if (fullIndex >= 0) {
      for (const field of ['firstName', 'lastName']) {
        if (headers.indexOf(mapping[field]) === fullIndex) mapping[field] = null
      }
    }
  }
  return mapping
}

export function splitFullName(value) {
  const parts = String(value ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return { firstName: '', lastName: '' }
  if (parts.length === 1) return { firstName: parts[0], lastName: '' }
  return { firstName: parts.slice(0, -1).join(' '), lastName: parts.at(-1) }
}

/**
 * Validate every imported row and detect duplicates both inside the file and
 * against the current roster. Returns rows that the UI can render and correct.
 */
export function validateImportRows(rawRows, existingStudents = []) {
  const knownNumbers = new Map()
  const knownEmails = new Map()
  for (const student of existingStudents) {
    // Soft-deleted records may legitimately be re-imported with the same
    // official ID or email; only the live roster blocks duplicates.
    if (student.deletedAt || student.deleted_at || student.isDeleted) continue
    if (student.number || student.studentNumber) {
      knownNumbers.set(String(student.number ?? student.studentNumber).toUpperCase(), student.id)
    }
    if (student.email) knownEmails.set(String(student.email).toLowerCase(), student.id)
  }

  const seenNumbers = new Map()
  const seenEmails = new Map()
  const rows = rawRows.map((raw) => {
    const issues = []
    const data = { ...raw.data }
    const { firstName, lastName } = splitFullName(data.fullName)
    if (!data.firstName && firstName) data.firstName = firstName
    if (!data.lastName && lastName) data.lastName = lastName
    delete data.fullName
    delete data.moduleCode

    const result = validateStudentRow(data)
    issues.push(...result.issues.map((issue) => ({ ...issue, severity: 'error' })))

    const number = String(data.studentNumber ?? '').trim().toUpperCase()
    const email = String(data.email ?? '').trim().toLowerCase()

    if (number) {
      const existing = knownNumbers.get(number)
      if (existing) {
        issues.push({ field: 'studentNumber', message: `Student ID already exists in the roster (${existing}).`, severity: 'error' })
      }
      if (seenNumbers.has(number)) {
        issues.push({ field: 'studentNumber', message: `Duplicate student ID on row ${seenNumbers.get(number)}.`, severity: 'error' })
      } else {
        seenNumbers.set(number, raw.rowNumber)
      }
    }

    if (email) {
      const existing = knownEmails.get(email)
      if (existing) {
        issues.push({ field: 'email', message: `Email already exists in the roster (${existing}).`, severity: 'error' })
      }
      if (seenEmails.has(email)) {
        issues.push({ field: 'email', message: `Duplicate email on row ${seenEmails.get(email)}.`, severity: 'error' })
      } else {
        seenEmails.set(email, raw.rowNumber)
      }
    }

    const hasError = issues.some((issue) => issue.severity === 'error')
    return {
      ...raw,
      data: result.data,
      issues,
      status: hasError ? 'error' : 'ready',
      included: !hasError,
    }
  })

  return {
    rows,
    summary: {
      total: rows.length,
      ready: rows.filter((row) => row.included && row.status === 'ready').length,
      errors: rows.filter((row) => row.status === 'error').length,
      skipped: rows.filter((row) => row.status === 'ready' && !row.included).length,
    },
  }
}
