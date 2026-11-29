import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ClipboardCheck,
  GraduationCap,
  TrendingDown,
  TrendingUp,
  UserRound,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { ATTENDANCE_THRESHOLD } from '../../lib/constants.js'
import { fmtDate, fmtTime, fromNow } from '../../lib/utils'
import { AreaChart, BarChart, ChartLegend } from '../../components/charts.jsx'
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

const ACTIVITY_TEXT = {
  'attendance.saved': (entry) => <>Attendance saved for <strong>{entry.meta?.class}</strong> · {entry.meta?.module}</>,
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

export default function AdminOverview() {
  const auth = useAuthContext()
  const { data, loading, error, reload } = useAsync(
    () => auth.backend.adminOverview(),
    [auth.backend, auth.profile?.id],
  )

  if (loading && !data) {
    return (
      <>
        <PageHeader eyebrow="Institution" title="Overview" subtitle="Loading institutional attendance…" />
        <div className="stat-grid mb-20">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="sk-card" />)}
        </div>
        <div className="grid grid-sidebar mb-20">
          <Card><Skeleton style={{ height: 260 }} /></Card>
          <Card><Skeleton style={{ height: 260 }} /></Card>
        </div>
        <Card><TableSkeleton rows={6} cols={5} /></Card>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader eyebrow="Institution" title="Overview" />
        <ErrorState title="Could not load the institution overview" message={error.message} onRetry={reload} />
      </>
    )
  }

  const stats = data?.stats ?? {}
  const trend = data?.trend ?? []
  const departments = data?.departments ?? []
  const teachers = data?.teachers ?? []
  const atRisk = data?.at_risk ?? []
  const sessions = data?.recent_sessions ?? []
  const institution = data?.institution ?? auth.institution

  const delta = trend.length > 1 ? (trend[trend.length - 1].rate ?? 0) - (trend[trend.length - 2].rate ?? 0) : 0

  return (
    <>
      <PageHeader
        eyebrow={institution?.name ?? 'Institution'}
        title="Institution overview"
        subtitle={`${institution?.academic_year ?? 'Academic year'} · attendance, teaching load and students needing support.`}
        actions={
          <>
            <LinkButton to="/admin/teachers" variant="secondary" size="sm" icon={GraduationCap}>Teachers</LinkButton>
            <LinkButton to="/admin/reports" variant="primary" size="sm" icon={ClipboardCheck}>Reports</LinkButton>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard
          label="Institution attendance"
          value={stats.attendance_rate ?? 0}
          unit="%"
          icon={CheckCircle2}
          tone="green"
          trend={delta ? { direction: delta > 0 ? 'up' : 'down', value: `${Math.abs(delta).toFixed(1)} pts` } : null}
          foot="completed sessions"
        />
        <StatCard label="Students" value={stats.students ?? 0} icon={Users} tone="blue" foot={`${stats.classes ?? 0} active classes`} />
        <StatCard label="Teachers" value={stats.teachers ?? 0} icon={GraduationCap} foot={`${stats.sessions_today ?? 0} sessions today`} />
        <StatCard
          label="Students at risk"
          value={stats.at_risk ?? 0}
          icon={TrendingDown}
          tone="rose"
          foot={`below ${ATTENDANCE_THRESHOLD}% attendance`}
        />
      </div>

      <div className="grid grid-sidebar mb-20">
        <Card>
          <CardHead
            title="Attendance trend"
            description="Institution-wide rate over the last eight weeks"
            actions={
              <Badge tone={delta >= 0 ? 'success' : 'danger'} icon={delta >= 0 ? TrendingUp : TrendingDown}>
                {delta >= 0 ? '+' : ''}{delta.toFixed(1)} pts
              </Badge>
            }
          />
          <CardBody>
            {trend.length ? (
              <>
                <div className="row gap-16 mb-12" style={{ alignItems: 'baseline' }}>
                  <span style={{ fontSize: 30, fontWeight: 680, letterSpacing: '-0.04em' }}>{stats.attendance_rate ?? 0}%</span>
                  <span className="small muted">{stats.sessions ?? 0} completed sessions · {stats.absences ?? 0} absences</span>
                </div>
                <AreaChart data={trend} height={210} />
                <div className="chart-legend mt-8">
                  <span className="lg"><span className="swatch" style={{ background: '#3730A3' }} /> Attendance rate</span>
                  <span className="lg muted">Target {ATTENDANCE_THRESHOLD}%</span>
                </div>
              </>
            ) : (
              <EmptyState small icon={ClipboardCheck} title="No attendance history yet" description="The trend appears once teachers complete their first registers." />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHead
            title="By department"
            description="Attendance rate across faculties"
            actions={<LinkButton to="/admin/classes" variant="ghost" size="sm">Classes</LinkButton>}
          />
          <CardBody>
            {departments.length ? (
              <>
                <BarChart
                  data={departments.slice(0, 6).map((department) => ({ label: department.name, rate: department.rate }))}
                  height={180}
                  formatValue={(value) => `${value}%`}
                />
                <div className="stack gap-8 mt-12">
                  {departments.slice(0, 4).map((department) => (
                    <div key={department.name} className="row between gap-8">
                      <span className="small truncate" style={{ maxWidth: '65%' }}>{department.name}</span>
                      <span className="small tabular" style={{ color: department.rate >= ATTENDANCE_THRESHOLD ? 'var(--emerald-700)' : 'var(--rose-700)' }}>
                        {department.rate}%
                      </span>
                    </div>
                  ))}
                </div>
                <ChartLegend items={[{ label: 'Department attendance rate', color: '#3730A3' }]} />
              </>
            ) : (
              <EmptyState small icon={Building2} title="No departments yet" description="Create classes to build department reporting." />
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-even mb-20">
        <Card>
          <CardHead
            title="Teaching staff"
            description="Attendance performance this term"
            actions={<LinkButton to="/admin/teachers" variant="ghost" size="sm">Manage</LinkButton>}
          />
          {teachers.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Teacher</th>
                    <th className="num">Classes</th>
                    <th className="num">Students</th>
                    <th>Rate</th>
                  </tr>
                </thead>
                <tbody>
                  {teachers.slice(0, 6).map((teacher) => (
                    <tr key={teacher.id}>
                      <td>
                        <div className="row gap-8">
                          <Avatar name={teacher.full_name} size="xs" />
                          <div>
                            <div className="cell-strong">{teacher.full_name}</div>
                            <div className="cell-sub">{teacher.department ?? '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="num">{teacher.classes}</td>
                      <td className="num">{teacher.students}</td>
                      <td style={{ width: 130 }}>
                        <div className="meter-row">
                          <Progress value={teacher.rate} tone={teacher.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={`${teacher.full_name} attendance`} />
                          <span className="meter-val">{teacher.rate}%</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState small icon={GraduationCap} title="No teachers yet" description="Invite teaching staff to start tracking attendance." />
          )}
        </Card>

        <Card>
          <CardHead
            title="Students needing support"
            description="Lowest attendance rates across the institution"
            actions={<LinkButton to="/admin/students?risk=at-risk" variant="ghost" size="sm">View all</LinkButton>}
          />
          {atRisk.length ? (
            <div className="list">
              {atRisk.map((student) => (
                <Link key={student.id} to={`/admin/students?q=${encodeURIComponent(student.student_number ?? student.full_name)}`} className="list-item" style={{ textDecoration: 'none' }}>
                  <Avatar name={student.full_name} size="sm" />
                  <div className="li-main">
                    <div className="li-title">{student.full_name}</div>
                    <div className="li-sub">{student.class_code} · {student.absences} absences</div>
                  </div>
                  <div style={{ width: 92 }}>
                    <div className="row between xs muted mb-4"><span>Rate</span><strong className="danger">{student.rate}%</strong></div>
                    <Progress value={student.rate} tone="rose" label={`${student.full_name} attendance`} />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <EmptyState small icon={CheckCircle2} title="Everyone is on track" description="No student is below the institutional threshold." />
          )}
        </Card>
      </div>

      <div className="grid grid-wide-left">
        <Card>
          <CardHead
            title="Recent sessions"
            description="Latest completed and cancelled classes"
            actions={<LinkButton to="/admin/attendance" variant="ghost" size="sm">All sessions</LinkButton>}
          />
          {sessions.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Class</th>
                    <th>Teacher</th>
                    <th className="num">Attendance</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((session) => (
                    <tr key={session.id}>
                      <td>
                        <div className="cell-strong">{session.module_name}</div>
                        <div className="cell-sub">{fmtDate(session.starts_at, 'EEE d MMM')} · {fmtTime(session.starts_at)}</div>
                      </td>
                      <td><Badge tone="outline">{session.class_code}</Badge></td>
                      <td className="small">{session.teacher_name}</td>
                      <td className="num">{session.has_attendance ? `${session.attendance_rate}%` : '—'}</td>
                      <td>
                        <Badge tone={session.status === 'completed' ? 'success' : session.status === 'cancelled' ? 'neutral' : 'warning'}>
                          {session.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState small icon={CalendarCheck2} title="No sessions yet" description="Scheduled sessions will appear here as they complete." />
          )}
        </Card>

        <Card>
          <CardHead title="Institution activity" description="Recent changes across ClassTrack" />
          {data?.activity?.length ? (
            <CardBody>
              <div className="timeline">
                {data.activity.map((entry) => {
                  const render = ACTIVITY_TEXT[entry.action]
                  return (
                    <div key={entry.id} className="timeline-item">
                      <span className="timeline-dot"><UserRound size={13} /></span>
                      <div className="timeline-body">
                        <div className="timeline-title">{render ? render(entry) : entry.action}</div>
                        <div className="timeline-time">{entry.actor_name} · {fromNow(entry.created_at)}</div>
                      </div>
                    </div>
                  )
                })}
              </div>
              <Link to="/admin/attendance" className="row gap-6 small mt-12" style={{ textDecoration: 'none', color: 'var(--indigo-700)' }}>
                Open attendance monitoring <ArrowRight size={13} />
              </Link>
            </CardBody>
          ) : (
            <EmptyState small icon={AlertTriangle} title="No activity yet" description="Attendance and schedule changes will appear here." />
          )}
        </Card>
      </div>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">
          <Building2 size={12} style={{ verticalAlign: -1 }} /> {institution?.name} · {institution?.city}, {institution?.country}
        </span>
        <span className="xs muted-2">Updated {fromNow(new Date())} · {Math.round((stats.sessions ?? 0) / Math.max(1, stats.classes ?? 1))} sessions per class</span>
      </div>
    </>
  )
}
