import { useEffect, useState } from 'react'
import { useAuthContext } from '../lib/auth'
import { CLASS_COLORS, CLASS_TONE, DEPARTMENTS, LEVELS, ROOMS } from '../lib/constants.js'
import { useToast } from './ui'
import { AutofillButton, Button, Field, Input, Modal, Select, Textarea } from './ui'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function useForm(open, initial, empty) {
  const [form, setForm] = useState(empty)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!open) return
    setForm(initial ? { ...empty, ...initial } : empty)
    setErrors({})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initial])

  const set = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
  }

  return { form, setForm, set, errors, setErrors }
}

/* ------------------------------------------------------------------ */
/* Class                                                               */
/* ------------------------------------------------------------------ */

const EMPTY_CLASS = {
  name: '',
  code: '',
  level: LEVELS[0],
  department: DEPARTMENTS[0],
  room: ROOMS[3],
  color: 'indigo',
  teacher_id: '',
}

const CLASS_SAMPLES = [
  { name: 'Génie Informatique — 3A', code: 'GI-3A', level: '3ème année', department: 'Génie Informatique', room: 'Salle A12', color: 'indigo' },
  { name: 'Ingénierie des Données — 2B', code: 'ID-2B', level: '2ème année', department: 'Ingénierie des Données', room: 'Labo Informatique 1', color: 'teal' },
  { name: 'Génie Électrique — 4A', code: 'GE-4A', level: '4ème année', department: 'Génie Électrique', room: 'Labo Électronique', color: 'amber' },
  { name: 'Génie Civil — 1A', code: 'GC-1A', level: '1ère année', department: 'Génie Civil', room: 'Amphi B', color: 'rose' },
]

const pick = (list) => list[Math.floor(Math.random() * list.length)]
const uniqueSuffix = () => Math.floor(10 + Math.random() * 90)

