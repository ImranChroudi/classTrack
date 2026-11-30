import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import QRCode from 'qrcode'
import {
  CalendarClock,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  ExternalLink,
  Keyboard,
  MapPin,
  MessageSquare,
  QrCode,
  RefreshCw,
  Save,
  ScanFace,
  Search,
  ShieldCheck,
  Timer,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useNow } from '../../lib/hooks'
import { ATTENDANCE_STATUSES, STATUS_META } from '../../lib/constants'
import {
  cn,
  fmtClock,
  fmtDate,
  fmtDateTime,
  fmtTime,
  isNow,
  pct,
} from '../../lib/utils'
import { exportAttendanceExcel, exportAttendancePdf } from '../../lib/exports'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardFoot,
  CardHead,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  LinkButton,
  Modal,
  Notice,
  PageHeader,
  Progress,
  SearchInput,
  Select,
  SessionStatusBadge,
  Skeleton,
  StatusBadge,
  TableSkeleton,
  Textarea,
  useToast,
} from '../../components/ui'

const STATUS_ACTIONS = [
  { value: 'present', label: 'P', title: 'Present', icon: Check },
  { value: 'absent', label: 'A', title: 'Absent', icon: X },
  { value: 'late', label: 'L', title: 'Late', icon: Clock },
  { value: 'excused', label: 'E', title: 'Excused', icon: ShieldCheck },
]

const METHOD_OPTIONS = [
  { value: 'manual', label: 'Manual', icon: Keyboard, description: 'Mark each student yourself.' },
  { value: 'qr', label: 'QR check-in', icon: QrCode, description: 'Students scan a live code.' },
  { value: 'face', label: 'Face assist', icon: ScanFace, description: 'Camera-assisted verification.' },
]

