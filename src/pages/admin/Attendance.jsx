import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  Search,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { ATTENDANCE_THRESHOLD } from '../../lib/constants.js'
import { fmtDate, fmtTime, isNow } from '../../lib/utils'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  Input,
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
  { value: 'all', label: 'All sessions' },
  { value: 'completed', label: 'Completed' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'cancelled', label: 'Cancelled' },
]

export default function AdminAttendance() {
  const auth = useAuthContext()
  const [tab, setTab] = useState('all')
  const [query, setQuery] = useState('')
  const [classId, setClassId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)

  const classes = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const teachers = useAsync(
    () => auth.backend.listTeachers(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const sessions = useAsync(
    () => auth.backend.listAllSessions({}),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const all = sessions.data ?? []
  const now = Date.now()

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return all
      .filter((session) => {
        if (tab !== 'all' && session.status !== tab) return false
        if (classId && session.class_id !== classId) return false
        if (teacherId && session.teacher_id !== teacherId) return false
        if (from && fmtDate(session.starts_at, 'yyyy-MM-dd') < from) return false
        if (to && fmtDate(session.starts_at, 'yyyy-MM-dd') > to) return false
        if (!term) return true
        return `${session.module_name} ${session.class_code} ${session.teacher_name} ${session.room ?? ''}`.toLowerCase().includes(term)
      })
      .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
  }, [all, tab, classId, teacherId, from, to, query])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageRows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [tab, classId, teacherId, from, to, query])

  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])

  const stats = useMemo(() => {
    const completed = all.filter((session) => session.status === 'completed')
    const pending = all.filter(
      (session) => session.status === 'scheduled' && new Date(session.ends_at).getTime() < now && !session.has_attendance,
    )
    const rate = completed.length
      ? Math.round(completed.reduce((total, session) => total + session.attendance_rate, 0) / completed.length)
      : 0
    return { completed: completed.length, pending: pending.length, rate, live: all.filter((session) => session.status === 'scheduled' && isNow(session.starts_at, session.ends_at)).length }
  }, [all, now])

  const activeFilters = Boolean(query || classId || teacherId || from || to)

  return (
    <>
      <PageHeader
        eyebrow="Monitoring"
        title="Attendance"
        subtitle="Every session across the institution, with registers and completion status."
        actions={
          <Badge tone="outline">{filtered.length} sessions</Badge>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Completed registers" value={stats.completed} icon={CheckCircle2} tone="green" foot="all time" />
        <StatCard label="Registers pending" value={stats.pending} icon={AlertCircle} tone="amber" foot="past sessions not marked" />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={Users} tone="blue" foot="completed sessions" />
        <StatCard label="Live now" value={stats.live} icon={Clock} foot="sessions in progress" />
      </div>

      <Card>
        <div className="table-toolbar">
          <div className="tabs grow">
            {TABS.map((item) => (
              <button key={item.value} type="button" className={`tab ${tab === item.value ? 'active' : ''}`} onClick={() => setTab(item.value)}>
                {item.label}
              </button>
            ))}
          </div>
          <SearchInput value={query} onChange={setQuery} placeholder="Search module, class, teacher…" className="grow" />
        </div>

        <div className="table-toolbar" style={{ borderTop: '1px solid var(--line)' }}>
          <Field label="From" htmlFor="att-from" className="field-inline">
            <Input id="att-from" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} className="input-sm" />
          </Field>
          <Field label="To" htmlFor="att-to" className="field-inline">
            <Input id="att-to" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} className="input-sm" />
          </Field>
          <Select value={classId} onChange={(event) => setClassId(event.target.value)} className="select-sm" aria-label="Filter by class">
            <option value="">All classes</option>
            {(classes.data ?? []).map((klass) => <option key={klass.id} value={klass.id}>{klass.code}</option>)}
          </Select>
          <Select value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="select-sm" aria-label="Filter by teacher">
            <option value="">All teachers</option>
            {(teachers.data ?? []).map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}
          </Select>
          <div className="grow" />
          {activeFilters ? (
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setClassId(''); setTeacherId(''); setFrom(''); setTo('') }}>
              Clear filters
            </Button>
          ) : null}
        </div>

        {sessions.loading && !sessions.data ? (
          <TableSkeleton rows={10} cols={6} />
        ) : sessions.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load sessions" message={sessions.error.message} onRetry={sessions.reload} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={activeFilters ? Search : CalendarCheck2}
            title={activeFilters ? 'No sessions match' : 'No sessions yet'}
            description={activeFilters ? 'Try another date range, class or teacher.' : 'Sessions appear here once teachers build their timetables.'}
            action={activeFilters ? (
              <Button variant="secondary" onClick={() => { setQuery(''); setClassId(''); setTeacherId(''); setFrom(''); setTo(''); setTab('all') }}>
                Clear filters
              </Button>
            ) : null}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Class</th>
                    <th>Teacher</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Attendance</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((session) => (
                    <tr key={session.id}>
                      <td>
                        <div className="cell-strong">{session.module_name}</div>
                        <div className="cell-sub">{session.room ?? 'Room TBC'} · {fmtTime(session.starts_at)}–{fmtTime(session.ends_at)}</div>
                      </td>
                      <td><Badge tone="outline">{session.class_code}</Badge></td>
                      <td className="small">{session.teacher_name}</td>
                      <td className="small">{fmtDate(session.starts_at, 'EEE d MMM yyyy')}</td>
                      <td><SessionStatusBadge status={session.status} /></td>
                      <td style={{ width: 150 }}>
                        {session.has_attendance ? (
                          <div className="meter-row">
                            <Progress
                              value={session.attendance_rate}
                              tone={session.attendance_rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'}
                              label={`${session.module_name} attendance`}
                            />
                            <span className="meter-val">{session.attendance_rate}%</span>
                          </div>
                        ) : (
                          <span className="xs muted">Not marked</span>
                        )}
                      </td>
                      <td>
                        <div className="actions">
                          <Link to={`/admin/classes/${session.class_id}`} className="btn btn-secondary btn-sm">
                            <Eye size={13} /> Class
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={filtered.length} onChange={setPage} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">
          <CalendarDays size={12} style={{ verticalAlign: -1 }} /> Completed registers are immutable evidence for academic councils.
        </span>
        <span className="xs muted-2">Threshold {ATTENDANCE_THRESHOLD}% · Africa/Casablanca</span>
      </div>
    </>
  )
}
