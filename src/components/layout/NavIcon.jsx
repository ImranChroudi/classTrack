import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardCheck,
  GraduationCap,
  LayoutDashboard,
  QrCode,
  Settings,
  Users,
} from 'lucide-react'

export const NAV_ICONS = {
  LayoutDashboard,
  BookOpen,
  Users,
  CalendarDays,
  ClipboardCheck,
  BarChart3,
  Bell,
  Settings,
  GraduationCap,
  QrCode,
}

export function NavIcon({ name, size = 17 }) {
  const Icon = NAV_ICONS[name] ?? LayoutDashboard
  return <Icon size={size} aria-hidden="true" />
}