function NoteModal({ open, onClose, student, onSave }) {
  const [note, setNote] = useState('')
  const [minutes, setMinutes] = useState(10)

  useEffect(() => {
    if (open && student) {
      setNote(student.note ?? '')
      setMinutes(student.minutes_late ?? 10)
    }
  }, [open, student])

  if (!student) return null

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Attendance note"
      description={`${student.full_name} · ${student.student_number}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave({ note, minutes_late: minutes })}>Save note</Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Minutes late" htmlFor="note-minutes" hint="Only used when the student is marked late.">
          <Input id="note-minutes" type="number" min="0" max="180" value={minutes} onChange={(event) => setMinutes(Number(event.target.value))} />
        </Field>
        <Field label="Current status" htmlFor="note-status">
          <div id="note-status" style={{ paddingTop: 9 }}>
            {student.status ? <StatusBadge status={student.status} /> : <Badge tone="outline">Not marked</Badge>}
          </div>
        </Field>
        <Field label="Note" htmlFor="note-text" className="span-2" hint="Visible to the teacher and in exported registers.">
          <Textarea id="note-text" rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Arrived 15 minutes late with a medical certificate." />
        </Field>
      </div>
    </Modal>
  )
}

function FaceAssistModal({ open, onClose, roster, onConfirm }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const [streaming, setStreaming] = useState(false)
  const [snapshot, setSnapshot] = useState(null)
  const [studentId, setStudentId] = useState('')
  const [error, setError] = useState(null)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setStreaming(false)
  }, [])

  useEffect(() => {
    if (!open) {
      stop()
      setSnapshot(null)
      setStudentId('')
      setError(null)
    }
    return stop
  }, [open, stop])

  const start = async () => {
    setError(null)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false })
      streamRef.current = stream
      setStreaming(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().catch(() => {})
        }
      })
    } catch {
      setError('Camera access was blocked or no camera is available. Use manual marking instead.')
    }
  }

  const capture = () => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas) return
    canvas.width = video.videoWidth || 640
    canvas.height = video.videoHeight || 480
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height)
    setSnapshot(canvas.toDataURL('image/jpeg', 0.8))
    stop()
  }

  const unmarked = roster.filter((student) => student.status !== 'present')

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Camera-assisted check-in"
      description="Visually verify the student, capture a frame, then confirm their identity."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button
            variant="primary"
            icon={UserCheck}
            disabled={!studentId || !snapshot}
            onClick={() => {
              onConfirm(studentId)
              onClose()
            }}
          >
            Confirm presence
          </Button>
        </>
      }
    >
      <Notice tone="warning" className="mb-14">
        This deployment does not perform biometric matching. The camera helps you verify the student in front of you; you
        still choose their record. Marking uses the <strong>face-assist</strong> method so it is auditable.
      </Notice>

      <div style={{ borderRadius: 12, overflow: 'hidden', background: '#0f172a', aspectRatio: '4 / 3', position: 'relative' }}>
        {snapshot ? (
          <img src={snapshot} alt="Captured student frame" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <video ref={videoRef} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', display: streaming ? 'block' : 'none' }} />
        )}
        {!streaming && !snapshot ? (
          <div className="stack" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', color: '#cbd5e1', gap: 10 }}>
            <ScanFace size={30} />
            <span className="small">Camera is off</span>
          </div>
        ) : null}
        <canvas ref={canvasRef} className="sr-only" />
      </div>

      {error ? <Notice tone="danger" className="mt-12">{error}</Notice> : null}

      <div className="row gap-8 mt-12">
        {!streaming && !snapshot ? <Button variant="secondary" icon={Camera} onClick={start}>Start camera</Button> : null}
        {streaming ? <Button variant="primary" icon={Camera} onClick={capture}>Capture frame</Button> : null}
        {streaming ? <Button variant="ghost" icon={CameraOff} onClick={stop}>Stop camera</Button> : null}
        {snapshot ? <Button variant="ghost" icon={RefreshCw} onClick={() => { setSnapshot(null); start() }}>Retake</Button> : null}
      </div>

      <Field label="Student in front of the camera" htmlFor="face-student" className="mt-16" required>
        <Select id="face-student" value={studentId} onChange={(event) => setStudentId(event.target.value)}>
          <option value="">Select a student…</option>
          {unmarked.map((student) => (
            <option key={student.student_id} value={student.student_id}>
              {student.full_name} · {student.student_number}
            </option>
          ))}
        </Select>
      </Field>
      <p className="xs muted mt-8">
        The frame is not stored or uploaded. It exists only in this browser tab for verification.
      </p>
    </Modal>
  )
}

export default function AttendanceSession() {
  const { sessionId } = useParams()
  const auth = useAuthContext()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const now = useNow(1000)

  const [roster, setRoster] = useState([])
  const [dirty, setDirty] = useState(false)
  const dirtyRef = useRef(false)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [method, setMethod] = useState(params.get('method') === 'qr' ? 'qr' : 'manual')
  const [saving, setSaving] = useState(false)
  const [noteTarget, setNoteTarget] = useState(null)
  const [faceOpen, setFaceOpen] = useState(false)
  const [qr, setQr] = useState(null)
  const [qrImage, setQrImage] = useState('')
  const [qrBusy, setQrBusy] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)

  const { data, loading, error, reload, setData } = useAsync(
    () => auth.backend.getSession(sessionId),
    [auth.backend, sessionId, auth.profile?.id],
  )

  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    if (!data?.roster) return
    if (dirtyRef.current) return
    setRoster(data.roster.map((student) => ({ ...student })))
  }, [data])

  const session = data?.session
  const locked = session?.status === 'cancelled'
  const liveNow = session ? isNow(session.starts_at, session.ends_at) : false

  const counts = useMemo(() => {
    const result = { present: 0, absent: 0, late: 0, excused: 0, unmarked: 0, total: roster.length }
    roster.forEach((student) => {
      if (!student.status) result.unmarked += 1
      else result[student.status] += 1
    })
    result.rate = roster.length ? pct(result.present + result.late + result.excused, roster.length) : 0
    return result
  }, [roster])

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return roster.filter((student) => {
      if (statusFilter === 'unmarked' && student.status) return false
      if (statusFilter !== 'all' && statusFilter !== 'unmarked' && student.status !== statusFilter) return false
      if (!term) return true
      return (
        student.full_name.toLowerCase().includes(term) ||
        student.student_number.toLowerCase().includes(term) ||
        student.email.toLowerCase().includes(term)
      )
    })
  }, [roster, query, statusFilter])

  const updateStudent = (studentIdValue, patch) => {
    setRoster((current) =>
      current.map((student) => (student.student_id === studentIdValue ? { ...student, ...patch } : student)),
    )
    setDirty(true)
  }

  const setStatus = (studentIdValue, status) => {
    const student = roster.find((item) => item.student_id === studentIdValue)
    const patch = { status, method: method === 'qr' ? 'manual' : method }
    if (status === 'late' && !student?.minutes_late) patch.minutes_late = 10
    if (status !== 'late') patch.minutes_late = 0
    updateStudent(studentIdValue, patch)
  }

  const bulkMark = (status) => {
    setRoster((current) =>
      current.map((student) =>
        status === 'present' && student.status === 'present'
          ? student
          : { ...student, status, method: 'manual', minutes_late: status === 'late' ? 10 : 0 },
      ),
    )
    setDirty(true)
  }

  const markUnmarked = (status) => {
    setRoster((current) => current.map((student) => (student.status ? student : { ...student, status, method: 'manual' })))
    setDirty(true)
  }

  const clearAll = () => {
    setRoster((current) => current.map((student) => ({ ...student, status: null, note: '', minutes_late: 0, method: null })))
    setDirty(true)
    setResetOpen(false)
  }

  const save = async () => {
    const records = roster.map((student) => ({
      student_id: student.student_id,
      status: student.status || null,
      minutes_late: student.status === 'late' ? Number(student.minutes_late) || 0 : 0,
      note: student.note ?? '',
      method: student.method ?? 'manual',
    }))
    const marked = records.filter((record) => record.status)
    if (!marked.length && !data?.session?.has_attendance) {
      toast.warning('Nothing to save', 'Mark at least one student first.')
      return
    }
    setSaving(true)
    try {
      const result = await auth.backend.saveAttendance(sessionId, records)
      toast.success(
        'Attendance saved',
        marked.length ? `${marked.length} marked · ${records.length - marked.length} unmarked` : 'All marks cleared',
      )
      setDirty(false)
      setData((current) => (current ? { ...current, session: result.session } : current))
      await reload()
    } catch (saveError) {
      toast.error('Could not save attendance', saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const generateQr = useCallback(async (silent = false) => {
    setQrBusy(true)
    try {
      const token = await auth.backend.createAttendanceToken(sessionId, 10)
      const url = `${window.location.origin}/check-in?token=${encodeURIComponent(token.token)}`
      const image = await QRCode.toDataURL(url, {
        width: 420,
        margin: 1,
        color: { dark: '#3730A3', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      })
      setQr({ ...token, url })
      setQrImage(image)
      setMethod('qr')
      setParams({ method: 'qr' }, { replace: true })
      if (!silent) toast.success('Check-in code ready', 'Valid for 10 seconds.')
    } catch (qrError) {
      toast.error('Could not create a code', qrError.message)
    } finally {
      setQrBusy(false)
    }
  }, [sessionId, setParams])

  const stopQr = () => {
    setQr(null)
    setQrImage('')
  }

  useEffect(() => {
    if (method !== 'qr' || !qr) return undefined
    if (new Date(qr.expires_at).getTime() < Date.now()) return undefined
    const interval = setInterval(() => {
      if (!dirtyRef.current) reload()
    }, 9000)
    return () => clearInterval(interval)
  }, [method, qr, reload])

  const qrExpired = qr ? new Date(qr.expires_at).getTime() < now : false
  const qrRemaining = qr ? Math.max(0, (new Date(qr.expires_at).getTime() - now) / 1000) : 0

  useEffect(() => {
    if (method !== 'qr' || !qr || qrBusy) return undefined
    if (!qrExpired) return undefined
    generateQr(true)
    return undefined
  }, [method, qr, qrExpired, qrBusy, generateQr, now])

  const remaining = session
    ? liveNow
      ? Math.max(0, (new Date(session.ends_at).getTime() - now) / 1000)
      : Math.max(0, (new Date(session.starts_at).getTime() - now) / 1000)
    : 0

  const confirmFace = (studentIdValue) => {
    const student = roster.find((item) => item.student_id === studentIdValue)
    updateStudent(studentIdValue, {
      status: 'present',
      method: 'face',
      note: student?.note || 'Camera-assisted verification by teacher.',
      minutes_late: 0,
    })
    toast.success('Presence recorded', `${student?.full_name ?? 'Student'} · face assist`)
  }

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Attendance session" subtitle="Loading the register…" />
        <Skeleton style={{ height: 90, borderRadius: 16, marginBottom: 20 }} />
        <div className="grid grid-sidebar">
          <Card><TableSkeleton rows={8} cols={3} /></Card>
          <Card><Skeleton className="sk-card" /></Card>
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader back={{ to: '/teacher/attendance', label: 'Back to attendance' }} title="Attendance session" />
        <ErrorState title="Could not open this session" message={error.message} onRetry={reload} />
      </>
    )
  }

  if (!session) {
    return (
      <Card>
        <EmptyState
          icon={ClipboardCheck}
          title="Session not found"
          description="It may have been removed, or it belongs to another teacher."
          action={<LinkButton to="/teacher/attendance" variant="primary">Back to attendance</LinkButton>}
        />
      </Card>
    )
  }

  return (
    <>
      <PageHeader
        back={{ to: '/teacher/attendance', label: 'Back to attendance' }}
        eyebrow={`${session.class_code} · ${session.module_code}`}
        title={session.module_name}
        subtitle={`${fmtDate(session.starts_at, 'EEEE d MMMM yyyy')} · ${fmtTime(session.starts_at)} – ${fmtTime(session.ends_at)} · ${session.room ?? 'Room TBC'}`}
        actions={
          <>
            <SessionStatusBadge status={session.status} />
            {liveNow ? <Badge tone="success" dot>Live</Badge> : null}
            <Button
              variant="secondary"
              size="sm"
              icon={MessageSquare}
              onClick={() => navigate('/teacher/timetable')}
            >
              Schedule
            </Button>
          </>
        }
      />

      {locked ? (
        <Notice tone="danger" className="mb-16">
          This session was cancelled. Attendance history is preserved but the register is read-only.
        </Notice>
      ) : null}

      <div className="session-bar mb-20">
        <div className="sb-main">
          <span className="stat-icon" style={{ width: 38, height: 38 }}>
            <Timer size={18} />
          </span>
          <div>
            <div className="sb-title">
              {liveNow ? 'Session in progress' : new Date(session.starts_at) > now ? 'Session starts soon' : 'Session finished'}
            </div>
            <div className="sb-sub">
              {counts.total} students · {counts.rate}% attendance · {counts.unmarked} not marked
            </div>
          </div>
        </div>

        <div className={cn('session-timer', liveNow && remaining < 600 && 'warning')}>
          <div>
            <div className="st-label">{liveNow ? 'Time remaining' : new Date(session.starts_at) > now ? 'Starts in' : 'Ended'}</div>
            <div className="st-value tabular">{liveNow || new Date(session.starts_at) > now ? fmtClock(remaining) : fmtTime(session.ends_at)}</div>
          </div>
        </div>

        <Button variant="primary" icon={Save} onClick={save} loading={saving} disabled={locked || !dirty && !counts.present && !counts.absent && !counts.late && !counts.excused}>
          {dirty ? 'Save attendance' : 'Saved'}
        </Button>
      </div>

      <div className="grid grid-sidebar">
        <Card>
          <div className="table-toolbar">
            <SearchInput value={query} onChange={setQuery} placeholder="Search the roster…" className="grow" />
            <Select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="select-sm" aria-label="Filter by status">
              <option value="all">All students</option>
              <option value="unmarked">Not marked</option>
              {ATTENDANCE_STATUSES.map((status) => <option key={status} value={status}>{STATUS_META[status].label}</option>)}
            </Select>
          </div>

          <div className="row between" style={{ padding: '9px 20px', borderBottom: '1px solid var(--line)', gap: 8, flexWrap: 'wrap' }}>
            <div className="row gap-6">
              <Button variant="success" size="sm" icon={CheckCircle2} onClick={() => bulkMark('present')} disabled={locked}>Mark all present</Button>
              <Button variant="secondary" size="sm" icon={UserX} onClick={() => markUnmarked('absent')} disabled={locked}>Unmarked absent</Button>
            </div>
            <button type="button" className="link-btn xs muted" onClick={() => setResetOpen(true)} disabled={locked}>Clear all marks</button>
          </div>

          {filtered.length ? (
            <div className="att-list">
              {filtered.map((student) => (
                <div key={student.student_id} className="att-row">
                  <Avatar name={student.full_name} size="sm" />
                  <div className="att-person">
                    <div className="att-name">{student.full_name}</div>
                    <div className="att-meta">{student.student_number}{student.email ? ` · ${student.email}` : ''}</div>
                    {student.note ? <div className="att-note mt-4"><MessageSquare size={11} /> {student.note}</div> : null}
                  </div>

                  {student.status === 'late' ? (
                    <label className="row gap-4 xs muted" style={{ flexWrap: 'nowrap' }}>
                      <input
                        type="number"
                        min="0"
                        max="180"
                        value={student.minutes_late ?? 0}
                        onChange={(event) => updateStudent(student.student_id, { minutes_late: Number(event.target.value) })}
                        className="input input-sm tabular"
                        style={{ width: 58, minHeight: 28, padding: '2px 6px' }}
                        aria-label={`Minutes late for ${student.full_name}`}
                        disabled={locked}
                      />
                      min
                    </label>
                  ) : null}

                  <div className="status-toggle" role="group" aria-label={`Status for ${student.full_name}`}>
                    {STATUS_ACTIONS.map((action) => (
                      <button
                        key={action.value}
                        type="button"
                        className={cn(action.value, student.status === action.value && 'active')}
                        onClick={() => setStatus(student.student_id, action.value)}
                        aria-pressed={student.status === action.value}
                        title={action.title}
                        disabled={locked}
                      >
                        <action.icon size={12} /> {action.label}
                      </button>
                    ))}
                  </div>

                  <IconButton
                    label={`Note for ${student.full_name}`}
                    icon={MessageSquare}
                    onClick={() => setNoteTarget(student)}
                    disabled={locked}
                  />
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              small
              icon={Search}
              title="No students match"
              description={query || statusFilter !== 'all' ? 'Try a different search or status filter.' : 'This class has no active students.'}
              action={query || statusFilter !== 'all' ? <Button variant="secondary" size="sm" onClick={() => { setQuery(''); setStatusFilter('all') }}>Clear filters</Button> : null}
            />
          )}

          <CardFoot>
            <span className="small muted">
              {counts.present + counts.late + counts.excused} of {counts.total} attending
              {dirty ? ' · unsaved changes' : ' · all changes saved'}
            </span>
            <div className="row gap-8">
              <Button variant="secondary" size="sm" onClick={() => exportAttendanceExcel({ session, roster, institution: auth.institution })}>
                Export Excel
              </Button>
              <Button variant="primary" size="sm" icon={Save} onClick={save} loading={saving} disabled={locked}>
                Save attendance
              </Button>
            </div>
          </CardFoot>
        </Card>

        <div className="stack gap-16">
          <Card>
            <CardHead title="Check-in method" description="Switch how students are marked." />
            <CardBody>
              <div className="method-tabs">
                {METHOD_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    className={cn('method-card', method === option.value && 'active')}
                    onClick={() => {
                      setMethod(option.value)
                      if (option.value === 'qr' && !qr) generateQr()
                      if (option.value === 'face') setFaceOpen(true)
                    }}
                    disabled={locked}
                  >
                    <span className="mc-icon"><option.icon size={15} /></span>
                    <span className="mc-title">{option.label}</span>
                    <span className="mc-sub">{option.description}</span>
                  </button>
                ))}
              </div>
              <p className="xs muted mt-10" style={{ lineHeight: 1.55 }}>
                QR check-ins and face assists are saved immediately. Manual marks are saved when you press Save.
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHead title="Live counter" description="Updates as you mark" />
            <CardBody>
              <div className="counter-grid">
                <div className="counter present"><div className="c-label">Present</div><div className="c-value">{counts.present}</div></div>
                <div className="counter absent"><div className="c-label">Absent</div><div className="c-value">{counts.absent}</div></div>
                <div className="counter late"><div className="c-label">Late</div><div className="c-value">{counts.late}</div></div>
                <div className="counter excused"><div className="c-label">Excused</div><div className="c-value">{counts.excused}</div></div>
              </div>
              <div className="mt-14">
                <div className="row between xs mb-4">
                  <span className="muted">Attendance rate</span>
                  <strong>{counts.rate}%</strong>
                </div>
                <Progress value={counts.rate} tone={counts.rate >= 75 ? 'green' : 'rose'} large label="Attendance rate" />
              </div>
            </CardBody>
          </Card>

          {method === 'qr' ? (
            <Card>
              <CardHead
                title="Live QR check-in"
                description={qr ? 'Students scan to mark themselves present.' : 'Generate a code for this session.'}
                actions={qr ? <Badge tone={qrExpired ? 'danger' : 'success'} dot>{qrExpired ? 'Expired' : 'Active'}</Badge> : null}
              />
              <CardBody>
                {qr ? (
                  <div className="stack gap-12">
                    <div className="qr-panel">
                      <div className="qr-frame">
                        {qrImage ? <img src={qrImage} alt="Session check-in QR code" /> : null}
                      </div>
                      <div className="grow">
                        <div className="small muted">Session code</div>
                        <div className="qr-code mt-4">{qr.code}</div>
                        <div className="small mt-10">
                          {qrExpired ? 'This code has expired.' : `Expires in ${fmtClock(qrRemaining)}`}
                        </div>
                        <div className="xs muted mt-4">Students open /check-in and scan or type the code.</div>
                      </div>
                    </div>
                    <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        icon={Copy}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(qr.url)
                            toast.success('Check-in link copied')
                          } catch {
                            toast.error('Could not copy the link')
                          }
                        }}
                      >
                        Copy link
                      </Button>
                      <a href={qr.url} target="_blank" rel="noreferrer" className="btn btn-secondary btn-sm">
                        <ExternalLink size={14} /> Preview
                      </a>
                      <Button variant="secondary" size="sm" icon={RefreshCw} onClick={generateQr} loading={qrBusy}>New code</Button>
                      <Button variant="ghost" size="sm" onClick={stopQr}>Stop</Button>
                    </div>
                    {auth.mode === 'demo' ? (
                      <Notice tone="warning">
                        Demo mode stores check-ins in this browser. Open the preview in the same browser to test the student flow.
                      </Notice>
                    ) : null}
                  </div>
                ) : (
                  <div className="stack gap-10">
                    <p className="xs muted" style={{ lineHeight: 1.55 }}>
                      This code expires 10 seconds after it is generated. Generate it just before students scan.
                    </p>
                    <Button variant="primary" icon={QrCode} onClick={generateQr} loading={qrBusy} block>
                      Generate QR code
                    </Button>
                    <p className="xs muted" style={{ lineHeight: 1.55 }}>
                      The QR rotates every time you generate a new code. Expired codes are rejected by the check-in page.
                    </p>
                  </div>
                )}
              </CardBody>
            </Card>
          ) : null}

          {method === 'face' ? (
            <Card>
              <CardHead title="Camera-assisted check-in" description="Optional verification, no biometrics stored." />
              <CardBody>
                <div className="row gap-10">
                  <span className="stat-icon violet" style={{ width: 38, height: 38 }}><ScanFace size={18} /></span>
                  <div className="grow">
                    <div className="small strong">Verify in person</div>
                    <div className="xs muted">Capture a frame, pick the student, confirm presence.</div>
                  </div>
                </div>
                <Button variant="secondary" icon={Camera} block className="mt-14" onClick={() => setFaceOpen(true)} disabled={locked}>
                  Start camera verification
                </Button>
              </CardBody>
            </Card>
          ) : null}

          <Card>
            <CardHead title="Session details" />
            <CardBody>
              <div className="stack gap-10">
                <div className="row gap-8 small"><Users size={14} className="muted" /> {session.total} students enrolled</div>
                <div className="row gap-8 small"><MapPin size={14} className="muted" /> {session.room ?? 'Room TBC'}</div>
                <div className="row gap-8 small"><CalendarClock size={14} className="muted" /> {fmtDateTime(session.starts_at)}</div>
                {session.original_starts_at ? (
                  <div className="xs warning">Originally {fmtDate(session.original_starts_at, 'EEE d MMM · HH:mm')}</div>
                ) : null}
                {session.cancelled_reason ? <div className="xs danger">{session.cancelled_reason}</div> : null}
                <div className="row gap-8 mt-4" style={{ flexWrap: 'wrap' }}>
                  <Button variant="secondary" size="sm" onClick={() => exportAttendancePdf({ session, roster, institution: auth.institution })}>Export PDF</Button>
                  <Button variant="ghost" size="sm" onClick={() => exportAttendanceExcel({ session, roster, institution: auth.institution })}>Excel</Button>
                </div>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <NoteModal
        open={Boolean(noteTarget)}
        onClose={() => setNoteTarget(null)}
        student={noteTarget}
        onSave={({ note, minutes_late }) => {
          updateStudent(noteTarget.student_id, { note, minutes_late })
          setNoteTarget(null)
        }}
      />

      <FaceAssistModal
        open={faceOpen}
        onClose={() => setFaceOpen(false)}
        roster={roster}
        onConfirm={confirmFace}
      />

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={clearAll}
        title="Clear all marks?"
        description="Every student will return to Not marked. This only clears the current screen; saved attendance stays in the database until you save again."
        confirmLabel="Clear marks"
        icon={RefreshCw}
        variant="danger"
      />
    </>
  )
}
