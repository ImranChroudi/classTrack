import { useEffect, useMemo, useState } from 'react'
import {
  BadgeCheck,
  GraduationCap,
  Mail,
  Pencil,
  Plus,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useDebounced } from '../../lib/hooks'
import { DEPARTMENTS } from '../../lib/constants.js'
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  Menu,
  MenuItem,
  Modal,
  Notice,
  PageHeader,
  Pagination,
  Progress,
  SearchInput,
  Segmented,
  Select,
  StatCard,
  TableSkeleton,
  useToast,
} from '../../components/ui'

const PAGE_SIZE = 10

const STATUS_TONE = { active: 'success', invited: 'warning', suspended: 'danger' }

function TeacherModal({ open, onClose, teacher, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const [form, setForm] = useState({ full_name: '', email: '', phone: '', department: '', title: 'Enseignant' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!open) return
    setForm({
      full_name: teacher?.full_name ?? '',
      email: teacher?.email ?? '',
      phone: teacher?.phone ?? '',
      department: teacher?.department ?? '',
      title: teacher?.title ?? 'Enseignant',
    })
    setError(null)
  }, [open, teacher])

  const submit = async (event) => {
    event.preventDefault()
    setError(null)
    if (!form.full_name.trim() || !form.email.trim()) {
      setError('Full name and email are required.')
      return
    }
    setSaving(true)
    try {
      if (teacher) {
        await auth.backend.updateTeacher(teacher.id, {
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          department: form.department || null,
          title: form.title.trim() || null,
        })
        toast.success('Teacher updated', form.full_name)
      } else {
        await auth.backend.createTeacher({
          full_name: form.full_name.trim(),
          email: form.email.trim().toLowerCase(),
          phone: form.phone.trim() || null,
          department: form.department || null,
          title: form.title.trim() || 'Enseignant',
        })
        toast.success('Invitation created', `${form.full_name} can now sign in with ${form.email}.`)
      }
      onSaved?.()
      onClose()
    } catch (submitError) {
      setError(submitError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={teacher ? 'Edit teacher' : 'Invite a teacher'}
      description={teacher ? 'Update the profile shown across classes and reports.' : 'They will join the institution when they sign in with this email.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="teacher-form" variant="primary" loading={saving} icon={teacher ? Pencil : UserPlus}>
            {teacher ? 'Save changes' : 'Send invitation'}
          </Button>
        </>
      }
    >
      <form id="teacher-form" onSubmit={submit}>
        {error ? <Notice tone="danger" className="mb-16">{error}</Notice> : null}
        <div className="form-grid">
          <Field label="Full name" htmlFor="teacher-name" required className="span-2">
            <Input id="teacher-name" value={form.full_name} onChange={(event) => setForm((prev) => ({ ...prev, full_name: event.target.value }))} placeholder="e.g. Salma Benjelloun" autoComplete="name" />
          </Field>
          <Field label="Email" htmlFor="teacher-email" required>
            <Input id="teacher-email" type="email" value={form.email} onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))} placeholder="s.benjelloun@issa.ma" autoComplete="email" />
          </Field>
          <Field label="Phone" htmlFor="teacher-phone">
            <Input id="teacher-phone" value={form.phone} onChange={(event) => setForm((prev) => ({ ...prev, phone: event.target.value }))} placeholder="+212 6 61 00 00 00" />
          </Field>
          <Field label="Department" htmlFor="teacher-department">
            <Select id="teacher-department" value={form.department} onChange={(event) => setForm((prev) => ({ ...prev, department: event.target.value }))}>
              <option value="">Not assigned</option>
              {DEPARTMENTS.map((department) => <option key={department} value={department}>{department}</option>)}
            </Select>
          </Field>
          <Field label="Title" htmlFor="teacher-title">
            <Input id="teacher-title" value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} placeholder="Enseignant, Maître de conférences…" />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

