import * as XLSX from 'xlsx'
import { normalize } from './utils'

const HEADER_ALIASES = {
  full_name: ['full name', 'fullname', 'name', 'nom', 'nom complet', 'nom et prenom', 'student name', 'etudiant', 'étudiant'],
  student_number: ['student number', 'student id', 'number', 'numero', 'numéro', 'num etudiant', 'numéro étudiant', 'cne', 'apogee', 'matricule', 'code etudiant'],
  email: ['email', 'e-mail', 'mail', 'adresse email', 'courriel'],
  phone: ['phone', 'telephone', 'téléphone', 'tel', 'gsm', 'mobile'],
  program: ['program', 'programme', 'filiere', 'filière', 'department', 'departement', 'département'],
  level: ['level', 'niveau', 'annee', 'année', 'class level'],
  class: ['class', 'classe', 'class code', 'groupe', 'group'],
}

const keyForHeader = (header) => {
  const clean = normalize(header)
  if (!clean) return null
  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.some((alias) => normalize(alias) === clean)) return key
  }
  return null
}

const cleanCell = (value) => {
  if (value == null) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value).replace(/\u00a0/g, ' ').trim()
}

export function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  const source = String(text ?? '').replace(/^\ufeff/, '')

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
    if (char === '"') {
      quoted = true
    } else if (char === ',' || char === ';' || char === '\t') {
      row.push(field)
      field = ''
    } else if (char === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (char !== '\r') {
      field += char
    }
  }
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((item) => item.some((cell) => cleanCell(cell) !== ''))
}

/**
 * Convert a table (array of arrays) into mapped objects using flexible headers.
 * Returns { rows, unknownHeaders, headerMap }.
 */
export function mapTable(table) {
  if (!table?.length) return { rows: [], unknownHeaders: [], headerMap: [] }
  const headerRow = table[0].map((cell) => cleanCell(cell))
  const headerMap = headerRow.map((header) => keyForHeader(header))
  const unknownHeaders = headerRow.filter((header, index) => header && !headerMap[index])

  const rows = table.slice(1).map((cells, index) => {
    const record = { _row: index + 2 }
    headerMap.forEach((key, cellIndex) => {
      if (key) record[key] = cleanCell(cells[cellIndex])
    })
    return record
  })
  return { rows, unknownHeaders, headerMap }
}

export async function readSpreadsheet(file) {
  if (!file) throw new Error('Choose a file to import.')
  const name = file.name ?? ''
  const extension = name.split('.').pop()?.toLowerCase()

  if (extension === 'csv' || extension === 'txt' || file.type === 'text/csv') {
    const text = await file.text()
    return { ...mapTable(parseCsv(text)), fileName: name, sheetName: null }
  }

  if (['xlsx', 'xls', 'ods'].includes(extension)) {
    const buffer = await file.arrayBuffer()
    const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
    const sheetName = workbook.SheetNames[0]
    const sheet = workbook.Sheets[sheetName]
    const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '' })
    return { ...mapTable(table.filter((row) => row.some((cell) => cleanCell(cell) !== ''))), fileName: name, sheetName }
  }

  throw new Error('Unsupported file type. Use a CSV or Excel (.xlsx) file.')
}

export function validateStudentRows(rows, { existingNumbers = new Set(), existingEmails = new Set() } = {}) {
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  const seenNumbers = new Set()
  const seenEmails = new Set()

  return rows.map((row, index) => {
    const issues = []
    const fullName = cleanCell(row.full_name)
    const studentNumber = cleanCell(row.student_number).toUpperCase()
    const email = cleanCell(row.email).toLowerCase()

    if (!fullName) issues.push('Full name is required.')
    if (!studentNumber) issues.push('Student number is required.')
    if (!email) issues.push('Email is required.')
    else if (!emailPattern.test(email)) issues.push('Email address is not valid.')

    if (studentNumber) {
      if (existingNumbers.has(studentNumber.toLowerCase())) issues.push('This student number already exists.')
      if (seenNumbers.has(studentNumber.toLowerCase())) issues.push('Duplicate student number in this file.')
      seenNumbers.add(studentNumber.toLowerCase())
    }
    if (email) {
      if (existingEmails.has(email)) issues.push('This email is already registered.')
      if (seenEmails.has(email)) issues.push('Duplicate email in this file.')
      seenEmails.add(email)
    }

    return {
      ...row,
      full_name: fullName,
      student_number: studentNumber,
      email,
      phone: cleanCell(row.phone),
      program: cleanCell(row.program),
      level: cleanCell(row.level),
      _issues: issues,
      _key: `row-${index}`,
    }
  })
}

export function downloadCsv(filename, rows) {
  const escape = (value) => {
    const text = String(value ?? '')
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const content = rows.map((row) => row.map(escape).join(',')).join('\r\n')
  const blob = new Blob([`\ufeff${content}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1200)
}

export function downloadStudentTemplate() {
  downloadCsv('classtrack-students-template.csv', [
    ['Full name', 'Student number', 'Email', 'Phone', 'Program', 'Level'],
    ['Aya El Idrissi', '2024-GI-0101', 'aya.elidrissi@etu.issa.ma', '+212 6 61 00 00 01', 'Génie Informatique', '3ème année'],
    ['Mehdi Ouazzani', '2024-GI-0102', 'mehdi.ouazzani@etu.issa.ma', '+212 6 61 00 00 02', 'Génie Informatique', '3ème année'],
  ])
}

export function downloadTimetableTemplate() {
  downloadCsv('classtrack-timetable-template.csv', [
    ['Day', 'Start', 'End', 'Module', 'Class', 'Room'],
    ['Monday', '08:30', '10:00', 'Développement Web Avancé', 'GI-3A', 'Labo Informatique 1'],
    ['Tuesday', '10:15', '11:45', 'Bases de Données Avancées', 'GI-3A', 'Salle B07'],
    ['Wednesday', '13:30', '15:00', 'Intelligence Artificielle', 'GI-3A', 'Amphi A'],
  ])
}
