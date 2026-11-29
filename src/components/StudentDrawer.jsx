import { useMemo } from 'react'
import { CalendarDays, Mail, Pencil, Phone, UserX } from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import { fmtDate, fmtTime, pct } from '../lib/utils'
import {
  Avatar,
  Badge,
  Button,
  DefinitionList,
  Drawer,
  EmptyState,
  ErrorState,
  Progress,
  Skeleton,
  StatusBadge,
  TableSkeleton,
} from './ui'

export function StudentDrawer({ studentId, open, onClose, onEdit }) {
  const auth = useAuthContext()
  const { data, loading, error, reload } = useAsync(
    () => (studentId ? auth.backend.getStudent(studentId) : Promise.resolve(null)),
    [studentId, auth.backend],
    { immediate: Boolean(studentId) },
  )

  const student = data?.student
  const history = data?.history ?? []
  const stats = useMemo(() => {
    const counts = { present: 0, absent: 0, late: 0, excused: 0 }
    history.forEach((item) => {
      if (counts[item.status] != null) counts[item.status] += 1
    })
    const total = history.length
    return { ...counts, total, rate: total ? pct(counts.present + counts.late + counts.excused, total) : 0 }
  }, [history])

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Student record"
      description="Attendance history and academic identity."
      width={540}
      footer={
        student ? (
          <div className="row gap-8" style={{ justifyContent: 'space-between' }}>
            <span className="xs muted">Student since {fmtDate(student.created_at, 'MMM yyyy')}</span>
            <Button variant="secondary" icon={Pencil} onClick={() => onEdit?.(student)}>Edit student</Button>
          </div>
        ) : null
      }
    >
      {loading ? (
        <div>
          <Skeleton style={{ height: 64, borderRadius: 12 }} />
          <div className="grid grid-2 mt-16">
            <Skeleton className="sk-card" />
            <Skeleton className="sk-card" />
          </div>
          <div className="mt-16"><TableSkeleton rows={5} cols={3} /></div>
        </div>
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : !student ? (
        <EmptyState icon={UserX} title="Student not found" description="This record may have been removed." />
      ) : (
        <>
          <div className="row gap-12">
            <Avatar name={student.full_name} size="lg" />
            <div className="grow">
              <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: 16 }}>{student.full_name}</h3>
                <Badge tone={student.status === 'active' ? 'success' : 'neutral'}>{student.status === 'active' ? 'Active' : 'Suspended'}</Badge>
              </div>
              <div className="small muted mono">{student.student_number}</div>
              <div className="xs muted">{student.class_code} · {student.program}</div>
            </div>
          </div>

          <div className="grid grid-3 mt-20" style={{ gap: 10 }}>
            <div className="counter present">
              <div className="c-label">Attendance</div>
              <div className="c-value">{stats.rate}%</div>
            </div>
            <div className="counter absent">
              <div className="c-label">Absences</div>
              <div className="c-value">{stats.absent}</div>
            </div>
            <div className="counter late">
              <div className="c-label">Late</div>
              <div className="c-value">{stats.late}</div>
            </div>
          </div>

          <div className="panel-soft mt-16">
            <div className="row between small mb-8">
              <span className="muted">Overall attendance</span>
              <strong>{stats.rate}% <span className="muted" style={{ fontWeight: 400 }}>({stats.total} records)</span></strong>
            </div>
            <Progress value={stats.rate} tone={stats.rate >= 75 ? 'green' : 'rose'} large />
          </div>

          <div className="mt-20">
            <DefinitionList
              items={[
                { label: 'Email', value: <span className="row gap-6"><Mail size={12} className="muted" /> {student.email}</span> },
                { label: 'Phone', value: student.phone ? <span className="row gap-6"><Phone size={12} className="muted" /> {student.phone}</span> : '—' },
                { label: 'Level', value: student.level ?? '—' },
                { label: 'Program', value: student.program ?? '—' },
              ]}
            />
          </div>

          <div className="row between mt-24 mb-10">
            <h4>Attendance history</h4>
            <Badge tone="outline">{history.length} records</Badge>
          </div>

          {history.length ? (
            <div className="stack gap-0" style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
              {history.slice(0, 14).map((item) => (
                <div key={item.id} className="row gap-10" style={{ padding: '9px 12px', borderBottom: '1px solid var(--line)' }}>
                  <div className="date-block" style={{ width: 36 }}>
                    <div className="db-day" style={{ fontSize: 13 }}>{fmtDate(item.starts_at, 'd')}</div>
                    <div className="db-month">{fmtDate(item.starts_at, 'MMM')}</div>
                  </div>
                  <div className="grow" style={{ minWidth: 0 }}>
                    <div className="small strong truncate">{item.module_name}</div>
                    <div className="xs muted">{fmtTime(item.starts_at)} · {item.teacher_name}</div>
                    {item.note ? <div className="xs warning truncate">{item.note}</div> : null}
                  </div>
                  <StatusBadge status={item.status} />
                </div>
              ))}
              {history.length > 14 ? (
                <div className="row gap-6 xs muted" style={{ padding: 10, justifyContent: 'center' }}>
                  <CalendarDays size={12} /> Showing the 14 most recent records
                </div>
              ) : null}
            </div>
          ) : (
            <EmptyState
              small
              icon={CalendarDays}
              title="No attendance yet"
              description="History appears after the first session is marked."
            />
          )}
        </>
      )}
    </Drawer>
  )
}
