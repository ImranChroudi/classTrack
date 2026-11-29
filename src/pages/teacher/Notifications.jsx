import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Bell,
  CalendarClock,
  CheckCheck,
  ClipboardCheck,
  Inbox,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { useAsync } from '../../lib/hooks'
import { fmtDateTime, fromNow } from '../../lib/utils'
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  PageHeader,
  Segmented,
  Skeleton,
  StatCard,
  useToast,
} from '../../components/ui'

const KIND_ICON = {
  schedule: CalendarClock,
  attendance: ClipboardCheck,
  teacher: UserPlus,
  alert: ShieldAlert,
  system: Bell,
}

export default function TeacherNotifications() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const toast = useToast()
  const [filter, setFilter] = useState('all')
  const [clearOpen, setClearOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const notifications = useAsync(
    () => auth.backend.listNotifications(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )

  const items = notifications.data ?? []
  const unread = items.filter((item) => !item.read_at)
  const filtered = filter === 'unread' ? unread : items

  const stats = useMemo(() => {
    const today = items.filter((item) => new Date(item.created_at).toDateString() === new Date().toDateString())
    return { total: items.length, unread: unread.length, today: today.length }
  }, [items, unread])

  const open = async (item) => {
    if (!item.read_at) {
      try {
        await auth.backend.markNotificationRead(item.id)
        notifications.setData((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read_at: new Date().toISOString() } : entry)))
      } catch {
        /* non-fatal */
      }
    }
    if (item.link) navigate(item.link)
  }

  const markAll = async () => {
    setBusy(true)
    try {
      await auth.backend.markAllNotificationsRead()
      notifications.setData((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })))
      toast.success('All notifications marked as read')
    } catch (error) {
      toast.error('Could not update notifications', error.message)
    } finally {
      setBusy(false)
    }
  }

  const clearAll = async () => {
    setBusy(true)
    try {
      await auth.backend.clearNotifications()
      notifications.setData([])
      setClearOpen(false)
      toast.success('Notification history cleared')
    } catch (error) {
      toast.error('Could not clear notifications', error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        subtitle="Schedule changes, attendance alerts and institution updates."
        actions={
          <>
            <Button variant="secondary" size="sm" icon={Trash2} onClick={() => setClearOpen(true)} disabled={!items.length}>Clear all</Button>
            <Button variant="primary" size="sm" icon={CheckCheck} onClick={markAll} loading={busy} disabled={!unread.length}>
              Mark all read
            </Button>
          </>
        }
      />

      <div className="stat-grid mb-20">
        <StatCard label="Unread" value={stats.unread} icon={Inbox} tone="amber" foot="needs attention" />
        <StatCard label="Total" value={stats.total} icon={Bell} foot="in your inbox" />
        <StatCard label="Today" value={stats.today} icon={CalendarClock} tone="blue" foot="new notifications" />
      </div>

      <Card>
        <div className="table-toolbar">
          <div className="grow">
            <h3>All notifications</h3>
            <div className="small muted">Attendance alerts and schedule changes are generated automatically.</div>
          </div>
          <Segmented
            ariaLabel="Notification filter"
            value={filter}
            onChange={setFilter}
            options={[
              { value: 'all', label: 'All', count: items.length },
              { value: 'unread', label: 'Unread', count: unread.length },
            ]}
          />
        </div>

        {notifications.loading && !notifications.data ? (
          <div style={{ padding: 20 }} className="stack gap-10">
            {[0, 1, 2, 3].map((key) => <Skeleton key={key} style={{ height: 62, borderRadius: 10 }} />)}
          </div>
        ) : notifications.error ? (
          <div style={{ padding: 20 }}>
            <ErrorState title="Could not load notifications" message={notifications.error.message} onRetry={notifications.reload} />
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={filter === 'unread' ? CheckCheck : Bell}
            title={filter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
            description={
              filter === 'unread'
                ? 'Every notification has been read.'
                : 'Attendance alerts and schedule changes will appear here.'
            }
          />
        ) : (
          <div className="list">
            {filtered.map((item) => {
              const Icon = KIND_ICON[item.kind] ?? Bell
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`list-item ${!item.read_at ? 'unread' : ''}`}
                  style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: !item.read_at ? '#fbfbff' : 'transparent', textAlign: 'left', cursor: item.link ? 'pointer' : 'default' }}
                  onClick={() => open(item)}
                >
                  <span className="li-icon" style={!item.read_at ? { background: 'var(--indigo-50)', color: 'var(--indigo-700)', borderColor: 'var(--indigo-100)' } : undefined}>
                    <Icon size={15} />
                  </span>
                  <span className="li-main">
                    <span className="li-title row gap-8">
                      {item.title}
                      {!item.read_at ? <span className="status-dot present" style={{ width: 6, height: 6 }} /> : null}
                    </span>
                    <span className="li-sub">{item.body}</span>
                  </span>
                  <span className="li-time" title={fmtDateTime(item.created_at)}>{fromNow(item.created_at)}</span>
                </button>
              )
            })}
          </div>
        )}
      </Card>

      <div className="row between mt-16" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="xs muted-2">Notifications are kept for 90 days in production.</span>
        <Badge tone="outline">{unread.length} unread</Badge>
      </div>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={clearAll}
        loading={busy}
        title="Clear all notifications?"
        description="This removes every notification from your inbox. Attendance and session records are not affected."
        confirmLabel="Clear notifications"
        icon={Trash2}
      />
    </>
  )
}
