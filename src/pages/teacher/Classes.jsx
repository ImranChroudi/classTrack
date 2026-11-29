import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Archive,
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Users,
  UsersRound,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { CLASS_TONE, DEPARTMENTS } from '../../lib/constants.js'
import { ClassFormModal } from '../../components/Forms'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  IconButton,
  LinkButton,
  Menu,
  MenuItem,
  PageHeader,
  Progress,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  useToast,
} from '../../components/ui'

function ClassCard({ klass, onEdit, onArchive }) {
  const tone = CLASS_TONE[klass.color] ?? CLASS_TONE.indigo
  const navigate = useNavigate()
  return (
    <Card className="card-hover class-card" style={{ overflow: 'hidden' }}>
      <div style={{ height: 4, background: tone.fg, opacity: 0.85 }} />
      <div className="card-body">
        <div className="row between" style={{ alignItems: 'flex-start' }}>
          <span
            className="badge"
            style={{ background: tone.bg, color: tone.fg, borderColor: tone.border, fontFamily: 'ui-monospace, monospace' }}
          >
            {klass.code}
          </span>
          <Menu
            button={<IconButton label={`Actions for ${klass.code}`} icon={MoreHorizontal} />}
          >
            <MenuItem icon={Pencil} onClick={() => onEdit(klass)}>Edit class</MenuItem>
            <MenuItem icon={CalendarDays} onClick={() => navigate(`/teacher/timetable?class=${klass.id}`)}>Open timetable</MenuItem>
            <MenuItem icon={Archive} danger onClick={() => onArchive(klass)}>Archive class</MenuItem>
          </Menu>
        </div>
        <Link to={`/teacher/classes/${klass.id}`} style={{ textDecoration: 'none' }}>
          <h3 style={{ marginTop: 12, fontSize: 15.5, color: 'var(--ink)' }}>{klass.name}</h3>
        </Link>
        <div className="small muted mt-4">{klass.department} · {klass.level}</div>

        <div className="row gap-16 mt-16">
          <span className="row gap-6 small">
            <Users size={14} className="muted" />
            <strong className="tabular">{klass.students_count}</strong>
            <span className="muted">students</span>
          </span>
          <span className="row gap-6 small">
            <BookOpen size={14} className="muted" />
            <strong className="tabular">{klass.modules_count}</strong>
            <span className="muted">modules</span>
          </span>
        </div>

        <div className="mt-16">
          <div className="row between xs mb-4">
            <span className="muted">Attendance</span>
            <strong style={{ color: klass.attendance_rate >= 75 ? 'var(--emerald-700)' : 'var(--rose-700)' }}>
              {klass.attendance_rate}%
            </strong>
          </div>
          <Progress value={klass.attendance_rate} tone={klass.attendance_rate >= 75 ? 'green' : 'rose'} label={`${klass.code} attendance`} />
        </div>

        <div className="row between mt-16" style={{ paddingTop: 13, borderTop: '1px solid var(--line)' }}>
          <span className="xs muted">{klass.at_risk ? `${klass.at_risk} students at risk` : 'All students on track'}</span>
          <Link to={`/teacher/classes/${klass.id}`} className="link-btn xs">
            Open class <ArrowRight size={12} />
          </Link>
        </div>
      </div>
    </Card>
  )
}