export function ClassFormModal({ open, onClose, initial, classId, teachers, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const empty = { ...EMPTY_CLASS, teacher_id: teachers?.[0]?.id ?? auth.profile?.id ?? '' }
  const { form, setForm, set, errors, setErrors } = useForm(open, initial, empty)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState(null)

  const fillExample = () => {
    const sample = pick(CLASS_SAMPLES)
    setForm({
      ...empty,
      ...sample,
      code: `${sample.code}-${uniqueSuffix()}`,
      teacher_id: form.teacher_id || empty.teacher_id,
    })
    setErrors({})
    setServerError(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!form.name.trim()) nextErrors.name = 'Class name is required.'
    if (!form.code.trim()) nextErrors.code = 'A short code is required.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setSaving(true)
    setServerError(null)
    try {
      const payload = {
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        level: form.level,
        department: form.department,
        room: form.room,
        color: form.color,
        teacher_id: form.teacher_id || undefined,
      }
      const result = classId
        ? await auth.backend.updateClass(classId, payload)
        : await auth.backend.createClass(payload)
      toast.success(classId ? 'Class updated' : 'Class created', `${payload.code} · ${payload.name}`)
      onSaved?.(result)
      onClose()
    } catch (error) {
      setServerError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={classId ? 'Edit class' : 'Create a class'}
      description={classId ? 'Update the class identity and room.' : 'Classes group students, modules and sessions.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="class-form" variant="primary" loading={saving}>
            {classId ? 'Save changes' : 'Create class'}
          </Button>
        </>
      }
    >
      <form id="class-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
        {serverError ? (
          <div className="notice notice-danger mb-16">{serverError}</div>
        ) : null}
        <div className="form-grid">
          <Field label="Class name" htmlFor="class-name" required error={errors.name} className="span-2">
            <Input
              id="class-name"
              value={form.name}
              onChange={(event) => set('name', event.target.value)}
              placeholder="Génie Informatique — 3A"
              invalid={Boolean(errors.name)}
              autoFocus
            />
          </Field>
          <Field label="Code" htmlFor="class-code" required error={errors.code} hint="Short identifier, e.g. GI-3A.">
            <Input
              id="class-code"
              value={form.code}
              onChange={(event) => set('code', event.target.value.toUpperCase())}
              placeholder="GI-3A"
              invalid={Boolean(errors.code)}
              className="mono"
              maxLength={12}
            />
          </Field>
          <Field label="Academic level" htmlFor="class-level">
            <Select id="class-level" value={form.level} onChange={(event) => set('level', event.target.value)}>
              {LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
            </Select>
          </Field>
          <Field label="Department" htmlFor="class-department">
            <Select id="class-department" value={form.department} onChange={(event) => set('department', event.target.value)}>
              {DEPARTMENTS.map((department) => <option key={department} value={department}>{department}</option>)}
            </Select>
          </Field>
          <Field label="Default room" htmlFor="class-room">
            <Select id="class-room" value={form.room} onChange={(event) => set('room', event.target.value)}>
              {ROOMS.map((room) => <option key={room} value={room}>{room}</option>)}
            </Select>
          </Field>
          {teachers?.length ? (
            <Field label="Assigned teacher" htmlFor="class-teacher" className="span-2">
              <Select id="class-teacher" value={form.teacher_id} onChange={(event) => set('teacher_id', event.target.value)}>
                <option value="">Unassigned</option>
                {teachers.map((teacher) => (
                  <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>
                ))}
              </Select>
            </Field>
          ) : null}
          <Field label="Colour" htmlFor="class-colour" className="span-2" hint="Used on the timetable and class cards.">
            <div className="row gap-8" id="class-colour">
              {CLASS_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={color}
                  aria-pressed={form.color === color}
                  onClick={() => set('color', color)}
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 9,
                    background: CLASS_TONE[color].bg,
                    border: form.color === color ? `2px solid ${CLASS_TONE[color].fg}` : '1px solid var(--line)',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {form.color === color ? <span style={{ width: 8, height: 8, borderRadius: 99, background: CLASS_TONE[color].fg }} /> : null}
                </button>
              ))}
            </div>
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Module                                                              */
/* ------------------------------------------------------------------ */

const EMPTY_MODULE = { name: '', code: '', credits: 4, hours: 36, teacher_id: '', description: '' }

const MODULE_SAMPLES = [
  { name: 'Développement Web Avancé', code: 'DWA-301', credits: 4, hours: 36, description: 'React, API design, authentication and deployment for modern web applications.' },
  { name: 'Bases de Données Relationnelles', code: 'BDR-201', credits: 5, hours: 42, description: 'Modelling, SQL, indexing, transactions and query optimisation.' },
  { name: 'Réseaux et Sécurité', code: 'RSX-302', credits: 3, hours: 30, description: 'TCP/IP, routing, firewalls and an introduction to network security.' },
  { name: 'Algorithmique Avancée', code: 'ALG-203', credits: 4, hours: 36, description: 'Graph algorithms, dynamic programming and complexity analysis.' },
]

export function ModuleFormModal({ open, onClose, classId, initial, moduleId, teachers, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const empty = { ...EMPTY_MODULE, teacher_id: auth.profile?.id ?? '' }
  const { form, setForm, set, errors, setErrors } = useForm(open, initial, empty)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState(null)

  const fillExample = () => {
    const sample = pick(MODULE_SAMPLES)
    setForm({
      ...empty,
      ...sample,
      code: `${sample.code}-${uniqueSuffix()}`,
      teacher_id: form.teacher_id || empty.teacher_id,
    })
    setErrors({})
    setServerError(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!form.name.trim()) nextErrors.name = 'Module name is required.'
    if (!form.code.trim()) nextErrors.code = 'Module code is required.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setSaving(true)
    setServerError(null)
    try {
      const payload = {
        class_id: classId,
        name: form.name.trim(),
        code: form.code.trim().toUpperCase(),
        credits: Number(form.credits) || 0,
        hours: Number(form.hours) || 0,
        teacher_id: form.teacher_id || undefined,
        description: form.description,
      }
      const result = moduleId
        ? await auth.backend.updateModule(moduleId, payload)
        : await auth.backend.createModule(payload)
      toast.success(moduleId ? 'Module updated' : 'Module added', payload.name)
      onSaved?.(result)
      onClose()
    } catch (error) {
      setServerError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={moduleId ? 'Edit module' : 'Add a module'}
      description="Modules connect your timetable, sessions and reports."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="module-form" variant="primary" loading={saving}>
            {moduleId ? 'Save module' : 'Add module'}
          </Button>
        </>
      }
    >
      <form id="module-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
        {serverError ? <div className="notice notice-danger mb-16">{serverError}</div> : null}
        <div className="form-grid">
          <Field label="Module name" htmlFor="module-name" required error={errors.name} className="span-2">
            <Input id="module-name" value={form.name} onChange={(event) => set('name', event.target.value)} placeholder="Développement Web Avancé" invalid={Boolean(errors.name)} autoFocus />
          </Field>
          <Field label="Module code" htmlFor="module-code" required error={errors.code}>
            <Input id="module-code" value={form.code} onChange={(event) => set('code', event.target.value.toUpperCase())} placeholder="DWA-301" className="mono" invalid={Boolean(errors.code)} />
          </Field>
          {/* <Field label="Credits" htmlFor="module-credits">
            <Input id="module-credits" type="number" min="0" max="30" value={form.credits} onChange={(event) => set('credits', event.target.value)} />
          </Field> */}
          <Field label="Total hours" htmlFor="module-hours">
            <Input id="module-hours" type="number" min="0" max="300" value={form.hours} onChange={(event) => set('hours', event.target.value)} />
          </Field>
          {teachers?.length ? (
            <Field label="Teacher" htmlFor="module-teacher">
              <Select id="module-teacher" value={form.teacher_id} onChange={(event) => set('teacher_id', event.target.value)}>
                <option value="">Unassigned</option>
                {teachers.map((teacher) => <option key={teacher.id} value={teacher.id}>{teacher.full_name}</option>)}
              </Select>
            </Field>
          ) : null}
          <Field label="Description" htmlFor="module-description" className="span-2">
            <Textarea id="module-description" value={form.description} onChange={(event) => set('description', event.target.value)} placeholder="Optional — topics, assessment or prerequisites." rows={3} />
          </Field>
        </div>
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Student                                                             */
/* ------------------------------------------------------------------ */

const EMPTY_STUDENT = {
  full_name: '',
  student_number: '',
  email: '',
  phone: '',
  class_id: '',
  program: '',
  level: '',
  status: 'active',
}

const STUDENT_SAMPLES = [
  { full_name: 'Aya El Idrissi', email: 'aya.elidrissi@etu.issa.ma', phone: '+212 6 61 24 18 07', program: 'Génie Informatique', level: '3ème année' },
  { full_name: 'Mehdi Ouazzani', email: 'mehdi.ouazzani@etu.issa.ma', phone: '+212 6 62 09 43 51', program: 'Ingénierie des Données', level: '2ème année' },
  { full_name: 'Sara Bennani', email: 'sara.bennani@etu.issa.ma', phone: '+212 6 63 77 20 14', program: 'Génie Électrique', level: '4ème année' },
  { full_name: 'Yassine Cherkaoui', email: 'yassine.cherkaoui@etu.issa.ma', phone: '+212 6 64 31 55 92', program: 'Génie Civil', level: '1ère année' },
]

export function StudentFormModal({ open, onClose, initial, studentId, classes = [], defaultClassId, onSaved }) {
  const auth = useAuthContext()
  const toast = useToast()
  const empty = { ...EMPTY_STUDENT, class_id: defaultClassId ?? classes[0]?.id ?? '' }
  const { form, setForm, set, errors, setErrors } = useForm(open, initial, empty)
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState(null)

  const fillExample = () => {
    const sample = pick(STUDENT_SAMPLES)
    const selected = classes.find((klass) => klass.id === form.class_id) ?? classes[0]
    const local = sample.email.split('@')[0]
    const classCode = (selected?.code ?? 'GI').replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 3) || 'GI'
    setForm({
      ...empty,
      full_name: sample.full_name,
      email: `${local}${uniqueSuffix()}@etu.issa.ma`,
      student_number: `2026-${classCode}-${Math.floor(1000 + Math.random() * 9000)}`,
      phone: sample.phone,
      class_id: form.class_id || empty.class_id,
      program: selected?.department ?? sample.program,
      level: selected?.level ?? sample.level,
      status: 'active',
    })
    setErrors({})
    setServerError(null)
  }

  const submit = async (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!form.full_name.trim()) nextErrors.full_name = 'Full name is required.'
    if (!form.student_number.trim()) nextErrors.student_number = 'Student number is required.'
    if (!emailPattern.test(form.email.trim())) nextErrors.email = 'Enter a valid email address.'
    if (!form.class_id) nextErrors.class_id = 'Choose a class.'
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors)
      return
    }
    setSaving(true)
    setServerError(null)
    try {
      const payload = {
        full_name: form.full_name.trim(),
        student_number: form.student_number.trim().toUpperCase(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        class_id: form.class_id,
        program: form.program || undefined,
        level: form.level || undefined,
        status: form.status,
      }
      const result = studentId
        ? await auth.backend.updateStudent(studentId, payload)
        : await auth.backend.createStudent(payload)
      toast.success(studentId ? 'Student updated' : 'Student added', payload.full_name)
      onSaved?.(result)
      onClose()
    } catch (error) {
      setServerError(error.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={studentId ? 'Edit student' : 'Add a student'}
      description={studentId ? 'Changes apply to future attendance only.' : 'Add a single student to a class roster.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="student-form" variant="primary" loading={saving}>
            {studentId ? 'Save student' : 'Add student'}
          </Button>
        </>
      }
    >
      <form id="student-form" onSubmit={submit}>
        <div className="row between mb-12">
          <span className="xs muted">Fill the form with a realistic example.</span>
          <AutofillButton onClick={fillExample} />
        </div>
        {serverError ? <div className="notice notice-danger mb-16">{serverError}</div> : null}
        <div className="form-grid">
          <Field label="Full name" htmlFor="student-name" required error={errors.full_name} className="span-2">
            <Input id="student-name" value={form.full_name} onChange={(event) => set('full_name', event.target.value)} placeholder="Aya El Idrissi" invalid={Boolean(errors.full_name)} autoFocus />
          </Field>
          <Field label="Student number" htmlFor="student-number" required error={errors.student_number}>
            <Input id="student-number" value={form.student_number} onChange={(event) => set('student_number', event.target.value.toUpperCase())} placeholder="2024-GI-0142" className="mono" invalid={Boolean(errors.student_number)} />
          </Field>
          <Field label="Email" htmlFor="student-email" required error={errors.email}>
            <Input id="student-email" type="email" value={form.email} onChange={(event) => set('email', event.target.value)} placeholder="aya.elidrissi@etu.issa.ma" invalid={Boolean(errors.email)} />
          </Field>
          <Field label="Class" htmlFor="student-class" required error={errors.class_id}>
            <Select id="student-class" value={form.class_id} onChange={(event) => set('class_id', event.target.value)} invalid={Boolean(errors.class_id)}>
              <option value="">Select a class…</option>
              {classes.map((klass) => <option key={klass.id} value={klass.id}>{klass.code} · {klass.name}</option>)}
            </Select>
          </Field>
          <Field label="Phone" htmlFor="student-phone">
            <Input id="student-phone" value={form.phone} onChange={(event) => set('phone', event.target.value)} placeholder="+212 6 61 00 00 00" />
          </Field>
          <Field label="Program" htmlFor="student-program">
            <Input id="student-program" value={form.program} onChange={(event) => set('program', event.target.value)} placeholder="Génie Informatique" />
          </Field>
          <Field label="Status" htmlFor="student-status">
            <Select id="student-status" value={form.status} onChange={(event) => set('status', event.target.value)}>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
          </Field>
        </div>
      </form>
    </Modal>
  )
}
