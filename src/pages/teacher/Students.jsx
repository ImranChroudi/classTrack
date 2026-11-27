import { useMemo, useRef, useState } from 'react'
import { Icon } from '../../components/Icons'
import {
  Avatar,
  Badge,
  Button,
  Dropdown,
  Field,
  IconButton,
  MenuItem,
  Modal,
  RateCell,
  StatCard,
  useToast,
} from '../../components/ui'
import { PageHeader } from '../../components/Layout'
import { useData } from '../../lib/data'
import { cn, downloadCsv, formatPct, riskMeta } from '../../lib/utils'
import { applyMapping, downloadTemplate, readStudentFile } from '../../lib/spreadsheet'
import {
  COLUMN_FIELDS,
  columnMappingSchema,
  detectMapping,
  issuesFromError,
  studentInputSchema,
  validateImportRows,
} from '../../lib/validation'

const PAGE_SIZE = 10
const PREVIEW_SIZE = 8

const FIELD_LABELS = {
  firstName: 'First name',
  lastName: 'Last name',
  fullName: 'Full name',
  email: 'Email',
  studentNumber: 'Student ID',
  program: 'Program',
  yearLevel: 'Year level',
  classCode: 'Class',
  moduleCode: 'Module (ignored)',
}

const emptyStudent = {
  first: '',
  last: '',
  email: '',
  number: '',
  program: 'BSc Computer Science',
  year: '2',
}

const emptyImport = {
  step: 'upload',
  fileName: '',
  fileSize: 0,
  sheet: null,
  mapping: null,
  defaults: { classId: '', program: 'BSc Computer Science', yearLevel: '2' },
  rows: [],
  skipped: new Set(),
  previewPage: 1,
  rowFilter: 'all',
  error: '',
  busy: false,
  result: null,
}

function toInput(form) {
  return {
    firstName: form.first,
    lastName: form.last,
    email: form.email,
    studentNumber: form.number,
    program: form.program,
    yearLevel: form.year,
    classId: form.classId,
  }
}

