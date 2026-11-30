import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileUp,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Sparkles,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { CLASS_TONE, TIME_SLOTS } from '../../lib/constants.js'
import {
  addDays,
  durationMinutes,
  fmtDate,
  fmtDuration,
  fmtTime,
  weekDays,
  weekStart,
} from '../../lib/utils'
import { exportSessionsExcel } from '../../lib/exports'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LinkButton,
  Menu,
  MenuItem,
  PageHeader,
  Segmented,
  Select,
  SessionStatusBadge,
  Skeleton,
  StatCard,
  useToast,
} from '../../components/ui'
import {
  CancelSessionModal,
  RescheduleModal,
  SessionDetailDrawer,
  SessionFormModal,
} from '../../components/SessionModals'
import { TimetableImport } from '../../components/TimetableImport'

export default function Timetable() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const toast = useToast()
  const [params, setParams] = useSearchParams()
  const [weekOffset, setWeekOffset] = useState(0)
  const [classId, setClassId] = useState(params.get('class') ?? '')
  const [view, setView] = useState('week')
  const [formOpen, setFormOpen] = useState(false)
  const [quickCreate, setQuickCreate] = useState(null)
  const [importOpen, setImportOpen] = useState(false)
  const [detailSession, setDetailSession] = useState(null)
  const [reschedule, setReschedule] = useState({ open: false, session: null, mode: 'reschedule' })
  const [cancelTarget, setCancelTarget] = useState(null)

  const start = useMemo(() => weekStart(addDays(new Date(), weekOffset * 7)), [weekOffset])
  const days = useMemo(() => weekDays(start), [start])
  const from = fmtDate(days[0], 'yyyy-MM-dd')
  const to = fmtDate(addDays(days[6], 1), 'yyyy-MM-dd')

  const classes = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const sessions = useAsync(
    () => auth.backend.listSessions({ from, to, classId: classId || undefined }),
    [auth.backend, auth.profile?.id, from, to, classId],
    { initialData: [] },
  )

  useEffect(() => {
    const next = new URLSearchParams(params)
    if (classId) next.set('class', classId)
    else next.delete('class')
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classId])

  const items = sessions.data ?? []

  const rows = useMemo(() => {
    const slots = TIME_SLOTS.map((slot) => ({ ...slot }))
    items.forEach((session) => {
      const startTime = fmtTime(session.starts_at)
      if (!slots.some((slot) => slot.start === startTime)) {
        slots.push({ start: startTime, end: fmtTime(session.ends_at) })
      }
    })
    return slots.sort((a, b) => a.start.localeCompare(b.start))
  }, [items])

  const stats = useMemo(() => {
    const totalMinutes = items.reduce((total, session) => total + durationMinutes(session.starts_at, session.ends_at), 0)
    const classIds = new Set(items.map((session) => session.class_id))
    const past = items.filter((session) => session.status === 'completed' || session.is_past)
    const marked = past.filter((session) => session.has_attendance)
    return {
      sessions: items.length,
      hours: totalMinutes / 60,
      classes: classIds.size,
      completion: past.length ? Math.round((marked.length / past.length) * 100) : 0,
    }
  }, [items])

  const openQuickCreate = (day, row) => {
    setQuickCreate({
      defaultDate: fmtDate(day, 'yyyy-MM-dd'),
      defaultStart: row.start,
      defaultEnd: row.end,
    })
    setFormOpen(true)
  }

  const openCreate = () => {
    setQuickCreate(null)
    setFormOpen(true)
  }

  const handleAction = (action, session) => {
    setDetailSession(null)
    if (action === 'cancel') setCancelTarget(session)
    else setReschedule({ open: true, session, mode: action })
  }

  const reloadAll = () => {
    sessions.reload()
    classes.reload()
  }

  const exportWeek = () => {
    try {
      exportSessionsExcel({ sessions: items, filename: `classtrack-timetable-${from}` })
      toast.success('Timetable exported', `${items.length} sessions`)
    } catch (error) {
      toast.error('Nothing to export', error.message)
    }
  }

  const weekLabel = `${fmtDate(days[0], 'd MMM')} – ${fmtDate(days[6], 'd MMM yyyy')}`

  return (
    <>
      <PageHeader
        eyebrow="Weekly schedule"
        title="Timetable"
        subtitle="Your teaching week, with schedule changes and AI-assisted imports."
        actions={
          <>
            <Button variant="secondary" size="sm" icon={FileUp} onClick={() => setImportOpen(true)}>Import</Button>
            <Button variant="secondary" size="sm" icon={Download} onClick={exportWeek} disabled={!items.length}>Export</Button>
            <Button variant="primary" size="sm" icon={CalendarPlus} onClick={openCreate}>Schedule session</Button>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Sessions this week" value={stats.sessions} icon={CalendarDays} foot={classId ? classes.data.find((item) => item.id === classId)?.code : 'all classes'} />
        <StatCard label="Teaching hours" value={fmtDuration(stats.hours * 60)} icon={Clock} tone="blue" foot="scheduled contact time" />
        <StatCard label="Classes" value={stats.classes} icon={Users} tone="green" foot="on this week's grid" />
        <StatCard label="Registers completed" value={stats.completion} unit="%" icon={Sparkles} tone="amber" foot="past sessions marked" />
      </div>

      <Card>
        <div className="table-toolbar">
          <div className="week-nav">
            <IconButton label="Previous week" icon={ChevronLeft} onClick={() => setWeekOffset((value) => value - 1)} />
            <span className="week-label">{weekLabel}</span>
            <IconButton label="Next week" icon={ChevronRight} onClick={() => setWeekOffset((value) => value + 1)} />
            <Button variant="ghost" size="sm" onClick={() => setWeekOffset(0)}>This week</Button>
          </div>
          <div className="grow" />
          <div className="toolbar-filter">
            <Select value={classId} onChange={(event) => setClassId(event.target.value)} className="select-sm" aria-label="Filter by class">
              <option value="">All classes</option>
              {(classes.data ?? []).map((klass) => (
                <option key={klass.id} value={klass.id}>{klass.code}</option>
              ))}
            </Select>
            <Segmented
              ariaLabel="Timetable view"
              value={view}
              onChange={setView}
              options={[
                { value: 'week', label: 'Week', icon: LayoutGrid },
                { value: 'list', label: 'List', icon: List },
              ]}
            />
          </div>
        </div>

        {sessions.loading && !sessions.data ? (
          <div style={{ padding: 20 }}>
            <Skeleton style={{ height: 420, borderRadius: 12 }} />
          </div>
        ) : sessions.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load your timetable" message={sessions.error.message} onRetry={sessions.reload} />
          </div>
        ) : view === 'week' ? (
          <div style={{ padding: 16 }}>
            <div className="timetable-scroll">
              <div className="timetable" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}>
                <div className="tt-head" style={{ borderLeft: 0 }}>
                  <div className="tt-day">Week</div>
                  <div className="tt-date">{fmtDate(days[0], 'yyyy')}</div>
                </div>
                {days.map((day) => (
                  <div key={day.toISOString()} className={`tt-head ${fmtDate(day, 'yyyy-MM-dd') === fmtDate(new Date(), 'yyyy-MM-dd') ? 'today' : ''}`}>
                    <div className="tt-day">{fmtDate(day, 'EEE')}</div>
                    <div className="tt-date">{fmtDate(day, 'd MMM')}</div>
                  </div>
                ))}

                {rows.map((row) => (
                  <div key={row.start} style={{ display: 'contents' }}>
                    <div className="tt-time">
                      <div>{row.start}</div>
                      <div style={{ opacity: 0.65 }}>{row.end}</div>
                    </div>
                    {days.map((day) => {
                      const cellSessions = items.filter(
                        (session) =>
                          fmtDate(session.starts_at, 'yyyy-MM-dd') === fmtDate(day, 'yyyy-MM-dd') &&
                          fmtTime(session.starts_at) === row.start,
                      )
                      return (
                        <div key={`${day.toISOString()}-${row.start}`} className="tt-cell">
                          {cellSessions.length ? (
                            cellSessions.map((session) => {
                              const tone = CLASS_TONE[session.class_color] ?? CLASS_TONE.indigo
                              const statusClass = session.status === 'cancelled' ? 'cancelled' : session.status === 'postponed' ? 'postponed' : session.status === 'completed' ? 'completed' : ''
                              return (
                                <button
                                  key={session.id}
                                  type="button"
                                  className={`tt-event ${statusClass}`}
                                  onClick={() => setDetailSession(session)}
                                  style={!statusClass ? { background: tone.bg, borderLeftColor: tone.fg, color: tone.fg } : undefined}
                                  title={`${session.module_name} · ${session.class_code}`}
                                >
                                  <div className="te-time">{fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</div>
                                  <div className="te-name">{session.module_name}</div>
                                  <div className="te-room">{session.class_code}{session.room ? ` · ${session.room}` : ''}</div>
                                </button>
                              )
                            })
                          ) : (
                            <button
                              type="button"
                              className="tt-empty-hint"
                              style={{ border: 0, background: 'none', width: '100%' }}
                              onClick={() => openQuickCreate(day, row)}
                              aria-label={`Add session ${fmtDate(day, 'EEEE')} at ${row.start}`}
                            >
                              <Plus size={14} />
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="row between mt-12" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span className="xs muted-2">Click an empty slot to schedule a session. Click a session to reschedule, postpone or cancel it.</span>
              <span className="xs muted-2">Mon–Sun · Africa/Casablanca</span>
            </div>
          </div>
        ) : items.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Class</th>
                  <th>Room</th>
                  <th>Status</th>
                  <th className="num">Attendance</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {items.map((session) => (
                  <tr key={session.id}>
                    <td>
                      <div className="cell-strong">{session.module_name}</div>
                      <div className="cell-sub">{fmtDate(session.starts_at, 'EEE d MMM')} · {fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</div>
                    </td>
                    <td><Badge tone="outline">{session.class_code}</Badge></td>
                    <td>{session.room ?? '—'}</td>
                    <td><SessionStatusBadge status={session.status} /></td>
                    <td className="num">{session.has_attendance ? `${session.attendance_rate}%` : '—'}</td>
                    <td>
                      <div className="actions">
                        {session.status !== 'cancelled' ? (
                          <LinkButton to={`/teacher/attendance/${session.id}`} variant="secondary" size="sm">Attendance</LinkButton>
                        ) : null}
                        <Menu button={<IconButton label={`Actions for ${session.module_name}`} icon={MoreHorizontal} />}>
                          <MenuItem onClick={() => setDetailSession(session)}>Session details</MenuItem>
                          <MenuItem onClick={() => handleAction('reschedule', session)}>Reschedule</MenuItem>
                          <MenuItem onClick={() => handleAction('postpone', session)}>Postpone</MenuItem>
                          <MenuItem danger onClick={() => handleAction('cancel', session)}>Cancel session</MenuItem>
                        </Menu>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={CalendarDays}
            title="Nothing scheduled this week"
            description="Schedule a session manually or import your weekly timetable from an image or spreadsheet."
            action={
              <div className="row gap-8">
                <Button variant="secondary" icon={FileUp} onClick={() => setImportOpen(true)}>Import timetable</Button>
                <Button variant="primary" icon={CalendarPlus} onClick={openCreate}>Schedule session</Button>
              </div>
            }
          />
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row gap-12 small muted">
          <span className="row gap-6"><span className="status-dot present" /> Completed</span>
          <span className="row gap-6"><span className="status-dot late" /> Postponed</span>
          <span className="row gap-6"><span className="status-dot cancelled" /> Cancelled</span>
        </div>
        <LinkButton to="/teacher/attendance" variant="ghost" size="sm">Open attendance list</LinkButton>
      </div>

      <SessionFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        classes={classes.data ?? []}
        defaultClassId={classId || undefined}
        defaultDate={quickCreate?.defaultDate}
        defaultStart={quickCreate?.defaultStart}
        defaultEnd={quickCreate?.defaultEnd}
        onSaved={reloadAll}
      />

      <TimetableImport
        open={importOpen}
        onClose={() => setImportOpen(false)}
        classes={classes.data ?? []}
        defaultClassId={classId || undefined}
        onImported={reloadAll}
      />

      <SessionDetailDrawer
        open={Boolean(detailSession)}
        onClose={() => setDetailSession(null)}
        session={detailSession}
        onAction={handleAction}
        onAttendance={(session) => {
          setDetailSession(null)
          navigate(`/teacher/attendance/${session.id}`)
        }}
      />

      <RescheduleModal
        open={reschedule.open}
        onClose={() => setReschedule({ open: false, session: null, mode: 'reschedule' })}
        session={reschedule.session}
        mode={reschedule.mode}
        onSaved={reloadAll}
      />

      <CancelSessionModal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        session={cancelTarget}
        onSaved={reloadAll}
      />
    </>
  )
}
