import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import * as XLSX from 'xlsx'
import { fmtDate, fmtDateTime, fmtTime } from './utils'

const INDIGO = [55, 48, 163]
const INK = [15, 23, 42]
const MUTED = [100, 116, 139]
const LINE = [226, 232, 240]

const stamp = () => new Date().toISOString().slice(0, 10)

function drawHeader(doc, { title, subtitle, institution, meta = [] }) {
  const width = doc.internal.pageSize.getWidth()
  doc.setFillColor(...INDIGO)
  doc.rect(0, 0, width, 72, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.text('CLASSTRACK', 40, 26)
  doc.setFontSize(18)
  doc.text(title, 40, 48)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  if (institution) doc.text(String(institution), width - 40, 28, { align: 'right' })
  if (subtitle) doc.text(String(subtitle), width - 40, 41, { align: 'right' })
  if (meta.length) doc.text(meta.join('  ·  '), width - 40, 54, { align: 'right' })

  doc.setTextColor(...MUTED)
  doc.setFontSize(8)
  doc.text(`Generated ${fmtDateTime(new Date())} · Africa/Casablanca`, 40, 90)
}

function drawFooter(doc) {
  const pages = doc.getNumberOfPages()
  const width = doc.internal.pageSize.getWidth()
  const height = doc.internal.pageSize.getHeight()
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page)
    doc.setDrawColor(...LINE)
    doc.line(40, height - 34, width - 40, height - 34)
    doc.setTextColor(...MUTED)
    doc.setFontSize(7.5)
    doc.text('ClassTrack · Attendance intelligence', 40, height - 21)
    doc.text(`Page ${page} of ${pages}`, width - 40, height - 21, { align: 'right' })
  }
}

const tableStyle = {
  theme: 'grid',
  styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 4, textColor: INK, lineColor: LINE, lineWidth: 0.5 },
  headStyles: { fillColor: [238, 242, 255], textColor: [49, 46, 129], fontStyle: 'bold', fontSize: 7.4 },
  alternateRowStyles: { fillColor: [250, 251, 255] },
  margin: { left: 40, right: 40 },
}

function sectionTitle(doc, text, y) {
  doc.setTextColor(...INK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(text, 40, y)
  doc.setFont('helvetica', 'normal')
  return y + 8
}

export function exportReportPdf({ report, institution, scopeLabel, filtersLabel, threshold = 75 }) {
  if (!report) throw new Error('No report data to export.')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
  drawHeader(doc, {
    title: 'Attendance report',
    subtitle: scopeLabel ?? 'Institution report',
    institution: institution?.name ?? 'ClassTrack',
    meta: [filtersLabel].filter(Boolean),
  })

  const kpis = report.kpis ?? {}
  const cards = [
    ['Attendance rate', `${kpis.rate ?? 0}%`],
    ['Present', kpis.present ?? 0],
    ['Absent', kpis.absent ?? 0],
    ['Late', kpis.late ?? 0],
    ['Sessions', kpis.sessions ?? 0],
    ['Students', kpis.students ?? 0],
  ]
  const cardWidth = (doc.internal.pageSize.getWidth() - 80 - 5 * 8) / 6
  cards.forEach(([label, value], index) => {
    const x = 40 + index * (cardWidth + 8)
    doc.setFillColor(248, 250, 252)
    doc.setDrawColor(...LINE)
    doc.roundedRect(x, 104, cardWidth, 44, 6, 6, 'FD')
    doc.setTextColor(...MUTED)
    doc.setFontSize(6.8)
    doc.text(label.toUpperCase(), x + 9, 119)
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(13)
    doc.text(String(value), x + 9, 137)
    doc.setFont('helvetica', 'normal')
  })

  let y = 172
  y = sectionTitle(doc, 'Attendance by class', y)
  autoTable(doc, {
    ...tableStyle,
    startY: y,
    head: [['Class', 'Teacher', 'Students', 'Sessions', 'Present', 'Absent', 'Late', 'Rate']],
    body: (report.by_class ?? []).map((row) => [
      `${row.code} — ${row.name}`,
      row.teacher_name,
      row.students,
      row.sessions,
      row.present,
      row.absent,
      row.late,
      `${row.rate}%`,
    ]),
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        data.cell.styles.textColor = Number(String(data.cell.raw).replace('%', '')) >= threshold ? [4, 120, 87] : [190, 18, 60]
        data.cell.styles.fontStyle = 'bold'
      }
    },
  })

  y = doc.lastAutoTable.finalY + 22
  if (y > doc.internal.pageSize.getHeight() - 120) {
    doc.addPage()
    y = 48
  }
  y = sectionTitle(doc, 'Attendance by module', y)
  autoTable(doc, {
    ...tableStyle,
    startY: y,
    head: [['Module', 'Code', 'Class', 'Sessions', 'Absent', 'Late', 'Rate']],
    body: (report.by_module ?? []).map((row) => [
      row.name,
      row.code,
      row.class_code,
      row.sessions,
      row.absent,
      row.late,
      `${row.rate}%`,
    ]),
  })

  const students = report.by_student ?? []
  if (students.length) {
    doc.addPage()
    let studentY = 48
    studentY = sectionTitle(doc, `Student attendance (${students.length})`, studentY)
    autoTable(doc, {
      ...tableStyle,
      startY: studentY,
      head: [['Student', 'Number', 'Class', 'Present', 'Absent', 'Late', 'Excused', 'Rate']],
      body: students.map((row) => [
        row.full_name,
        row.student_number,
        row.class_code,
        row.present,
        row.absent,
        row.late,
        row.excused,
        `${row.rate}%`,
      ]),
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 7) {
          data.cell.styles.textColor = Number(String(data.cell.raw).replace('%', '')) >= threshold ? [4, 120, 87] : [190, 18, 60]
          data.cell.styles.fontStyle = 'bold'
        }
      },
    })
  }

  drawFooter(doc)
  doc.save(`classtrack-attendance-report-${stamp()}.pdf`)
}

