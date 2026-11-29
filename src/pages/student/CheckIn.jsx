import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  QrCode,
  ScanLine,
  ShieldCheck,
  UserRound,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { extractToken } from '../../lib/publicApi'
import { fmtDate, fmtTime, fromNow } from '../../lib/utils'
import { QrScanner } from '../../components/attendance/QrScanner'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  Field,
  Input,
  Notice,
  PageHeader,
  StatusBadge,
  useToast,
} from '../../components/ui'

export default function StudentCheckIn() {
  const auth = useAuthContext()
  const toast = useToast()
  const dashboard = useAsync(
    () => auth.backend.studentDashboard(),
    [auth.backend, auth.profile?.id],
  )
  const student = dashboard.data?.student

  const [code, setCode] = useState('')
  const [studentNumber, setStudentNumber] = useState('')
  const [scanning, setScanning] = useState(false)
  const [sessionData, setSessionData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const loadedRef = useRef('')

  useEffect(() => {
    if (student?.student_number && !studentNumber) setStudentNumber(student.student_number)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.student_number])

  const findSession = async (value) => {
    const clean = extractToken(value)
    if (!clean) {
      setError('Enter the 8-character code shown by your teacher.')
      return
    }
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const data = await auth.backend.getPublicSession(clean)
      setSessionData(data)
      setCode(clean)
      loadedRef.current = clean
    } catch (loadError) {
      setSessionData(null)
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!sessionData) {
      await findSession(code)
      return
    }
    if (!studentNumber.trim()) {
      setError('Enter your student number to confirm attendance.')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      const data = await auth.backend.publicCheckIn(code, studentNumber.trim())
      setResult(data)
      setSessionData(null)
      toast.success(data.already ? 'Already checked in' : 'Attendance confirmed')
      dashboard.reload()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setResult(null)
    setSessionData(null)
    setCode('')
    setError(null)
    setScanning(false)
    loadedRef.current = ''
  }

  return (
    <>
      <PageHeader
        eyebrow="Student workspace"
        title="QR check-in"
        subtitle="Scan the code displayed in class or enter it manually to confirm your presence."
        actions={
          <Badge tone={auth.mode === 'demo' ? 'warning' : 'success'} dot>
            {auth.mode === 'demo' ? 'Local demo' : 'Live check-in'}
          </Badge>
        }
      />

      {result ? (
        <Card>
          <CardBody>
            <div className="empty" style={{ padding: '34px 20px' }}>
              <div className="empty-icon" style={{ background: 'var(--emerald-50)', color: 'var(--emerald-600)', borderColor: 'var(--emerald-100)' }}>
                <CheckCircle2 size={26} />
              </div>
              <h3>{result.already ? 'You are already checked in' : 'Attendance confirmed'}</h3>
              <p>
                {result.already
                  ? 'Your teacher already has your attendance for this session.'
                  : 'Your teacher’s live register has been updated with your presence.'}
              </p>
              <div className="panel-soft mt-16" style={{ textAlign: 'left', minWidth: 280 }}>
                <div className="row between">
                  <span className="small muted">Student</span>
                  <span className="small strong">{result.student.full_name}</span>
                </div>
                <div className="row between mt-8">
                  <span className="small muted">Student number</span>
                  <span className="small mono">{result.student.student_number}</span>
                </div>
                <div className="row between mt-8">
                  <span className="small muted">Module</span>
                  <span className="small strong">{result.session.module_name}</span>
                </div>
                <div className="row between mt-8">
                  <span className="small muted">Status</span>
                  <StatusBadge status={result.status} />
                </div>
                <div className="row between mt-8">
                  <span className="small muted">Class</span>
                  <span className="small">{result.session.class_code} · {result.session.room ?? 'Room TBC'}</span>
                </div>
              </div>
              <div className="row gap-8 mt-20">
                <Button variant="secondary" onClick={reset}>Check in to another session</Button>
              </div>
            </div>
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-sidebar">
          <Card>
            <CardHead
              title={sessionData ? 'Confirm your attendance' : 'Find your session'}
              description={sessionData ? 'Check the session details, then confirm below.' : 'Scan the QR code or type the session code.'}
            />
            <CardBody>
              {auth.mode === 'demo' ? (
                <Notice tone="warning" className="mb-16">
                  <strong>Demo mode.</strong> Generate a live code from the teacher attendance screen in this same browser,
                  then paste it here to test the student flow.
                </Notice>
              ) : null}

              {sessionData ? (
                <div className="stack gap-12">
                  <div className="panel-soft">
                    <div className="row between">
                      <div>
                        <div className="small strong">{sessionData.session.module_name}</div>
                        <div className="xs muted">{sessionData.session.class_name} · {sessionData.session.teacher_name}</div>
                      </div>
                      <Badge tone="success" dot>Open</Badge>
                    </div>
                    <div className="stack gap-8 mt-12">
                      <div className="row gap-8 small"><CalendarDays size={14} className="muted" /> {fmtDate(sessionData.session.starts_at, 'EEEE d MMMM yyyy')}</div>
                      <div className="row gap-8 small"><Clock size={14} className="muted" /> {fmtTime(sessionData.session.starts_at)} – {fmtTime(sessionData.session.ends_at)}</div>
                      <div className="row gap-8 small"><MapPin size={14} className="muted" /> {sessionData.session.room ?? 'Room to be confirmed'}</div>
                    </div>
                    <div className="xs warning mt-10">Code expires {fromNow(sessionData.expires_at)}.</div>
                  </div>

                  <form onSubmit={submit}>
                    <Field
                      label="Your student number"
                      htmlFor="checkin-number"
                      required
                      hint={student ? `Linked to your account · ${student.full_name}` : 'As printed on your student card.'}
                    >
                      <div className="input-icon">
                        <UserRound size={15} />
                        <Input
                          id="checkin-number"
                          value={studentNumber}
                          onChange={(event) => setStudentNumber(event.target.value)}
                          placeholder="2024-GI-0104"
                          autoComplete="off"
                          required
                        />
                      </div>
                    </Field>
                    {error ? <Notice tone="danger" className="mt-12">{error}</Notice> : null}
                    <div className="row gap-8 mt-16" style={{ flexWrap: 'wrap' }}>
                      <Button type="submit" variant="primary" size="lg" icon={CheckCircle2} loading={submitting} className="grow">
                        Confirm my attendance
                      </Button>
                      <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>
                    </div>
                  </form>
                </div>
              ) : (
                <form onSubmit={submit}>
                  <Field label="Session code" htmlFor="checkin-code" required hint="The 8-character code shown by your teacher.">
                    <div className="input-icon">
                      <QrCode size={15} />
                      <Input
                        id="checkin-code"
                        value={code}
                        onChange={(event) => setCode(event.target.value.toUpperCase())}
                        placeholder="e.g. DWA8F2K4"
                        className="mono"
                        style={{ letterSpacing: '0.14em', fontWeight: 600, textTransform: 'uppercase' }}
                        autoComplete="off"
                      />
                    </div>
                  </Field>
                  {error ? <Notice tone="danger" className="mt-12">{error}</Notice> : null}
                  <Button type="submit" variant="primary" size="lg" block className="mt-16" icon={ArrowRight} loading={loading}>
                    Find session
                  </Button>
                </form>
              )}

              {!sessionData ? (
                <>
                  <div className="auth-divider">or scan the code</div>
                  {scanning ? (
                    <QrScanner
                      onResult={(value) => {
                        setScanning(false)
                        setCode(value)
                        findSession(value)
                      }}
                    />
                  ) : (
                    <Button variant="secondary" block icon={ScanLine} onClick={() => setScanning(true)}>
                      Open camera scanner
                    </Button>
                  )}
                </>
              ) : null}
            </CardBody>
          </Card>

          <div className="stack gap-16">
            <Card>
              <CardHead title="Your check-in identity" description="The record your teacher will see." />
              <CardBody>
                <div className="row gap-10">
                  <span className="stat-icon green" style={{ width: 38, height: 38 }}><ShieldCheck size={17} /></span>
                  <div className="grow">
                    <div className="small strong">{student?.full_name ?? auth.profile?.full_name}</div>
                    <div className="xs muted mono">{student?.student_number ?? 'Student number not linked'}</div>
                  </div>
                </div>
                <div className="stack gap-8 mt-14">
                  <div className="row between small">
                    <span className="muted">Class</span>
                    <span>{student?.class_code ?? '—'}</span>
                  </div>
                  <div className="row between small">
                    <span className="muted">Programme</span>
                    <span>{student?.program ?? '—'}</span>
                  </div>
                  <div className="row between small">
                    <span className="muted">Attendance rate</span>
                    <span className="strong">{dashboard.data?.stats?.rate ?? 0}%</span>
                  </div>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHead title="How it works" />
              <CardBody>
                <div className="stack gap-10">
                  <div className="row gap-8 small"><span className="stat-icon" style={{ width: 28, height: 28 }}><QrCode size={13} /></span> Your teacher projects a live code at the start of class.</div>
                  <div className="row gap-8 small"><span className="stat-icon" style={{ width: 28, height: 28 }}><ScanLine size={13} /></span> Scan it with your phone or type the 8 characters.</div>
                  <div className="row gap-8 small"><span className="stat-icon" style={{ width: 28, height: 28 }}><CheckCircle2 size={13} /></span> Confirm with your student number — your register updates instantly.</div>
                </div>
                <Notice tone="info" className="mt-14">
                  <Info size={15} />
                  <span>Codes expire quickly and can only be used for the session they were created for. Arriving after the grace period marks you late.</span>
                </Notice>
              </CardBody>
            </Card>
          </div>
        </div>
      )}
    </>
  )
}
