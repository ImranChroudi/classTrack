import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, CalendarDays, CornerDownLeft, Search, Users, X } from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync, useDebounced } from '../../lib/hooks'
import { fmtShortDate, fmtTime } from '../../lib/utils'
import { EmptyState, Kbd, Modal, Spinner } from '../ui'

export function GlobalSearch({ open, onClose }) {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const debounced = useDebounced(query, 220)
  const inputRef = useRef(null)
  const base = auth.profile?.role === 'admin' ? '/admin' : auth.profile?.role === 'student' ? '/student' : '/teacher'

  const { data, loading } = useAsync(
    () => (debounced.trim().length >= 2 ? auth.backend.search(debounced) : Promise.resolve({ students: [], classes: [], sessions: [] })),
    [debounced, auth.backend],
    { initialData: { students: [], classes: [], sessions: [] } },
  )

  useEffect(() => {
    if (open) {
      setQuery('')
      setTimeout(() => inputRef.current?.focus(), 60)
    }
  }, [open])

  const results = data ?? { students: [], classes: [], sessions: [] }
  const hasResults = results.students.length + results.classes.length + results.sessions.length > 0

  const go = (path) => {
    onClose()
    navigate(path)
  }

  const items = useMemo(
    () => [
      ...results.students.map((student) => ({
        key: `student-${student.id}`,
        icon: Users,
        title: student.full_name,
        sub: `${student.student_number} · ${student.class_code}`,
        path: `${base}/students?q=${encodeURIComponent(student.full_name)}`,
      })),
      ...results.classes.map((klass) => ({
        key: `class-${klass.id}`,
        icon: BookOpen,
        title: klass.name,
        sub: `${klass.code} · ${klass.students_count} students`,
        path: `${base}/classes/${klass.id}`,
      })),
      ...results.sessions.map((session) => ({
        key: `session-${session.id}`,
        icon: CalendarDays,
        title: session.module_name,
        sub: `${session.class_code} · ${fmtShortDate(session.starts_at)} ${fmtTime(session.starts_at)}`,
        path: auth.profile?.role === 'admin' ? '/admin/attendance' : `/teacher/attendance/${session.id}`,
      })),
    ],
    [results, base, auth.profile?.role],
  )

  return (
    <Modal open={open} onClose={onClose} title="Search ClassTrack" size="lg">
      <div className="input-affix" style={{ marginBottom: 14 }}>
        <Search size={16} />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search students, classes, modules or sessions…"
          aria-label="Search"
          onKeyDown={(event) => {
            if (event.key === 'Enter' && items[0]) go(items[0].path)
          }}
        />
        {query ? (
          <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} onClick={() => setQuery('')} aria-label="Clear">
            <X size={13} />
          </button>
        ) : (
          <Kbd>esc</Kbd>
        )}
      </div>

      {query.trim().length < 2 ? (
        <div className="small muted" style={{ padding: '18px 4px', textAlign: 'center' }}>
          Type at least two characters to search your workspace.
        </div>
      ) : loading ? (
        <div className="row gap-8" style={{ padding: 22, justifyContent: 'center' }}>
          <Spinner /> <span className="small muted">Searching…</span>
        </div>
      ) : !hasResults ? (
        <EmptyState
          small
          icon={Search}
          title="No matches"
          description={`Nothing found for “${query}”. Try a student number, class code or module name.`}
        />
      ) : (
        <div className="search-results">
          {items.map((item) => (
            <button key={item.key} type="button" className="search-result" onClick={() => go(item.path)}>
              <span className="sr-icon">
                <item.icon size={15} />
              </span>
              <span className="grow" style={{ textAlign: 'left' }}>
                <span className="sr-title">{item.title}</span>
                <span className="sr-sub">{item.sub}</span>
              </span>
              <CornerDownLeft size={13} className="muted-2" />
            </button>
          ))}
        </div>
      )}
      <div className="row gap-12 small muted-2 mt-16" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
        <span className="row gap-4"><Kbd>↵</Kbd> open first result</span>
        <span className="row gap-4"><Kbd>esc</Kbd> close</span>
      </div>
    </Modal>
  )
}
