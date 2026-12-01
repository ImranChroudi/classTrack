import { useEffect, useState } from 'react'
import { CalendarClock, CalendarX2, Clock, MapPin, Repeat } from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import { ROOMS } from '../lib/constants.js'
import { fmtDate, fmtTime } from '../lib/utils'
import { AutofillButton, Button, Field, Input, Modal, Notice, Select, Textarea, useToast } from './ui'

const toLocalDate = (value) => (value ? fmtDate(value, 'yyyy-MM-dd') : fmtDate(new Date(), 'yyyy-MM-dd'))
const toLocalTime = (value) => (value ? fmtTime(value) : '08:30')

function toIso(date, time) {
  if (!date || !time) return null
  const parsed = new Date(`${date}T${time}:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

/* ------------------------------------------------------------------ */
/* Create session                                                      */
/* ------------------------------------------------------------------ */

export function SessionFormModal({ open, onClose, classes = [], defaultClassId, defaultDate, defaultStart, defaultEnd, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [classId, setClassId] = useState(defaultClassId ?? classes[0]?.id ?? '')
  const [moduleId, setModuleId] = useState('')
  const [date, setDate] = useState(toLocalDate())
  const [start, setStart] = useState('08:30')
  const [end, setEnd] = useState('10:00')
  const [room, setRoom] = useState('')
  const [repeatWeeks, setRepeatWeeks] = useState(1)
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const modules = useAsync(
    () => (open && classId ? auth.backend.listModules({ classId }) : Promise.resolve([])),
    [auth.backend, classId, open],
    { immediate: open && Boolean(classId), initialData: [] },
  )

  const klass = classes.find((item) => item.id === classId)

  const fillExample = () => {
    const next = new Date()
    next.setDate(next.getDate() + ((8 - next.getDay()) % 7 || 7))
    setClassId(classId || defaultClassId || classes[0]?.id || '')
    setModuleId(modules.data?.[0]?.id ?? '')
    setDate(fmtDate(next, 'yyyy-MM-dd'))
    setStart('10:15')
    setEnd('11:45')
    setRoom(klass?.room ?? ROOMS[3] ?? '')
    setRepeatWeeks(8)
    setNotes('Bring the lab sheet — attendance opens 10 minutes before the session.')
    setError(null)
  }

  useEffect(() => {
    if (!open) return
    setClassId(defaultClassId ?? classes[0]?.id ?? '')
    setModuleId('')
    setDate(defaultDate ?? toLocalDate())
    setStart(defaultStart ?? '08:30')
    setEnd(defaultEnd ?? '10:00')
    setRoom('')
    setRepeatWeeks(1)
    setNotes('')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultClassId, defaultDate, defaultStart, defaultEnd])

  useEffect(() => {
    if (!open) return
    setRoom(klass?.room ?? '')
    setModuleId((current) => (modules.data ?? []).some((module) => module.id === current) ? current : (modules.data?.[0]?.id ?? ''))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId, modules.data, open])

  const submit = async (event) => {
    event.preventDefault()
    setError(null)
    if (!classId) return setError('Choose a class.')
    if (!moduleId) return setError('Choose a module.')
    const startsAt = toIso(date, start)
    const endsAt = toIso(date, end)
    if (!startsAt || !endsAt) return setError('Choose a valid date and time.')
    if (new Date(endsAt) <= new Date(startsAt)) return setError('The end time must be after the start time.')
    setSaving(true)
    try {
      const result = await auth.backend.createSession({
        class_id: classId,
        module_id: moduleId,
        starts_at: startsAt,
        ends_at: endsAt,
        room: room || klass?.room,
        notes: notes.trim() || null,
        repeatWeeks: Number(repeatWeeks) || 1,
      })
      toast.success(
        result.created > 1 ? `${result.created} sessions scheduled` : 'Session scheduled',
        `${klass?.code} · ${fmtDate(startsAt, 'EEE d MMM · HH:mm')}`,
      )
      onSaved?.(result)
      onClose()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule a session"
      description="Add a one-off session or repeat it across the term."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="session-form" variant="primary" loading={saving}>Schedule session</Button>
        </>
      }
    >
      <form id="session-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
        {error ? <Notice tone="danger" className="mb-16">{error}</Notice> : null}
        <div className="form-grid">
          <Field label="Class" htmlFor="session-class" required>
            <Select id="session-class" value={classId} onChange={(event) => setClassId(event.target.value)}>
              <option value="">Select a class…</option>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </Select>
          </Field>
          <Field label="Module" htmlFor="session-module" required hint={modules.loading ? 'Loading modules…' : undefined}>
            <Select id="session-module" value={moduleId} onChange={(event) => setModuleId(event.target.value)} disabled={modules.loading}>
              <option value="">Select a module…</option>
              {(modules.data ?? []).map((module) => <option key={module.id} value={module.id}>{module.code} · {module.name}</option>)}
            </Select>
          </Field>
          <Field label="Date" htmlFor="session-date" required>
            <Input id="session-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Room" htmlFor="session-room">
            <Select id="session-room" value={room} onChange={(event) => setRoom(event.target.value)}>
              <option value="">Class default</option>
              {ROOMS.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label="Start" htmlFor="session-start" required>
            <Input id="session-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} />
          </Field>
          <Field label="End" htmlFor="session-end" required>
            <Input id="session-end" type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
          </Field>
          <Field label="Repeat" htmlFor="session-repeat" hint="Weekly recurrence across the term.">
            <Select id="session-repeat" value={repeatWeeks} onChange={(event) => setRepeatWeeks(event.target.value)}>
              {[1, 2, 3, 4, 6, 8, 10, 12, 14, 16].map((weeks) => (
                <option key={weeks} value={weeks}>{weeks === 1 ? 'Does not repeat' : `Every week for ${weeks} weeks`}</option>
              ))}
            </Select>
          </Field>
          <Field label="Notes" htmlFor="session-notes" className="span-2">
            <Textarea id="session-notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Optional — bring lab sheets, guest speaker, assessment…" />
          </Field>
        </div>
        <div className="row gap-6 xs muted mt-12">
          <Repeat size={12} /> Sessions are checked for clashes with your timetable and the class schedule.
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Reschedule / postpone                                               */
/* ------------------------------------------------------------------ */

export function RescheduleModal({ open, onClose, session, mode = 'reschedule', onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [date, setDate] = useState('')
  const [start, setStart] = useState('08:30')
  const [end, setEnd] = useState('10:00')
  const [room, setRoom] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open || !session) return
    setDate(mode === 'postpone' ? fmtDate(new Date(new Date(session.starts_at).getTime() + 86400000), 'yyyy-MM-dd') : toLocalDate(session.starts_at))
    setStart(toLocalTime(session.starts_at))
    setEnd(toLocalTime(session.ends_at))
    setRoom(session.room ?? '')
    setReason('')
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session, mode])

  const fillExample = () => {
    const base = mode === 'postpone' ? new Date() : new Date(session?.starts_at ?? Date.now())
    const next = new Date(base)
    next.setDate(next.getDate() + 7)
    setDate(fmtDate(next, 'yyyy-MM-dd'))
    setStart('10:15')
    setEnd('11:45')
    if (mode !== 'postpone') setRoom(ROOMS[3] ?? '')
    setReason('Moved to the next available slot to avoid a timetable clash.')
    setError(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    setError(null)
    const startsAt = toIso(date, start)
    const endsAt = toIso(date, end)
    if (!startsAt || !endsAt) return setError('Choose a valid date and time.')
    if (new Date(endsAt) <= new Date(startsAt)) return setError('The end time must be after the start time.')
    setSaving(true)
    try {
      if (mode === 'postpone') {
        await auth.backend.postponeSession(session.id, { starts_at: startsAt, ends_at: endsAt, reason })
        toast.success('Session postponed', `${fmtDate(startsAt, 'EEE d MMM · HH:mm')}`)
      } else {
        await auth.backend.rescheduleSession(session.id, { starts_at: startsAt, ends_at: endsAt, room, reason })
        toast.success('Session rescheduled', `${fmtDate(startsAt, 'EEE d MMM · HH:mm')}`)
      }
      onSaved?.()
      onClose()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'postpone' ? 'Postpone session' : 'Reschedule session'}
      description={session ? `${session.module_name} · ${session.class_code}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="reschedule-form" variant="primary" loading={saving}>
            {mode === 'postpone' ? 'Postpone' : 'Save new time'}
          </Button>
        </>
      }
    >
      <form id="reschedule-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
        {error ? <Notice tone="danger" className="mb-16">{error}</Notice> : null}
        <div className="form-grid">
          <Field label="New date" htmlFor="reschedule-date" required>
            <Input id="reschedule-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} />
          </Field>
          <Field label="Room" htmlFor="reschedule-room">
            <Select id="reschedule-room" value={room} onChange={(event) => setRoom(event.target.value)} disabled={mode === 'postpone'}>
              <option value="">Keep current</option>
              {ROOMS.map((item) => <option key={item} value={item}>{item}</option>)}
            </Select>
          </Field>
          <Field label="Start" htmlFor="reschedule-start" required>
            <Input id="reschedule-start" type="time" value={start} onChange={(event) => setStart(event.target.value)} />
          </Field>
          <Field label="End" htmlFor="reschedule-end" required>
            <Input id="reschedule-end" type="time" value={end} onChange={(event) => setEnd(event.target.value)} />
          </Field>
          <Field label="Reason" htmlFor="reschedule-reason" className="span-2" hint="Recorded in the session history and shown to students.">
            <Textarea id="reschedule-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Lecturer away at a conference; moved to Thursday morning." />
          </Field>
        </div>
        {session?.original_starts_at ? (
          <Notice tone="info" className="mt-12">
            Originally scheduled for {fmtDate(session.original_starts_at, 'EEE d MMM · HH:mm')}. The change is preserved in the session history.
          </Notice>
        ) : null}
      </form>
    </Modal>
  )
}