export default function AdminTeachers() {
  const auth = useAuthContext()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query, 220)
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const teachers = useAsync(
    () => auth.backend.listTeachers({ query: debounced, status: status === 'all' ? undefined : status }),
    [auth.backend, auth.profile?.id, debounced, status],
    { initialData: [] },
  )

  const all = teachers.data ?? []
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE))
  const pageRows = all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    setPage(1)
  }, [debounced, status])

  useEffect(() => {
    if (page > pages) setPage(pages)
  }, [page, pages])

  const stats = useMemo(() => {
    const active = all.filter((teacher) => teacher.status === 'active')
    const rate = active.length ? Math.round(active.reduce((total, teacher) => total + teacher.rate, 0) / active.length) : 0
    const students = all.reduce((total, teacher) => total + (teacher.students ?? 0), 0)
    return { total: all.length, active: active.length, rate, students }
  }, [all])

  const changeStatus = async (teacher, next) => {
    setBusyId(teacher.id)
    try {
      await auth.backend.setTeacherStatus(teacher.id, next)
      toast.success(next === 'active' ? 'Teacher activated' : 'Teacher suspended', teacher.full_name)
      teachers.reload()
    } catch (error) {
      toast.error('Could not update the teacher', error.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Teaching staff"
        title="Teachers"
        subtitle="Manage access, departments and teaching performance across the institution."
        actions={
          <Button variant="primary" size="sm" icon={Plus} onClick={() => { setEditing(null); setFormOpen(true) }}>
            Invite teacher
          </Button>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Teachers" value={stats.total} icon={GraduationCap} foot={`${stats.active} active`} />
        <StatCard label="Students taught" value={stats.students} icon={Users} tone="blue" foot="across all classes" />
        <StatCard label="Average attendance" value={stats.rate} unit="%" icon={BadgeCheck} tone="green" foot="active teachers" />
        <StatCard label="Invitations pending" value={all.filter((teacher) => teacher.status === 'invited').length} icon={Mail} tone="amber" foot="waiting to sign in" />
      </div>

      <Card>
        <div className="table-toolbar">
          <SearchInput value={query} onChange={setQuery} placeholder="Search name, email or department…" className="grow" />
          <Segmented
            ariaLabel="Teacher status"
            value={status}
            onChange={setStatus}
            options={[
              { value: 'all', label: 'All' },
              { value: 'active', label: 'Active' },
              { value: 'invited', label: 'Invited' },
              { value: 'suspended', label: 'Suspended' },
            ]}
          />
        </div>

        {teachers.loading && !teachers.data ? (
          <TableSkeleton rows={8} cols={5} />
        ) : teachers.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load teachers" message={teachers.error.message} onRetry={teachers.reload} />
          </div>
        ) : all.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title={query || status !== 'all' ? 'No teachers match' : 'No teachers yet'}
            description={query || status !== 'all' ? 'Try a different name, email or status.' : 'Invite your first teacher to start building classes.'}
            action={query || status !== 'all' ? (
              <Button variant="secondary" onClick={() => { setQuery(''); setStatus('all') }}>Clear filters</Button>
            ) : (
              <Button variant="primary" icon={Plus} onClick={() => setFormOpen(true)}>Invite teacher</Button>
            )}
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Teacher</th>
                    <th>Department</th>
                    <th className="num">Classes</th>
                    <th className="num">Students</th>
                    <th>Attendance</th>
                    <th>Status</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((teacher) => (
                    <tr key={teacher.id}>
                      <td>
                        <div className="row gap-9">
                          <Avatar name={teacher.full_name} size="sm" />
                          <div>
                            <div className="cell-strong">{teacher.full_name}</div>
                            <div className="cell-sub">{teacher.email}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="small">{teacher.department ?? '—'}</div>
                        <div className="cell-sub">{teacher.title ?? 'Enseignant'}</div>
                      </td>
                      <td className="num">{teacher.classes}</td>
                      <td className="num">{teacher.students}</td>
                      <td style={{ width: 150 }}>
                        <div className="meter-row">
                          <Progress value={teacher.rate} tone={teacher.rate >= 75 ? 'green' : 'rose'} label={`${teacher.full_name} attendance`} />
                          <span className="meter-val">{teacher.rate}%</span>
                        </div>
                      </td>
                      <td>
                        <Badge tone={STATUS_TONE[teacher.status] ?? 'neutral'} dot>{teacher.status}</Badge>
                      </td>
                      <td>
                        <div className="actions">
                          <IconButton label={`Edit ${teacher.full_name}`} icon={Pencil} onClick={() => { setEditing(teacher); setFormOpen(true) }} />
                          <Menu button={<IconButton label={`Actions for ${teacher.full_name}`} icon={UserCheck} />}>
                            <MenuItem onClick={() => { setEditing(teacher); setFormOpen(true) }}>Edit profile</MenuItem>
                            {teacher.status !== 'active' ? (
                              <MenuItem icon={UserCheck} onClick={() => changeStatus(teacher, 'active')} disabled={busyId === teacher.id}>Activate access</MenuItem>
                            ) : null}
                            {teacher.status !== 'suspended' ? (
                              <MenuItem icon={ShieldOff} danger onClick={() => changeStatus(teacher, 'suspended')} disabled={busyId === teacher.id}>Suspend access</MenuItem>
                            ) : null}
                          </Menu>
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
        <span className="xs muted-2">Suspending a teacher blocks new sign-ins but preserves their classes and attendance history.</span>
        <span className="xs muted-2">Invited teachers join automatically on first sign-in.</span>
      </div>

      <TeacherModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        teacher={editing}
        onSaved={teachers.reload}
      />
    </>
  )
}
