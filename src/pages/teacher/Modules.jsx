import { useMemo, useState } from 'react'
import { Icon } from '../../components/Icons'
import { ModuleFormModal } from '../../components/ClassModuleForms'
import { Badge, Button, EmptyState, IconButton, Modal, useToast } from '../../components/ui'
import { PageHeader } from '../../components/Layout'
import { useData } from '../../lib/data'
import { cn } from '../../lib/utils'

const PAGE_SIZE = 8

export default function TeacherModules() {
  const toast = useToast()
  const { modules, classes, activeClasses, canEdit, saveModule, deleteModule } = useData()
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('active')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [error, setError] = useState('')

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return modules
      .filter((item) => (filter === 'all' ? true : Boolean(item.isArchived) === (filter === 'archived')))
      .filter((item) => `${item.code} ${item.title} ${item.description ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => a.code.localeCompare(b.code))
  }, [filter, modules, query])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const rows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const openCreate = () => {
    setEditing(null)
    setError('')
    setFormOpen(true)
  }

  const openEdit = (module) => {
    setEditing(module)
    setError('')
    setFormOpen(true)
  }

  const handleSave = async (input) => {
    setError('')
    const saved = await saveModule(input, editing?.id ?? null)
    toast({
      title: editing ? 'Module updated' : 'Module created',
      text: `${saved.code} · ${saved.title} is attached to ${saved.classIds.length} class${saved.classIds.length === 1 ? '' : 'es'}.`,
    })
  }

  const handleDelete = async () => {
    if (!confirmDelete) return
    setError('')
    try {
      await deleteModule(confirmDelete.id)
      toast({ title: 'Module archived', text: `${confirmDelete.code} was archived; its sessions and attendance are kept.` })
      setConfirmDelete(null)
    } catch (deleteError) {
      setError(deleteError.message)
      setConfirmDelete(null)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Curriculum"
        title="Modules"
        subtitle="Define what you teach, then attach each module to one or more classes."
        actions={
          <Button variant="primary" icon="plus" disabled={!canEdit} onClick={openCreate}>
            New module
          </Button>
        }
      />

      {!canEdit && (
        <div className="info-banner info-banner--amber mb-16">
          <Icon name="lock" size={15} className="info-banner__icon" />
          Your account has read-only access. Ask an administrator or teacher for edit permissions.
        </div>
      )}
      {error && <p className="form-error mb-16"><Icon name="alertCircle" size={13} /> {error}</p>}

      <div className="grid grid-3">
        {[
          ['Modules', modules.length, 'bookOpen'],
          ['Assigned links', modules.reduce((sum, item) => sum + item.classIds.length, 0), 'layers'],
          ['Active classes', classes.filter((item) => !item.isArchived).length, 'users'],
        ].map(([label, value, icon]) => (
          <div className="stat-card" key={label}>
            <div className="stat-card__top">
              <span className="stat-card__label">{label}</span>
              <span className="stat-card__icon stat-card__icon--purple"><Icon name={icon} size={17} /></span>
            </div>
            <div className="stat-card__value">{value}</div>
          </div>
        ))}
      </div>

      <section className="card mt-20">
        <div className="card__body--tight" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
          <div className="toolbar">
            <div className="search-field" style={{ maxWidth: 300 }}>
              <Icon name="search" size={15} />
              <input className="input" placeholder="Search modules…" value={query} onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
            </div>
            <div className="filter-tabs">
              {[
                ['active', 'Active'],
                ['archived', 'Archived'],
                ['all', 'All'],
              ].map(([key, label]) => (
                <button key={key} type="button" className={cn('filter-tab', filter === key && 'is-active')} onClick={() => { setFilter(key); setPage(1) }}>
                  {label}
                </button>
              ))}
            </div>
            <span className="toolbar__spacer" />
            <span className="tiny muted">{filtered.length} modules</span>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Module</th>
                <th>Code</th>
                <th>Classes</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((module) => (
                <tr key={module.id}>
                  <td>
                    <div className="row" style={{ gap: 9 }}>
                      <span className="module-swatch" style={{ background: module.color }} />
                      <div>
                        <div className="cell-strong">{module.title}</div>
                        <div className="cell-muted">{module.description || 'No description'}</div>
                      </div>
                    </div>
                  </td>
                  <td className="mono cell-muted">{module.code}</td>
                  <td>
                    <div className="row" style={{ gap: 5, flexWrap: 'wrap' }}>
                      {module.classIds.length === 0 && <span className="tiny muted">Unassigned</span>}
                      {module.classIds.slice(0, 4).map((id) => {
                        const cls = classes.find((item) => item.id === id)
                        return cls ? <span className="class-code" key={id}>{cls.code}</span> : null
                      })}
                      {module.classIds.length > 4 && <span className="tiny muted">+{module.classIds.length - 4}</span>}
                    </div>
                  </td>
                  <td>
                    <Badge tone={module.isArchived ? 'slate' : 'green'} dot>
                      {module.isArchived ? 'Archived' : 'Active'}
                    </Badge>
                  </td>
                  <td>
                    <div className="table-actions">
                      <IconButton icon="edit" label={`Edit ${module.code}`} disabled={!canEdit} onClick={() => openEdit(module)} />
                      <IconButton icon="trash" label={`Delete ${module.code}`} disabled={!canEdit} onClick={() => setConfirmDelete(module)} />
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan="5">
                    <EmptyState
                      icon="layers"
                      title="No modules found"
                      text="Create a module or adjust the current filters."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <span>Showing {filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of {filtered.length}</span>
          <div className="pagination">
            <button type="button" className="page-btn" disabled={safePage === 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page">
              <Icon name="chevronLeft" size={14} />
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
              <button key={number} type="button" className={cn('page-btn', number === safePage && 'is-active')} onClick={() => setPage(number)}>
                {number}
              </button>
            ))}
            <button type="button" className="page-btn" disabled={safePage === totalPages} onClick={() => setPage(safePage + 1)} aria-label="Next page">
              <Icon name="chevronRight" size={14} />
            </button>
          </div>
        </div>
      </section>

      <ModuleFormModal
        key={`${editing?.id ?? 'new'}-${formOpen ? 'open' : 'closed'}`}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        module={editing}
        classes={activeClasses}
        onSave={handleSave}
      />

      <Modal
        open={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        title="Archive module"
        subtitle="The module is hidden from active lists. Its class links, sessions and attendance history are kept."
        icon="trash"
        width="narrow"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" icon="trash" onClick={handleDelete}>Archive module</Button>
          </>
        }
      >
        <p className="small">Delete <strong>{confirmDelete?.code} · {confirmDelete?.title}</strong>?</p>
      </Modal>
    </>
  )
}
