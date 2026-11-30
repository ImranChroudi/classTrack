import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileUp,
  MapPin,
  QrCode,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Video,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useNow } from '../../lib/hooks'
import { fmtClock, fmtDate, fmtTime, fromNow, greeting, pct } from '../../lib/utils'
import { AreaChart } from '../../components/Charts'
import {
  Avatar,
  Badge,
  Card,
  CardBody,
  CardHead,
  EmptyState,
  ErrorState,
  LinkButton,
  PageHeader,
  Progress,
  Skeleton,
  StatCard,
  TableSkeleton,
} from '../../components/ui'

const ACTIVITY_ICONS = {
  'attendance.saved': ClipboardCheck,
  'session.cancelled': CalendarClock,
  'session.rescheduled': CalendarClock,
  'session.postponed': CalendarClock,
  'session.created': CalendarDays,
  'student.created': UserPlus,
  'student.imported': FileUp,
  'timetable.imported': CalendarDays,
  'class.created': BookOpen,
  'class.archived': BookOpen,
}

const ACTIVITY_TEXT = {
  'attendance.saved': (entry) => (
    <>Attendance saved for <strong>{entry.meta?.class}</strong> · {entry.meta?.module}</>
  ),
  'session.cancelled': (entry) => <>Session cancelled for <strong>{entry.meta?.class}</strong></>,
  'session.rescheduled': (entry) => <>Session rescheduled for <strong>{entry.meta?.class}</strong></>,
  'session.postponed': (entry) => <>Session postponed for <strong>{entry.meta?.class}</strong></>,
  'session.created': (entry) => <>New session scheduled for <strong>{entry.meta?.class}</strong></>,
  'student.created': (entry) => <>Student added: <strong>{entry.meta?.name}</strong></>,
  'student.imported': (entry) => <><strong>{entry.meta?.count}</strong> students imported into {entry.meta?.class}</>,
  'timetable.imported': (entry) => <><strong>{entry.meta?.sessions}</strong> sessions imported for {entry.meta?.class}</>,
  'class.created': (entry) => <>Class created: <strong>{entry.meta?.name}</strong></>,
  'class.archived': (entry) => <>Class status changed: <strong>{entry.meta?.name}</strong></>,
}

function TodaySchedule({ sessions }) {
  if (!sessions?.length) {
    return (
      <EmptyState
        small
        icon={CalendarDays}
        title="No sessions today"
        description="Enjoy the quiet — or schedule a make-up session from the timetable."
        action={<LinkButton to="/teacher/timetable" size="sm" variant="secondary">Open timetable</LinkButton>}
      />
    )
  }
  return (
    <div className="list">
      {sessions.map((session) => {
        const live = session.is_live
        return (
          <Link
            key={session.id}
            to={`/teacher/attendance/${session.id}`}
            className="list-item"
            style={{ textDecoration: 'none' }}
          >
            <span className="date-block" style={live ? { background: 'var(--indigo-50)', borderColor: 'var(--indigo-100)' } : undefined}>
              <span className="db-day" style={live ? { color: 'var(--indigo-800)' } : undefined}>{fmtTime(session.starts_at)}</span>
              <span className="db-month">{fmtTime(session.ends_at)}</span>
            </span>
            <span className="li-main">
              <span className="li-title">{session.module_name}</span>
              <span className="li-sub">{session.class_code} · {session.room}</span>
            </span>
            {live ? <Badge tone="success" dot>Live</Badge> : session.status === 'cancelled' ? <Badge tone="neutral">Cancelled</Badge> : <Badge tone="outline">{session.total} students</Badge>}
          </Link>
        )
      })}
    </div>
  )
}

