import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icons'
import { ClassFormModal } from '../../components/ClassModuleForms'
import { Badge, Button, IconButton, Modal, useToast } from '../../components/ui'
import { PageHeader } from '../../components/Layout'
import { useData } from '../../lib/data'
import { cn } from '../../lib/utils'

function ClassRing({ value, color }) {
  const size = 54
  const stroke = 5
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const safeValue = Number(value ?? 0)
  const dash = (safeValue / 100) * circumference

  return (
    <div className="class-progress-ring" title={value === null || value === undefined ? 'No attendance recorded' : `${value}% attendance`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#F1F5F9" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="class-progress-ring__text">
        {value === null || value === undefined ? '—' : `${Math.round(safeValue)}%`}
      </span>
    </div>
  )
}

export default function TeacherClasses() {
  const toast = useToast()
  const { classes, modules, canEdit, saveClass, deleteClass } = useData()
  const [filter, setFilter] = useState('active')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('recent')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [error, setError] = useState('')

  const counts = useMemo(
    () => ({
      all: classes.length,
      active: classes.filter((item) => !item.isArchived).length,
      archived: classes.filter((item) => item.isArchived).length,
    }),
    [classes],
  )

  const visible = useMemo(
    () =>
      classes
        .filter((item) => (filter === 'all' ? true : Boolean(item.isArchived) === (filter === 'archived')))
        .filter((item) => `${item.code} ${item.title} ${item.room}`.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => {
          if (sort === 'name') return a.title.localeCompare(b.title)
          if (sort === 'attendance') {
            const aRate = a.attendance ?? -1
            const bRate = b.attendance ?? -1
            return bRate - aRate
          }
          if (sort === 'students') return b.students - a.students
          return 0
        }),
    [classes, filter, query, sort],
  )

  const openCreate = () => {
    setEditing(null)
    setError('')
    setFormOpen(true)
  }

  const openEdit = (cls) => {
    setEditing(cls)
    setError('')
    setFormOpen(true)
  }

  const handleSave = async (input) => {
    setError('')
    const saved = await saveClass(input, editing?.id ?? null)
    toast({
      title: editing ? 'Class updated' : 'Class created',
      text: `${saved.code} · ${saved.title} is ready.`,
    })
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    try {
      await deleteClass(confirmDelete.id)
      toast({ title: 'Class archived', text: `${confirmDelete.code} was archived and its students were reassigned.` })
      setConfirmDelete(null)
    } catch (deleteError) {
      setError(deleteError.message)
      setConfirmDelete(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Teaching workspace"
        title="Classes"
        subtitle="Create cohorts, manage their schedules and assign teaching modules."
        actions={
          <>
            <Button icon="layers" onClick={() => { window.location.hash = '/teacher/modules' }}>
              Modules
            </Button>
            <Button variant="primary" icon="plus" disabled={!canEdit} onClick={openCreate}>
              New class
            </Button>
          </>
        }
      />

      {error && <p className="form-error mb-16"><Icon name="alertCircle" size={13} /> {error}</p>}

      <div className="row row--between row--wrap" style={{ marginBottom: 18 }}>
        <div className="filter-tabs">
          {[
            ['active', 'Active', counts.active],
            ['archived', 'Archived', counts.archived],
            ['all', 'All classes', counts.all],
          ].map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              className={cn('filter-tab', filter === key && 'is-active')}
              onClick={() => setFilter(key)}
            >
              {label}
              <span className="filter-tab__count">{count}</span>
            </button>
          ))}
        </div>

        <div className="toolbar">
          <div className="search-field" style={{ width: 240 }}>
            <Icon name="search" size={15} />
            <input className="input" placeholder="Search classes…" value={query} onChange={(event) => setQuery(event.target.value)} />
          </div>
          <select className="select" style={{ width: 150 }} value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="recent">Recently active</option>
            <option value="name">Name A–Z</option>
            <option value="attendance">Highest attendance</option>
            <option value="students">Largest class</option>
          </select>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-state__icon"><Icon name="book" size={22} /></div>
            <h3>No classes found</h3>
            <p>Try a different filter or create a new class.</p>
          </div>
        </div>
      ) : (
        <div className="class-grid">
          {visible.map((item) => {
            const moduleCount = modules.filter((module) => (item.moduleIds ?? []).includes(module.id)).length
            return (
              <div className="class-card-wrap" key={item.id}>
                <a
                  className="class-card"
                  href={`#/teacher/classes/${item.id}`}
                  style={{ '--class-color': item.color, '--class-tint': item.tint }}
                >
                  <div className="class-card__top">
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span className="class-code">{item.code}</span>
                        {item.isArchived && <Badge tone="slate">Archived</Badge>}
                      </div>
                      <h3 className="mt-8">{item.title}</h3>
                    </div>
                    <ClassRing value={item.attendance} color={item.color} />
                  </div>

                  <div className="class-card__meta">
                    <span><Icon name="calendar" size={12} /> {item.schedule}</span>
                    <span><Icon name="mapPin" size={12} /> {item.room} · {item.term}</span>
                  </div>

                  <div className="class-card__stats">
                    <div>
                      <div className="class-stat__label">Students</div>
                      <div className="class-stat__value">{item.students}</div>
                    </div>
                    <div>
                      <div className="class-stat__label">Modules</div>
                      <div className="class-stat__value">{moduleCount}</div>
                    </div>
                    <div>
                      <div className="class-stat__label">Sessions</div>
                      <div className="class-stat__value">{item.sessions}</div>
                    </div>
                  </div>

                  <div className="class-card__foot">
                    <span className="row" style={{ gap: 5 }}>
                      <span
                        className="status-dot"
                        style={{
                          background: item.isArchived
                            ? '#94A3B8'
                            : item.attendance >= 90
                              ? '#16A34A'
                              : item.attendance >= 85
                                ? '#D97706'
                                : '#DC2626',
                        }}
                      />
                      {item.isArchived ? 'Archived' : item.nextSession}
                    </span>
                    <span className="card-link">Open <Icon name="arrowRight" size={12} /></span>
                  </div>
                </a>
                {canEdit && (
                  <div className="class-card__actions">
                    <IconButton icon="edit" label={`Edit ${item.code}`} size={15} onClick={() => openEdit(item)} />
                    <IconButton icon="trash" label={`Delete ${item.code}`} size={15} onClick={() => setConfirmDelete(item)} />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <ClassFormModal
        key={`${editing?.id ?? 'new'}-${formOpen ? 'open' : 'closed'}`}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        cls={editing}
        onSave={handleSave}
      />

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Archive class"
        subtitle="Students in this class will be moved to another active class. Attendance history is preserved."
        icon="book"
        width="narrow"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" icon="book" onClick={handleDelete}>Archive class</Button>
          </>
        }
      >
        <p className="small">Archive <strong>{confirmDelete?.code} · {confirmDelete?.title}</strong>?</p>
      </Modal>
    </>
  )
}
