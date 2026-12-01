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
import { sendInviteEmail } from '../../lib/inviteEmail'
import { DEPARTMENTS } from '../../lib/constants.js'
import {
  AutofillButton,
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

const TEACHER_SAMPLES = [
  { full_name: 'Salma Benjelloun', email: 's.benjelloun@issa.ma', phone: '+212 6 61 12 34 56', department: 'Génie Informatique', title: 'Maître de conférences' },
  { full_name: 'Karim Tazi', email: 'k.tazi@issa.ma', phone: '+212 6 62 45 78 21', department: 'Ingénierie des Données', title: 'Enseignant' },
  { full_name: 'Nadia El Fassi', email: 'n.elfassi@issa.ma', phone: '+212 6 63 90 11 44', department: 'Mathématiques & Physique', title: 'Professeure habilitée' },
  { full_name: 'Omar Berrada', email: 'o.berrada@issa.ma', phone: '+212 6 64 27 63 09', department: 'Génie Électrique', title: 'Enseignant' },
]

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

  const fillExample = () => {
    const sample = TEACHER_SAMPLES[Math.floor(Math.random() * TEACHER_SAMPLES.length)]
    const [local, domain] = sample.email.split('@')
    setForm({
      ...sample,
      email: `${local}${Math.floor(10 + Math.random() * 90)}@${domain}`,
    })
    setError(null)
  }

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
        toast.success('Invitation created', `${form.full_name} can join with ${form.email}. Use the mail icon to email it.`)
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
      description={teacher ? 'Update the profile shown across classes and reports.' : 'They can join after signing up with this exact full name and email.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="teacher-form" variant="primary" loading={saving} icon={teacher ? Pencil : UserPlus}>
            {teacher ? 'Save changes' : 'Create invitation'}
          </Button>
        </>
      }
    >
      <form id="teacher-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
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

  const emailInvite = async (teacher) => {
    setBusyId(teacher.id)
    try {
      const channel = await sendInviteEmail({
        fullName: teacher.full_name,
        email: teacher.email,
        institutionName: auth.institution?.name,
      })
      toast.success(
        channel === 'email' ? 'Invitation email sent' : 'Email draft opened',
        channel === 'email' ? teacher.email : `Send the draft to ${teacher.email}`,
      )
    } catch (error) {
      toast.error('Could not send the invitation', error.message)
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
                          {teacher.status === 'invited' ? (
                            <IconButton
                              label={`Email invitation to ${teacher.full_name}`}
                              icon={Mail}
                              onClick={() => emailInvite(teacher)}
                              disabled={busyId === teacher.id}
                            />
                          ) : null}
                          <IconButton label={`Edit ${teacher.full_name}`} icon={Pencil} onClick={() => { setEditing(teacher); setFormOpen(true) }} />
                          <Menu button={<IconButton label={`Actions for ${teacher.full_name}`} icon={UserCheck} />}>
                            <MenuItem onClick={() => { setEditing(teacher); setFormOpen(true) }}>Edit profile</MenuItem>
                            {teacher.status === 'invited' ? (
                              <MenuItem icon={Mail} onClick={() => emailInvite(teacher)} disabled={busyId === teacher.id}>Send invitation email</MenuItem>
                            ) : null}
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