export default function TeacherDashboard() {
  const auth = useAuthContext()
  const now = useNow(1000)
  const { data, loading, error, reload } = useAsync(
    () => auth.backend.teacherDashboard(),
    [auth.backend, auth.profile?.id],
  )

  if (loading && !data) {
    return (
      <>
        <PageHeader eyebrow="Teacher workspace" title={`${greeting()}, ${auth.profile?.full_name?.split(' ')[0] ?? 'there'}`} subtitle="Loading your teaching day…" />
        <Skeleton style={{ height: 214, borderRadius: 20, marginBottom: 20 }} />
        <div className="stat-grid mb-20">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="sk-card" />)}
        </div>
        <div className="grid grid-2">
          <Card><TableSkeleton rows={4} cols={3} /></Card>
          <Card><TableSkeleton rows={4} cols={3} /></Card>
        </div>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader title="Dashboard" subtitle="Your teaching workspace" />
        <ErrorState title="We could not load your dashboard" message={error.message} onRetry={reload} />
      </>
    )
  }

  const session = data?.current_session ?? data?.next_sessions?.[0] ?? null
  const live = Boolean(data?.current_session)
  const stats = data?.stats ?? {}
  const trend = data?.trend ?? []
  const last = trend[trend.length - 1]
  const previous = trend[trend.length - 2]
  const delta = last && previous ? last.rate - previous.rate : 0
  const remainingSeconds = session
    ? live
      ? Math.max(0, (new Date(session.ends_at) - now) / 1000)
      : Math.max(0, (new Date(session.starts_at) - now) / 1000)
    : 0
  const sessionProgress = session && live
    ? Math.min(100, Math.max(0, ((now - new Date(session.starts_at)) / (new Date(session.ends_at) - new Date(session.starts_at))) * 100))
    : 0
  const marked = session?.marked ?? 0
  const total = session?.total ?? 0

  return (
    <>
      <PageHeader
        eyebrow={fmtDate(now, 'EEEE d MMMM yyyy')}
        title={`${greeting()}, ${auth.profile?.full_name?.split(' ')[0] ?? 'there'}`}
        subtitle={
          live
            ? 'Your session is live. Mark attendance before the room empties.'
            : data?.today?.length
              ? `${data.today.length} session${data.today.length > 1 ? 's' : ''} on your timetable today.`
              : 'No session in progress. Here is what is coming next.'
        }
        actions={
          <>
            <LinkButton to="/teacher/students" variant="secondary" icon={Users} size="sm">Students</LinkButton>
            <LinkButton to="/teacher/reports" variant="secondary" icon={ClipboardCheck} size="sm">Reports</LinkButton>
            <LinkButton to="/teacher/timetable" variant="primary" icon={CalendarDays} size="sm">Timetable</LinkButton>
          </>
        }
      />

      {session ? (
        <div className="hero mb-20">
          <div className="hero-layout">
            <div className="hero-content">
              <div className="hero-eyebrow row gap-8">
                {live ? <span className="status-dot present" style={{ boxShadow: '0 0 0 3px rgba(16,185,129,.22)' }} /> : <Clock size={12} />}
                {live ? 'Session in progress' : 'Next session'} · {session.class_code}
              </div>
              <h2>{session.module_name}</h2>
              <p className="hero-sub">{session.class_name}</p>
              <div className="hero-meta">
                <span className="hero-meta-item"><Clock size={14} /> {fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</span>
                <span className="hero-meta-item"><MapPin size={14} /> {session.room ?? 'Room TBC'}</span>
                <span className="hero-meta-item"><Users size={14} /> {session.total} students</span>
              </div>
              <div className="hero-actions">
                <Link to={`/teacher/attendance/${session.id}`} className="btn btn-primary btn-lg">
                  <ClipboardCheck size={16} /> {session.has_attendance ? 'Continue attendance' : 'Take attendance'}
                </Link>
                <Link to={`/teacher/attendance/${session.id}?method=qr`} className="btn btn-soft">
                  <QrCode size={15} /> Project QR
                </Link>
                <Link to={`/teacher/classes/${session.class_id}`} className="btn btn-ghost">
                  Class roster <ArrowRight size={14} />
                </Link>
              </div>
            </div>
            <div className="hero-side">
              <div className="hero-mini">
                <div className="hm-label">{live ? 'Time remaining' : 'Starts in'}</div>
                <div className="hm-value tabular">{fmtClock(remainingSeconds)}</div>
                <div className="hm-sub">{live ? `Ends at ${fmtTime(session.ends_at)}` : fmtDate(session.starts_at, 'EEE d MMM · HH:mm')}</div>
              </div>
              <div className="hero-mini">
                <div className="hm-label">Attendance so far</div>
                <div className="hm-value">{marked} <span style={{ fontSize: 12, color: '#c7d2fe', fontWeight: 500 }}>/ {total}</span></div>
                <div className="hm-sub">{total ? `${pct(marked, total)}% marked` : 'Not started'}</div>
              </div>
              {live ? (
                <div style={{ height: 3, borderRadius: 99, background: 'rgba(255,255,255,.18)', overflow: 'hidden' }}>
                  <div style={{ width: `${sessionProgress}%`, height: '100%', background: '#34d399', borderRadius: 99 }} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <Card className="mb-20">
          <EmptyState
            icon={CalendarDays}
            title="No session scheduled"
            description="Your next session will appear here automatically once it is added to the timetable."
            action={<LinkButton to="/teacher/timetable" variant="primary" icon={CalendarDays}>Open timetable</LinkButton>}
          />
        </Card>
      )}

      <div className="stat-grid mb-20">
        <StatCard
          label="Attendance rate"
          value={stats.attendance_rate ?? 0}
          unit="%"
          icon={CheckCircle2}
          tone="green"
          trend={delta ? { direction: delta > 0 ? 'up' : 'down', value: `${Math.abs(delta).toFixed(1)} pts` } : null}
          foot="last 30 days"
        />
        <StatCard label="My students" value={stats.students ?? 0} icon={Users} tone="blue" foot={`${stats.classes ?? 0} classes`} />
        <StatCard label="Sessions this week" value={stats.sessions_week ?? 0} icon={CalendarDays} foot={`${stats.late ?? 0} late marks · 30 days`} />
        <StatCard
          label="Students at risk"
          value={stats.at_risk ?? 0}
          icon={TrendingDown}
          tone="rose"
          foot="below 75% attendance"
        />
      </div>

      <div className="grid grid-sidebar mb-20">
        <Card>
          <CardHead
            title="Attendance trend"
            description="Weekly rate across your completed sessions"
            actions={<Badge tone={delta >= 0 ? 'success' : 'danger'} icon={delta >= 0 ? TrendingUp : TrendingDown}>{delta >= 0 ? '+' : ''}{delta.toFixed(1)} pts</Badge>}
          />
          <CardBody>
            {trend.length ? (
              <>
                <div className="row gap-16 mb-12" style={{ alignItems: 'baseline' }}>
                  <span style={{ fontSize: 30, fontWeight: 680, letterSpacing: '-0.04em' }}>{last?.rate ?? 0}%</span>
                  <span className="small muted">week of {last?.label ?? '—'} · {last?.total ?? 0} marks</span>
                </div>
                <AreaChart data={trend} height={200} />
                <div className="chart-legend mt-8">
                  <span className="lg"><span className="swatch" style={{ background: '#3730A3' }} /> Attendance rate</span>
                  <span className="lg muted">Target 75%</span>
                </div>
              </>
            ) : (
              <EmptyState small icon={ClipboardCheck} title="No completed sessions yet" description="Your trend appears after the first register is saved." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHead
            title="Today"
            description={fmtDate(now, 'EEEE d MMMM')}
            actions={<LinkButton to="/teacher/attendance" variant="ghost" size="sm">All sessions</LinkButton>}
          />
          <TodaySchedule sessions={data?.today ?? []} />
        </Card>
      </div>

      <div className="grid grid-even mb-20">
        <Card>
          <CardHead
            title="Upcoming sessions"
            description="Next six sessions on your timetable"
            actions={<LinkButton to="/teacher/timetable" variant="ghost" size="sm">View week</LinkButton>}
          />
          {data?.next_sessions?.length ? (
            <div className="list">
              {data.next_sessions.map((item) => (
                <div key={item.id} className="upcoming-item">
                  <div className={`date-block ${fmtDate(item.starts_at, 'yyyy-MM-dd') === fmtDate(now, 'yyyy-MM-dd') ? 'today' : ''}`}>
                    <div className="db-day">{fmtDate(item.starts_at, 'd')}</div>
                    <div className="db-month">{fmtDate(item.starts_at, 'MMM')}</div>
                  </div>
                  <div className="ui-main">
                    <div className="ui-title">{item.module_name}</div>
                    <div className="ui-sub">{item.class_code} · {item.room}</div>
                  </div>
                  <div className="ui-side">
                    <div className="small strong tabular">{fmtTime(item.starts_at)}</div>
                    <div className="xs muted">{fmtDate(item.starts_at, 'EEE')}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState small icon={CalendarDays} title="Nothing scheduled" description="Add sessions to your weekly timetable." />
          )}
        </Card>

        <Card>
          <CardHead
            title="Students to watch"
            description="Below the 75% institutional threshold"
            actions={<LinkButton to="/teacher/students?risk=at-risk" variant="ghost" size="sm">View all</LinkButton>}
          />
          {data?.at_risk?.length ? (
            <div className="list">
              {data.at_risk.map((student) => (
                <div key={student.id} className="list-item">
                  <Avatar name={student.full_name} size="sm" />
                  <div className="li-main">
                    <div className="li-title">{student.full_name}</div>
                    <div className="li-sub">{student.class_code} · {student.absences} absences</div>
                  </div>
                  <div style={{ width: 92 }}>
                    <div className="row between xs muted mb-4"><span>Rate</span><strong className="danger">{student.rate}%</strong></div>
                    <Progress value={student.rate} tone="rose" label={`${student.full_name} attendance`} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState small icon={CheckCircle2} title="Everyone is on track" description="No student is below the attendance threshold." />
          )}
        </Card>
      </div>

      <div className="grid grid-wide-left">
        <Card>
          <CardHead title="Recent activity" description="Across your classes and the institution" />
          {data?.activity?.length ? (
            <CardBody>
              <div className="timeline">
                {data.activity.map((entry) => {
                  const Icon = ACTIVITY_ICONS[entry.action] ?? Video
                  const render = ACTIVITY_TEXT[entry.action]
                  return (
                    <div key={entry.id} className="timeline-item">
                      <span className="timeline-dot"><Icon size={13} /></span>
                      <div className="timeline-body">
                        <div className="timeline-title">{render ? render(entry) : entry.action}</div>
                        <div className="timeline-time">{entry.actor_name} · {fromNow(entry.created_at)}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </CardBody>
          ) : (
            <EmptyState small icon={ClipboardCheck} title="No activity yet" description="Attendance and schedule changes will appear here." />
          )}
        </Card>

        <Card>
          <CardHead
            title="Notifications"
            description={`${data?.unread ?? 0} unread`}
            actions={<LinkButton to="/teacher/notifications" variant="ghost" size="sm">Open inbox</LinkButton>}
          />
          {data?.notifications?.length ? (
            <div className="list">
              {data.notifications.map((item) => (
                <Link key={item.id} to={item.link ?? '/teacher/notifications'} className="list-item" style={{ textDecoration: 'none' }}>
                  <span className="li-icon" style={!item.read_at ? { background: 'var(--indigo-50)', color: 'var(--indigo-700)', borderColor: 'var(--indigo-100)' } : undefined}>
                    <Clock size={14} />
                  </span>
                  <span className="li-main overflow-hidden">
                    <span className="li-title">{item.title}</span>
                    <span className="li-sub truncate overflow-hidden">{item.body}</span>
                  </span>
                  <span className="li-time">{fromNow(item.created_at)}</span>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState small icon={CheckCircle2} title="Inbox zero" description="You have no notifications right now." />
          )}
        </Card>
      </div>
    </>
  )
}
