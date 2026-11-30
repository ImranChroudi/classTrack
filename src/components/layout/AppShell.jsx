import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  Building2,
  CheckCheck,
  ChevronDown,
  CloudOff,
  GraduationCap,
  LogOut,
  Menu as MenuIcon,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react'
import { useAuthContext } from '../../lib/auth'
import { ADMIN_NAV, ROLE_LABELS, STUDENT_NAV, TEACHER_NAV } from '../../lib/constants.js'
import { cn, fmtDateTime } from '../../lib/utils'
import { useAsync } from '../../lib/hooks'
import {
  Avatar,
  Kbd,
  Menu,
  MenuItem,
  MenuLink,
  MenuSeparator,
  Spinner,
  useToast,
} from '../ui'
import { NavIcon } from './NavIcon'
import { GlobalSearch } from './GlobalSearch'

const BREADCRUMB_LABELS = {
  teacher: 'Teacher',
  admin: 'Administration',
  student: 'Student',
  dashboard: 'Dashboard',
  overview: 'Overview',
  classes: 'My Classes',
  students: 'Students',
  timetable: 'Timetable',
  attendance: 'Attendance',
  reports: 'Reports',
  notifications: 'Notifications',
  settings: 'Settings',
  teachers: 'Teachers',
  'check-in': 'QR check-in',
}

const ROLE_ICONS = { teacher: GraduationCap, admin: ShieldCheck, student: UserRound }

function Breadcrumbs() {
  const location = useLocation()
  const segments = location.pathname.split('/').filter(Boolean)
  const crumbs = segments.map((segment, index) => {
    const label = BREADCRUMB_LABELS[segment] ?? (index > 1 ? 'Details' : segment.replace(/-/g, ' '))
    return { label, path: `/${segments.slice(0, index + 1).join('/')}`, last: index === segments.length - 1 }
  })
  return (
    <nav className="breadcrumb" aria-label="Breadcrumb">
      {crumbs.map((crumb, index) => (
        <span key={crumb.path} className="row gap-6" style={{ minWidth: 0 }}>
          {index > 0 ? <span className="sep" aria-hidden="true">/</span> : null}
          {crumb.last ? (
            <span className="current" aria-current="page">{crumb.label}</span>
          ) : (
            <Link to={crumb.path} className="crumb-root" style={{ color: 'inherit' }}>{crumb.label}</Link>
          )}
        </span>
      ))}
    </nav>
  )
}

function NotificationPanel({ onNavigate }) {
  const auth = useAuthContext()
  const toast = useToast()
  const { data, loading, reload } = useAsync(
    () => auth.backend.listNotifications(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )
  const items = data ?? []
  const unread = items.filter((item) => !item.read_at).length

  const markAll = async () => {
    try {
      await auth.backend.markAllNotificationsRead()
      toast.success('All notifications marked as read')
      reload()
    } catch (error) {
      toast.error('Could not update notifications', error.message)
    }
  }

  return (
    <div className="notif-panel">
      <div className="notif-head">
        <div>
          <strong style={{ fontSize: 13 }}>Notifications</strong>
          <div className="xs muted">{unread ? `${unread} unread` : 'You are all caught up'}</div>
        </div>
        {unread ? (
          <button type="button" className="link-btn xs" onClick={markAll}>
            <CheckCheck size={13} /> Mark all read
          </button>
        ) : null}
      </div>
      <div className="notif-list">
        {loading ? (
          <div className="row gap-8" style={{ padding: 20, justifyContent: 'center' }}>
            <Spinner /> <span className="small muted">Loading…</span>
          </div>
        ) : items.length === 0 ? (
          <div className="empty empty-sm" style={{ padding: '26px 16px' }}>
            <div className="empty-icon"><Bell size={18} /></div>
            <h3 style={{ fontSize: 13 }}>No notifications</h3>
            <p style={{ fontSize: 11.5 }}>Attendance alerts and schedule changes will appear here.</p>
          </div>
        ) : (
          items.slice(0, 5).map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn('notif-item', !item.read_at && 'unread')}
              onClick={async () => {
                if (!item.read_at) {
                  await auth.backend.markNotificationRead(item.id).catch(() => {})
                  reload()
                }
                onNavigate(item.link)
              }}
            >
              <span className="ni-dot" aria-hidden="true" />
              <span className="grow" style={{ textAlign: 'left' }}>
                <span className="ni-title">{item.title}</span>
                <span className="ni-body">{item.body}</span>
                <span className="ni-time">{fmtDateTime(item.created_at)}</span>
              </span>
            </button>
          ))
        )}
      </div>
      <Link to={`/${auth.profile?.role === 'admin' ? 'admin' : auth.profile?.role === 'student' ? 'student' : 'teacher'}/notifications`} className="notif-foot" onClick={() => onNavigate()}>
        View all notifications
      </Link>
    </div>
  )
}

