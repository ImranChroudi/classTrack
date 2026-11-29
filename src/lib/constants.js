export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'excused']

export const STATUS_META = {
  present: { label: 'Present', short: 'P', badge: 'badge-present', dot: 'present', tone: 'emerald' },
  absent: { label: 'Absent', short: 'A', badge: 'badge-absent', dot: 'absent', tone: 'rose' },
  late: { label: 'Late', short: 'L', badge: 'badge-late', dot: 'late', tone: 'amber' },
  excused: { label: 'Excused', short: 'E', badge: 'badge-excused', dot: 'excused', tone: 'blue' },
}

export const SESSION_STATUS_META = {
  scheduled: { label: 'Scheduled', badge: 'badge-primary', dot: 'scheduled' },
  completed: { label: 'Completed', badge: 'badge-success', dot: 'present' },
  cancelled: { label: 'Cancelled', badge: 'badge-neutral', dot: 'cancelled' },
  postponed: { label: 'Postponed', badge: 'badge-warning', dot: 'late' },
}

export const SESSION_METHODS = {
  manual: { label: 'Manual', description: 'Mark students one by one or in bulk.' },
  qr: { label: 'QR check-in', description: 'Students scan a live, rotating session code.' },
  face: { label: 'Face check-in', description: 'Optional camera-assisted verification (beta).' },
}

export const CLASS_COLORS = ['indigo', 'blue', 'emerald', 'amber', 'rose', 'violet', 'teal']

export const CLASS_TONE = {
  indigo: { bg: '#eef2ff', fg: '#3730a3', border: '#c7d2fe' },
  blue: { bg: '#eff6ff', fg: '#1d4ed8', border: '#bfdbfe' },
  emerald: { bg: '#ecfdf5', fg: '#047857', border: '#a7f3d0' },
  amber: { bg: '#fffbeb', fg: '#b45309', border: '#fde68a' },
  rose: { bg: '#fff1f2', fg: '#be123c', border: '#fecdd3' },
  violet: { bg: '#f5f3ff', fg: '#6d28d9', border: '#ddd6fe' },
  teal: { bg: '#f0fdfa', fg: '#0f766e', border: '#99f6e4' },
}

export const DEPARTMENTS = [
  'Génie Informatique',
  'Ingénierie des Données',
  'Génie Électrique',
  'Génie Mécanique',
  'Génie Civil',
  'Mathématiques & Physique',
  'Langues & Communication',
]

export const LEVELS = ['1ère année', '2ème année', '3ème année', '4ème année', '5ème année', 'Master 1', 'Master 2']

export const ROOMS = [
  'Amphi A',
  'Amphi B',
  'Amphi Ibn Rochd',
  'Salle A12',
  'Salle B07',
  'Salle C21',
  'Labo Informatique 1',
  'Labo Informatique 3',
  'Labo Réseaux',
  'Labo Électronique',
  'Salle de Projets',
]

export const DAYS = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
]

export const TIME_SLOTS = [
  { start: '08:30', end: '10:00' },
  { start: '10:15', end: '11:45' },
  { start: '13:30', end: '15:00' },
  { start: '15:15', end: '16:45' },
  { start: '17:00', end: '18:30' },
]

export const ATTENDANCE_THRESHOLD = 75

export const ATTENDANCE_ALERT = 20

export const TEACHER_NAV = [
  { to: '/teacher/dashboard', label: 'Dashboard', icon: 'LayoutDashboard' },
  { to: '/teacher/classes', label: 'My Classes', icon: 'BookOpen' },
  { to: '/teacher/students', label: 'Students', icon: 'Users' },
  { to: '/teacher/timetable', label: 'Timetable', icon: 'CalendarDays' },
  { to: '/teacher/attendance', label: 'Attendance', icon: 'ClipboardCheck' },
  { to: '/teacher/reports', label: 'Reports', icon: 'BarChart3' },
  { to: '/teacher/notifications', label: 'Notifications', icon: 'Bell' },
  { to: '/teacher/settings', label: 'Settings', icon: 'Settings' },
]

export const ADMIN_NAV = [
  { to: '/admin/overview', label: 'Overview', icon: 'LayoutDashboard' },
  { to: '/admin/teachers', label: 'Teachers', icon: 'GraduationCap' },
  { to: '/admin/students', label: 'Students', icon: 'Users' },
  { to: '/admin/classes', label: 'Classes', icon: 'BookOpen' },
  { to: '/admin/attendance', label: 'Attendance', icon: 'ClipboardCheck' },
  { to: '/admin/reports', label: 'Reports', icon: 'BarChart3' },
  { to: '/admin/settings', label: 'Settings', icon: 'Settings' },
]

export const STUDENT_NAV = [
  { to: '/student/dashboard', label: 'My Attendance', icon: 'LayoutDashboard' },
  { to: '/student/check-in', label: 'Scan QR', icon: 'QrCode' },
  { to: '/student/settings', label: 'Settings', icon: 'Settings' },
]

export const ROLE_LABELS = {
  teacher: 'Teacher',
  admin: 'Administrator',
  student: 'Student',
}

export const ROLE_HOME = {
  teacher: '/teacher/dashboard',
  admin: '/admin/overview',
  student: '/student/dashboard',
}

export const SESSION_IMPORT_COLUMNS = [
  { key: 'day', label: 'Day' },
  { key: 'start', label: 'Start' },
  { key: 'end', label: 'End' },
  { key: 'module', label: 'Module' },
  { key: 'class', label: 'Class' },
  { key: 'room', label: 'Room' },
]

export const STUDENT_IMPORT_COLUMNS = [
  { key: 'full_name', label: 'Full name', required: true },
  { key: 'student_number', label: 'Student number', required: true },
  { key: 'email', label: 'Email', required: true },
  { key: 'program', label: 'Program' },
  { key: 'level', label: 'Level' },
  { key: 'phone', label: 'Phone' },
]

export const AI_PROMPT_TEMPLATE = `You are helping a university teacher build a class timetable for ClassTrack.

Extract the timetable from the attached image or text and return ONLY valid JSON, with no markdown fences or commentary.

Schema:
{
  "sessions": [
    {
      "day": "Monday",
      "start": "08:30",
      "end": "10:00",
      "module": "Développement Web Avancé",
      "class": "GI-3A",
      "room": "Labo Informatique 1"
    }
  ]
}

Rules:
- day must be one of Monday…Saturday.
- start and end must be 24-hour HH:MM.
- Keep module and class names exactly as written.
- One object per weekly recurring slot.
- If a room is not visible, use "".
- Do not invent sessions that are not in the source.`
