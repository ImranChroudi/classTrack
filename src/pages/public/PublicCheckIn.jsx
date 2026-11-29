import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  GraduationCap,
  MapPin,
  QrCode,
  ShieldCheck,
  User,
} from 'lucide-react'
import { getPublicApi, extractToken } from '../../lib/publicApi'
import { fmtDate, fmtTime, fromNow } from '../../lib/utils'
import { Badge, Button, Field, Input, Notice, StatusBadge } from '../../components/ui'
import { QrScanner } from '../../components/attendance/QrScanner'

function CheckInShell({ children }) {
  return (
    <div className="checkin-shell">
      <div className="checkin-card">
        <div className="checkin-brand">
          <span className="cb-logo"><GraduationCap size={22} /></span>
          <div>
            <div className="cb-name">ClassTrack</div>
            <div className="cb-sub">Student attendance check-in</div>
          </div>
        </div>
        {children}
        <div className="row gap-6 small muted-2 mt-20" style={{ justifyContent: 'center' }}>
          <ShieldCheck size={13} /> Secure session check-in · Africa/Casablanca
        </div>
      </div>
    </div>
  )
}

export default function PublicCheckIn() {
  const [params, setParams] = useSearchParams()
  const [token, setToken] = useState(() => extractToken(params.get('token') ?? ''))
  const [code, setCode] = useState(() => extractToken(params.get('token') ?? ''))
  const [sessionData, setSessionData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [apiMode, setApiMode] = useState(null)
  const [studentNumber, setStudentNumber] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState(null)
  const [scanning, setScanning] = useState(false)
  const apiRef = useRef(null)
  const loadedRef = useRef('')

  const loadSession = useCallback(
    async (value) => {
      const clean = extractToken(value)
      if (!clean) {
        setError('Enter the code displayed by your teacher.')
        return
      }
      setLoading(true)
      setError(null)
      setResult(null)
      try {
        const api = apiRef.current ?? (await getPublicApi())
        apiRef.current = api
        setApiMode(api.mode)
        const data = await api.getPublicSession(clean)
        setSessionData(data)
        setToken(clean)
        setCode(clean)
        setParams({ token: clean }, { replace: true })
      } catch (loadError) {
        setSessionData(null)
        setError(loadError.message)
      } finally {
        setLoading(false)
      }
    },
    [setParams],
  )

  useEffect(() => {
    const initialToken = extractToken(params.get('token') ?? '')
    if (initialToken && loadedRef.current !== initialToken) {
      loadedRef.current = initialToken
      loadSession(initialToken)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const submit = async (event) => {
    event.preventDefault()
    if (!studentNumber.trim()) {
      setError('Enter your student number to check in.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const api = apiRef.current ?? (await getPublicApi())
      const data = await api.checkIn(token, studentNumber.trim())
      setResult(data)
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setResult(null)
    setSessionData(null)
    setToken('')
    setCode('')
    setStudentNumber('')
    setScanning(false)
    setParams({}, { replace: true })
  }

  if (result) {
    return (
      <CheckInShell>
        <div className="card card-pad-lg">
          <div className="checkin-success">
            <span className="cs-icon"><CheckCircle2 size={30} /></span>
            <h2>{result.already ? 'Already checked in' : 'Attendance recorded'}</h2>
            <p>
              {result.already
                ? 'Your attendance for this session was already saved.'
                : 'Your teacher’s live register has been updated.'}
            </p>
            <div className="checkin-detail">
              <div className="row between">
                <span className="small muted">Student</span>
                <span className="small strong">{result.student.full_name}</span>
              </div>
              <div className="row between mt-8">
                <span className="small muted">Student number</span>
                <span className="small mono">{result.student.student_number}</span>
              </div>
              <div className="row between mt-8">
                <span className="small muted">Status</span>
                <StatusBadge status={result.status} />
              </div>
              <div className="row between mt-8">
                <span className="small muted">Module</span>
                <span className="small strong">{result.session.module_name}</span>
              </div>
              <div className="row between mt-8">
                <span className="small muted">Checked in</span>
                <span className="small">{fromNow(new Date())}</span>
              </div>
            </div>
            <div className="row gap-8 mt-20" style={{ justifyContent: 'center' }}>
              <Button variant="secondary" onClick={reset}>Check in again</Button>
              <Link to="/" className="btn btn-primary">Back to ClassTrack</Link>
            </div>
          </div>
        </div>
      </CheckInShell>
    )
  }

  return (
    <CheckInShell>
      <div className="card">
        {sessionData ? (
          <>
            <div className="card-head">
              <div>
                <div className="eyebrow">Live session</div>
                <h2 style={{ marginTop: 3 }}>{sessionData.session.module_name}</h2>
                <p>{sessionData.session.class_name} · {sessionData.session.teacher_name}</p>
              </div>
              <Badge tone="success" dot>Open</Badge>
            </div>
            <div className="card-body">
              <div className="stack gap-10">
                <div className="row gap-8 small"><CalendarDays size={14} className="muted" /> {fmtDate(sessionData.session.starts_at, 'EEEE d MMMM yyyy')}</div>
                <div className="row gap-8 small"><Clock size={14} className="muted" /> {fmtTime(sessionData.session.starts_at)} – {fmtTime(sessionData.session.ends_at)}</div>
                <div className="row gap-8 small"><MapPin size={14} className="muted" /> {sessionData.session.room ?? 'Room to be confirmed'}</div>
                <div className="row gap-8 small"><Building2 size={14} className="muted" /> {sessionData.institution.name}</div>
              </div>

              <div className="notice notice-warning mt-16">
                <Clock size={15} />
                <span>This code expires {fromNow(sessionData.expires_at)}. Ask your teacher for a new one if it closes.</span>
              </div>

              <form onSubmit={submit} className="mt-20">
                <Field
                  label="Your student number"
                  htmlFor="student-number"
                  hint="As printed on your student card, e.g. 2024-GI-0104."
                  required
                >
                  <div className="input-icon">
                    <User size={15} />
                    <Input
                      id="student-number"
                      className="input"
                      value={studentNumber}
                      onChange={(event) => setStudentNumber(event.target.value)}
                      placeholder="2024-GI-0104"
                      autoComplete="off"
                      autoFocus
                      required
                    />
                  </div>
                </Field>
                {error ? <Notice tone="danger" className="mt-12">{error}</Notice> : null}
                <Button type="submit" variant="primary" size="lg" block className="mt-16" loading={submitting}>
                  Confirm my attendance
                </Button>
              </form>

              <button type="button" className="link-btn small mt-16" onClick={reset} style={{ margin: '14px auto 0' }}>
                Use a different code
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="card-head">
              <div>
                <h2>Check in to a session</h2>
                <p>Scan the QR displayed in class or enter the 8-character code.</p>
              </div>
              <span className="stat-icon"><QrCode size={17} /></span>
            </div>
            <div className="card-body">
              {apiMode === 'demo' ? (
                <Notice tone="warning" className="mb-16">
                  <strong>Demo mode.</strong> Generate a code from the teacher attendance screen in this same
                  browser to test the flow.
                </Notice>
              ) : null}

              <form
                onSubmit={(event) => {
                  event.preventDefault()
                  loadSession(code)
                }}
              >
                <Field label="Session code" htmlFor="session-code" required>
                  <Input
                    id="session-code"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    placeholder="e.g. DWA8F2K4"
                    className="mono"
                    style={{ letterSpacing: '0.14em', fontWeight: 600, textTransform: 'uppercase' }}
                    autoComplete="off"
                    autoFocus
                  />
                </Field>
                {error ? <Notice tone="danger" className="mt-12">{error}</Notice> : null}
                <Button type="submit" variant="primary" size="lg" block className="mt-16" loading={loading} icon={QrCode}>
                  Find session
                </Button>
              </form>

              <div className="auth-divider">or scan the code</div>

              {scanning ? (
                <QrScanner
                  onResult={(value) => {
                    setScanning(false)
                    setCode(value)
                    loadSession(value)
                  }}
                />
              ) : (
                <Button variant="secondary" block icon={QrCode} onClick={() => setScanning(true)}>
                  Open camera scanner
                </Button>
              )}
            </div>
          </>
        )}
      </div>

      <div className="row between mt-16 small">
        <Link to="/" className="row gap-6 muted" style={{ textDecoration: 'none' }}>
          <ArrowLeft size={13} /> Back
        </Link>
        <span className="muted-2">No account needed</span>
      </div>
    </CheckInShell>
  )
}