export function exportReportExcel({ report, institution, scopeLabel, filtersLabel }) {
  if (!report) throw new Error('No report data to export.')
  const workbook = XLSX.utils.book_new()

  const summary = [
    ['ClassTrack attendance report'],
    ['Institution', institution?.name ?? 'ClassTrack'],
    ['Scope', scopeLabel ?? ''],
    ['Filters', filtersLabel ?? ''],
    ['Generated', fmtDateTime(new Date())],
    [],
    ['Metric', 'Value'],
    ['Attendance rate', `${report.kpis?.rate ?? 0}%`],
    ['Present', report.kpis?.present ?? 0],
    ['Absent', report.kpis?.absent ?? 0],
    ['Late', report.kpis?.late ?? 0],
    ['Excused', report.kpis?.excused ?? 0],
    ['Sessions', report.kpis?.sessions ?? 0],
    ['Students', report.kpis?.students ?? 0],
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summary), 'Summary')

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      (report.by_class ?? []).map((row) => ({
        Class: row.name,
        Code: row.code,
        Teacher: row.teacher_name,
        Students: row.students,
        Sessions: row.sessions,
        Present: row.present,
        Absent: row.absent,
        Late: row.late,
        Excused: row.excused,
        'Rate %': row.rate,
      })),
    ),
    'By class',
  )

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      (report.by_module ?? []).map((row) => ({
        Module: row.name,
        Code: row.code,
        Class: row.class_code,
        Sessions: row.sessions,
        Present: row.present,
        Absent: row.absent,
        Late: row.late,
        'Rate %': row.rate,
      })),
    ),
    'By module',
  )

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      (report.by_student ?? []).map((row) => ({
        Student: row.full_name,
        'Student number': row.student_number,
        Class: row.class_code,
        Present: row.present,
        Absent: row.absent,
        Late: row.late,
        Excused: row.excused,
        Total: row.total,
        'Rate %': row.rate,
      })),
    ),
    'By student',
  )

  XLSX.utils.book_append_sheet(
    workbook,
    XLSX.utils.json_to_sheet(
      (report.sessions ?? []).map((row) => ({
        Date: fmtDate(row.starts_at, 'yyyy-MM-dd'),
        Time: fmtTime(row.starts_at),
        Class: row.class_code,
        Module: row.module_name,
        Teacher: row.teacher_name,
        Status: row.status,
        Present: row.present,
        Absent: row.absent,
        Late: row.late,
        'Rate %': row.rate,
      })),
    ),
    'Sessions',
  )

  XLSX.writeFile(workbook, `classtrack-attendance-report-${stamp()}.xlsx`)
}

