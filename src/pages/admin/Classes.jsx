import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Layers,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useDebounced } from '../../lib/hooks'
import { ATTENDANCE_THRESHOLD, CLASS_TONE, DEPARTMENTS } from '../../lib/constants.js'
import { ClassFormModal } from '../../components/Forms'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  PageHeader,
  Pagination,
  Progress,
  SearchInput,
  Select,
  StatCard,
  TableSkeleton,
} from '../../components/ui'

const PAGE_SIZE = 12

export default function AdminClasses() {
  const auth = useAuthContext()
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query, 220)
  const [department, setDepartment] = useState('')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)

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

  const all = useMemo(() => {
    const term = debounced.trim().toLowerCase()
    return (classes.data ?? []).filter((klass) => {
      if (department && klass.department !== department) return false
      if (!term) return true
      return `${klass.code} ${klass.name} ${klass.teacher_name} ${klass.department}`.toLowerCase().includes(term)
    })
  }, [classes.data, debounced, department])

  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const pageRows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [debounced, department])

  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])

  const stats = useMemo(() => {
    const students = all.reduce((total, klass) => total + klass.students_count, 0)
    const rate = all.length ? Math.round(all.reduce((total, klass) => total + klass.attendance_rate, 0) / all.length) : 0
    const atRisk = all.reduce((total, klass) => total + klass.at_risk, 0)
    return { classes: all.length, students, rate, atRisk }
  }, [all])

  const activeFilters = Boolean(query || department)

  return (
    <>
      <PageHeader
        eyebrow="Academic structure"
        title="Classes"
        subtitle="Every class, its teacher and the attendance health of its cohort."
        actions={
          <Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true) }}>
            New class
          </Button>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Classes" value={stats.classes} icon={BookOpen} foot={`${new Set(all.map((klass) => klass.department)).size} departments`} />
        <StatCard label="Students" value={stats.students} icon={Users} tone="blue" foot="across these classes" />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={CheckCircle2} tone="green" foot="all completed sessions" />
        <StatCard label="Students at risk" value={stats.atRisk} icon={Layers} tone="rose" foot={`below ${ATTENDANCE_THRESHOLD}% attendance`} />
      </div>

      <Card>
        <div className="table-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search class, code or teacher…" className="grow" />
          <Select value={department} onChange={(event) => setDepartment(event.target.value)} className="select-sm" aria-label="Filter by department">
            <option value="">All departments</option>
            {DEPARTMENTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
          {activeFilters ? (
            <Button variant="ghost" size="sm" onClick={() => { setQuery(''); setDepartment('') }}>Clear</Button>
          ) : null}
        </div>

        {classes.loading && !classes.data ? (
          <TableSkeleton rows={8} cols={6} />
        ) : classes.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load classes" message={classes.error.message} onRetry={classes.reload} />
          </div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={activeFilters ? Search : BookOpen}
            title={activeFilters ? 'No classes match' : 'No classes yet'}
            description={activeFilters ? 'Try another department or search term.' : 'Create the first class to begin organising students and timetables.'}
            action={activeFilters ? (
              <Button variant="secondary" onClick={() => { setQuery(''); setDepartment('') }}>Clear filters</Button>
            ) : (
              <Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>New class</Button>
            )}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Teacher</th>
                    <th>Department</th>
                    <th className="num">Students</th>
                    <th className="num">Modules</th>
                    <th>Attendance</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((klass) => {
                    const tone = CLASS_TONE[klass.color] ?? CLASS_TONE.indigo
                    return (
                      <tr key={klass.id}>
                        <td>
                          <div className="row gap-9">
                            <span className="badge" style={{ background: tone.bg, color: tone.fg, borderColor: tone.border, fontFamily: 'ui-monospace, monospace' }}>
                              {klass.code}
                            </span>
                            <div>
                              <Link to={`/admin/classes/${klass.id}`} className="cell-strong" style={{ textDecoration: 'none', color: 'inherit' }}>
                                {klass.name}
                              </Link>
                              <div className="cell-sub">{klass.level} · {klass.room}</div>
                            </div>
                          </div>
                        </td>
                        <td className="small">{klass.teacher_name}</td>
                        <td className="small">{klass.department}</td>
                        <td className="num">{klass.students_count}</td>
                        <td className="num">{klass.modules_count}</td>
                        <td style={{ width: 160 }}>
                          <div className="meter-row">
                            <Progress
                              value={klass.attendance_rate}
                              tone={klass.attendance_rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'}
                              label={`${klass.code} attendance`}
                            />
                            <span className="meter-val">{klass.attendance_rate}%</span>
                          </div>
                          {klass.at_risk ? <div className="cell-sub danger">{klass.at_risk} at risk</div> : null}
                        </td>
                        <td>
                          <div className="actions">
                            <Link to={`/admin/classes/${klass.id}`} className="btn btn-secondary btn-sm">
                              Open <ArrowRight size={13} />
                            </Link>
                            <IconButton label={`Edit ${klass.code}`} icon={Pencil} onClick={() => { setEditing(klass); setFormOpen(true) }} />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={all.length} onChange={setPage} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">
          <CalendarDays size={12} style={{ verticalAlign: -1 }} /> Open a class to review its modules, roster and session history.
        </span>
        <Badge tone="outline">{all.length} classes</Badge>
      </div>

      <ClassFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        classId={editing?.id}
        teachers={teachers.data ?? []}
        onSaved={classes.reload}
      />
    </>
  )
}
