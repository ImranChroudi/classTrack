import { useState } from 'react'
import { Icon } from './Icons'
import { Button, Field, Modal } from './ui'
import { cn } from '../lib/utils'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
const COLORS = ['#2563EB', '#7C3AED', '#0D9488', '#D97706', '#DB2777']

// The parent remounts these modals with a new key each time they open, so the
// initial value is always fresh without an effect that resets local state.
function useFormState(initial) {
  return useState(initial)
}

export function ClassFormModal({ open, onClose, cls, onSave }) {
  const [form, setForm] = useFormState(
    {
      code: cls?.code ?? '',
      title: cls?.title ?? '',
      description: cls?.description ?? '',
      room: cls?.room && cls.room !== 'TBD' ? cls.room : '',
      expectedStudents: String(cls?.expectedStudents ?? cls?.students ?? 30),
      days: cls?.days?.length ? cls.days : ['Mon'],
      start: cls?.start ?? '09:00',
      end: cls?.end ?? '10:30',
      color: cls?.color ?? COLORS[0],
      isArchived: Boolean(cls?.isArchived || cls?.status === 'archived'),
    },
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))

  const submit = async () => {
    setError('')
    setSaving(true)
    try {
      await onSave({
        code: form.code,
        title: form.title,
        description: form.description,
        room: form.room,
        expectedStudents: form.expectedStudents,
        days: form.days,
        start: form.start,
        end: form.end,
        color: form.color,
        isArchived: form.isArchived,
      })
      onClose()
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this class.')
    } finally {
      setSaving(false)
    }
  }

  const toggleDay = (day) =>
    update(
      'days',
      form.days.includes(day) ? form.days.filter((item) => item !== day) : [...form.days, day],
    )

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={cls ? `Edit ${cls.code}` : 'Create a class'}
      subtitle="Classes are the cohorts you teach. Modules are assigned separately."
      icon="book"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="check" disabled={saving} onClick={submit}>
            {saving ? 'Saving…' : cls ? 'Save changes' : 'Create class'}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Class code">
          <input className="input" placeholder="CS-320" value={form.code} onChange={(event) => update('code', event.target.value)} />
        </Field>
        <Field label="Room">
          <input className="input" placeholder="B-204" value={form.room} onChange={(event) => update('room', event.target.value)} />
        </Field>
        <Field label="Class title" full>
          <input className="input" placeholder="Distributed Systems" value={form.title} onChange={(event) => update('title', event.target.value)} />
        </Field>
        <Field label="Description" full>
          <textarea className="textarea" rows="2" value={form.description} onChange={(event) => update('description', event.target.value)} />
        </Field>
        <Field label="Meeting days" full>
          <div className="day-picker">
            {WEEKDAYS.map((day) => (
              <button
                key={day}
                type="button"
                className={cn('day-chip', form.days.includes(day) && 'is-active')}
                onClick={() => toggleDay(day)}
              >
                {day}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Starts">
          <input className="input" type="time" value={form.start} onChange={(event) => update('start', event.target.value)} />
        </Field>
        <Field label="Ends">
          <input className="input" type="time" value={form.end} onChange={(event) => update('end', event.target.value)} />
        </Field>
        <Field label="Expected students">
          <input className="input" type="number" min="0" value={form.expectedStudents} onChange={(event) => update('expectedStudents', event.target.value)} />
        </Field>
        <Field label="Colour">
          <div className="color-picker">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={cn('color-dot', form.color === color && 'is-active')}
                style={{ background: color }}
                aria-label={`Use ${color}`}
                onClick={() => update('color', color)}
              />
            ))}
          </div>
        </Field>
        {cls && (
          <label className="check-line field--full">
            <input type="checkbox" className="checkbox" checked={form.isArchived} onChange={(event) => update('isArchived', event.target.checked)} />
            Archive this class (hidden from active lists)
          </label>
        )}
      </div>
      {error && <p className="form-error"><Icon name="alertCircle" size={13} /> {error}</p>}
    </Modal>
  )
}

export function ModuleFormModal({ open, onClose, module, classes, onSave }) {
  const [form, setForm] = useFormState(
    {
      code: module?.code ?? '',
      title: module?.title ?? '',
      description: module?.description ?? '',
      color: module?.color ?? COLORS[1],
      classIds: module?.classIds ?? [],
      isArchived: Boolean(module?.isArchived),
    },
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }))
  const toggleClass = (id) =>
    update(
      'classIds',
      form.classIds.includes(id) ? form.classIds.filter((item) => item !== id) : [...form.classIds, id],
    )

  const submit = async () => {
    setError('')
    setSaving(true)
    try {
      await onSave(form)
      onClose()
    } catch (saveError) {
      setError(saveError.message || 'Unable to save this module.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={module ? `Edit ${module.code}` : 'Create a module'}
      subtitle="Modules describe what is taught. Attach each one to the classes that receive it."
      icon="layers"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" icon="check" disabled={saving} onClick={submit}>
            {saving ? 'Saving…' : module ? 'Save changes' : 'Create module'}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Module code">
          <input className="input" placeholder="MOD-DS" value={form.code} onChange={(event) => update('code', event.target.value)} />
        </Field>
        <Field label="Colour">
          <div className="color-picker">
            {COLORS.map((color) => (
              <button
                key={color}
                type="button"
                className={cn('color-dot', form.color === color && 'is-active')}
                style={{ background: color }}
                aria-label={`Use ${color}`}
                onClick={() => update('color', color)}
              />
            ))}
          </div>
        </Field>
        <Field label="Module title" full>
          <input className="input" placeholder="Data Structures & Algorithms" value={form.title} onChange={(event) => update('title', event.target.value)} />
        </Field>
        <Field label="Description" full>
          <textarea className="textarea" rows="2" value={form.description} onChange={(event) => update('description', event.target.value)} />
        </Field>
        <Field label="Assign to classes" full hint="A module can be taught to several active classes.">
          <div className="class-picker">
            {classes.map((cls) => (
              <label key={cls.id} className={cn('class-picker__item', form.classIds.includes(cls.id) && 'is-active')}>
                <input type="checkbox" className="checkbox" checked={form.classIds.includes(cls.id)} onChange={() => toggleClass(cls.id)} />
                <span className="class-code">{cls.code}</span>
                <span className="small">{cls.title}</span>
              </label>
            ))}
          </div>
        </Field>
        {module && (
          <label className="check-line field--full">
            <input type="checkbox" className="checkbox" checked={form.isArchived} onChange={(event) => update('isArchived', event.target.checked)} />
            Archive this module
          </label>
        )}
      </div>
      <div className="info-banner info-banner--amber mt-16">
        <Icon name="alertTriangle" size={15} className="info-banner__icon" />
        Removing a class from a module deletes its sessions and attendance records for that
        module/class pairing (report-only history may remain). Renaming or recolouring a module does
        not affect them.
      </div>
      {error && <p className="form-error"><Icon name="alertCircle" size={13} /> {error}</p>}
    </Modal>
  )
}