export function exportAttendanceExcel({ session, roster, institution }) {
  if (!session || !roster) throw new Error('No session data to export.')
  const workbook = XLSX.utils.book_new()
  const rows = roster.map((student) => ({
    Student: student.full_name,
    'Student number': student.student_number,
    Email: student.email,
    Status: student.status ?? 'Not marked',
    'Minutes late': student.minutes_late ?? 0,
    Note: student.note ?? '',
    Method: student.method ?? '',
    'Marked at': student.marked_at ? fmtDateTime(student.marked_at) : '',
  }))

  const sheet = XLSX.utils.json_to_sheet(rows)
  XLSX.utils.book_append_sheet(workbook, sheet, 'Attendance')

  const meta = [
    ['ClassTrack attendance register'],
    ['Institution', institution?.name ?? ''],
    ['Class', `${session.class_code} — ${session.class_name}`],
    ['Module', session.module_name],
    ['Teacher', session.teacher_name],
    ['Date', fmtDate(session.starts_at, 'EEEE d MMMM yyyy')],
    ['Time', `${fmtTime(session.starts_at)} – ${fmtTime(session.ends_at)}`],
    ['Room', session.room ?? ''],
    [],
    ['Present', roster.filter((item) => item.status === 'present').length],
    ['Absent', roster.filter((item) => item.status === 'absent').length],
    ['Late', roster.filter((item) => item.status === 'late').length],
    ['Excused', roster.filter((item) => item.status === 'excused').length],
    ['Not marked', roster.filter((item) => !item.status).length],
  ]
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(meta), 'Session')

  XLSX.writeFile(workbook, `classtrack-register-${session.class_code}-${stamp()}.xlsx`)
}

export function exportAttendancePdf({ session, roster, institution }) {
  if (!session || !roster) throw new Error('No session data to export.')
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' })
  drawHeader(doc, {
    title: 'Attendance register',
    subtitle: `${session.class_code} — ${session.class_name}`,
    institution: institution?.name ?? 'ClassTrack',
    meta: [fmtDate(session.starts_at, 'd MMM yyyy'), `${fmtTime(session.starts_at)} – ${fmtTime(session.ends_at)}`],
  })

  const counts = {
    present: roster.filter((item) => item.status === 'present').length,
    absent: roster.filter((item) => item.status === 'absent').length,
    late: roster.filter((item) => item.status === 'late').length,
    excused: roster.filter((item) => item.status === 'excused').length,
    unmarked: roster.filter((item) => !item.status).length,
  }

  doc.setTextColor(...INK)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(session.module_name, 40, 112)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(...MUTED)
  doc.text(`${session.teacher_name} · ${session.room ?? 'Room TBC'}`, 40, 126)
  doc.text(
    `Present ${counts.present} · Late ${counts.late} · Excused ${counts.excused} · Absent ${counts.absent} · Unmarked ${counts.unmarked}`,
    40,
    140,
  )

  autoTable(doc, {
    ...tableStyle,
    startY: 156,
    head: [['#', 'Student', 'Number', 'Status', 'Note']],
    body: roster.map((student, index) => [
      index + 1,
      student.full_name,
      student.student_number,
      student.status ? student.status[0].toUpperCase() + student.status.slice(1) : '—',
      student.note ?? '',
    ]),
    columnStyles: { 0: { cellWidth: 24 }, 2: { cellWidth: 88 }, 3: { cellWidth: 54 } },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 3) {
        const value = String(data.cell.raw).toLowerCase()
        if (value === 'present') data.cell.styles.textColor = [4, 120, 87]
        else if (value === 'absent') data.cell.styles.textColor = [190, 18, 60]
        else if (value === 'late') data.cell.styles.textColor = [180, 83, 9]
      }
    },
  })

  drawFooter(doc)
  doc.save(`classtrack-register-${session.class_code}-${stamp()}.pdf`)
}

export function exportSessionsExcel({ sessions, filename = 'classtrack-sessions' }) {
  if (!sessions?.length) throw new Error('No sessions to export.')
  const rows = sessions.map((session) => ({
    Date: fmtDate(session.starts_at, 'yyyy-MM-dd'),
    Day: fmtDate(session.starts_at, 'EEEE'),
    Start: fmtTime(session.starts_at),
    End: fmtTime(session.ends_at),
    Class: session.class_code,
    Module: session.module_name,
    Teacher: session.teacher_name,
    Room: session.room ?? '',
    Status: session.status,
    Present: session.present,
    Absent: session.absent,
    Late: session.late,
    'Rate %': session.attendance_rate,
  }))
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(rows), 'Sessions')
  XLSX.writeFile(workbook, `${filename}-${stamp()}.xlsx`)
}
