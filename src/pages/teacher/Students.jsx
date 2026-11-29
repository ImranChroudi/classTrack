import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileUp,
  Pencil,
  Plus,
  Search,
  Users,
  UsersRound,
  X,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useDebounced } from '../../lib/hooks'
import { ImportWizard } from '../../components/ImportWizard'
import { StudentFormModal } from '../../components/Forms'
import { StudentDrawer } from '../../components/StudentDrawer'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  LinkButton,
  Pagination,
  PageHeader,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatCard,
  TableSkeleton,
} from '../../components/ui'

const PAGE_SIZE = 12

export default function TeacherStudents() {
  const auth = useAuthContext()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const debouncedQuery = useDebounced(query, 220)
  const [classId, setClassId] = useState(params.get('class') ?? '')
  const [risk, setRisk] = useState(params.get('risk') === 'at-risk' ? 'at-risk' : 'all')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const [importOpen, setImportOpen] = useState(params.get('import') === '1')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [drawerStudent, setDrawerStudent] = useState(null)

  const classes = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const students = useAsync(
    () =>
      auth.backend.listStudents({
        classId: classId || undefined,
        query: debouncedQuery,
        status: status || undefined,
        risk: risk === 'at-risk' ? 'at-risk' : undefined,
      }),
    [auth.backend, auth.profile?.id, classId, debouncedQuery, status, risk],
    { initialData: [] },
  )

  const all = students.data ?? []
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const pageRows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [debouncedQuery, classId, status, risk])

  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])

  useEffect(() => {
    const next = new URLSearchParams(params)
    if (query) next.set('q', query)
    else next.delete('q')
    if (classId) next.set('class', classId)
    else next.delete('class')
    if (risk === 'at-risk') next.set('risk', 'at-risk')
    else next.delete('risk')
    next.delete('import')
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, classId, risk])

  const stats = useMemo(() => {
    const atRisk = all.filter((student) => student.sessions_count >= 3 && student.attendance_rate < 75)
    const rate = all.length ? Math.round(all.reduce((total, student) => total + student.attendance_rate, 0) / all.length) : 0
    const absences = all.reduce((total, student) => total + student.absent, 0)
    return { atRisk: atRisk.length, rate, absences }
  }, [all])

  const activeFilters = Boolean(query || classId || status || risk === 'at-risk')

  const clearFilters = () => {
    setQuery('')
    setClassId('')
    setStatus('')
    setRisk('all')
  }

  return (
    <>
      <PageHeader
        eyebrow="Rosters"
        title="Students"
        subtitle="Every student across your classes, with attendance health at a glance."
        actions={
          <>
            <Button variant="secondary" size="sm" icon={FileUp} onClick={() => setImportOpen(true)}>Import</Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true) }}>Add student</Button>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Students" value={all.length} icon={Users} foot={classId ? classes.data.find((item) => item.id === classId)?.code ?? 'filtered' : 'across your classes'} />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={CheckCircle2} tone="green" foot="weighted by student" />
        <StatCard label="Students at risk" value={stats.atRisk} icon={AlertTriangle} tone="rose" foot="below 75% attendance" />
        <StatCard label="Total absences" value={stats.absences} icon={UsersRound} tone="amber" foot="in recent sessions" />
      </div>

      <Card>
        <div className="table-toolbar">
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Search name, number or email…"
            className="grow"
            inputClassName="input"
          />
          <div className="toolbar-filter">
            <Select value={classId} onChange={(event) => setClassId(event.target.value)} className="select-sm" aria-label="Filter by class">
              <option value="">All classes</option>
              {(classes.data ?? []).map((klass) => (
                <option key={klass.id} value={klass.id}>{klass.code}</option>
              ))}
            </Select>
            <Select value={status} onChange={(event) => setStatus(event.target.value)} className="select-sm" aria-label="Filter by status">
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
            <Segmented
              ariaLabel="Attendance risk"
              value={risk}
              onChange={setRisk}
              options={[
                { value: 'all', label: 'Everyone' },
                { value: 'at-risk', label: 'At risk' },
              ]}
            />
            {activeFilters ? (
              <button type="button" className="filter-chip" onClick={clearFilters}>
                <X size={12} /> Clear
              </button>
            ) : null}
          </div>
        </div>

        {students.loading && !students.data ? (
          <TableSkeleton rows={8} cols={5} />
        ) : students.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load students" message={students.error.message} onRetry={students.reload} />
          </div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={activeFilters ? Search : Users}
            title={activeFilters ? 'No students match' : 'No students yet'}
            description={
              activeFilters
                ? 'Try another class, clear the search or switch back to everyone.'
                : 'Add students manually or import an Excel/CSV roster.'
            }
            action={
              activeFilters ? (
                <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
              ) : (
                <div className="row gap-8">
                  <Button variant="secondary" icon={FileUp} onClick={() => setImportOpen(true)}>Import roster</Button>
                  <Button variant="primary" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true) }}>Add student</Button>
                </div>
              )
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Attendance</th>
                    <th className="num">Absences</th>
                    <th className="num">Late</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((student) => (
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
                      <td><Badge tone="outline">{student.class_code}</Badge></td>
                      <td style={{ width: 160 }}>
                        <div className="meter-row">
                          <Progress value={student.attendance_rate} tone={student.attendance_rate >= 75 ? 'green' : 'rose'} label={`${student.full_name} attendance`} />
                          <span className="meter-val" style={{ color: student.attendance_rate >= 75 ? 'var(--emerald-700)' : 'var(--rose-700)' }}>{student.attendance_rate}%</span>
                        </div>
                      </td>
                      <td className="num">{student.absent}</td>
                      <td className="num">{student.late}</td>
                      <td>
                        <Badge tone={student.status === 'active' ? 'success' : 'neutral'}>
                          {student.status === 'active' ? 'Active' : 'Suspended'}
                        </Badge>
                      </td>
                      <td>
                        <div className="actions">
                          <IconButton label={`View ${student.full_name}`} icon={Users} onClick={() => setDrawerStudent(student.id)} />
                          <IconButton label={`Edit ${student.full_name}`} icon={Pencil} onClick={() => { setEditing(student); setFormOpen(true) }} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pages={pages} total={all.length} onChange={setPage} pageSize={PAGE_SIZE} />
          </>
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="xs muted-2">Attendance rates are calculated from completed sessions in the last 90 days.</span>
        <LinkButton to="/teacher/reports" variant="ghost" size="sm" icon={Download}>Open reports</LinkButton>
      </div>

      <ImportWizard
        open={importOpen}
        onClose={() => setImportOpen(false)}
        classes={classes.data ?? []}
        defaultClassId={classId || undefined}
        onImported={students.reload}
      />

      <StudentFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        studentId={editing?.id}
        classes={classes.data ?? []}
        defaultClassId={classId || undefined}
        onSaved={students.reload}
      />

      <StudentDrawer
        studentId={drawerStudent}
        open={Boolean(drawerStudent)}
        onClose={() => setDrawerStudent(null)}
        onEdit={(student) => {
          setDrawerStudent(null)
          setEditing(student)
          setFormOpen(true)
        }}
      />
    </>
  )
}
