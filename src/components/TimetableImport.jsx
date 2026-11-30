import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  BrainCircuit,
  CheckCircle2,
  ClipboardPaste,
  FileImage,
  ImagePlus,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import {
  aiConfigured,
  buildTimetablePrompt,
  extractTimetableFromImage,
  parseTimetableJson,
  parseTimetableText,
  resolveTimetableRows,
  sampleExtraction,
} from '../lib/aiImport'
import { DAYS, ROOMS } from '../lib/constants.js'
import { downloadTimetableTemplate } from '../lib/spreadsheet'
import { fileSize, pluralize } from '../lib/utils'
import {
  Badge,
  Button,
  CopyButton,
  Field,
  FileDropzone,
  IconButton,
  Modal,
  Notice,
  Select,
  Stepper,
  Textarea,
  useToast,
} from './ui'

const STEPS = [{ label: 'Source' }, { label: 'Review' }, { label: 'Import' }]

const TABS = [
  { key: 'image', label: 'Image', icon: ImagePlus },
  { key: 'paste', label: 'Paste JSON', icon: ClipboardPaste },
  { key: 'prompt', label: 'AI prompt', icon: BrainCircuit },
]

export function TimetableImport({ open, onClose, classes = [], defaultClassId, onImported }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [step, setStep] = useState(0)
  const [tab, setTab] = useState('image')
  const [classId, setClassId] = useState(defaultClassId ?? '')
  const [weeks, setWeeks] = useState(8)
  const [rows, setRows] = useState([])
  const [file, setFile] = useState(null)
  const [pasteValue, setPasteValue] = useState('')
  const [extracting, setExtracting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [fallback, setFallback] = useState(false)
  const [result, setResult] = useState(null)
  const [demoExtraction, setDemoExtraction] = useState(false)
  const requestRef = useRef(0)

  const modules = useAsync(
    () => (open ? auth.backend.listModules({}) : Promise.resolve([])),
    [auth.backend, classId, open],
    { immediate: open, initialData: [] },
  )

  const klass = classes.find((item) => item.id === classId)
  const prompt = useMemo(
    () => buildTimetablePrompt({ institution: auth.institution, classes, modules: modules.data ?? [] }),
    [auth.institution, classes, modules.data],
  )

  useEffect(() => {
    if (!open) return
    setStep(0)
    setTab('image')
    setClassId(defaultClassId ?? classes[0]?.id ?? '')
    setWeeks(8)
    setRows([])
    setFile(null)
    setPasteValue('')
    setError(null)
    setFallback(false)
    setResult(null)
    setDemoExtraction(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultClassId])

  const applyRows = (rawRows, { demo = false } = {}) => {
    if (!classes.length) {
      setError('No classes are available for extraction.')
      return
    }
    const resolved = resolveTimetableRows(rawRows, {
      classes,
      modules: modules.data ?? [],
    })
    setRows(resolved)
    setDemoExtraction(demo)
    setStep(1)
    setError(null)
  }

  const handleImage = async (files) => {
    const selected = files?.[0]
    if (!selected) return
    if (!classes.length) {
      setError('No classes are available for extraction.')
      return
    }
    if (selected.size > 10 * 1024 * 1024) {
      setError('That image is larger than 10 MB. Compress it or paste the timetable instead.')
      return
    }
    setFile(selected)
    setError(null)
    setFallback(false)
    if (!aiConfigured) {
      setFallback(true)
      applyRows(sampleExtraction(), { demo: true })
      return
    }
    const requestId = requestRef.current + 1
    requestRef.current = requestId
    setExtracting(true)
    try {
      const extracted = await extractTimetableFromImage(selected, {
        institution: auth.institution,
        classes,
        modules: modules.data ?? [],
      })
      if (requestRef.current !== requestId) return
      applyRows(extracted)
    } catch (extractError) {
      if (extractError.code === 'ai_not_configured') {
        setFallback(true)
      } else {
        setError(extractError.message)
      }
    } finally {
      if (requestRef.current === requestId) setExtracting(false)
    }
  }

  const parsePaste = (mode) => {
    setError(null)
    try {
      const parsed = mode === 'text' ? parseTimetableText(pasteValue) : parseTimetableJson(pasteValue)
      applyRows(parsed)
    } catch (parseError) {
      setError(parseError.message)
    }
  }

  const updateRow = (index, key, value) => {
    setRows((current) =>
      current.map((row, rowIndex) => {
        if (rowIndex !== index) return row
        const next = { ...row, [key]: value }
        if (key === 'module') {
          const module = (modules.data ?? []).find((item) => item.id === value)
          next.module = module?.name ?? value
          next.module_id = module?.id ?? null
        }
        return next
      }),
    )
  }

  const removeRow = (index) => {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))
  }

  const validRows = rows.filter((row) => !row._issues?.length)
  const issueCount = rows.length - validRows.length

  const confirm = async () => {
    if (!validRows.length) return
    setSaving(true)
    try {
      const payload = validRows.map((row) => ({
        day: row.day,
        start: row.start,
        end: row.end,
        module: row.module,
        class: row.class,
        room: row.room,
        _classId: row.class_id,
      }))
      // Group rows by their resolved class so a screenshot containing several
      // classes is imported into each class instead of a single selected one.
      const groups = new Map()
      payload.forEach((row) => {
        const klassFor = classes.find((item) => item.id === row._classId) ||
          classes.find((item) => item.code === row.class || item.name === row.class)
        const key = klassFor?.id ?? row.class
        if (!groups.has(key)) groups.set(key, { klass: klassFor, rows: [] })
        groups.get(key).rows.push(row)
      })

      let totalCreated = 0
      const allErrors = []
      let weeksUsed = Number(weeks) || 8
      for (const group of groups.values()) {
        if (!group.klass) {
          allErrors.push({ row: 0, message: `Unknown class “${group.rows[0]?.class}”.` })
          continue
        }
        const groupPayload = group.rows.map(({ _classId, ...rest }) => rest)
        const response = await auth.backend.importSessions(group.klass.id, groupPayload, weeksUsed)
        totalCreated += response.created ?? 0
        weeksUsed = response.weeks ?? weeksUsed
        if (response.errors?.length) allErrors.push(...response.errors)
      }

      setResult({ created: totalCreated, errors: allErrors, weeks: weeksUsed, skipped: issueCount })
      setStep(2)
      toast.success(
        `${totalCreated} sessions imported`,
        `${groups.size} class${groups.size === 1 ? '' : 'es'} · ${weeksUsed} weeks`,
      )
      onImported?.()
    } catch (saveError) {
      toast.error('Could not import timetable', saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="xl"
      title="Import a timetable"
      description="Turn a photo, a pasted table or an AI extraction into a weekly schedule."
      footer={
        step === 0 ? (
          <>
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="secondary" onClick={downloadTimetableTemplate}>Download template</Button>
          </>
        ) : step === 1 ? (
          <>
            <Button variant="secondary" icon={RotateCcw} onClick={() => { setStep(0); setRows([]) }}>Start over</Button>
            <div className="grow" />
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={confirm} loading={saving} disabled={!validRows.length || !classId}>
              Import {validRows.length} {validRows.length === 1 ? 'slot' : 'slots'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" icon={Wand2} onClick={() => { setStep(0); setRows([]); setResult(null) }}>Import again</Button>
            <Button variant="primary" onClick={onClose}>Done</Button>
          </>
        )
      }
    >
      <Stepper steps={STEPS} current={step} />

      {step === 0 ? (
        <div className="stack gap-14">
          <div className="form-grid">
            <Field label="Class" htmlFor="tt-class" required hint="Extraction is matched against this class's modules.">
              <Select id="tt-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
                <option value="">Select a class…</option>
                {classes.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
              </Select>
            </Field>
            <Field label="Repeat for" htmlFor="tt-weeks" hint="How many weeks of sessions to create.">
              <Select id="tt-weeks" value={weeks} onChange={(event) => setWeeks(event.target.value)}>
                {[2, 4, 6, 8, 10, 12, 14, 16].map((value) => (
                  <option key={value} value={value}>{value} weeks</option>
                ))}
              </Select>
            </Field>
          </div>

          {classes.length === 0 ? <Notice tone="warning">Create a class first. A timetable needs a class and modules.</Notice> : null}
          {classId && (modules.data ?? []).length === 0 ? (
            <Notice tone="warning">This class has no modules yet. Add modules before importing a timetable so sessions can be matched.</Notice>
          ) : null}

          <div className="tabs">
            {TABS.map((item) => (
              <button key={item.key} type="button" className={`tab ${tab === item.key ? 'active' : ''}`} onClick={() => { setTab(item.key); setError(null) }}>
                <item.icon size={14} /> {item.label}
              </button>
            ))}
          </div>

          {tab === 'image' ? (
            <div className="stack gap-12">
              <FileDropzone
                onFiles={handleImage}
                accept=".png,.jpg,.jpeg,.webp,.pdf"
                title={extracting ? 'Reading the timetable…' : 'Drop a timetable photo or PDF'}
                subtitle="PNG, JPG, WEBP or PDF · up to 10 MB · AI extracts days, times, modules and rooms"
                formats={['PNG', 'JPG', 'PDF']}
                disabled={extracting || !classes.length}
              />

              {file ? (
                <div className="file-chip">
                  <span className="fc-icon"><FileImage size={15} /></span>
                  <div className="grow">
                    <div className="fc-name">{file.name}</div>
                    <div className="fc-meta">{fileSize(file.size)}</div>
                  </div>
                  {extracting ? <Loader2 size={15} className="spin muted" /> : <Badge tone="outline">Ready</Badge>}
                </div>
              ) : null}

              {!aiConfigured ? (
                <Notice tone="info">
                  <Sparkles size={15} />
                  <div>
                    <strong>AI extraction is not connected in this deployment.</strong> You can still use the prompt workflow
                    below, paste an extracted JSON, or load the sample extraction to see the review step. Set
                    <code style={{ fontSize: 10.5 }}> VITE_AI_ENDPOINT </code> to connect a vision model.
                  </div>
                </Notice>
              ) : null}

              {fallback ? (
                <div className="stack gap-8">
                  <div className="small strong">Choose a fallback</div>
                  <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                    <Button variant="secondary" size="sm" icon={Wand2} onClick={() => applyRows(sampleExtraction(), { demo: true })}>
                      Load sample extraction
                    </Button>
                    <Button variant="secondary" size="sm" icon={ClipboardPaste} onClick={() => setTab('paste')}>
                      Paste JSON instead
                    </Button>
                    <Button variant="ghost" size="sm" icon={BrainCircuit} onClick={() => setTab('prompt')}>
                      Copy an AI prompt
                    </Button>
                  </div>
                  <p className="xs muted" style={{ lineHeight: 1.6 }}>
                    The sample is clearly marked and must be reviewed before import. It uses ISSA Casablanca's GI-3A modules.
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === 'paste' ? (
            <div className="stack gap-12">
              <Field
                label="Paste the assistant's JSON or a plain-text timetable"
                htmlFor="tt-paste"
                hint="JSON schema: { sessions: [{ day, start, end, module, class, room }] }. Text: one slot per line."
              >
                <Textarea
                  id="tt-paste"
                  rows={9}
                  value={pasteValue}
                  onChange={(event) => setPasteValue(event.target.value)}
                  placeholder={'Monday 08:30-10:00 Développement Web Avancé — GI-3A — Labo 1\n\nor\n\n{ "sessions": [ … ] }'}
                  className="mono"
                  style={{ fontSize: 12 }}
                />
              </Field>
              {error ? <Notice tone="danger">{error}</Notice> : null}
              <div className="row gap-8">
                <Button variant="primary" size="sm" icon={ClipboardPaste} onClick={() => parsePaste('json')} disabled={!pasteValue.trim()}>
                  Parse JSON
                </Button>
                <Button variant="secondary" size="sm" onClick={() => parsePaste('text')} disabled={!pasteValue.trim()}>
                  Parse text
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setPasteValue(JSON.stringify({ sessions: sampleExtraction() }, null, 2))}>
                  Insert example JSON
                </Button>
              </div>
            </div>
          ) : null}

          {tab === 'prompt' ? (
            <div className="stack gap-12">
              <Notice tone="info">
                Copy this prompt into ChatGPT, Claude or Gemini with a photo of the timetable, then paste the JSON back here.
              </Notice>
              <div className="panel-soft" style={{ maxHeight: 280, overflow: 'auto' }}>
                <pre className="mono" style={{ margin: 0, fontSize: 10.5, lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{prompt}</pre>
              </div>
              <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                <CopyButton value={prompt} label="Copy prompt" />
                <Button variant="secondary" size="sm" onClick={downloadTimetableTemplate}>Download CSV template</Button>
                <Button variant="ghost" size="sm" icon={ClipboardPaste} onClick={() => setTab('paste')}>I have the JSON</Button>
              </div>
            </div>
          ) : null}

          {error && tab !== 'paste' ? <Notice tone="danger">{error}</Notice> : null}
        </div>
      ) : null}

      {step === 1 ? (
        <div className="stack gap-14">
          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="small strong">{pluralize(rows.length, 'slot')} detected</div>
              <div className="xs muted">Review each row. Amber rows need attention before import.</div>
            </div>
            <div className="row gap-8">
              <Badge tone={issueCount ? 'warning' : 'success'} icon={issueCount ? AlertCircle : CheckCircle2}>
                {issueCount ? `${issueCount} with issues` : 'All slots valid'}
              </Badge>
              <Badge tone="outline">{klass?.code}</Badge>
            </div>
          </div>

          {demoExtraction ? (
            <Notice tone="warning">
              <Sparkles size={15} />
              <div>
                <strong>Sample extraction.</strong> These rows are illustrative, not read from your file. Edit them to match
                the real timetable before importing.
              </div>
            </Notice>
          ) : null}

          <div className="table-wrap" style={{ maxHeight: 380, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 12 }}>
            <table className="preview-table">
              <thead>
                <tr>
                  <th style={{ width: 34 }}>#</th>
                  <th style={{ width: 108 }}>Day</th>
                  <th style={{ width: 86 }}>Start</th>
                  <th style={{ width: 86 }}>End</th>
                  <th>Module</th>
                  <th style={{ width: 130 }}>Room</th>
                  <th style={{ width: 40 }} aria-label="Remove" />
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={row._key ?? index} className={row._issues?.length ? 'has-error' : ''}>
                    <td className="xs muted tabular">{index + 1}</td>
                    <td>
                      <Select value={row.day} onChange={(event) => updateRow(index, 'day', event.target.value)} aria-label={`Day row ${index + 1}`}>
                        {DAYS.map((day) => <option key={day.value} value={day.label}>{day.label}</option>)}
                      </Select>
                    </td>
                    <td><input className="input input-sm tabular" type="time" value={row.start} onChange={(event) => updateRow(index, 'start', event.target.value)} aria-label={`Start row ${index + 1}`} /></td>
                    <td><input className="input input-sm tabular" type="time" value={row.end} onChange={(event) => updateRow(index, 'end', event.target.value)} aria-label={`End row ${index + 1}`} /></td>
                    <td>
                      <Select value={row.module_id ?? ''} onChange={(event) => updateRow(index, 'module', event.target.value)} aria-label={`Module row ${index + 1}`}>
                        <option value="">{row.module || 'Select a module…'}</option>
                        {(modules.data ?? []).map((module) => <option key={module.id} value={module.id}>{module.code} · {module.name}</option>)}
                      </Select>
                      {row._issues?.length ? <div className="cell-err">{row._issues[0]}</div> : null}
                    </td>
                    <td>
                      <input className="input input-sm" list="tt-rooms" value={row.room} onChange={(event) => updateRow(index, 'room', event.target.value)} aria-label={`Room row ${index + 1}`} />
                    </td>
                    <td><IconButton label={`Remove row ${index + 1}`} icon={RotateCcw} onClick={() => removeRow(index)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <datalist id="tt-rooms">
              {ROOMS.map((room) => <option key={room} value={room} />)}
            </datalist>
          </div>

          <div className="row between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="row gap-8">
              <Badge tone="outline">{validRows.length} ready</Badge>
              {issueCount ? <Badge tone="warning">{issueCount} skipped</Badge> : null}
            </div>
            <div className="row gap-8">
              <span className="small muted">Repeat for</span>
              <Select value={weeks} onChange={(event) => setWeeks(event.target.value)} className="select-sm" style={{ width: 120 }} aria-label="Repeat weeks">
                {[2, 4, 6, 8, 10, 12, 14, 16].map((value) => <option key={value} value={value}>{value} weeks</option>)}
              </Select>
            </div>
          </div>
        </div>
      ) : null}

      {step === 2 && result ? (
        <div className="stack gap-16">
          <div className="empty" style={{ padding: '26px 20px' }}>
            <div className="empty-icon" style={{ background: 'var(--emerald-50)', color: 'var(--emerald-600)', borderColor: 'var(--emerald-100)' }}>
              <CheckCircle2 size={23} />
            </div>
            <h3>Timetable imported</h3>
            <p>
              {result.created} sessions were created for {klass?.code} across {result.weeks ?? weeks} weeks.
              {result.errors?.length ? ` ${result.errors.length} slot${result.errors.length === 1 ? '' : 's'} were skipped.` : ''}
            </p>
          </div>
          <div className="counter-grid">
            <div className="counter present"><div className="c-label">Created</div><div className="c-value">{result.created}</div></div>
            <div className="counter absent"><div className="c-label">Skipped slots</div><div className="c-value">{result.errors?.length ?? 0}</div></div>
            <div className="counter late"><div className="c-label">Weeks</div><div className="c-value">{result.weeks ?? weeks}</div></div>
            <div className="counter excused"><div className="c-label">Rows</div><div className="c-value">{rows.length}</div></div>
          </div>
          {result.errors?.length ? (
            <div className="stack gap-6">
              {result.errors.slice(0, 10).map((item) => (
                <div key={`${item.row}-${item.message}`} className="row gap-8 small" style={{ padding: '7px 10px', border: '1px solid var(--amber-100)', background: 'var(--amber-50)', borderRadius: 7 }}>
                  <AlertCircle size={13} color="var(--amber-600)" />
                  <span className="muted">Row {item.row}</span>
                  <span>{item.message}</span>
                </div>
              ))}
            </div>
          ) : null}
          <Notice tone="info">Conflicts with existing sessions are skipped automatically. Review the week grid before publishing.</Notice>
        </div>
      ) : null}
    </Modal>
  )
}
