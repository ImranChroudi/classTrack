import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  CheckCircle2,
  Search,
  Users,
  UsersRound,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useDebounced } from '../../lib/hooks'
import { ATTENDANCE_THRESHOLD } from '../../lib/constants.js'
import { StudentDrawer } from '../../components/StudentDrawer'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  Pagination,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatCard,
  TableSkeleton,
} from '../../components/ui'

const PAGE_SIZE = 12

export default function AdminStudents() {
  const auth = useAuthContext()
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const debounced = useDebounced(query, 220)
  const [classId, setClassId] = useState(params.get('class') ?? '')
  const [risk, setRisk] = useState(params.get('risk') === 'at-risk' ? 'at-risk' : 'all')
  const [page, setPage] = useState(1)
  const [drawerId, setDrawerId] = useState(null)

  const classes = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const students = useAsync(
    () =>
      auth.backend.listInstitutionStudents({
        classId: classId || undefined,
        query: debounced,
        risk: risk === 'at-risk' ? 'at-risk' : undefined,
      }),
    [auth.backend, auth.profile?.id, classId, debounced, risk],
    { initialData: [] },
  )

  const all = students.data ?? []
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const pageRows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [debounced, classId, risk])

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
    if (next.toString() !== params.toString()) setParams(next, { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, classId, risk])

  const stats = useMemo(() => {
    const atRisk = all.filter((student) => student.sessions_count >= 3 && student.attendance_rate < ATTENDANCE_THRESHOLD)
    const rate = all.length ? Math.round(all.reduce((total, student) => total + student.attendance_rate, 0) / all.length) : 0
    const absences = all.reduce((total, student) => total + student.absent, 0)
    return { atRisk: atRisk.length, rate, absences }
  }, [all])

  const activeFilters = Boolean(query || classId || risk === 'at-risk')

  return (
    <>
      <PageHeader
        eyebrow="Institution"
        title="Students"
        subtitle="Every enrolled student, their class and their attendance health."
        actions={
          <Badge tone="outline">{all.length} students</Badge>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Students" value={all.length} icon={Users} foot={classId ? classes.data.find((item) => item.id === classId)?.code ?? 'filtered' : 'all classes'} />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={CheckCircle2} tone="green" foot="weighted by student" />
        <StatCard label="At risk" value={stats.atRisk} icon={AlertTriangle} tone="rose" foot={`below ${ATTENDANCE_THRESHOLD}% attendance`} />
        <StatCard label="Absences" value={stats.absences} icon={UsersRound} tone="amber" foot="recent marked sessions" />
      </div>

      <Card>
        <div className="table-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, email or student number…" className="grow" />
          <Select value={classId} onChange={(event) => setClassId(event.target.value)} className="select-sm" aria-label="Filter by class">
            <option value="">All classes</option>
            {(classes.data ?? []).map((klass) => <option key={klass.id} value={klass.id}>{klass.code} · {klass.name}</option>)}
          </Select>
          <Segmented
            ariaLabel="Risk filter"
            value={risk}
            onChange={setRisk}
            options={[
              { value: 'all', label: 'All students' },
              { value: 'at-risk', label: 'At risk' },
            ]}
          />
        </div>

        {students.loading && !students.data ? (
          <TableSkeleton rows={10} cols={5} />
        ) : students.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load students" message={students.error.message} onRetry={students.reload} />
          </div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={activeFilters ? Search : Users}
            title={activeFilters ? 'No students match' : 'No students enrolled'}
            description={activeFilters ? 'Try another class, search term or clear the risk filter.' : 'Students appear here once teachers add them to classes.'}
            action={activeFilters ? (
              <Button variant="secondary" onClick={() => { setQuery(''); setClassId(''); setRisk('all') }}>Clear filters</Button>
            ) : null}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Class</th>
                    <th>Program</th>
                    <th className="num">Sessions</th>
                    <th className="num">Absences</th>
                    <th>Attendance</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <div className="row gap-9">
                          <Avatar name={student.full_name} size="sm" />
                          <div>
                            <div className="cell-strong">{student.full_name}</div>
                            <div className="cell-sub mono">{student.student_number}</div>
                          </div>
                        </div>
                      </td>
                      <td><Badge tone="outline">{student.class_code}</Badge></td>
                      <td className="small">
                        <div>{student.program ?? '—'}</div>
                        <div className="cell-sub">{student.level ?? ''}</div>
                      </td>
                      <td className="num">{student.sessions_count}</td>
                      <td className="num">{student.absent}</td>
                      <td style={{ width: 160 }}>
                        <div className="meter-row">
                          <Progress
                            value={student.attendance_rate}
                            tone={student.attendance_rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'}
                            label={`${student.full_name} attendance`}
                          />
                          <span className="meter-val">{student.attendance_rate}%</span>
                        </div>
                      </td>
                      <td>
                        <div className="actions">
                          <Button variant="secondary" size="sm" onClick={() => setDrawerId(student.id)}>View</Button>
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

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">Attendance rates are calculated from completed sessions in the last 90 days.</span>
        <span className="xs muted-2">At-risk threshold: {ATTENDANCE_THRESHOLD}%</span>
      </div>

      <StudentDrawer
        studentId={drawerId}
        open={Boolean(drawerId)}
        onClose={() => setDrawerId(null)}
      />
    </>
  )
}