function SidebarContent({ nav, role, onNavigate }) {
  const auth = useAuthContext()
  const institution = auth.institution
  const initialsText = institution?.short_name
    ? institution.short_name.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()
    : 'IS'

  return (
    <>
      <div className="brand">
        <span className="brand-mark">
          <GraduationCap size={19} />
        </span>
        <div>
          <div className="brand-name">ClassTrack</div>
          <div className="brand-sub">Attendance intelligence</div>
        </div>
      </div>

      <div className="sidebar-scroll">
        <div className="nav-section">Workspace</div>
        {nav.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) => cn('nav-item', isActive && 'active')}
            onClick={onNavigate}
          >
            <NavIcon name={item.icon} />
            <span>{item.label}</span>
          </NavLink>
        ))}

        <div className="nav-section">Shortcuts</div>
        <NavLink to={`/${role}/settings`} className={({ isActive }) => cn('nav-item', isActive && 'active')} onClick={onNavigate}>
          <NavIcon name="Settings" />
          <span>Preferences</span>
        </NavLink>
        {role === 'teacher' ? (
          <NavLink to="/teacher/attendance" className="nav-item" onClick={onNavigate}>
            <NavIcon name="QrCode" />
            <span>Live check-in</span>
          </NavLink>
        ) : null}

        {role === 'teacher' ? (
        <div style={{ marginTop: 'auto', paddingTop: 18 }}>
          <div className="sidebar-tip">
            <span className="st-icon"><Sparkles size={14} /></span>
            <div>
              <div className="st-title">AI timetable import</div>
              <div className="st-sub">Turn a photo into a weekly schedule in seconds.</div>
              <Link to={`/${role === 'admin' ? 'teacher' : role}/timetable`} className="st-link" onClick={onNavigate}>
                Try it
              </Link>
            </div>
          </div>
        </div>
        ) : <div style={{ marginTop: 'auto' }} />}
      </div>

      <div className="sidebar-foot">
        <div className="inst-card">
          <span className="inst-logo">{initialsText}</span>
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="inst-name truncate">{institution?.short_name ?? 'ClassTrack'}</div>
            <div className="inst-meta">{institution?.city ?? 'Casablanca'} · {institution?.academic_year ?? '2026–2027'}</div>
          </div>
        </div>
      </div>
    </>
  )
}

export function AppShell() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [demoDismissed, setDemoDismissed] = useState(false)

  const role = auth.profile?.role ?? 'teacher'
  const nav = role === 'admin' ? ADMIN_NAV : role === 'student' ? STUDENT_NAV : TEACHER_NAV

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const handler = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen((value) => !value)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const unread = useAsync(
    () => auth.backend.listNotifications(),
    [auth.backend, auth.profile?.id],
    { initialData: [] },
  )
  const unreadCount = useMemo(
    () => (unread.data ?? []).filter((item) => !item.read_at).length,
    [unread.data],
  )

  const handleSignOut = async () => {
    try {
      await auth.signOut()
      navigate('/')
    } catch (error) {
      toast.error('Sign out failed', error.message)
    }
  }

  const RoleIcon = ROLE_ICONS[role] ?? GraduationCap
  const isDemo = auth.mode === 'demo'

  return (
    <div className="app">
      <a href="#main-content" className="skip-link">Skip to content</a>

      <aside className={cn('sidebar', mobileOpen && 'open')} aria-label="Main navigation">
        <SidebarContent nav={nav} role={role} onNavigate={() => setMobileOpen(false)} />
      </aside>

      {mobileOpen ? <div className="sidebar-scrim show" onClick={() => setMobileOpen(false)} aria-hidden="true" /> : null}

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button type="button" className="icon-btn mobile-only" onClick={() => setMobileOpen(true)} aria-label="Open navigation">
              <MenuIcon size={19} />
            </button>
            <Breadcrumbs />
          </div>

          <div className="topbar-right">
            <button type="button" className="topbar-search" onClick={() => setSearchOpen(true)}>
              <Search size={14} />
              <span>Search…</span>
              <Kbd>⌘K</Kbd>
            </button>

            <Menu
              button={
                <button type="button" className="icon-btn notif-btn" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}>
                  <Bell size={18} />
                  {unreadCount ? <span className="notif-dot" /> : null}
                </button>
              }
            >
              <NotificationPanel onNavigate={(link) => link && navigate(link)} />
            </Menu>

            <div style={{ width: 1, height: 24, background: 'var(--line)', margin: '0 4px' }} aria-hidden="true" />

            <Menu
              button={
                <button type="button" className="profile-btn">
                  <Avatar name={auth.profile?.full_name} src={auth.profile?.avatar_url} />
                  <span className="p-text">
                    <span className="p-name truncate">{auth.profile?.full_name ?? 'Account'}</span>
                    <span className="p-role">{ROLE_LABELS[role]}</span>
                  </span>
                  <ChevronDown size={13} className="muted-2" />
                </button>
              }
            >
              <div className="popover-head">Signed in as</div>
              <div style={{ padding: '0 9px 8px' }}>
                <div className="small strong truncate">{auth.profile?.full_name}</div>
                <div className="xs muted truncate">{auth.profile?.email}</div>
              </div>
              <MenuSeparator />
              <MenuLink icon={RoleIcon} to={`/${role}/settings`}>Profile & preferences</MenuLink>
              <MenuLink icon={Building2} to={`/${role}/settings`}>Institution</MenuLink>
              <MenuSeparator />
              <MenuItem icon={LogOut} danger onClick={handleSignOut}>Sign out</MenuItem>
            </Menu>
          </div>
        </header>

        {isDemo && !demoDismissed ? (
          <div className="demo-bar" role="status">
            <CloudOff size={14} />
            <span className="grow">
              <strong>Local demo workspace.</strong> {auth.notice ?? 'Data is stored in this browser. Apply the Supabase schema to enable multi-device persistence.'}
            </span>
            <Link to={`/${role}/settings`} className="demo-bar-link">Setup</Link>
            <button type="button" className="icon-btn" style={{ width: 24, height: 24 }} onClick={() => setDemoDismissed(true)} aria-label="Dismiss demo notice">
              <X size={13} />
            </button>
          </div>
        ) : null}

        <main className="page" id="main-content">
          <Outlet />
        </main>
      </div>

      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  )
}
