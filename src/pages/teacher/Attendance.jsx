import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  PlayCircle,
  QrCode,
  Search,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { fmtDate, fmtTime, isNow } from '../../lib/utils'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LinkButton,
  PageHeader,
  Pagination,
  Progress,
  SearchInput,
  Select,
  SessionStatusBadge,
  StatCard,
  TableSkeleton,
} from '../../components/ui'

const PAGE_SIZE = 12

const TABS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'all', label: 'All' },
]

export default function AttendanceList() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const [tab, setTab] = useState('upcoming')
  const [classId, setClassId] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  const classes = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const sessions = useAsync(
    () => auth.backend.listSessions({}),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const all = sessions.data ?? []
  const now = Date.now()

  const live = useMemo(
    () => all.find((session) => session.status === 'scheduled' && isNow(session.starts_at, session.ends_at)),
    [all],
  )

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return all
      .filter((session) => {
        if (classId && session.class_id !== classId) return false
        if (term) {
          const haystack = `${session.module_name} ${session.class_code} ${session.room ?? ''}`.toLowerCase()
          if (!haystack.includes(term)) return false
        }
        const ends = new Date(session.ends_at).getTime()
        if (tab === 'upcoming') return session.status === 'scheduled' && ends >= now
        if (tab === 'past') return ends < now || session.status === 'completed'
        if (tab === 'cancelled') return session.status === 'cancelled'
        return true
      })
      .sort((a, b) =>
        tab === 'upcoming'
          ? new Date(a.starts_at) - new Date(b.starts_at)
          : new Date(b.starts_at) - new Date(a.starts_at),
      )
  }, [all, classId, query, tab, now])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  const stats = useMemo(() => {
    const upcoming = all.filter((session) => session.status === 'scheduled' && new Date(session.starts_at).getTime() > now)
    const pending = all.filter(
      (session) => new Date(session.ends_at).getTime() < now && session.status === 'scheduled' && !session.has_attendance,
    )
    const completed = all.filter((session) => session.status === 'completed')
    const rate = completed.length
      ? Math.round(completed.reduce((total, session) => total + session.attendance_rate, 0) / completed.length)
      : 0
    return { upcoming: upcoming.length, pending: pending.length, completed: completed.length, rate }
  }, [all, now])

  const resetPage = (setter) => (value) => {
    setter(value)
    setPage(1)
  }

  return (
    <>
      <PageHeader
        eyebrow="Registers"
        title="Attendance"
        subtitle="Every session you teach, with live check-in, manual marking and history."
        actions={
          live ? (
            <LinkButton to={`/teacher/attendance/${live.id}`} variant="primary" size="sm" icon={PlayCircle}>
              Resume live session
            </LinkButton>
          ) : (
            <LinkButton to="/teacher/timetable" variant="secondary" size="sm" icon={CalendarDays}>Timetable</LinkButton>
          )
        }
      />

      {live ? (
        <div className="session-bar mb-20">
          <span className="stat-icon green" style={{ width: 38, height: 38 }}><PlayCircle size={18} /></span>
          <div className="sb-main">
            <div>
              <div className="sb-title">{live.module_name}</div>
              <div className="sb-sub">{live.class_code} · {live.room} · {live.total} students · live now</div>
            </div>
          </div>
          <Badge tone="success" dot>In progress</Badge>
          <Button variant="primary" size="sm" icon={ClipboardCheck} onClick={() => navigate(`/teacher/attendance/${live.id}`)}>
            Take attendance
          </Button>
          <Button variant="secondary" size="sm" icon={QrCode} onClick={() => navigate(`/teacher/attendance/${live.id}?method=qr`)}>
            Project QR
          </Button>
        </div>
      ) : null}

      <div className="stat-grid mb-20">
        <StatCard label="Upcoming sessions" value={stats.upcoming} icon={CalendarClock} foot="on your timetable" />
        <StatCard label="Registers pending" value={stats.pending} icon={AlertCircle} tone="amber" foot="past sessions not marked" />
        <StatCard label="Completed registers" value={stats.completed} icon={CheckCircle2} tone="green" foot="all time" />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={Users} tone="blue" foot="completed sessions" />
      </div>

      <Card>
        <div className="table-toolbar">
          <div className="tabs grow" style={{ minWidth: 200 }}>
            {TABS.map((item) => (
              <button key={item.value} type="button" className={`tab ${tab === item.value ? 'active' : ''}`} onClick={() => resetPage(setTab)(item.value)}>
                {item.label}
              </button>
            ))}
          </div>
          <SearchInput value={query} onChange={resetPage(setQuery)} placeholder="Search module, class or room…" className="grow" />
          <Select value={classId} onChange={(event) => resetPage(setClassId)(event.target.value)} className="select-sm" aria-label="Filter by class">
            <option value="">All classes</option>
            {(classes.data ?? []).map((klass) => <option key={klass.id} value={klass.id}>{klass.code}</option>)}
          </Select>
        </div>

        {sessions.loading && !sessions.data ? (
          <TableSkeleton rows={8} cols={5} />
        ) : sessions.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load sessions" message={sessions.error.message} onRetry={sessions.reload} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={tab === 'upcoming' ? CalendarDays : Search}
            title={tab === 'upcoming' ? 'No upcoming sessions' : 'Nothing here'}
            description={
              tab === 'upcoming'
                ? 'Sessions appear here as soon as they are added to your timetable.'
                : 'Try another tab, class or search term.'
            }
            action={
              tab === 'upcoming' ? (
                <LinkButton to="/teacher/timetable" variant="primary" icon={CalendarDays}>Open timetable</LinkButton>
              ) : (
                <Button variant="secondary" onClick={() => { setQuery(''); setClassId(''); setTab('all') }}>Clear filters</Button>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Class</th>
                    <th>Room</th>
                    <th>Status</th>
                    <th>Attendance</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((session) => {
                    const canMark = session.status !== 'cancelled'
                    const liveNow = session.status === 'scheduled' && isNow(session.starts_at, session.ends_at)
                    return (
                      <tr key={session.id}>
                        <td>
                          <div className="cell-strong">
                            {session.module_name}
                            {liveNow ? <Badge tone="success" dot className="ml-auto" style={{ marginLeft: 8 }}>Live</Badge> : null}
                          </div>
                          <div className="cell-sub">{fmtDate(session.starts_at, 'EEE d MMM yyyy')} · {fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</div>
                        </td>
                        <td><Badge tone="outline">{session.class_code}</Badge></td>
                        <td className="small">{session.room ?? '—'}</td>
                        <td><SessionStatusBadge status={session.status} /></td>
                        <td style={{ width: 160 }}>
                          {session.has_attendance ? (
                            <div className="meter-row">
                              <Progress value={session.attendance_rate} tone={session.attendance_rate >= 75 ? 'green' : 'rose'} label={`${session.module_name} attendance`} />
                              <span className="meter-val">{session.attendance_rate}%</span>
                            </div>
                          ) : (
                            <span className="xs muted">Not marked</span>
                          )}
                        </td>
                        <td>
                          <div className="actions">
                            {canMark ? (
                              <Button variant={liveNow ? 'primary' : 'secondary'} size="sm" onClick={() => navigate(`/teacher/attendance/${session.id}`)}>
                                {session.has_attendance ? 'Review' : liveNow ? 'Mark now' : 'Take attendance'}
                              </Button>
                            ) : (
                              <Link to={`/teacher/attendance/${session.id}`} className="btn btn-ghost btn-sm">View history</Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={filtered.length} onChange={setPage} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">Attendance is saved per student and remains editable for 7 days after a session.</span>
        <LinkButton to="/teacher/reports" variant="ghost" size="sm">Attendance reports <ArrowRight size={13} /></LinkButton>
      </div>
    </>
  )
}