export default function TeacherStudents() {
  const toast = useToast()
  const { students, activeClasses, canEdit, saveStudent, deleteStudent, commitImport } = useData()
  const fileInputRef = useRef(null)

  const [query, setQuery] = useState('')
  const [classFilter, setClassFilter] = useState('all')
  const [riskFilter, setRiskFilter] = useState('all')
  const [sort, setSort] = useState({ key: 'name', dir: 'asc' })
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(new Set())
  const [addOpen, setAddOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({ ...emptyStudent, classId: '' })
  const [formErrors, setFormErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [savingStudent, setSavingStudent] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [importState, setImportState] = useState(emptyImport)

  const setImport = (patch) => setImportState((current) => ({ ...current, ...patch }))

  const resetImport = () => setImportState({ ...emptyImport, skipped: new Set() })

  const openImport = () => {
    resetImport()
    setImportState((current) => ({
      ...current,
      defaults: { ...current.defaults, classId: activeClasses[0]?.id ?? '' },
    }))
    setImportOpen(true)
  }

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const list = students
      .filter((student) => (classFilter === 'all' ? true : student.classId === classFilter))
      .filter((student) => (riskFilter === 'all' ? true : student.risk === riskFilter))
      .filter((student) =>
        `${student.name} ${student.email} ${student.number} ${student.classCode ?? ''}`
          .toLowerCase()
          .includes(needle),
      )

    return [...list].sort((a, b) => {
      const dir = sort.dir === 'asc' ? 1 : -1
      if (sort.key === 'attendance') {
        if (a.attendance === null || a.attendance === undefined) {
          return b.attendance === null || b.attendance === undefined ? 0 : 1
        }
        if (b.attendance === null || b.attendance === undefined) return -1
        return (a.attendance - b.attendance) * dir
      }
      if (sort.key === 'class') return (a.classCode ?? '').localeCompare(b.classCode ?? '') * dir
      return a.name.localeCompare(b.name) * dir
    })
  }, [classFilter, query, riskFilter, sort, students])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const stats = useMemo(() => {
    // A student with no completed sessions has no attendance rate yet; exclude
    // them from the average instead of counting them as 100%.
    const rated = students.filter((student) => student.attendance !== null && student.attendance !== undefined)
    const average = rated.length
      ? rated.reduce((sum, student) => sum + Number(student.attendance), 0) / rated.length
      : 0
    return {
      total: students.length,
      average: average.toFixed(1),
      rated: rated.length,
      atRisk: students.filter((student) => student.risk === 'at_risk' || student.risk === 'critical').length,
      perfect: rated.filter((student) => student.attendance >= 98).length,
    }
  }, [students])

  const pageNumbers = useMemo(() => {
    if (totalPages <= 6) return Array.from({ length: totalPages }, (_, index) => index + 1)
    const start = Math.max(1, Math.min(safePage - 2, totalPages - 4))
    return Array.from({ length: 5 }, (_, index) => start + index)
  }, [safePage, totalPages])

  const resetFilters = (setter, value) => {
    setter(value)
    setPage(1)
  }

  const toggleSort = (key) =>
    setSort((current) =>
      current.key === key ? { key, dir: current.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' },
    )

  const toggleRow = (id) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const togglePage = () => {
    const ids = rows.map((row) => row.id)
    const allSelected = ids.every((id) => selected.has(id))
    setSelected((current) => {
      const next = new Set(current)
      ids.forEach((id) => (allSelected ? next.delete(id) : next.add(id)))
      return next
    })
  }

  const exportRows = (list = filtered) => {
    downloadCsv(
      'classtrack-students.csv',
      list.map((student) => ({
        Student: student.name,
        Email: student.email,
        'Student ID': student.number,
        Class: student.classCode ?? '',
        Program: student.program,
        Year: student.year,
        Attendance: formatPct(student.attendance),
        Absences: student.absences,
        Status: riskMeta[student.risk]?.label ?? student.risk,
      })),
    )
    toast({ title: 'Export ready', text: `${list.length} student records downloaded.` })
  }

  /* ------------------------------------------------------------------ *
   * Manual add / edit / delete
   * ------------------------------------------------------------------ */
  const openAdd = () => {
    setEditing(null)
    setForm({ ...emptyStudent, classId: activeClasses[0]?.id ?? '' })
    setFormErrors({})
    setFormError('')
    setAddOpen(true)
  }

  const openEdit = (student) => {
    setEditing(student)
    setForm({
      first: student.firstName ?? '',
      last: student.lastName ?? '',
      email: student.email ?? '',
      number: student.number ?? '',
      program: student.program ?? '',
      year: String(student.year ?? student.yearLevel ?? 1),
      classId: student.classId ?? '',
    })
    setFormErrors({})
    setFormError('')
    setAddOpen(true)
  }

  const updateForm = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const submitStudent = async () => {
    const input = toInput(form)
    const parsed = studentInputSchema.safeParse(input)
    if (!parsed.success) {
      setFormErrors(
        Object.fromEntries(issuesFromError(parsed.error).map((issue) => [issue.field, issue.message])),
      )
      return
    }
    setFormErrors({})
    setFormError('')
    setSavingStudent(true)
    try {
      const saved = await saveStudent(parsed.data, editing?.id ?? null)
      setAddOpen(false)
      setPage(1)
      toast({
        title: editing ? 'Student updated' : 'Student added',
        text: `${saved.name} · ${saved.number} is enrolled in ${saved.classCode}.`,
      })
    } catch (error) {
      setFormError(error.message || 'Unable to save this student.')
    } finally {
      setSavingStudent(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    try {
      await deleteStudent(deleteTarget.id)
      setSelected((current) => {
        const next = new Set(current)
        next.delete(deleteTarget.id)
        return next
      })
      toast({ title: 'Student removed', text: `${deleteTarget.name} was removed from the roster.` })
      setDeleteTarget(null)
    } catch (error) {
      toast({ type: 'error', title: 'Unable to remove student', text: error.message })
      setDeleteTarget(null)
    }
  }

  /* ------------------------------------------------------------------ *
   * Excel import: upload → map → validate/preview/correct → confirm
   * ------------------------------------------------------------------ */
  const handleFile = async (file) => {
    if (!file) return
    setImport({ busy: true, error: '' })
    try {
      const sheet = await readStudentFile(file)
      setImport({
        busy: false,
        sheet,
        fileName: sheet.fileName,
        fileSize: sheet.fileSize,
        mapping: detectMapping(sheet.headers),
        step: 'map',
      })
    } catch (error) {
      setImport({ busy: false, error: error.message || 'The file could not be read.' })
    } finally {
      // Allow choosing the same file again after an error or a reset.
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleDrop = (event) => {
    event.preventDefault()
    handleFile(event.dataTransfer.files?.[0])
  }

  const updateMapping = (field, value) =>
    setImport((current) => ({
      ...current,
      mapping: { ...current.mapping, [field]: value === '__none__' ? null : value },
      error: '',
    }))

  const updateDefault = (field, value) =>
    setImport((current) => ({ ...current, defaults: { ...current.defaults, [field]: value } }))

  const goToReview = () => {
    const parsed = columnMappingSchema.safeParse(importState.mapping)
    if (!parsed.success) {
      const first = issuesFromError(parsed.error)[0]
      setImport({ error: first?.message || 'Check the column mapping.' })
      return
    }
    if (!importState.defaults.classId && !parsed.data.classCode) {
      setImport({ error: 'Select a default class or map a class column from the spreadsheet.' })
      return
    }
    const rawRows = applyMapping(importState.sheet, parsed.data, importState.defaults, activeClasses)
    const checked = validateImportRows(rawRows, students)
    setImport({
      rows: checked.rows,
      error: '',
      step: 'review',
      skipped: new Set(),
      previewPage: 1,
    })
  }

  const revalidate = (nextRows, skipped) => {
    const checked = validateImportRows(
      nextRows.map((row) => ({ rowNumber: row.rowNumber, data: { ...row.data } })),
      students,
    )
    return checked.rows.map((row) => ({
      ...row,
      included: row.status === 'ready' && !skipped.has(row.rowNumber),
    }))
  }

  const updateDraftCell = (rowNumber, field, value) => {
    const nextRows = importState.rows.map((row) =>
      row.rowNumber === rowNumber ? { ...row, data: { ...row.data, [field]: value } } : row,
    )
    setImport({ rows: revalidate(nextRows, importState.skipped) })
  }

  const toggleDraftRow = (rowNumber) => {
    const row = importState.rows.find((item) => item.rowNumber === rowNumber)
    if (!row || row.status !== 'ready') return
    const skipped = new Set(importState.skipped)
    if (skipped.has(rowNumber)) skipped.delete(rowNumber)
    else skipped.add(rowNumber)
    setImport({ skipped, rows: revalidate(importState.rows, skipped) })
  }

  const preview = useMemo(() => {
    const filteredRows = importState.rows.filter((row) => {
      if (importState.rowFilter === 'ready') return row.status === 'ready'
      if (importState.rowFilter === 'errors') return row.status === 'error'
      if (importState.rowFilter === 'skipped') return row.status === 'ready' && !row.included
      return true
    })
    const summary = {
      total: importState.rows.length,
      ready: importState.rows.filter((row) => row.status === 'ready' && row.included).length,
      errors: importState.rows.filter((row) => row.status === 'error').length,
      skipped: importState.rows.filter((row) => row.status === 'ready' && !row.included).length,
    }
    return { filteredRows, summary }
  }, [importState.rows, importState.rowFilter])

  const previewPages = Math.max(1, Math.ceil(preview.filteredRows.length / PREVIEW_SIZE))
  const safePreviewPage = Math.min(importState.previewPage, previewPages)
  const previewRows = preview.filteredRows.slice(
    (safePreviewPage - 1) * PREVIEW_SIZE,
    safePreviewPage * PREVIEW_SIZE,
  )

  const confirmImport = async () => {
    setImport({ busy: true, error: '' })
    try {
      const result = await commitImport(importState.rows, { fileName: importState.fileName })
      setImport({ busy: false, step: 'saved', result })
      toast({
        title: 'Roster imported',
        text: `${result.imported} students saved after your confirmation.`,
      })
    } catch (error) {
      setImport({ busy: false, error: error.message || 'The import could not be saved.' })
    }
  }

  const downloadErrorReport = () => {
    const badRows = importState.rows.filter((row) => row.status === 'error')
    downloadCsv('classtrack-import-errors.csv', [
      ...badRows.map((row) => ({
        Row: row.rowNumber,
        'First name': row.data.firstName ?? '',
        'Last name': row.data.lastName ?? '',
        Email: row.data.email ?? '',
        'Student ID': row.data.studentNumber ?? '',
        Issues: row.issues.map((issue) => issue.message).join('; '),
      })),
    ])
  }

  const importTitle =
    importState.step === 'upload'
      ? 'Import students'
      : importState.step === 'map'
        ? 'Map spreadsheet columns'
        : importState.step === 'saved'
          ? 'Import complete'
          : 'Preview & correct roster'

  const importSubtitle =
    importState.step === 'upload'
      ? 'Upload an Excel or CSV file. Nothing is saved until you confirm the preview.'
      : importState.step === 'map'
        ? 'Match your spreadsheet headers to ClassTrack fields.'
        : importState.step === 'saved'
          ? 'Your roster was saved after teacher confirmation.'
          : 'Review validation results, fix cells, then confirm to save.'

  return (
    <>
      <PageHeader
        eyebrow="Roster management"
        title="Students"
        subtitle="Search, add and import students across all your classes."
        actions={
          <>
            <Button icon="download" onClick={() => exportRows()}>Export</Button>
            <Button icon="upload" disabled={!canEdit} onClick={openImport}>Import</Button>
            <Button variant="primary" icon="userPlus" disabled={!canEdit} onClick={openAdd}>Add student</Button>
          </>
        }
      />

      {!canEdit && (
        <div className="info-banner info-banner--amber mb-16">
          <Icon name="lock" size={15} className="info-banner__icon" />
          Your account has read-only access to student records.
        </div>
      )}

      <div className="grid grid-4">
        <StatCard label="Total students" value={stats.total} icon="users" tone="blue" sub="in your roster" />
        <StatCard label="Average attendance" value={stats.average} suffix="%" icon="chart" tone="green" sub={`across ${stats.rated} students with sessions`} />
        <StatCard label="At-risk students" value={stats.atRisk} icon="alertTriangle" tone="red" sub="below 75%" />
        <StatCard label="Perfect attendance" value={stats.perfect} icon="checkCircle" tone="purple" sub="98% and above" />
      </div>

      <section className="card mt-20">
        <div className="card__body--tight" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <div className="toolbar">
            <div className="search-field" style={{ maxWidth: 300 }}>
              <Icon name="search" size={15} />
              <input
                className="input"
                placeholder="Search name, email or student ID…"
                value={query}
                onChange={(event) => resetFilters(setQuery, event.target.value)}
              />
            </div>
            <select className="select" style={{ width: 170 }} value={classFilter} onChange={(event) => resetFilters(setClassFilter, event.target.value)} aria-label="Filter by class">
              <option value="all">All classes</option>
              {activeClasses.map((item) => (
                <option key={item.id} value={item.id}>{item.code} · {item.title}</option>
              ))}
            </select>
            <select className="select" style={{ width: 150 }} value={riskFilter} onChange={(event) => resetFilters(setRiskFilter, event.target.value)} aria-label="Filter by status">
              <option value="all">All statuses</option>
              <option value="healthy">Healthy</option>
              <option value="watch">Watch</option>
              <option value="at_risk">At risk</option>
              <option value="critical">Critical</option>
            </select>
            <span className="toolbar__spacer" />
            <span className="tiny muted">{filtered.length} results</span>
            <Button size="sm" variant="ghost" icon="filter" onClick={() => { setQuery(''); setClassFilter('all'); setRiskFilter('all'); setPage(1) }}>
              Reset
            </Button>
          </div>
        </div>

        {selected.size > 0 && (
          <div style={{ padding: '10px 16px', background: 'var(--blue-50)', borderBottom: '1px solid var(--blue-100)' }}>
            <div className="row row--between row--wrap">
              <span className="small strong" style={{ color: 'var(--blue-700)' }}>
                {selected.size} student{selected.size > 1 ? 's' : ''} selected
              </span>
              <div className="row" style={{ gap: 6 }}>
                <Button size="sm" variant="soft" icon="download" onClick={() => exportRows(students.filter((student) => selected.has(student.id)))}>
                  Export selected
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
              </div>
            </div>
          </div>
        )}

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>
                  <input type="checkbox" className="checkbox" aria-label="Select page" checked={rows.length > 0 && rows.every((row) => selected.has(row.id))} onChange={togglePage} />
                </th>
                <th className="sortable" onClick={() => toggleSort('name')}>
                  <span className="th-inner">Student <Icon name={sort.key === 'name' && sort.dir === 'desc' ? 'chevronDown' : 'chevronUp'} size={12} /></span>
                </th>
                <th>Student ID</th>
                <th className="sortable" onClick={() => toggleSort('class')}>
                  <span className="th-inner">Class <Icon name={sort.key === 'class' && sort.dir === 'desc' ? 'chevronDown' : 'chevronUp'} size={12} /></span>
                </th>
                <th>Program</th>
                <th className="sortable" onClick={() => toggleSort('attendance')}>
                  <span className="th-inner">Attendance <Icon name={sort.key === 'attendance' && sort.dir === 'desc' ? 'chevronDown' : 'chevronUp'} size={12} /></span>
                </th>
                <th>Absences</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((student) => (
                <tr key={student.id} className={selected.has(student.id) ? 'is-selected' : ''}>
                  <td>
                    <input type="checkbox" className="checkbox" aria-label={`Select ${student.name}`} checked={selected.has(student.id)} onChange={() => toggleRow(student.id)} />
                  </td>
                  <td>
                    <div className="user-cell">
                      <Avatar name={student.name} size="sm" color={student.color} />
                      <div>
                        <div className="user-cell__name">{student.name}</div>
                        <div className="user-cell__sub">{student.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="mono cell-muted">{student.number}</td>
                  <td>
                    <span className="class-code" style={{ background: 'var(--surface-2)', color: 'var(--slate-600)' }}>
                      {student.classCode ?? '—'}
                    </span>
                  </td>
                  <td>
                    <div className="cell-strong" style={{ fontWeight: 550 }}>{student.program}</div>
                    <div className="cell-muted">Year {student.year ?? student.yearLevel}</div>
                  </td>
                  <td><RateCell value={student.attendance} /></td>
                  <td>
                    <span className={student.absences > 4 ? 'strong' : ''} style={{ color: student.absences > 4 ? 'var(--red)' : undefined }}>
                      {student.absences}
                    </span>
                  </td>
                  <td>
                    <Badge tone={riskMeta[student.risk]?.tone ?? 'slate'} dot>
                      {riskMeta[student.risk]?.label ?? student.risk}
                    </Badge>
                  </td>
                  <td>
                    <div className="table-actions">
                      <IconButton icon="eye" label={`View ${student.name}`} onClick={() => toast({ type: 'info', title: student.name, text: `${student.classCode ?? ''} · ${formatPct(student.attendance)} attendance` })} />
                      <Dropdown trigger={<IconButton icon="more" label="Student actions" />}>
                        <MenuItem icon="eye" onClick={() => toast({ type: 'info', title: student.name, text: `${student.email} · ${student.number}` })}>
                          View details
                        </MenuItem>
                        <MenuItem icon="edit" disabled={!canEdit} onClick={() => openEdit(student)}>Edit details</MenuItem>
                        <MenuItem icon="mail" onClick={() => toast({ title: 'Reminder queued', text: `A reminder was prepared for ${student.email}.` })}>
                          Send reminder
                        </MenuItem>
                        <div className="menu-sep" />
                        <MenuItem icon="trash" danger disabled={!canEdit} onClick={() => setDeleteTarget(student)}>
                          Remove student
                        </MenuItem>
                      </Dropdown>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan="9">
                    <div className="empty-state" style={{ padding: '34px 20px' }}>
                      <div className="empty-state__icon"><Icon name="search" size={22} /></div>
                      <h3>No students match your filters</h3>
                      <p>Try another search term or reset the filters.</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
            {Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length} students
          </span>
          <div className="pagination">
            <button type="button" className="page-btn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
              <Icon name="chevronLeft" size={14} />
            </button>
            {pageNumbers.map((number) => (
              <button key={number} type="button" className={cn('page-btn', number === safePage && 'is-active')} onClick={() => setPage(number)}>{number}</button>
            ))}
            <button type="button" className="page-btn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} aria-label="Next page">
              <Icon name="chevronRight" size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* Manual add / edit */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add a student'}
        subtitle="Create a record and enrol the student in one of your classes."
        icon={editing ? 'edit' : 'userPlus'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button variant="primary" icon="check" disabled={savingStudent} onClick={submitStudent}>
              {savingStudent ? 'Saving…' : editing ? 'Save changes' : 'Add student'}
            </Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="First name">
            <input className={cn('input', formErrors.firstName && 'input--error')} value={form.first} onChange={(event) => updateForm('first', event.target.value)} />
            {formErrors.firstName && <span className="tiny error-text">{formErrors.firstName}</span>}
          </Field>
          <Field label="Last name">
            <input className={cn('input', formErrors.lastName && 'input--error')} value={form.last} onChange={(event) => updateForm('last', event.target.value)} />
            {formErrors.lastName && <span className="tiny error-text">{formErrors.lastName}</span>}
          </Field>
          <Field label="Institutional email" full>
            <input className={cn('input', formErrors.email && 'input--error')} type="email" placeholder="first.last@student.northbridge.edu" value={form.email} onChange={(event) => updateForm('email', event.target.value)} />
            {formErrors.email && <span className="tiny error-text">{formErrors.email}</span>}
          </Field>
          <Field label="Student ID" hint="Required. Use the institution's official ID.">
            <input className={cn('input', formErrors.studentNumber && 'input--error')} placeholder="NB-2026-1234" value={form.number} onChange={(event) => updateForm('number', event.target.value)} />
            {formErrors.studentNumber && <span className="tiny error-text">{formErrors.studentNumber}</span>}
          </Field>
          <Field label="Year level">
            <select className="select" value={form.year} onChange={(event) => updateForm('year', event.target.value)}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((year) => <option key={year} value={year}>Year {year}</option>)}
            </select>
          </Field>
          <Field label="Class" full>
            <select className={cn('select', formErrors.classId && 'input--error')} value={form.classId} onChange={(event) => updateForm('classId', event.target.value)}>
              <option value="">Select a class…</option>
              {activeClasses.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.title}</option>)}
            </select>
            {formErrors.classId && <span className="tiny error-text">{formErrors.classId}</span>}
          </Field>
          <Field label="Program" full>
            <select className="select" value={form.program} onChange={(event) => updateForm('program', event.target.value)}>
              {['BSc Computer Science', 'BSc Software Engineering', 'BSc Information Systems', 'BSc Data Science'].map((program) => <option key={program} value={program}>{program}</option>)}
            </select>
          </Field>
        </div>
        {formError && <p className="form-error"><Icon name="alertCircle" size={13} /> {formError}</p>}
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove student"
        subtitle="This removes the record from your roster. Attendance history is kept for reporting."
        icon="trash"
        width="narrow"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" icon="trash" onClick={handleDelete}>Remove student</Button>
          </>
        }
      >
        <p className="small">Remove <strong>{deleteTarget?.name}</strong> ({deleteTarget?.number})?</p>
      </Modal>

      {/* Excel import wizard */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title={importTitle}
        subtitle={importSubtitle}
        icon="upload"
        width="wide"
        footer={
          importState.step === 'upload' ? (
            <>
              <Button variant="ghost" onClick={() => setImportOpen(false)}>Cancel</Button>
              <Button icon="download" onClick={() => downloadTemplate(downloadCsv, activeClasses)}>Download template</Button>
            </>
          ) : importState.step === 'map' ? (
            <>
              <Button variant="ghost" onClick={() => setImport({ step: 'upload', error: '' })}>Back</Button>
              <Button variant="primary" icon="arrowRight" disabled={importState.busy} onClick={goToReview}>Validate & preview</Button>
            </>
          ) : importState.step === 'review' ? (
            <>
              <Button variant="ghost" onClick={() => setImport({ step: 'map', error: '' })}>Back</Button>
              <Button
                variant="primary"
                icon="check"
                disabled={importState.busy || preview.summary.ready === 0}
                onClick={confirmImport}
              >
                {importState.busy ? 'Saving…' : `Confirm & save ${preview.summary.ready} students`}
              </Button>
            </>
          ) : (
            <Button variant="primary" icon="check" onClick={() => setImportOpen(false)}>Done</Button>
          )
        }
      >
        <div className="stepper">
          {[
            ['upload', '1', 'Upload'],
            ['map', '2', 'Map columns'],
            ['review', '3', 'Preview'],
            ['saved', '4', 'Confirm'],
          ].map(([key, number, label], index) => (
            <div className={cn('stepper__step', importState.step === key && 'is-active')} key={key}>
              <span className="stepper__number">{number}</span>
              <span>{label}</span>
              {index < 3 && <Icon name="chevronRight" size={13} className="stepper__arrow" />}
            </div>
          ))}
        </div>

        {importState.error && (
          <p className="form-error mt-16"><Icon name="alertCircle" size={13} /> {importState.error}</p>
        )}

        {importState.step === 'upload' && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv"
              className="hidden-input"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />
            <button
              type="button"
              className="dropzone w-full mt-16"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={handleDrop}
              disabled={importState.busy}
            >
              <div className="dropzone__icon"><Icon name="upload" size={21} /></div>
              <div className="dropzone__title">
                {importState.busy ? 'Reading spreadsheet…' : 'Drop your roster file here, or browse'}
              </div>
              <div className="dropzone__text">Excel (.xlsx) or CSV · up to 5 MB · 500 rows maximum</div>
              <div className="dropzone__formats">.XLSX · .CSV</div>
            </button>

            <div className="grid grid-3 mt-16" style={{ gap: 10 }}>
              {[
                ['1', 'Upload file', 'Use the template for best results.'],
                ['2', 'Validate', 'Names, IDs, emails and duplicates.'],
                ['3', 'Confirm', 'Nothing is saved until you approve.'],
              ].map(([step, title, text]) => (
                <div key={step} className="chip" style={{ height: 'auto', padding: '10px 12px', alignItems: 'flex-start', flexDirection: 'column', gap: 3, whiteSpace: 'normal' }}>
                  <span className="strong" style={{ fontSize: 11.5 }}>{step}. {title}</span>
                  <span className="tiny muted">{text}</span>
                </div>
              ))}
            </div>

            <div className="info-banner mt-16">
              <Icon name="shield" size={15} className="info-banner__icon" />
              Imported rows stay in this preview only. No student record is written until you click
              “Confirm &amp; save”.
            </div>
          </>
        )}

        {importState.step === 'map' && importState.sheet && (
          <>
            <div className="import-file-card mt-16">
              <span className="stat-card__icon stat-card__icon--green"><Icon name="sheet" size={16} /></span>
              <div>
                <div className="small strong">{importState.fileName}</div>
                <div className="tiny muted">
                  {importState.rows?.length ?? importState.sheet.rows.length} candidate rows · {(importState.fileSize / 1024).toFixed(0)} KB
                </div>
              </div>
              <Badge tone="blue">{importState.sheet.headers.length} columns found</Badge>
            </div>

            <div className="mapping-grid mt-16">
              {COLUMN_FIELDS.map((field) => (
                <Field key={field} label={FIELD_LABELS[field]}>
                  <select className="select select--sm" value={importState.mapping?.[field] ?? '__none__'} onChange={(event) => updateMapping(field, event.target.value)}>
                    <option value="__none__">Not mapped</option>
                    {importState.sheet.headers.map((header, index) => (
                      <option key={`${header}-${index}`} value={header}>{header}</option>
                    ))}
                  </select>
                </Field>
              ))}
            </div>

            <div className="section-head mt-20"><div><h2 style={{ fontSize: 13 }}>Defaults for empty cells</h2><p>Applied when a column is missing or a cell is blank.</p></div></div>
            <div className="form-grid">
              <Field label="Enrol in class">
                <select className="select" value={importState.defaults.classId} onChange={(event) => updateDefault('classId', event.target.value)}>
                  <option value="">Select a class…</option>
                  {activeClasses.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.title}</option>)}
                </select>
              </Field>
              <Field label="Year level">
                <select className="select" value={importState.defaults.yearLevel} onChange={(event) => updateDefault('yearLevel', event.target.value)}>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((year) => <option key={year} value={year}>Year {year}</option>)}
                </select>
              </Field>
              <Field label="Program" full>
                <input className="input" value={importState.defaults.program} onChange={(event) => updateDefault('program', event.target.value)} />
              </Field>
            </div>

            <div className="section-head mt-20"><div><h2 style={{ fontSize: 13 }}>First rows</h2><p>Sample data using the mapping above.</p></div></div>
            <div className="table-wrap" style={{ border: '1px solid var(--border)', borderRadius: 10 }}>
              <table className="data-table" style={{ minWidth: 520 }}>
                <thead><tr><th>Row</th><th>Name</th><th>Email</th><th>Student ID</th></tr></thead>
                <tbody>
                  {importState.sheet.rows.slice(0, 3).map((row) => {
                    const headers = importState.sheet.headers
                    const cell = (field) => {
                      const index = headers.indexOf(importState.mapping?.[field])
                      return index >= 0 ? String(row.cells[index] ?? '') : ''
                    }
                    const name = cell('fullName') || `${cell('firstName')} ${cell('lastName')}`.trim()
                    return (
                      <tr key={row.rowNumber}>
                        <td className="mono cell-muted">{row.rowNumber}</td>
                        <td className="cell-strong">{name || '—'}</td>
                        <td className="cell-muted">{cell('email') || '—'}</td>
                        <td className="mono cell-muted">{cell('studentNumber') || '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {importState.step === 'review' && (
          <>
            <div className="import-file-card mt-16">
              <span className="stat-card__icon stat-card__icon--green"><Icon name="sheet" size={16} /></span>
              <div>
                <div className="small strong">{importState.fileName}</div>
                <div className="tiny muted">{preview.summary.total} rows read · validated before saving</div>
              </div>
              <Badge tone={preview.summary.errors ? 'amber' : 'green'} dot>
                {preview.summary.errors ? 'Needs attention' : 'Validated'}
              </Badge>
            </div>

            <div className="grid grid-3 mt-16" style={{ gap: 10 }}>
              <div className="card" style={{ padding: 12 }}>
                <div className="mini-label">Ready to save</div>
                <div className="stat-card__value" style={{ fontSize: 21, color: 'var(--green)' }}>{preview.summary.ready}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="mini-label">Errors</div>
                <div className="stat-card__value" style={{ fontSize: 21, color: 'var(--red)' }}>{preview.summary.errors}</div>
              </div>
              <div className="card" style={{ padding: 12 }}>
                <div className="mini-label">Excluded</div>
                <div className="stat-card__value" style={{ fontSize: 21, color: 'var(--amber)' }}>{preview.summary.skipped}</div>
              </div>
            </div>

            <div className="section-head" style={{ margin: '18px 0 8px' }}>
              <div>
                <h2 style={{ fontSize: 13 }}>Preview &amp; corrections</h2>
                <p>Edit any cell. Valid rows are included automatically; duplicates are blocked.</p>
              </div>
              <button type="button" className="card-link" onClick={downloadErrorReport}>
                Download error report <Icon name="download" size={12} />
              </button>
            </div>

            <div className="review-tabs">
              {[
                ['all', `All (${preview.summary.total})`],
                ['ready', `Ready (${preview.summary.ready})`],
                ['errors', `Errors (${preview.summary.errors})`],
                ['skipped', `Excluded (${preview.summary.skipped})`],
              ].map(([key, label]) => (
                <button key={key} type="button" className={cn('review-tab', importState.rowFilter === key && 'is-active')} onClick={() => { setImport({ rowFilter: key, previewPage: 1 }) }}>
                  {label}
                </button>
              ))}
            </div>

            <div className="table-wrap review-table">
              <table className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }} />
                    <th>Row</th>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Student ID</th>
                    <th>Year</th>
                    <th>Class</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row) => (
                    <tr key={row.rowNumber} className={!row.included ? 'is-muted-row' : ''}>
                      <td>
                        <input
                          type="checkbox"
                          className="checkbox"
                          aria-label={`Include row ${row.rowNumber}`}
                          checked={row.included}
                          disabled={row.status === 'error'}
                          onChange={() => toggleDraftRow(row.rowNumber)}
                        />
                      </td>
                      <td className="mono cell-muted">{row.rowNumber}</td>
                      <td>
                        <div className="review-cell-group">
                          <input className="input input--sm" aria-label={`First name row ${row.rowNumber}`} value={row.data.firstName ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'firstName', event.target.value)} />
                          <input className="input input--sm" aria-label={`Last name row ${row.rowNumber}`} value={row.data.lastName ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'lastName', event.target.value)} />
                        </div>
                      </td>
                      <td>
                        <input className={cn('input input--sm', row.issues.some((issue) => issue.field === 'email') && 'input--error')} aria-label={`Email row ${row.rowNumber}`} value={row.data.email ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'email', event.target.value)} />
                      </td>
                      <td>
                        <input className={cn('input input--sm', row.issues.some((issue) => issue.field === 'studentNumber') && 'input--error')} aria-label={`Student ID row ${row.rowNumber}`} value={row.data.studentNumber ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'studentNumber', event.target.value)} />
                      </td>
                      <td>
                        <input className="input input--sm" style={{ width: 58 }} aria-label={`Year row ${row.rowNumber}`} value={row.data.yearLevel ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'yearLevel', event.target.value)} />
                      </td>
                      <td>
                        <select className="select select--sm" aria-label={`Class row ${row.rowNumber}`} value={row.data.classId ?? ''} onChange={(event) => updateDraftCell(row.rowNumber, 'classId', event.target.value)}>
                          {!row.data.classId && <option value="">Select class…</option>}
                          {activeClasses.map((item) => (
                            <option key={item.id} value={item.id}>{item.code}</option>
                          ))}
                        </select>
                        {row.issues.length > 0 && (
                          <div className="row-issues">
                            <Icon name="alertCircle" size={11} />
                            {row.issues.map((issue, index) => <span key={`${issue.message}-${index}`}>{issue.message}</span>)}
                          </div>
                        )}
                        {row.status === 'ready' && row.issues.length === 0 && <div className="tiny" style={{ color: 'var(--green)' }}>Ready</div>}
                      </td>
                    </tr>
                  ))}
                  {previewRows.length === 0 && (
                    <tr><td colSpan="7"><div className="empty-state" style={{ padding: 24 }}><p>No rows in this category.</p></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              <span>Showing {preview.filteredRows.length === 0 ? 0 : (safePreviewPage - 1) * PREVIEW_SIZE + 1}–{Math.min(safePreviewPage * PREVIEW_SIZE, preview.filteredRows.length)} of {preview.filteredRows.length}</span>
              <div className="pagination">
                <button type="button" className="page-btn" disabled={safePreviewPage === 1} onClick={() => setImport({ previewPage: safePreviewPage - 1 })} aria-label="Previous preview page">
                  <Icon name="chevronLeft" size={14} />
                </button>
                <button type="button" className="page-btn" disabled={safePreviewPage === previewPages} onClick={() => setImport({ previewPage: safePreviewPage + 1 })} aria-label="Next preview page">
                  <Icon name="chevronRight" size={14} />
                </button>
              </div>
            </div>

            <div className="info-banner info-banner--amber mt-16">
              <Icon name="lock" size={15} className="info-banner__icon" />
              Rows are still staged in your browser. The roster is only written when you confirm.
            </div>
          </>
        )}

        {importState.step === 'saved' && (
          <div className="import-success">
            <span className="stat-card__icon stat-card__icon--green" style={{ width: 44, height: 44 }}><Icon name="checkCheck" size={22} /></span>
            <h3>{importState.result?.imported ?? 0} students saved</h3>
            <p>
              The roster was committed after your confirmation. {importState.result?.errors ?? 0} row(s)
              with errors and {importState.result?.skipped ?? 0} excluded row(s) were not saved.
            </p>
          </div>
        )}
      </Modal>
    </>
  )
}
