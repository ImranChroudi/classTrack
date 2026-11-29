import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  UsersRound,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { CLASS_TONE } from '../../lib/constants.js'
import { fmtDate, fmtTime } from '../../lib/utils'
import { AreaChart } from '../../components/charts.jsx'
import { ClassFormModal, ModuleFormModal, StudentFormModal } from '../../components/Forms'
import { StudentDrawer } from '../../components/StudentDrawer'
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  ConfirmDialog,
  DefinitionList,
  EmptyState,
  ErrorState,
  IconButton,
  LinkButton,
  PageHeader,
  Progress,
  SearchInput,
  SessionStatusBadge,
  Skeleton,
  StatCard,
  TableSkeleton,
  useToast,
} from '../../components/ui'

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'students', label: 'Students' },
  { key: 'modules', label: 'Modules' },
  { key: 'sessions', label: 'Sessions' },
]

export default function ClassDetail() {
  const { classId } = useParams()
  const auth = useAuthContext()
  const navigate = useNavigate()
  const toast = useToast()
  const isAdmin = auth.profile?.role === 'admin'
  const base = isAdmin ? '/admin' : '/teacher'
  const [tab, setTab] = useState('overview')
  const [studentQuery, setStudentQuery] = useState('')
  const [classFormOpen, setClassFormOpen] = useState(false)
  const [moduleFormOpen, setModuleFormOpen] = useState(false)
  const [editingModule, setEditingModule] = useState(null)
  const [deletingModule, setDeletingModule] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [studentFormOpen, setStudentFormOpen] = useState(false)
  const [editingStudent, setEditingStudent] = useState(null)
  const [drawerStudent, setDrawerStudent] = useState(null)

  const { data, loading, error, reload } = useAsync(
    () => auth.backend.getClass(classId),
    [classId, auth.backend, auth.profile?.id],
  )

  const teachers = useAsync(
    () => (isAdmin ? auth.backend.listTeachers() : Promise.resolve([])),
    [auth.backend, isAdmin],
    { immediate: isAdmin, initialData: [] },
  )

  const klass = data?.klass
  const roster = data?.roster ?? []
  const modules = data?.modules ?? []
  const sessions = data?.sessions ?? []
  const trend = data?.trend ?? []

  const atRisk = useMemo(
    () => roster.filter((student) => student.sessions_count >= 3 && student.attendance_rate < 75),
    [roster],
  )

  const filteredRoster = useMemo(() => {
    const term = studentQuery.trim().toLowerCase()
    if (!term) return roster
    return roster.filter(
      (student) =>
        student.full_name.toLowerCase().includes(term) ||
        student.student_number.toLowerCase().includes(term) ||
        student.email.toLowerCase().includes(term),
    )
  }, [roster, studentQuery])

  const moduleStats = useMemo(
    () =>
      modules.map((module) => {
        const related = sessions.filter((session) => session.module_id === module.id && session.has_attendance)
        const rate = related.length
          ? Math.round(related.reduce((total, session) => total + session.attendance_rate, 0) / related.length)
          : null
        return { ...module, rate, recent: related.length }
      }),
    [modules, sessions],
  )

  const removeModule = async () => {
    if (!deletingModule) return
    setDeleteBusy(true)
    try {
      await auth.backend.deleteModule(deletingModule.id)
      toast.success('Module removed', deletingModule.name)
      setDeletingModule(null)
      reload()
    } catch (deleteError) {
      toast.error('Could not remove module', deleteError.message)
    } finally {
      setDeleteBusy(false)
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader title="Class details" subtitle="Loading roster and sessions…" />
        <Skeleton style={{ height: 120, borderRadius: 16, marginBottom: 20 }} />
        <div className="stat-grid mb-20">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="sk-card" />)}</div>
        <Card><TableSkeleton rows={6} cols={4} /></Card>
      </>
    )
  }

  if (error) {
    return (
      <>
        <PageHeader back={{ to: `${base}/classes`, label: 'Back to classes' }} title="Class details" />
        <ErrorState title="Could not load this class" message={error.message} onRetry={reload} />
      </>
    )
  }

  if (!klass) {
    return (
      <Card>
        <EmptyState icon={BookOpen} title="Class not found" description="It may have been archived or removed." action={<LinkButton to={`${base}/classes`} variant="primary">Back to classes</LinkButton>} />
      </Card>
    )
  }

  const tone = CLASS_TONE[klass.color] ?? CLASS_TONE.indigo

  return (
    <>
      <PageHeader
        back={{ to: `${base}/classes`, label: 'Back to classes' }}
        eyebrow={`${klass.department} · ${klass.level}`}
        title={klass.name}
        subtitle={`${klass.students_count} students · ${klass.modules_count} modules · ${klass.academic_year ?? '2026–2027'}`}
        actions={
          <>
            <Button variant="secondary" icon={Pencil} size="sm" onClick={() => setClassFormOpen(true)}>Edit class</Button>
            <LinkButton to={`${base}/timetable?class=${klass.id}`} variant="secondary" icon={CalendarDays} size="sm">Timetable</LinkButton>
            <Button variant="primary" icon={Plus} size="sm" onClick={() => { setEditingModule(null); setModuleFormOpen(true) }}>Add module</Button>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Students" value={klass.students_count} icon={Users} foot={`${klass.status === 'active' ? 'Active' : 'Archived'} class`} />
        <StatCard label="Attendance rate" value={klass.attendance_rate} unit="%" icon={CheckCircle2} tone="green" foot={`${klass.completed_sessions} completed sessions`} />
        <StatCard label="Modules" value={klass.modules_count} icon={BookOpen} tone="blue" foot={`${sessions.length} recent sessions`} />
        <StatCard label="At-risk students" value={atRisk.length} icon={UsersRound} tone="rose" foot="below 75% attendance" />
      </div>

      <div className="tabs mb-20">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`tab ${tab === item.key ? 'active' : ''}`}
            onClick={() => setTab(item.key)}
          >
            {item.label}
            {item.key === 'students' ? <span className="tab-count">{roster.length}</span> : null}
            {item.key === 'modules' ? <span className="tab-count">{modules.length}</span> : null}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <>
          <div className="grid grid-sidebar mb-20">
            <Card>
              <CardHead title="Attendance trend" description="Weekly rate for this class" actions={<Badge tone="primary" style={{ background: tone.bg, color: tone.fg, borderColor: tone.border }}>{klass.code}</Badge>} />
              <CardBody>
                {trend.length ? (
                  <>
                    <div className="row gap-16 mb-8" style={{ alignItems: 'baseline' }}>
                      <span style={{ fontSize: 28, fontWeight: 680, letterSpacing: '-0.04em' }}>{klass.attendance_rate}%</span>
                      <span className="small muted">overall · {klass.absent} absences · {klass.late} late marks</span>
                    </div>
                    <AreaChart data={trend} height={190} color={tone.fg} />
                  </>
                ) : (
                  <EmptyState small icon={ClipboardCheck} title="No trend yet" description="Complete a session to start the trend." />
                )}
              </CardBody>
            </Card>

            <Card>
              <CardHead title="Class details" />
              <CardBody>
                <DefinitionList
                  items={[
                    { label: 'Code', value: <span className="mono strong">{klass.code}</span> },
                    { label: 'Teacher', value: klass.teacher_name },
                    { label: 'Department', value: klass.department },
                    { label: 'Level', value: klass.level },
                    { label: 'Default room', value: klass.room ?? '—' },
                    { label: 'Academic year', value: klass.academic_year ?? '2026–2027' },
                  ]}
                />
              </CardBody>
            </Card>
          </div>

          <div className="grid grid-even">
            <Card>
              <CardHead title="Module performance" description="Average rate across recent sessions" />
              {moduleStats.length ? (
                <CardBody className="stack gap-14">
                  {moduleStats.map((module) => (
                    <div key={module.id}>
                      <div className="row between mb-4">
                        <span className="small strong">{module.name}</span>
                        <span className="small tabular" style={{ color: module.rate == null ? 'var(--muted-2)' : module.rate >= 75 ? 'var(--emerald-700)' : 'var(--rose-700)' }}>
                          {module.rate == null ? 'No data' : `${module.rate}%`}
                        </span>
                      </div>
                      <Progress value={module.rate ?? 0} tone={(module.rate ?? 0) >= 75 ? 'green' : 'rose'} label={module.name} />
                    </div>
                  ))}
                </CardBody>
              ) : (
                <EmptyState small icon={BookOpen} title="No modules" description="Add modules so sessions can be scheduled." />
              )}
            </Card>

            <Card>
              <CardHead title="Recent sessions" actions={<Button variant="ghost" size="sm" onClick={() => setTab('sessions')}>View all</Button>} />
              {sessions.length ? (
                <div className="list">
                  {sessions.slice(0, 5).map((session) => (
                    <div key={session.id} className="list-item">
                      <span className="date-block">
                        <span className="db-day">{fmtDate(session.starts_at, 'd')}</span>
                        <span className="db-month">{fmtDate(session.starts_at, 'MMM')}</span>
                      </span>
                      <span className="li-main">
                        <span className="li-title">{session.module_name}</span>
                        <span className="li-sub">{fmtTime(session.starts_at)} · {session.room}</span>
                      </span>
                      <SessionStatusBadge status={session.status} />
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState small icon={CalendarDays} title="No sessions" description="Build the timetable for this class." action={<LinkButton to={`${base}/timetable?class=${klass.id}`} size="sm" variant="secondary">Open timetable</LinkButton>} />
              )}
            </Card>
          </div>
        </>
      ) : null}

      {tab === 'students' ? (
        <Card>
          <div className="table-toolbar">
            <SearchInput value={studentQuery} onChange={setStudentQuery} placeholder="Search roster…" className="grow" />
            <Button variant="secondary" size="sm" icon={UsersRound} onClick={() => navigate(`/teacher/students?import=1&class=${klass.id}`)}>Import</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditingStudent(null); setStudentFormOpen(true) }}>Add student</Button>
          </div>
          {filteredRoster.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Attendance</th>
                    <th className="num">Absences</th>
                    <th className="num">Late</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {filteredRoster.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <button type="button" className="cell-person" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left' }} onClick={() => setDrawerStudent(student.id)}>
                          <Avatar name={student.full_name} size="sm" />
                          <span>
                            <span className="cp-name" style={{ display: 'block' }}>{student.full_name}</span>
                            <span className="cp-sub">{student.student_number}</span>
                          </span>
                        </button>
                      </td>
                      <td style={{ width: 160 }}>
                        <div className="meter-row">
                          <Progress value={student.attendance_rate} tone={student.attendance_rate >= 75 ? 'green' : 'rose'} label={`${student.full_name} attendance`} />
                          <span className="meter-val" style={{ color: student.attendance_rate >= 75 ? 'var(--emerald-700)' : 'var(--rose-700)' }}>{student.attendance_rate}%</span>
                        </div>
                      </td>
                      <td className="num">{student.absent}</td>
                      <td className="num">{student.late}</td>
                      <td><Badge tone={student.status === 'active' ? 'success' : 'neutral'}>{student.status === 'active' ? 'Active' : 'Suspended'}</Badge></td>
                      <td>
                        <div className="actions">
                          <IconButton label={`Edit ${student.full_name}`} icon={Pencil} onClick={() => { setEditingStudent(student); setStudentFormOpen(true) }} />
                          <IconButton label={`View ${student.full_name}`} icon={ArrowRight} onClick={() => setDrawerStudent(student.id)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={studentQuery ? Search : Users}
              title={studentQuery ? 'No students match' : 'This roster is empty'}
              description={studentQuery ? 'Try a different name or student number.' : 'Add students manually or import an Excel/CSV list.'}
              action={<Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditingStudent(null); setStudentFormOpen(true) }}>Add student</Button>}
            />
          )}
        </Card>
      ) : null}

      {tab === 'modules' ? (
        <Card>
          <div className="table-toolbar">
            <div className="grow">
              <h3>Modules</h3>
              <div className="small muted">Credits, hours and teacher assignment.</div>
            </div>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditingModule(null); setModuleFormOpen(true) }}>Add module</Button>
          </div>
          {modules.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Module</th>
                    <th>Teacher</th>
                    <th className="num">Credits</th>
                    <th className="num">Hours</th>
                    <th>Recent rate</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {moduleStats.map((module) => (
                    <tr key={module.id}>
                      <td>
                        <div className="cell-strong">{module.name}</div>
                        <div className="cell-sub mono">{module.code}</div>
                      </td>
                      <td>{module.teacher_name}</td>
                      <td className="num">{module.credits}</td>
                      <td className="num">{module.hours}</td>
                      <td style={{ width: 140 }}>
                        {module.rate == null ? (
                          <span className="xs muted">No sessions</span>
                        ) : (
                          <div className="meter-row">
                            <Progress value={module.rate} tone={module.rate >= 75 ? 'green' : 'rose'} />
                            <span className="meter-val">{module.rate}%</span>
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="actions">
                          <IconButton label={`Edit ${module.name}`} icon={Pencil} onClick={() => { setEditingModule(module); setModuleFormOpen(true) }} />
                          <IconButton label={`Delete ${module.name}`} icon={Trash2} onClick={() => setDeletingModule(module)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={Layers} title="No modules yet" description="Modules connect sessions, attendance and reports." action={<Button variant="primary" size="sm" icon={Plus} onClick={() => setModuleFormOpen(true)}>Add module</Button>} />
          )}
        </Card>
      ) : null}

      {tab === 'sessions' ? (
        <Card>
          <CardHead title="Recent sessions" description="The 12 most recent sessions for this class" actions={<LinkButton to={`${base}/timetable?class=${klass.id}`} size="sm" variant="secondary" icon={CalendarDays}>Timetable</LinkButton>} />
          {sessions.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Module</th>
                    <th>Room</th>
                    <th>Status</th>
                    <th className="num">Attendance</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((session) => (
                    <tr key={session.id}>
                      <td>
                        <div className="cell-strong">{fmtDate(session.starts_at, 'EEE d MMM')}</div>
                        <div className="cell-sub">{fmtTime(session.starts_at)} – {fmtTime(session.ends_at)}</div>
                      </td>
                      <td>{session.module_name}</td>
                      <td>{session.room ?? '—'}</td>
                      <td><SessionStatusBadge status={session.status} /></td>
                      <td className="num">{session.has_attendance ? `${session.attendance_rate}%` : '—'}</td>
                      <td>
                        <div className="actions">
                          <Link
                            to={isAdmin ? `/admin/attendance?session=${session.id}` : `/teacher/attendance/${session.id}`}
                            className="btn btn-secondary btn-sm"
                          >
                            {isAdmin ? 'View' : 'Open'}
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState icon={CalendarDays} title="No sessions" description="Sessions appear once the weekly timetable is published." />
          )}
        </Card>
      ) : null}

      <ClassFormModal
        open={classFormOpen}
        onClose={() => setClassFormOpen(false)}
        initial={klass}
        classId={klass.id}
        teachers={isAdmin ? teachers.data : null}
        onSaved={reload}
      />

      <ModuleFormModal
        open={moduleFormOpen}
        onClose={() => setModuleFormOpen(false)}
        classId={klass.id}
        initial={editingModule}
        moduleId={editingModule?.id}
        teachers={isAdmin ? teachers.data : null}
        onSaved={reload}
      />

      <StudentFormModal
        open={studentFormOpen}
        onClose={() => setStudentFormOpen(false)}
        initial={editingStudent}
        studentId={editingStudent?.id}
        classes={[klass]}
        defaultClassId={klass.id}
        onSaved={reload}
      />

      <StudentDrawer
        studentId={drawerStudent}
        open={Boolean(drawerStudent)}
        onClose={() => setDrawerStudent(null)}
        onEdit={(student) => {
          setDrawerStudent(null)
          setEditingStudent(student)
          setStudentFormOpen(true)
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingModule)}
        onClose={() => setDeletingModule(null)}
        onConfirm={removeModule}
        loading={deleteBusy}
        title="Delete this module?"
        description={
          deletingModule
            ? `${deletingModule.name} will be removed from ${klass.code}. Modules with existing sessions cannot be deleted.`
            : ''
        }
        confirmLabel="Delete module"
        icon={Trash2}
      />
    </>
  )
}
