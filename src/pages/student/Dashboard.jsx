import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  QrCode,
  TrendingDown,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { ATTENDANCE_THRESHOLD } from '../../lib/constants.js'
import { fmtDate, fmtTime, pct } from '../../lib/utils'

import {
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
  StatusBadge,
  TableSkeleton,
} from '../../components/ui'
import { Donut } from '../../components/charts.jsx'

export default function StudentDashboard() {
  const auth = useAuthContext()
  const { data, loading, error, reload } = useAsync(
    () => auth.backend.studentDashboard(),
    [auth.backend, auth.profile?.id],
  )

  if (loading && !data) {
    return (
      <>
        <PageHeader eyebrow="Student workspace" title="My attendance" subtitle="Loading your academic record…" />
        <Skeleton style={{ height: 180, borderRadius: 20, marginBottom: 20 }} />
        <div className="stat-grid mb-20">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="sk-card" />)}
        </div>
        <Card><TableSkeleton rows={6} cols={4} /></Card>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader eyebrow="Student workspace" title="My attendance" />
        <ErrorState title="Could not load your attendance" message={error.message} onRetry={reload} />
      </>
    )
  }

  const student = data?.student ?? {}
  const stats = data?.stats ?? {}
  const history = data?.history ?? []
  const modules = data?.by_module ?? []
  const upcoming = data?.upcoming ?? []
  const klass = data?.class

  const atRisk = stats.sessions > 0 && stats.rate < ATTENDANCE_THRESHOLD

  const segments = [
    { label: 'Present', value: stats.present ?? 0, color: '#10B981' },
    { label: 'Late', value: stats.late ?? 0, color: '#F59E0B' },
    { label: 'Excused', value: stats.excused ?? 0, color: '#3B82F6' },
    { label: 'Absent', value: stats.absent ?? 0, color: '#F43F5E' },
  ]

  return (
    <>
      <PageHeader
        eyebrow={`${student.class_code ?? 'Student'} · ${student.program ?? 'Programme'}`}
        title={`Hello, ${(student.full_name ?? auth.profile?.full_name ?? 'student').split(' ')[0]}`}
        subtitle="Your attendance record, module by module, with everything your teachers have marked."
        actions={
          <>
            <LinkButton to="/student/check-in" variant="secondary" size="sm" icon={QrCode}>Scan QR</LinkButton>
            <LinkButton to="/student/settings" variant="ghost" size="sm">Settings</LinkButton>
          </>
        }
      />

      <div className="hero mb-20">
        <div className="hero-layout">
          <div className="hero-content">
            <div className="hero-eyebrow row gap-8">
              <span className={`status-dot ${atRisk ? 'absent' : 'present'}`} style={{ boxShadow: '0 0 0 3px rgba(255,255,255,.16)' }} />
              {atRisk ? 'Attendance below threshold' : 'Attendance on track'}
            </div>
            <h2>{student.full_name}</h2>
            <p className="hero-sub">{student.student_number} · {klass?.name ?? student.class_name}</p>
            <div className="hero-meta">
              <span className="hero-meta-item"><Users size={14} /> {klass?.teacher_name ?? 'Class teacher'}</span>
              <span className="hero-meta-item"><BookOpen size={14} /> {modules.length} modules</span>
              <span className="hero-meta-item"><CalendarDays size={14} /> {stats.sessions ?? 0} marked sessions</span>
            </div>
            <div className="hero-actions">
              <Link to="/student/check-in" className="btn btn-primary btn-lg"><QrCode size={16} /> Check in to a session</Link>
              <Link to="/student/settings" className="btn btn-soft">My profile</Link>
            </div>
          </div>
          <div className="hero-side">
            <div className="hero-mini">
              <div className="hm-label">Attendance rate</div>
              <div className="hm-value">{stats.rate ?? 0}%</div>
              <div className="hm-sub">target {ATTENDANCE_THRESHOLD}%</div>
            </div>
            <div className="hero-mini">
              <div className="hm-label">Absences</div>
              <div className="hm-value">{stats.absent ?? 0}</div>
              <div className="hm-sub">{stats.late ?? 0} late arrivals</div>
            </div>
          </div>
        </div>
      </div>

      {atRisk ? (
        <div className="notice notice-warning mb-20">
          <AlertTriangle size={16} />
          <div>
            <strong>Your attendance is below the institutional threshold.</strong> Talk to your teacher or the administration
            before the end of the semester. Every future session counts.
          </div>
        </div>
      ) : null}

      <div className="stat-grid mb-20">
        <StatCard label="Attendance rate" value={stats.rate ?? 0} unit="%" icon={CheckCircle2} tone="green" foot="all marked sessions" />
        <StatCard label="Sessions marked" value={stats.sessions ?? 0} icon={CalendarDays} tone="blue" foot={`${stats.present ?? 0} present`} />
        <StatCard label="Absences" value={stats.absent ?? 0} icon={TrendingDown} tone="rose" foot={`${stats.excused ?? 0} excused`} />
        <StatCard label="Late arrivals" value={stats.late ?? 0} icon={Clock} tone="amber" foot="after the start time" />
      </div>

      <div className="grid grid-sidebar mb-20">
        <Card>
          <CardHead title="Attendance history" description="Most recent sessions, newest first" />
          {history.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Session</th>
                    <th>Teacher</th>
                    <th>Status</th>
                    <th>Note</th>
                  </tr>
                </thead>
                <tbody>
                  {history.slice(0, 14).map((entry) => (
                    <tr key={entry.id}>
                      <td>
                        <div className="cell-strong">{entry.module_name}</div>
                        <div className="cell-sub">{fmtDate(entry.starts_at, 'EEE d MMM yyyy')} · {fmtTime(entry.starts_at)}</div>
                      </td>
                      <td className="small">{entry.teacher_name}</td>
                      <td>
                        <StatusBadge status={entry.status} />
                        {entry.status === 'late' && entry.minutes_late ? (
                          <div className="cell-sub">{entry.minutes_late} min late</div>
                        ) : null}
                      </td>
                      <td className="small muted truncate" style={{ maxWidth: 200 }}>{entry.note ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              small
              icon={CheckCircle2}
              title="No attendance yet"
              description="Your record appears here after your first marked session."
            />
          )}
        </Card>

        <div className="stack gap-16">
          <Card>
            <CardHead title="Status breakdown" description="Across every marked session" />
            <CardBody>
              <div className="row gap-18" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                <Donut segments={segments} centerValue={`${stats.rate ?? 0}%`} centerLabel="Attending" size={132} />
                <div className="stack gap-7 grow">
                  {segments.map((segment) => (
                    <div key={segment.label} className="row between">
                      <span className="row gap-6 small">
                        <span className="swatch" style={{ background: segment.color, width: 8, height: 8, borderRadius: 99 }} />
                        {segment.label}
                      </span>
                      <span className="small tabular"><strong>{segment.value}</strong> <span className="muted">({pct(segment.value, stats.sessions)}%)</span></span>
                    </div>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHead title="Upcoming sessions" description="On your class timetable" />
            {upcoming.length ? (
              <div className="list">
                {upcoming.map((session) => (
                  <div key={session.id} className="list-item">
                    <span className="date-block">
                      <span className="db-day">{fmtDate(session.starts_at, 'd')}</span>
                      <span className="db-month">{fmtDate(session.starts_at, 'MMM')}</span>
                    </span>
                    <span className="li-main">
                      <span className="li-title">{session.module_name}</span>
                      <span className="li-sub">{fmtTime(session.starts_at)}–{fmtTime(session.ends_at)} · {session.room ?? 'Room TBC'}</span>
                    </span>
                    <Badge tone="outline">{session.class_code}</Badge>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState small icon={CalendarDays} title="Nothing scheduled" description="Your next sessions will appear here." />
            )}
          </Card>
        </div>
      </div>

      <Card>
        <CardHead title="By module" description="Where attendance is strongest and where it needs attention" />
        <CardBody>
          {modules.length ? (
            <div className="grid grid-even" style={{ gap: 18 }}>
              {modules.map((module) => (
                <div key={module.id}>
                  <div className="row between mb-4">
                    <div>
                      <div className="small strong">{module.name}</div>
                      <div className="xs muted mono">{module.code} · {module.total} sessions</div>
                    </div>
                    <span className="small tabular" style={{ color: module.rate >= ATTENDANCE_THRESHOLD ? 'var(--emerald-700)' : 'var(--rose-700)' }}>
                      {module.rate}%
                    </span>
                  </div>
                  <Progress value={module.rate} tone={module.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={`${module.name} attendance`} />
                  <div className="row gap-10 xs muted mt-4">
                    <span>{module.absent} absences</span>
                    <span>{module.late} late</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState small icon={BookOpen} title="No modules yet" description="Module attendance appears once your class has a timetable." />
          )}
        </CardBody>
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">
          <MapPin size={12} style={{ verticalAlign: -1 }} /> {klass?.room ?? 'Campus'} · {auth.institution?.name}
        </span>
        <span className="xs muted-2">Records are updated by your teachers. Contact them to correct an absence.</span>
      </div>
    </>
  )
}