export default function Classes() {
  const auth = useAuthContext()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(
    () => auth.backend.listClasses(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )
  const [query, setQuery] = useState('')
  const [department, setDepartment] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [archiving, setArchiving] = useState(null)
  const [archivingBusy, setArchivingBusy] = useState(false)

  const classes = data ?? []
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase()
    return classes.filter((klass) => {
      if (department && klass.department !== department) return false
      if (!term) return true
      return (
        klass.name.toLowerCase().includes(term) ||
        klass.code.toLowerCase().includes(term) ||
        klass.department.toLowerCase().includes(term)
      )
    })
  }, [classes, query, department])

  const stats = useMemo(() => {
    const students = classes.reduce((total, klass) => total + klass.students_count, 0)
    const rate = classes.length ? Math.round(classes.reduce((total, klass) => total + klass.attendance_rate, 0) / classes.length) : 0
    const atRisk = classes.reduce((total, klass) => total + klass.at_risk, 0)
    return { students, rate, atRisk }
  }, [classes])

  const openCreate = () => {
    setEditing(null)
    setFormOpen(true)
  }

  const archive = async () => {
    if (!archiving) return
    setArchivingBusy(true)
    try {
      await auth.backend.archiveClass(archiving.id)
      toast.success('Class archived', `${archiving.code} is now hidden from active lists.`)
      setArchiving(null)
      reload()
    } catch (archiveError) {
      toast.error('Could not archive class', archiveError.message)
    } finally {
      setArchivingBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Teaching"
        title="My Classes"
        subtitle="Classes, modules and rosters you are responsible for this academic year."
        actions={
          <>
            <LinkButton to="/teacher/students?import=1" variant="secondary" icon={UsersRound} size="sm">Import students</LinkButton>
            <Button variant="primary" icon={Plus} onClick={openCreate} size="sm">New class</Button>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Active classes" value={classes.length} icon={BookOpen} foot="this academic year" />
        <StatCard label="Students" value={stats.students} icon={Users} tone="blue" foot="across your classes" />
        <StatCard
          label="Average attendance"
          value={stats.rate}
          unit="%"
          icon={CheckCircle2}
          tone="green"
          foot={stats.rate >= 75 ? 'above the 75% threshold' : 'below the institutional threshold'}
        />
        <StatCard label="At-risk students" value={stats.atRisk} icon={UsersRound} tone="rose" foot="below 75% attendance" />
      </div>

      <div className="row between mb-16" style={{ gap: 12, flexWrap: 'wrap' }}>
        <SearchInput value={query} onChange={setQuery} placeholder="Search classes…" className="grow" inputClassName="input" />
        <div className="toolbar-filter">
          <Select value={department} onChange={(event) => setDepartment(event.target.value)} className="select-sm" aria-label="Filter by department">
            <option value="">All departments</option>
            {DEPARTMENTS.map((item) => <option key={item} value={item}>{item}</option>)}
          </Select>
          <Badge tone="outline">{filtered.length} of {classes.length}</Badge>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-3">
          {[0, 1, 2].map((key) => <Skeleton key={key} style={{ height: 250, borderRadius: 16 }} />)}
        </div>
      ) : error ? (
        <ErrorState title="Could not load classes" message={error.message} onRetry={reload} />
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={classes.length ? Search : BookOpen}
            title={classes.length ? 'No classes match these filters' : 'Create your first class'}
            description={
              classes.length
                ? 'Try a different department or clear the search.'
                : 'A class groups students, modules and the sessions you will teach this semester.'
            }
            action={
              classes.length ? (
                <Button variant="secondary" onClick={() => { setQuery(''); setDepartment('') }}>Clear filters</Button>
              ) : (
                <Button variant="primary" icon={Plus} onClick={openCreate}>Create a class</Button>
              )
            }
          />
        </Card>
      ) : (
        <div className="grid grid-3">
          {filtered.map((klass) => (
            <ClassCard key={klass.id} klass={klass} onEdit={(item) => { setEditing(item); setFormOpen(true) }} onArchive={setArchiving} />
          ))}
        </div>
      )}

      <ClassFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        classId={editing?.id}
        onSaved={reload}
      />

      <ConfirmDialog
        open={Boolean(archiving)}
        onClose={() => setArchiving(null)}
        onConfirm={archive}
        loading={archivingBusy}
        title="Archive this class?"
        description={
          archiving
            ? `${archiving.code} — ${archiving.name} will be hidden from active lists. Students, sessions and attendance history are preserved and can be restored from Settings.`
            : ''
        }
        confirmLabel="Archive class"
        icon={Archive}
        variant="danger"
      />
    </>
  )
}
