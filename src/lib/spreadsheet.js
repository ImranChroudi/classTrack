import { readSheet } from 'read-excel-file/browser'
import { COLUMN_FIELDS } from './validation.js'

export const IMPORT_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 500,
}

const ACCEPTED_EXTENSIONS = ['xlsx', 'csv']

function cellText(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).trim()
}

/** Minimal RFC-4180 CSV reader: supports quotes, escaped quotes and CRLF. */
export function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += char
      }
      continue
    }
    if (char === '"' && field === '') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[index + 1] === '\n') index += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ''))
}

function findHeaderIndex(matrix) {
  const index = matrix.findIndex(
    (cells) => cells.filter((cell) => cellText(cell).length > 0).length >= 2,
  )
  return index < 0 ? 0 : index
}

/**
 * Upload → read step. Nothing is written to any store or database here.
 * Returns the raw sheet data needed by the column-mapping step.
 */
export async function readStudentFile(file) {
  if (!file) throw new Error('Choose a spreadsheet file first.')
  const name = String(file.name ?? '')
  const extension = name.split('.').pop()?.toLowerCase()
  if (!ACCEPTED_EXTENSIONS.includes(extension)) {
    throw new Error('Only .xlsx and .csv roster files are supported. .xls files must be saved as .xlsx first.')
  }
  if (file.size > IMPORT_LIMITS.maxBytes) {
    throw new Error('The file is larger than 5 MB. Split the roster into smaller files.')
  }

  let matrix
  if (extension === 'csv') {
    matrix = parseCsv(await file.text())
  } else {
    matrix = await readSheet(file)
  }
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error('The spreadsheet is empty or the sheet could not be read.')
  }

  const headerIndex = findHeaderIndex(matrix)
  const headers = (matrix[headerIndex] ?? []).map((cell, index) => cellText(cell) || `Column ${index + 1}`)
  const rows = matrix
    .slice(headerIndex + 1)
    .map((cells, index) => ({ rowNumber: headerIndex + index + 2, cells }))
    .filter((row) => row.cells.some((cell) => cellText(cell) !== ''))

  if (rows.length === 0) throw new Error('No student rows were found below the header row.')
  if (rows.length > IMPORT_LIMITS.maxRows) {
    throw new Error(`The file has ${rows.length} rows. The maximum is ${IMPORT_LIMITS.maxRows}.`)
  }

  return {
    fileName: name,
    fileSize: file.size,
    headers,
    rows,
    sheetCount: matrix.length,
  }
}

/** Apply the teacher-approved column mapping to produce values for validation. */
export function applyMapping(sheet, mapping, defaults = {}, classes = []) {
  const fields = COLUMN_FIELDS.filter((field) => mapping[field])
  const classByCode = new Map(
    classes.map((item) => [String(item.code ?? '').toUpperCase(), item.id]),
  )
  const defaultClass = classes.find((item) => item.id === defaults.classId)

  return sheet.rows.map((row) => {
    const data = {}
    for (const field of fields) {
      const headerIndex = sheet.headers.indexOf(mapping[field])
      if (headerIndex >= 0) data[field] = cellText(row.cells[headerIndex])
    }

    // Defaults are exactly that: fallbacks for blank cells. A mapped value
    // (including a per-row class code) always wins.
    for (const [field, fallback] of Object.entries(defaults)) {
      if (field === 'classId' || fallback === null || fallback === undefined || fallback === '') continue
      if (!data[field]) data[field] = cellText(fallback)
    }

    const mappedClassId = data.classCode
      ? classByCode.get(String(data.classCode).toUpperCase()) || ''
      : ''
    data.classId = mappedClassId || defaultClass?.id || ''

    return { rowNumber: row.rowNumber, cells: row.cells, data }
  })
}

export function downloadTemplate(downloadCsv, classes = []) {
  const firstClass = classes.find((item) => item.status !== 'archived')
  downloadCsv('classtrack-student-import-template.csv', [
    {
      first_name: 'Yasmine',
      last_name: 'Ait Ali',
      email: 'yasmine.aitali@student.northbridge.edu',
      student_number: 'NB-2024-1001',
      program: 'BSc Computer Science',
      year: '2',
      class_code: firstClass?.code ?? 'CS-301',
    },
  ])
}
