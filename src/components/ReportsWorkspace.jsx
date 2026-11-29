import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  TrendingUp,
  Users,
  X,
} from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import { ATTENDANCE_THRESHOLD } from '../lib/constants.js'
import { exportReportExcel, exportReportPdf } from '../lib/exports'
import { fmtDate, pct } from '../lib/utils'
import { AreaChart, BarChart, ChartLegend, Donut } from './charts.jsx'
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  EmptyState,
  ErrorState,
  Field,
  Input,
  PageHeader,
  Pagination,
  Progress,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  TableSkeleton,
  Tabs,
  useToast,
} from './ui'

const RANGE_PRESETS = [
  { key: '30', label: 'Last 30 days', days: 29 },
  { key: '90', label: 'Last 90 days', days: 89 },
  { key: 'semester', label: 'Semester', days: 150 },
]

const isoDay = (date) => fmtDate(date, 'yyyy-MM-dd')

export function ReportsWorkspace({ scope = 'teacher' }) {
  const auth = useAuthContext()
  const toast = useToast()
  const isAdmin = scope === 'admin'
  const [from, setFrom] = useState(() => isoDay(new Date(Date.now() - 29 * 86400000)))
  const [to, setTo] = useState(() => isoDay(new Date()))
  const [classId, setClassId] = useState('')
  const [moduleId, setModuleId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [tab, setTab] = useState('classes')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [preset, setPreset] = useState('30')
  const [exporting, setExporting] = useState(false)

  const report = useAsync(
    () =>
      auth.backend.reportSummary({
        from,
        to,
        classId: classId || undefined,
        moduleId: moduleId || undefined,
        teacherId: isAdmin ? teacherId || undefined : undefined,
      }),
    [auth.backend, auth.profile?.id, from, to, classId, moduleId, teacherId, isAdmin],
  )

  const data = report.data
  const kpis = data?.kpis ?? {}
  const trend = data?.trend ?? []
  const byClass = data?.by_class ?? []
  const byModule = data?.by_module ?? []
  const byStudent = data?.by_student ?? []
  const sessions = data?.sessions ?? []

  const teacherOptions = data?.teachers ?? []
  const classOptions = data?.classes ?? []
  const moduleOptions = useMemo(() => {
    const modules = data?.modules ?? []
    return classId ? modules.filter((module) => module.class_id === classId) : modules
  }, [data?.modules, classId])

  const applyPreset = (presetKey) => {
    setPreset(presetKey)
    const found = RANGE_PRESETS.find((item) => item.key === presetKey)
    if (!found) return
    setFrom(isoDay(new Date(Date.now() - found.days * 86400000)))
    setTo(isoDay(new Date()))
  }

  useEffect(() => {
    setPage(1)
  }, [tab, query, from, to, classId, moduleId, teacherId])

  const filtersLabel = [
    `${fmtDate(from, 'd MMM yyyy')} – ${fmtDate(to, 'd MMM yyyy')}`,
    classOptions.find((item) => item.id === classId)?.code ?? 'All classes',
    moduleOptions.find((item) => item.id === moduleId)?.name ?? 'All modules',
    isAdmin ? teacherOptions.find((item) => item.id === teacherId)?.full_name ?? 'All teachers' : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const activeFilters = Boolean(classId || moduleId || (isAdmin && teacherId) || query)

  const rows = useMemo(() => {
    const term = query.trim().toLowerCase()
    const source =
      tab === 'classes' ? byClass : tab === 'modules' ? byModule : tab === 'students' ? byStudent : sessions
    if (!term) return source
    return source.filter((row) =>
      JSON.stringify(row).toLowerCase().includes(term),
    )
  }, [tab, byClass, byModule, byStudent, sessions, query])

  const pageSize = 10
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize)

  const donutSegments = [
    { label: 'Present', value: kpis.present ?? 0, color: '#10B981' },
    { label: 'Late', value: kpis.late ?? 0, color: '#F59E0B' },
    { label: 'Excused', value: kpis.excused ?? 0, color: '#3B82F6' },
    { label: 'Absent', value: kpis.absent ?? 0, color: '#F43F5E' },
  ]

  const exportPdf = () => {
    try {
      setExporting(true)
      exportReportPdf({
        report: data,
        institution: auth.institution,
        scopeLabel: isAdmin ? 'Institution attendance report' : 'Teacher attendance report',
        filtersLabel,
        threshold: ATTENDANCE_THRESHOLD,
      })
      toast.success('PDF exported')
    } catch (error) {
      toast.error('PDF export failed', error.message)
    } finally {
      setExporting(false)
    }
  }

  const exportExcel = () => {
    try {
      setExporting(true)
      exportReportExcel({
        report: data,
        institution: auth.institution,
        scopeLabel: isAdmin ? 'Institution attendance report' : 'Teacher attendance report',
        filtersLabel,
      })
      toast.success('Excel workbook exported')
    } catch (error) {
      toast.error('Excel export failed', error.message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={isAdmin ? 'Institutional evidence' : 'Academic evidence'}
        title="Reports"
        subtitle={
          isAdmin
            ? 'Attendance across every department, teacher, class and module — ready for academic councils.'
            : 'Attendance rates, absences and lateness across your classes, ready to export.'
        }
        actions={
          <>
            <Button variant="secondary" size="sm" icon={FileSpreadsheet} onClick={exportExcel} disabled={!data || exporting}>
              Excel
            </Button>
            <Button variant="primary" size="sm" icon={FileText} onClick={exportPdf} disabled={!data || exporting}>
              Export PDF
            </Button>
          </>
        }
      />

      <Card className="mb-20">
        <div className="table-toolbar" style={{ alignItems: 'flex-end' }}>
          <Field label="From" htmlFor="report-from" className="field-inline">
            <Input id="report-from" type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className="input-sm" />
          </Field>
          <Field label="To" htmlFor="report-to" className="field-inline">
            <Input id="report-to" type="date" value={to} min={from} max={isoDay(new Date())} onChange={(event) => setTo(event.target.value)} className="input-sm" />
          </Field>
          <Field label="Class" htmlFor="report-class" className="field-inline">
            <Select id="report-class" value={classId} onChange={(event) => { setClassId(event.target.value); setModuleId('') }} className="select-sm">
              <option value="">All classes</option>
              {classOptions.map((item) => <option key={item.id} value={item.id}>{item.code}</option>)}
            </Select>
          </Field>
          <Field label="Module" htmlFor="report-module" className="field-inline">
            <Select id="report-module" value={moduleId} onChange={(event) => setModuleId(event.target.value)} className="select-sm">
              <option value="">All modules</option>
              {moduleOptions.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
            </Select>
          </Field>
          {isAdmin ? (
            <Field label="Teacher" htmlFor="report-teacher" className="field-inline">
              <Select id="report-teacher" value={teacherId} onChange={(event) => setTeacherId(event.target.value)} className="select-sm">
                <option value="">All teachers</option>
                {teacherOptions.map((item) => <option key={item.id} value={item.id}>{item.full_name}</option>)}
              </Select>
            </Field>
          ) : null}
          <div className="grow" />
          <div className="row gap-6" style={{ flexWrap: 'wrap' }}>
            {RANGE_PRESETS.map((item) => (
              <button key={item.key} type="button" className={`filter-chip ${preset === item.key ? 'active' : ''}`} onClick={() => applyPreset(item.key)}>
                {item.label}
              </button>
            ))}
            {activeFilters ? (
              <button type="button" className="filter-chip" onClick={() => { setQuery(''); setClassId(''); setModuleId(''); setTeacherId('') }}>
                <X size={12} /> Clear
              </button>
            ) : null}
          </div>
        </div>
      </Card>

      {report.loading && !data ? (
        <>
          <div className="stat-grid mb-20">{[0, 1, 2, 3].map((key) => <Skeleton key={key} className="sk-card" />)}</div>
          <div className="grid grid-sidebar mb-20">
            <Card><Skeleton style={{ height: 240 }} /></Card>
            <Card><Skeleton style={{ height: 240 }} /></Card>
          </div>
          <Card><TableSkeleton rows={8} cols={5} /></Card>
        </>
      ) : report.error ? (
        <ErrorState title="Could not build this report" message={report.error.message} onRetry={report.reload} />
      ) : !data || (kpis.sessions ?? 0) === 0 ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="No completed sessions in this range"
            description="Attendance reports are built from completed sessions. Widen the date range or choose another class."
            action={<Button variant="secondary" onClick={() => applyPreset('90')}>Try the last 90 days</Button>}
          />
        </Card>
      ) : (
        <>
          <div className="stat-grid mb-20">
            <StatCard
              label="Attendance rate"
              value={kpis.rate ?? 0}
              unit="%"
              icon={CheckCircle2}
              tone="green"
              foot={`${kpis.present ?? 0} present · ${kpis.late ?? 0} late`}
            />
            <StatCard label="Absences" value={kpis.absent ?? 0} icon={Users} tone="rose" foot={`${kpis.excused ?? 0} excused`} />
            <StatCard label="Sessions" value={kpis.sessions ?? 0} icon={CalendarDays} tone="blue" foot={`${kpis.students ?? 0} students tracked`} />
            <StatCard
              label="Below threshold"
              value={byStudent.filter((student) => student.rate < ATTENDANCE_THRESHOLD).length}
              icon={TrendingUp}
              tone="amber"
              foot={`under ${ATTENDANCE_THRESHOLD}% attendance`}
            />
          </div>

          <div className="grid grid-sidebar mb-20">
            <Card>
              <CardHead
                title="Weekly attendance trend"
                description={`${fmtDate(from, 'd MMM')} – ${fmtDate(to, 'd MMM yyyy')}`}
                actions={<Badge tone={(kpis.rate ?? 0) >= ATTENDANCE_THRESHOLD ? 'success' : 'danger'}>{kpis.rate ?? 0}% overall</Badge>}
              />
              <CardBody>
                <AreaChart data={trend} height={230} />
                <div className="chart-legend mt-8">
                  <span className="lg"><span className="swatch" style={{ background: '#3730A3' }} /> Attendance rate</span>
                  <span className="lg muted">Institutional target {ATTENDANCE_THRESHOLD}%</span>
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHead title="Status distribution" description="All marked records in range" />
              <CardBody>
                <div className="row gap-20" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <Donut segments={donutSegments} centerValue={`${kpis.rate ?? 0}%`} centerLabel="Attending" size={150} />
                  <div className="stack gap-8 grow">
                    {donutSegments.map((segment) => {
                      const total = donutSegments.reduce((sum, item) => sum + item.value, 0)
                      return (
                        <div key={segment.label} className="row between">
                          <span className="row gap-6 small"><span className="swatch" style={{ background: segment.color, width: 8, height: 8, borderRadius: 99 }} /> {segment.label}</span>
                          <span className="small tabular"><strong>{segment.value}</strong> <span className="muted">({pct(segment.value, total)}%)</span></span>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </CardBody>
            </Card>
          </div>

          <div className="grid grid-even mb-20">
            <Card>
              <CardHead title="Attendance by class" description="Ranked by rate" />
              <CardBody>
                <BarChart
                  data={byClass.map((row) => ({ label: row.code, rate: row.rate }))}
                  height={200}
                  formatValue={(value) => `${value}%`}
                />
                <ChartLegend items={[{ label: 'Class attendance rate', color: '#3730A3' }]} />
              </CardBody>
            </Card>
            <Card>
              <CardHead title="Attendance by module" description="Modules with the lowest rates first" />
              <CardBody className="stack gap-12">
                {[...byModule].sort((a, b) => a.rate - b.rate).slice(0, 6).map((module) => (
                  <div key={module.id}>
                    <div className="row between mb-4">
                      <span className="small truncate" style={{ maxWidth: '70%' }}>{module.name}</span>
                      <span className="small tabular" style={{ color: module.rate >= ATTENDANCE_THRESHOLD ? 'var(--emerald-700)' : 'var(--rose-700)' }}>{module.rate}%</span>
                    </div>
                    <Progress value={module.rate} tone={module.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={module.name} />
                  </div>
                ))}
                {byModule.length === 0 ? <span className="small muted">No module data in range.</span> : null}
              </CardBody>
            </Card>
          </div>

          <Card>
            <div className="table-toolbar">
              <div className="grow" style={{ minWidth: 260 }}>
                <Tabs
                  value={tab}
                  onChange={setTab}
                  items={[
                    { key: 'classes', label: 'Classes', count: byClass.length },
                    { key: 'modules', label: 'Modules', count: byModule.length },
                    { key: 'students', label: 'Students', count: byStudent.length },
                    { key: 'sessions', label: 'Sessions', count: sessions.length },
                  ]}
                />
              </div>
              <SearchInput value={query} onChange={setQuery} placeholder="Search this table…" className="grow" />
            </div>

            {rows.length === 0 ? (
              <EmptyState small icon={Search} title="No rows match" description="Clear the search or change the report filters." />
            ) : tab === 'classes' ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Class</th><th>Teacher</th><th className="num">Students</th><th className="num">Sessions</th><th className="num">Absences</th><th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.id}>
                        <td><div className="cell-strong">{row.code}</div><div className="cell-sub">{row.name}</div></td>
                        <td>{row.teacher_name}</td>
                        <td className="num">{row.students}</td>
                        <td className="num">{row.sessions}</td>
                        <td className="num">{row.absent}</td>
                        <td style={{ width: 170 }}>
                          <div className="meter-row">
                            <Progress value={row.rate} tone={row.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={`${row.code} rate`} />
                            <span className="meter-val">{row.rate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : tab === 'modules' ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Module</th><th>Class</th><th className="num">Sessions</th><th className="num">Absent</th><th className="num">Late</th><th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.id}>
                        <td><div className="cell-strong">{row.name}</div><div className="cell-sub mono">{row.code}</div></td>
                        <td><Badge tone="outline">{row.class_code}</Badge></td>
                        <td className="num">{row.sessions}</td>
                        <td className="num">{row.absent}</td>
                        <td className="num">{row.late}</td>
                        <td style={{ width: 170 }}>
                          <div className="meter-row">
                            <Progress value={row.rate} tone={row.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={`${row.name} rate`} />
                            <span className="meter-val">{row.rate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : tab === 'students' ? (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Student</th><th>Class</th><th className="num">Present</th><th className="num">Absent</th><th className="num">Late</th><th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.id}>
                        <td><div className="cell-strong">{row.full_name}</div><div className="cell-sub mono">{row.student_number}</div></td>
                        <td><Badge tone="outline">{row.class_code}</Badge></td>
                        <td className="num">{row.present}</td>
                        <td className="num">{row.absent}</td>
                        <td className="num">{row.late}</td>
                        <td style={{ width: 170 }}>
                          <div className="meter-row">
                            <Progress value={row.rate} tone={row.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} label={`${row.full_name} rate`} />
                            <span className="meter-val" style={{ color: row.rate >= ATTENDANCE_THRESHOLD ? 'var(--emerald-700)' : 'var(--rose-700)' }}>{row.rate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Session</th><th>Class</th><th>Teacher</th><th className="num">Present</th><th className="num">Absent</th><th>Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((row) => (
                      <tr key={row.id}>
                        <td><div className="cell-strong">{row.module_name}</div><div className="cell-sub">{fmtDate(row.starts_at, 'EEE d MMM yyyy')}</div></td>
                        <td><Badge tone="outline">{row.class_code}</Badge></td>
                        <td>{row.teacher_name}</td>
                        <td className="num">{row.present}</td>
                        <td className="num">{row.absent}</td>
                        <td style={{ width: 140 }}>
                          <div className="meter-row">
                            <Progress value={row.rate} tone={row.rate >= ATTENDANCE_THRESHOLD ? 'green' : 'rose'} />
                            <span className="meter-val">{row.rate}%</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <Pagination page={page} pages={pages} total={rows.length} onChange={setPage} pageSize={pageSize} />
          </Card>

          <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
            <span className="xs muted-2">
              <Clock size={12} style={{ verticalAlign: -1 }} /> Generated from completed sessions · threshold {ATTENDANCE_THRESHOLD}%
            </span>
            <div className="row gap-8">
              <Button variant="ghost" size="sm" icon={Download} onClick={exportExcel}>Excel</Button>
              <Button variant="ghost" size="sm" icon={FileText} onClick={exportPdf}>PDF</Button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
