import {
  format,
  formatDistanceToNowStrict,
  isSameDay,
  isToday,
  parseISO,
  startOfWeek,
  addDays,
  differenceInMinutes,
  isValid,
} from 'date-fns'

export const cn = (...args) => args.filter(Boolean).join(' ')

export const initials = (name = '') =>
  name
    .replace(/^(dr\.?|pr\.?|prof\.?|mme\.?|m\.?)\s+/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('')

export const avatarTone = (seed = '') => {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) | 0
  return `tone-${(Math.abs(hash) % 6) + 1}`
}

export const toDate = (value) => {
  if (!value) return null
  if (value instanceof Date) return value
  const parsed = parseISO(value)
  return isValid(parsed) ? parsed : new Date(value)
}

export const fmtDate = (value, pattern = 'd MMM yyyy') => {
  const date = toDate(value)
  return date && isValid(date) ? format(date, pattern) : '—'
}

export const fmtTime = (value) => fmtDate(value, 'HH:mm')
export const fmtDay = (value) => fmtDate(value, 'EEE')
export const fmtShortDate = (value) => fmtDate(value, 'd MMM')
export const fmtMonth = (value) => fmtDate(value, 'MMM')

export const fmtDateTime = (value) => fmtDate(value, 'd MMM yyyy · HH:mm')

export const fmtRange = (start, end) => {
  const s = toDate(start)
  const e = toDate(end)
  if (!s || !e) return '—'
  return `${format(s, 'HH:mm')} – ${format(e, 'HH:mm')}`
}

export const fromNow = (value) => {
  const date = toDate(value)
  if (!date) return '—'
  return formatDistanceToNowStrict(date, { addSuffix: true })
}

export const isNow = (start, end) => {
  const now = Date.now()
  const s = toDate(start)?.getTime()
  const e = toDate(end)?.getTime()
  return Number.isFinite(s) && Number.isFinite(e) && now >= s && now <= e
}

export const durationMinutes = (start, end) => {
  const s = toDate(start)
  const e = toDate(end)
  if (!s || !e) return 0
  return Math.max(0, differenceInMinutes(e, s))
}

export const fmtDuration = (minutes = 0) => {
  const total = Math.max(0, Math.round(minutes))
  const h = Math.floor(total / 60)
  const m = total % 60
  if (h === 0) return `${m}m`
  return `${h}h${m ? ` ${m.toString().padStart(2, '0')}` : ''}`
}

export const fmtClock = (seconds = 0) => {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

export const pct = (value, total) => (total > 0 ? Math.round((value / total) * 100) : 0)

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value))

export const weekStart = (date = new Date(), weekStartsOn = 1) =>
  startOfWeek(toDate(date) ?? new Date(), { weekStartsOn })

export const weekDays = (date = new Date()) => {
  const start = weekStart(date)
  return Array.from({ length: 7 }, (_, index) => addDays(start, index))
}

export const isSame = (a, b) => {
  const da = toDate(a)
  const db = toDate(b)
  return Boolean(da && db && isSameDay(da, db))
}

export const isDateToday = (value) => {
  const date = toDate(value)
  return Boolean(date && isToday(date))
}

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export const readFileAsDataURL = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Unable to read this file.'))
    reader.readAsDataURL(file)
  })

export const readFileAsText = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(new Error('Unable to read this file.'))
    reader.readAsText(file)
  })

export const normalize = (value = '') =>
  String(value)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()

export const slugify = (value = '') =>
  normalize(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

export const pluralize = (count, singular, plural = `${singular}s`) =>
  `${count} ${count === 1 ? singular : plural}`

export const greeting = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export const unique = (items) => [...new Set(items)]

export const groupBy = (items, keyFn) =>
  items.reduce((acc, item) => {
    const key = keyFn(item)
    if (!acc[key]) acc[key] = []
    acc[key].push(item)
    return acc
  }, {})

export const sum = (items, valueFn = (item) => item) =>
  items.reduce((total, item) => total + (Number(valueFn(item)) || 0), 0)

export const average = (items, valueFn = (item) => item) => {
  if (!items.length) return 0
  return sum(items, valueFn) / items.length
}

export const sortBy = (items, valueFn, direction = 'asc') =>
  [...items].sort((a, b) => {
    const av = valueFn(a)
    const bv = valueFn(b)
    if (av === bv) return 0
    if (av == null) return 1
    if (bv == null) return -1
    return (av < bv ? -1 : 1) * (direction === 'desc' ? -1 : 1)
  })

export const fileSize = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const truncate = (value = '', max = 60) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value

export const todayISO = () => format(new Date(), 'yyyy-MM-dd')
export const iso = (date) => format(toDate(date) ?? new Date(), "yyyy-MM-dd'T'HH:mm:ssxxx")
export const dateInput = (value) => (value ? format(toDate(value), "yyyy-MM-dd'T'HH:mm") : '')

export { addDays }
