import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileUp,
  Info,
  Loader2,
  RotateCcw,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import {
  downloadStudentTemplate,
  readSpreadsheet,
  validateStudentRows,
} from '../lib/spreadsheet'
import { fileSize, pluralize } from '../lib/utils'
import {
  Badge,
  Button,
  Field,
  FileDropzone,
  IconButton,
  Modal,
  Notice,
  Select,
  Stepper,
  TableSkeleton,
  useToast,
} from './ui'

const STEPS = [{ label: 'Upload' }, { label: 'Review' }, { label: 'Confirm' }]

const EDITABLE = [
  { key: 'full_name', label: 'Full name', width: '22%' },
  { key: 'student_number', label: 'Student number', width: '15%', mono: true },
  { key: 'email', label: 'Email', width: '23%' },
  { key: 'phone', label: 'Phone', width: '13%' },
  { key: 'program', label: 'Program', width: '15%' },
  { key: 'level', label: 'Level', width: '12%' },
]

export function ImportWizard({ open, onClose, classes = [], defaultClassId, onImported }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [classId, setClassId] = useState(defaultClassId ?? classes[0]?.id ?? '')
  const [file, setFile] = useState(null)
  const [rows, setRows] = useState([])
  const [fileName, setFileName] = useState('')
  const [sheetName, setSheetName] = useState(null)
  const [unknownHeaders, setUnknownHeaders] = useState([])
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [parseError, setParseError] = useState(null)
  const [result, setResult] = useState(null)
  const requestRef = useRef(0)

  const existing = useAsync(
    () => (open ? auth.backend.listStudents({}) : Promise.resolve([])),
    [auth.backend, open],
    { immediate: open, initialData: [] },
  )

  const existingSets = useMemo(() => {
    const numbers = new Set()
    const emails = new Set()
    ;(existing.data ?? []).forEach((student) => {
      if (student.student_number) numbers.add(String(student.student_number).toLowerCase())
      if (student.email) emails.add(String(student.email).toLowerCase())
    })
    return { numbers, emails }
  }, [existing.data])

  useEffect(() => {
    if (!open) return
    setStep(0)
    setClassId(defaultClassId ?? classes[0]?.id ?? '')
    setFile(null)
    setRows([])
    setFileName('')
    setSheetName(null)
    setUnknownHeaders([])
    setParseError(null)
    setResult(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultClassId])

  useEffect(() => {
    if (!rows.length) return
    setRows((current) => validateStudentRows(current, existingSets))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingSets])

  const issueCount = rows.filter((row) => row._issues?.length).length
  const validRows = rows.filter((row) => !row._issues?.length)
  const selectedClass = classes.find((klass) => klass.id === classId)

  const handleFiles = async (files) => {
    const selected = files?.[0]
    if (!selected) return
    if (selected.size > 10 * 1024 * 1024) {
      setParseError('That file is larger than 10 MB. Split it into smaller files.')
      return
    }
    const requestId = requestRef.current + 1
    requestRef.current = requestId
    setParsing(true)
    setParseError(null)
    setFile(selected)
    try {
      const parsed = await readSpreadsheet(selected)
      if (requestRef.current !== requestId) return
      const validated = validateStudentRows(parsed.rows, existingSets)
      setRows(validated)
      setFileName(parsed.fileName)
      setSheetName(parsed.sheetName)
      setUnknownHeaders(parsed.unknownHeaders ?? [])
      setStep(1)
      if (!validated.length) {
        setParseError('No data rows were found. Make sure the first row contains column headings.')
      }
    } catch (error) {
      setParseError(error.message)
      setRows([])
    } finally {
      setParsing(false)
    }
  }

  const updateCell = (index, key, value) => {
    setRows((current) =>
      current.map((row, rowIndex) => (rowIndex === index ? { ...row, [key]: value } : row)),
    )
  }

  const revalidate = () => {
    setRows((current) => validateStudentRows(current, existingSets))
    toast.info('Rows re-checked')
  }

  const removeRow = (index) => {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))
  }

  const confirm = async () => {
    if (!classId) {
      toast.error('Choose a class first')
      return
    }
    if (!validRows.length) {
      toast.error('No valid rows to import')
      return
    }
    setSaving(true)
    try {
      const payload = validRows.map((row) => ({
        full_name: row.full_name,
        student_number: row.student_number,
        email: row.email,
        phone: row.phone || null,
        program: row.program || selectedClass?.department,
        level: row.level || selectedClass?.level,
      }))
      const response = await auth.backend.importStudents(classId, payload)
      setResult({ ...response, skipped: issueCount })
      setStep(2)
      toast.success(`${response.created} ${response.created === 1 ? 'student' : 'students'} imported`, selectedClass?.code)
      onImported?.()
    } catch (error) {
      toast.error('Import failed', error.message)
    } finally {
      setSaving(false)
    }
  }

  const reset = () => {
    setStep(0)
    setFile(null)
    setRows([])
    setFileName('')
    setResult(null)
    setParseError(null)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Import students"
      description="Upload an Excel or CSV roster, validate every row, then confirm."
      footer={
        step === 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="secondary" icon={Download} onClick={downloadStudentTemplate}>Download template</Button>
          </>
        ) : step === 1 ? (
          <>
            <Button variant="secondary" onClick={reset} icon={RotateCcw}>Start over</Button>
            <div className="grow" />
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={confirm} loading={saving} disabled={!validRows.length || !classId}>
              Import {validRows.length} {validRows.length === 1 ? 'student' : 'students'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={reset} icon={FileUp}>Import another file</Button>
            <Button variant="primary" onClick={onClose}>Done</Button>
          </>
        )
      }
    >
      <Stepper steps={STEPS} current={step} />

      {step === 0 ? (
        <div className="stack gap-14">
          <div className="form-grid">
            <Field label="Class" htmlFor="import-class" required className="span-2" hint="Every imported student is added to this class.">
              <Select id="import-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
                <option value="">Select a class…</option>
                {classes.map((klass) => (
                  <option key={klass.id} value={klass.id}>{klass.code} · {klass.name}</option>
                ))}
              </Select>
            </Field>
          </div>

          {classes.length === 0 ? (
            <Notice tone="warning">
              Create a class before importing students. A roster must belong to a class.
            </Notice>
          ) : null}

          <FileDropzone
            onFiles={handleFiles}
            accept=".csv,.xlsx,.xls"
            title={parsing ? 'Reading your file…' : 'Drop your roster here or click to browse'}
            subtitle="CSV or Excel · first row must contain column headings · up to 10 MB"
            formats={['CSV', 'XLSX', 'XLS']}
            disabled={parsing || !classes.length}
          />

          {parsing ? (
            <div className="row gap-8 small muted" style={{ justifyContent: 'center' }}>
              <Loader2 size={14} className="spin" /> Parsing rows and checking duplicates…
            </div>
          ) : null}

          {parseError ? <Notice tone="danger">{parseError}</Notice> : null}

          <div className="panel-soft">
            <div className="row gap-8 small strong mb-8"><Info size={14} /> Expected columns</div>
            <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
              {['Full name', 'Student number', 'Email', 'Phone', 'Program', 'Level'].map((label) => (
                <Badge key={label} tone="outline">{label}</Badge>
              ))}
            </div>
            <p className="xs muted mt-8" style={{ lineHeight: 1.6 }}>
              French and English headings are recognised automatically (Nom, Numéro, Email, Téléphone, Filière, Niveau).
              The first three columns are required. Duplicate student numbers and emails are flagged before import.
            </p>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <div className="stack gap-14">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="row gap-10">
              <span className="fc-icon" style={{ width: 34, height: 34, borderRadius: 8, background: 'var(--indigo-50)', color: 'var(--indigo-700)', display: 'grid', placeItems: 'center' }}>
                <FileSpreadsheet size={17} />
              </span>
              <div>
                <div className="small strong">{fileName}</div>
                <div className="xs muted">
                  {file ? fileSize(file.size) : ''}{sheetName ? ` · ${sheetName}` : ''} · {pluralize(rows.length, 'row')}
                </div>
              </div>
            </div>
            <div className="row gap-8">
              <Badge tone={issueCount ? 'warning' : 'success'} icon={issueCount ? AlertCircle : CheckCircle2}>
                {issueCount ? `${issueCount} need attention` : 'All rows valid'}
              </Badge>
              <Badge tone="outline">{validRows.length} ready</Badge>
            </div>
          </div>

          {!classId ? (
            <Notice tone="warning">Choose a class before confirming the import.</Notice>
          ) : (
            <Notice tone="info">
              Importing into <strong>{selectedClass?.code} · {selectedClass?.name}</strong>. Edit any cell directly in the table.
            </Notice>
          )}

          {unknownHeaders.length ? (
            <Notice tone="warning">
              Ignored unrecognised columns: {unknownHeaders.join(', ')}. Rename them to one of the expected headings if needed.
            </Notice>
          ) : null}

          {rows.length ? (
            <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
              <table className="preview-table">
                <thead>
                  <tr>
                    <th style={{ width: 34 }}>#</th>
                    {EDITABLE.map((column) => <th key={column.key} style={{ width: column.width }}>{column.label}</th>)}
                    <th style={{ width: 44 }} aria-label="Remove" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={row._key ?? index} className={row._issues?.length ? 'has-error' : ''}>
                      <td className="xs muted tabular">{index + 1}</td>
                      {EDITABLE.map((column) => (
                        <td key={column.key}>
                          <input
                            className={`input input-sm ${column.mono ? 'mono' : ''}`}
                            value={row[column.key] ?? ''}
                            onChange={(event) => updateCell(index, column.key, event.target.value)}
                            aria-label={`${column.label} row ${index + 1}`}
                            style={column.mono ? { letterSpacing: '0.02em' } : undefined}
                          />
                          {column.key === 'full_name' && row._issues?.length ? (
                            <div className="cell-err">{row._issues[0]}</div>
                          ) : null}
                        </td>
                      ))}
                      <td>
                        <IconButton label={`Remove row ${index + 1}`} icon={Trash2} onClick={() => removeRow(index)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Notice tone="warning">There are no rows left. Start over with another file.</Notice>
          )}

          {issueCount ? (
            <div className="notice notice-warning">
              <AlertCircle size={15} />
              <div>
                <strong>{issueCount} {issueCount === 1 ? 'row has' : 'rows have'} issues.</strong> Fix them above or remove the
                rows. Only valid rows will be imported.
              </div>
            </div>
          ) : null}

          <div className="row gap-8">
            <Button variant="secondary" size="sm" onClick={revalidate} icon={RotateCcw}>Re-check all rows</Button>
            <Button variant="ghost" size="sm" icon={UsersRound} onClick={() => setRows((current) => current.filter((row) => !row._issues?.length))} disabled={!issueCount}>
              Remove invalid rows
            </Button>
          </div>
        </div>
      ) : null}

      {step === 2 && result ? (
        <div className="stack gap-16">
          <div className="empty" style={{ padding: '26px 20px' }}>
            <div className="empty-icon" style={{ background: 'var(--emerald-50)', color: 'var(--emerald-600)', borderColor: 'var(--emerald-100)' }}>
              <CheckCircle2 size={23} />
            </div>
            <h3>Import complete</h3>
            <p>
              {result.created} {result.created === 1 ? 'student was' : 'students were'} added to {selectedClass?.code}.
              {result.errors?.length ? ` ${result.errors.length} row${result.errors.length === 1 ? '' : 's'} could not be imported.` : ''}
            </p>
          </div>

          <div className="counter-grid">
            <div className="counter present"><div className="c-label">Imported</div><div className="c-value">{result.created}</div></div>
            <div className="counter absent"><div className="c-label">Rejected</div><div className="c-value">{result.errors?.length ?? 0}</div></div>
            <div className="counter late"><div className="c-label">Skipped here</div><div className="c-value">{result.skipped ?? 0}</div></div>
            <div className="counter excused"><div className="c-label">Total rows</div><div className="c-value">{result.total ?? rows.length}</div></div>
          </div>

          {result.errors?.length ? (
            <div className="stack gap-6">
              <div className="small strong">Rejected rows</div>
              {result.errors.slice(0, 12).map((error) => (
                <div key={`${error.row}-${error.message}`} className="row gap-8 small" style={{ padding: '7px 10px', border: '1px solid var(--rose-100)', background: 'var(--rose-50)', borderRadius: 7 }}>
                  <AlertCircle size={13} color="var(--rose-600)" />
                  <span className="muted">Row {error.row}</span>
                  <span>{error.message}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {step === 1 && parsing ? <TableSkeleton rows={4} cols={5} /> : null}
    </Modal>
  )
}