export function CancelSessionModal({ open, onClose, session, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (open) {
      setReason('')
      setError(null)
    }
  }, [open])

  const submit = async () => {
    setSaving(true)
    setError(null)
    try {
      await auth.backend.cancelSession(session.id, reason)
      toast.success('Session cancelled', session ? `${session.class_code} · ${fmtDate(session.starts_at, 'd MMM')}` : '')
      onSaved?.()
      onClose()
    } catch (cancelError) {
      setError(cancelError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Cancel this session?"
      description={session ? `${session.module_name} · ${session.class_code} · ${fmtDate(session.starts_at, 'EEE d MMM · HH:mm')}` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Keep session</Button>
          <Button variant="danger" onClick={submit} loading={saving} icon={CalendarX2}>Cancel session</Button>
        </>
      }
    >
      {error ? <Notice tone="danger" className="mb-16">{error}</Notice> : null}
      <Notice tone="warning">
        Cancelling preserves the session and any attendance already recorded, but it will no longer appear as an active class.
        Students keep the history.
      </Notice>
      <Field label="Reason" htmlFor="cancel-reason" className="mt-16" hint="Optional, but useful for academic reporting.">
        <Textarea id="cancel-reason" rows={3} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="e.g. Public holiday, teacher illness, exam week." />
      </Field>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Session detail drawer                                               */
/* ------------------------------------------------------------------ */

const SESSION_ACTIONS = [
  { key: 'reschedule', label: 'Reschedule', icon: CalendarClock, hint: 'Move to another date or time.' },
  { key: 'postpone', label: 'Postpone', icon: Clock, hint: 'Push the session later and mark it postponed.' },
  { key: 'cancel', label: 'Cancel', icon: CalendarX2, hint: 'Cancel while preserving history.', danger: true },
]

export function SessionDetailDrawer({ open, onClose, session, onAction, onAttendance }) {
  if (!session) return null
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Session details"
      description={`${session.module_name} · ${session.class_code}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button variant="primary" onClick={() => onAttendance?.(session)}>Open attendance</Button>
        </>
      }
    >
      <div className="stack gap-10">
        <div className="panel-soft">
          <div className="row gap-8 small"><Clock size={14} className="muted" /> {fmtDate(session.starts_at, 'EEEE d MMMM yyyy')} · {fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</div>
          <div className="row gap-8 small mt-8"><MapPin size={14} className="muted" /> {session.room ?? 'Room to be confirmed'}</div>
          <div className="row gap-8 small mt-8"><CalendarClock size={14} className="muted" /> {session.status} · {session.total} students</div>
        </div>
        {session.cancelled_reason ? <Notice tone="danger">Cancelled: {session.cancelled_reason}</Notice> : null}
        {session.reschedule_reason ? <Notice tone="info">Reschedule note: {session.reschedule_reason}</Notice> : null}
        {session.original_starts_at ? (
          <Notice tone="warning">Originally {fmtDate(session.original_starts_at, 'EEE d MMM · HH:mm')}.</Notice>
        ) : null}
        <div className="stack gap-6">
          <div className="small strong">Schedule changes</div>
          {SESSION_ACTIONS.map((action) => (
            <button key={action.key} type="button" className="settings-row" style={{ width: '100%', textAlign: 'left', border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px' }} onClick={() => onAction?.(action.key, session)}>
              <span className={`stat-icon ${action.danger ? 'rose' : ''}`} style={{ width: 32, height: 32 }}><action.icon size={15} /></span>
              <span className="grow"><span className="sr-title" style={{ display: 'block' }}>{action.label}</span><span className="sr-sub">{action.hint}</span></span>
            </button>
          ))}
        </div>
      </div>
    </Modal>
  )
}
