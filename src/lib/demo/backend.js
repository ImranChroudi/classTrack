import { addDays, addWeeks, differenceInCalendarDays, endOfWeek, format, startOfWeek } from 'date-fns'
import { createSeed } from './seed'

const STORAGE_KEY = 'classtrack.demo.v3'
const LATENCY = 90

const delay = (ms = LATENCY) => new Promise((resolve) => setTimeout(resolve, ms))

const clone = (value) => (value == null ? value : JSON.parse(JSON.stringify(value)))

const uid = (prefix = 'id') =>
  `${prefix}-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`}`

const fail = (message, code = 'demo_error') => {
  const error = new Error(message)
  error.code = code
  throw error
}

let store = null

function loadStore() {
  if (store) return store
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed?.version === 2) {
        store = parsed
        return store
      }
    }
  } catch {
    /* corrupted demo state falls back to a fresh seed */
  }
  store = createSeed()
  saveStore()
  return store
}

function saveStore() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store))
  } catch {
    /* quota errors are non-fatal in demo mode */
  }
}

const sortSessions = (items) => [...items].sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))

const inRange = (value, from, to) => {
  const time = new Date(value).getTime()
  if (from && time < new Date(from).getTime()) return false
  if (to && time > new Date(to).getTime()) return false
  return true
}

const countsFor = (records) => {
  const counts = { present: 0, absent: 0, late: 0, excused: 0, total: records.length }
  records.forEach((record) => {
    if (counts[record.status] != null) counts[record.status] += 1
  })
  counts.rate = counts.total ? Math.round(((counts.present + counts.late + counts.excused) / counts.total) * 100) : 0
  return counts
}

const maps = (state) => ({
  classes: Object.fromEntries(state.classes.map((item) => [item.id, item])),
  modules: Object.fromEntries(state.modules.map((item) => [item.id, item])),
  teachers: Object.fromEntries(state.profiles.map((item) => [item.id, item])),
  students: Object.fromEntries(state.students.map((item) => [item.id, item])),
})

function sessionView(state, session) {
  const { classes, modules, teachers } = maps(state)
  const klass = classes[session.class_id]
  const module = modules[session.module_id]
  const teacher = teachers[session.teacher_id]
  const records = state.attendance.filter((item) => item.session_id === session.id)
  const counts = countsFor(records)
  const now = Date.now()
  const starts = new Date(session.starts_at).getTime()
  const ends = new Date(session.ends_at).getTime()
  return {
    ...session,
    class_name: klass?.name ?? 'Unknown class',
    class_code: klass?.code ?? '—',
    class_color: klass?.color ?? 'indigo',
    module_name: module?.name ?? 'Unknown module',
    module_code: module?.code ?? '—',
    teacher_name: teacher?.full_name ?? 'Unassigned',
    present: counts.present,
    absent: counts.absent,
    late: counts.late,
    excused: counts.excused,
    total:
      counts.total ||
      state.students.filter((student) => student.class_id === klass?.id && student.status === 'active').length,
    marked: counts.total,
    attendance_rate: counts.rate,
    has_attendance: counts.total > 0,
    is_live: session.status === 'scheduled' && now >= starts - 10 * 60000 && now <= ends,
    is_past: now > ends,
  }
}

function filterSessions(state, filters = {}) {
  const {
    from,
    to,
    classId,
    moduleId,
    teacherId,
    status,
    upcoming,
    limit,
  } = filters
  let items = state.sessions.filter((session) => {
    if (from && !inRange(session.starts_at, from)) return false
    if (to && !inRange(session.starts_at, null, to)) return false
    if (classId && session.class_id !== classId) return false
    if (moduleId && session.module_id !== moduleId) return false
    if (teacherId && session.teacher_id !== teacherId) return false
    if (status && session.status !== status) return false
    if (upcoming && new Date(session.ends_at).getTime() < Date.now()) return false
    return true
  })
  items = sortSessions(items)
  if (limit) items = items.slice(0, limit)
  return items
}

function summarizeRecords(state, records, sessionIds) {
  const valid = records.filter((record) => !sessionIds || sessionIds.has(record.session_id))
  return countsFor(valid)
}

function trendBuckets(state, sessionList, weeks = 8) {
  const buckets = []
  const now = new Date()
  for (let index = weeks - 1; index >= 0; index -= 1) {
    const start = startOfWeek(addWeeks(now, -index), { weekStartsOn: 1 })
    const end = endOfWeek(start, { weekStartsOn: 1 })
    const ids = new Set(
      sessionList
        .filter((session) => new Date(session.starts_at) >= start && new Date(session.starts_at) <= end)
        .map((session) => session.id),
    )
    const records = state.attendance.filter((record) => ids.has(record.session_id))
    const counts = countsFor(records)
    if (index === 0 && counts.total === 0) continue
    buckets.push({
      label: format(start, 'd MMM'),
      week: format(start, 'yyyy-MM-dd'),
      rate: counts.rate,
      present: counts.present + counts.late + counts.excused,
      absent: counts.absent,
      total: counts.total,
      sessions: ids.size,
    })
  }
  return buckets
}

function studentRate(state, studentId, from, to) {
  const sessionIds = new Set(
    state.sessions
      .filter((session) => session.status === 'completed' && inRange(session.starts_at, from, to))
      .map((session) => session.id),
  )
  const records = state.attendance.filter(
    (record) => record.student_id === studentId && sessionIds.has(record.session_id),
  )
  return summarizeRecords(state, records)
}

function teacherStats(state, teacherId, from, to) {
  const classIds = new Set(state.classes.filter((item) => item.teacher_id === teacherId).map((item) => item.id))
  const sessions = state.sessions.filter(
    (session) => session.teacher_id === teacherId && inRange(session.starts_at, from, to),
  )
  const completed = sessions.filter((session) => session.status === 'completed')
  const ids = new Set(completed.map((session) => session.id))
  const records = state.attendance.filter((record) => ids.has(record.session_id))
  return {
    classIds,
    sessions,
    completed,
    counts: summarizeRecords(state, records, ids),
    students: state.students.filter((student) => classIds.has(student.class_id)).length,
  }
}

function activityEntry(state, profile, action, entityType, entityId, meta = {}) {
  return {
    id: uid('activity'),
    institution_id: state.institution.id,
    actor_id: profile?.id ?? null,
    actor_name: profile?.full_name ?? 'System',
    action,
    entity_type: entityType,
    entity_id: entityId,
    meta,
    created_at: new Date().toISOString(),
  }
}

function notify(state, profileId, payload) {
  const item = {
    id: uid('notif'),
    user_id: profileId,
    institution_id: state.institution.id,
    read_at: null,
    created_at: new Date().toISOString(),
    ...payload,
  }
  state.notifications.unshift(item)
  return item
}

/* ------------------------------------------------------------------ */
/* Identity                                                            */
/* ------------------------------------------------------------------ */

function resolveProfile(state, { clerkId, fullName, email, avatarUrl, role }) {
  const mappedId = state.identity[clerkId]
  let profile = mappedId ? state.profiles.find((item) => item.id === mappedId) : null

  if (!profile && email) {
    profile = state.profiles.find((item) => item.email?.toLowerCase() === email.toLowerCase())
    if (profile) {
      state.identity[clerkId] = profile.id
    }
  }

  if (!profile) {
    const wanted = ['teacher', 'admin', 'student'].includes(role) ? role : 'student'
    const existingStudent =
      wanted === 'student' && email
        ? state.students.find((student) => student.email?.toLowerCase() === email.toLowerCase())
        : null
    if (wanted === 'teacher') profile = state.profiles.find((item) => item.id === '22222222-2222-4222-8222-222222222201')
    else if (wanted === 'admin') profile = state.profiles.find((item) => item.role === 'admin')
    else if (existingStudent) {
      profile = {
        id: uid('profile'),
        institution_id: state.institution.id,
        clerk_id: clerkId,
        role: 'student',
        full_name: existingStudent.full_name || fullName || 'Student',
        email: existingStudent.email,
        avatar_url: null,
        phone: existingStudent.phone ?? null,
        department: existingStudent.program ?? 'Génie Informatique',
        title: null,
        status: 'active',
        preferences: {},
        created_at: new Date().toISOString(),
      }
      state.profiles.push(profile)
      existingStudent.profile_id = profile.id
    } else {
      profile = {
        id: uid('profile'),
        institution_id: state.institution.id,
        clerk_id: clerkId,
        role: 'student',
        full_name: fullName || 'New student',
        email: email || '',
        avatar_url: null,
        phone: null,
        department: 'Génie Informatique',
        title: null,
        status: 'active',
        preferences: {},
        created_at: new Date().toISOString(),
      }
      state.profiles.push(profile)
      const klass = state.classes[0]
      const student = {
        id: uid('student'),
        institution_id: state.institution.id,
        class_id: klass.id,
        profile_id: profile.id,
        full_name: profile.full_name,
        email: profile.email,
        student_number: `2026-GI-${String(state.students.length + 1).padStart(4, '0')}`,
        program: klass.department,
        level: klass.level,
        phone: null,
        status: 'active',
        created_at: new Date().toISOString(),
      }
      state.students.push(student)
      const completed = state.sessions.filter(
        (session) => session.class_id === klass.id && session.status === 'completed',
      )
      completed.forEach((session, index) => {
        const roll = (index * 37 + 11) % 100
        const status = roll < 84 ? 'present' : roll < 91 ? 'late' : roll < 95 ? 'excused' : 'absent'
        state.attendance.push({
          id: uid('att'),
          session_id: session.id,
          student_id: student.id,
          status,
          minutes_late: status === 'late' ? 8 : 0,
          note: null,
          method: index % 4 === 0 ? 'qr' : 'manual',
          marked_by: session.teacher_id,
          marked_at: session.ends_at,
        })
      })
    }
    state.identity[clerkId] = profile.id
  }

  profile.full_name = fullName || profile.full_name
  profile.email = email || profile.email
  profile.avatar_url = avatarUrl || profile.avatar_url
  profile.clerk_id = clerkId
  if (role && profile.role === 'student' && ['teacher', 'admin', 'student'].includes(role)) {
    // Demo onboarding may upgrade a freshly created student profile.
    if (!state.students.some((student) => student.profile_id === profile.id && student.id !== profile.id)) {
      profile.role = role
    }
  }
  profile.updated_at = new Date().toISOString()
  return profile
}

/* ------------------------------------------------------------------ */
/* Backend                                                             */
/* ------------------------------------------------------------------ */

export function createDemoBackend() {
  const state = loadStore()

  const current = () => {
    const activeId = state.active_profile_id
    if (activeId) {
      const found = state.profiles.find((item) => item.id === activeId)
      if (found) return found
    }
    return state.profiles.find((item) => item.role === 'teacher') ?? state.profiles[0]
  }

  const requireTeacher = () => {
    const profile = current()
    if (!profile) fail('No active profile.', 'unauthenticated')
    return profile
  }

  const teacherClassIds = (profile = requireTeacher()) =>
    new Set(state.classes.filter((klass) => klass.teacher_id === profile.id).map((klass) => klass.id))

  const guardClass = (classId, profile = requireTeacher()) => {
    const klass = state.classes.find((item) => item.id === classId)
    if (!klass) fail('Class not found.', 'not_found')
    if (profile.role === 'admin') return klass
    if (klass.teacher_id !== profile.id) fail('You do not have access to this class.', 'forbidden')
    return klass
  }

  const guardSession = (sessionId, profile = requireTeacher()) => {
    const session = state.sessions.find((item) => item.id === sessionId)
    if (!session) fail('Session not found.', 'not_found')
    if (profile.role !== 'admin' && session.teacher_id !== profile.id) {
      fail('You do not have access to this session.', 'forbidden')
    }
    return session
  }

  const classView = (klass) => {
    const { teachers } = maps(state)
    const classSessions = state.sessions.filter((session) => session.class_id === klass.id)
    const completed = classSessions.filter((session) => session.status === 'completed')
    const ids = new Set(completed.map((session) => session.id))
    const records = state.attendance.filter((record) => ids.has(record.session_id))
    const counts = countsFor(records)
    const students = state.students.filter((student) => student.class_id === klass.id)
    return {
      ...klass,
      teacher_name: teachers[klass.teacher_id]?.full_name ?? 'Unassigned',
      students_count: students.length,
      modules_count: state.modules.filter((module) => module.class_id === klass.id).length,
      sessions_count: classSessions.length,
      completed_sessions: completed.length,
      attendance_rate: counts.rate,
      absent: counts.absent,
      late: counts.late,
      at_risk: students.filter((student) => {
        const studentCounts = studentRate(state, student.id, addDays(new Date(), -45), new Date())
        return studentCounts.total >= 3 && studentCounts.rate < 75
      }).length,
    }
  }

  const studentView = (student) => {
    const klass = state.classes.find((item) => item.id === student.class_id)
    const counts = studentRate(state, student.id, addDays(new Date(), -90), new Date())
    return {
      ...student,
      class_name: klass?.name ?? '—',
      class_code: klass?.code ?? '—',
      attendance_rate: counts.rate,
      present: counts.present,
      absent: counts.absent,
      late: counts.late,
      excused: counts.excused,
      sessions_count: counts.total,
    }
  }

  const backend = {
    mode: 'demo',

    async health() {
      return { ok: true, mode: 'demo' }
    },

    /* ------------------------------ auth ------------------------------ */
    async getProfile(clerkId, email) {
      await delay(60)
      const mappedId = state.identity[clerkId]
      let profile = mappedId ? state.profiles.find((item) => item.id === mappedId) : null
      if (!profile && email) {
        profile = state.profiles.find((item) => item.email?.toLowerCase() === email.toLowerCase())
        if (profile) state.identity[clerkId] = profile.id
      }
      if (profile) state.active_profile_id = profile.id
      saveStore()
      return {
        profile: profile ? clone(profile) : null,
        institution: clone(state.institution),
        mode: 'demo',
      }
    },

    async syncProfile({ clerkId, fullName, email, avatarUrl, role }) {
      await delay(120)
      if (!clerkId) fail('Missing Clerk identity.', 'unauthenticated')
      const profile = resolveProfile(state, { clerkId, fullName, email, avatarUrl, role })
      state.active_profile_id = profile.id
      saveStore()
      return { profile: clone(profile), institution: clone(state.institution), mode: 'demo' }
    },

    async signOut() {
      state.active_profile_id = null
      saveStore()
    },

    async resetDemo() {
      store = createSeed()
      saveStore()
      return { ok: true }
    },

    /* --------------------------- dashboard ---------------------------- */
    async teacherDashboard() {
      await delay()
      const profile = requireTeacher()
      const now = new Date()
      const myClasses = state.classes.filter((klass) => klass.teacher_id === profile.id)
      const mySessions = state.sessions.filter((session) => session.teacher_id === profile.id)
      const live = mySessions
        .filter(
          (session) =>
            session.status === 'scheduled' &&
            new Date(session.starts_at).getTime() - 15 * 60000 <= now.getTime() &&
            new Date(session.ends_at).getTime() >= now.getTime(),
        )
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))[0]
      const upcoming = mySessions
        .filter((session) => new Date(session.starts_at) > now && session.status !== 'cancelled')
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
        .slice(0, 6)
      const today = mySessions.filter(
        (session) =>
          differenceInCalendarDays(new Date(session.starts_at), now) === 0 &&
          session.status !== 'cancelled',
      )
      const stats = teacherStats(state, profile.id, addDays(now, -30), now)
      const weekSessions = mySessions.filter(
        (session) =>
          new Date(session.starts_at) >= startOfWeek(now, { weekStartsOn: 1 }) &&
          new Date(session.starts_at) <= endOfWeek(now, { weekStartsOn: 1 }),
      )
      const classIds = new Set(myClasses.map((klass) => klass.id))
      const myStudents = state.students.filter((student) => classIds.has(student.class_id))
      const atRisk = myStudents
        .map((student) => ({ ...student, counts: studentRate(state, student.id, addDays(now, -45), now) }))
        .filter((student) => student.counts.total >= 3 && student.counts.rate < 75)
        .sort((a, b) => a.counts.rate - b.counts.rate)
        .slice(0, 5)
        .map((student) => ({
          id: student.id,
          full_name: student.full_name,
          student_number: student.student_number,
          class_code: state.classes.find((klass) => klass.id === student.class_id)?.code ?? '—',
          rate: student.counts.rate,
          absences: student.counts.absent,
        }))
      const trend = trendBuckets(
        state,
        mySessions.filter((session) => session.status === 'completed'),
        8,
      )
      const notifications = state.notifications
        .filter((item) => item.user_id === profile.id)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      return clone({
        profile,
        institution: state.institution,
        classes: myClasses.map((klass) => classView(klass)),
        current_session: live ? sessionView(state, live) : null,
        next_sessions: upcoming.map((session) => sessionView(state, session)),
        today: today.map((session) => sessionView(state, session)),
        stats: {
          attendance_rate: stats.counts.rate,
          students: myStudents.length,
          classes: myClasses.length,
          sessions_week: weekSessions.length,
          absences: stats.counts.absent,
          late: stats.counts.late,
          at_risk: atRisk.length,
          present: stats.counts.present,
          marked: stats.counts.total,
        },
        trend,
        at_risk: atRisk,
        notifications: notifications.slice(0, 5),
        unread: notifications.filter((item) => !item.read_at).length,
        activity: state.activity
          .slice()
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, 6)
          .map((entry) => ({
            ...entry,
            actor_name: state.profiles.find((item) => item.id === entry.actor_id)?.full_name ?? 'System',
          })),
      })
    },

    async adminOverview() {
      await delay()
      const now = new Date()
      const completed = state.sessions.filter((session) => session.status === 'completed')
      const ids = new Set(completed.map((session) => session.id))
      const records = state.attendance.filter((record) => ids.has(record.session_id))
      const counts = countsFor(records)
      const today = state.sessions.filter(
        (session) => differenceInCalendarDays(new Date(session.starts_at), now) === 0,
      )
      const atRisk = state.students
        .map((student) => ({ student, counts: studentRate(state, student.id, addDays(now, -45), now) }))
        .filter((item) => item.counts.total >= 3 && item.counts.rate < 75)

      const departments = Object.values(
        state.classes.reduce((acc, klass) => {
          if (!acc[klass.department]) {
            acc[klass.department] = {
              name: klass.department,
              classes: 0,
              students: 0,
              sessions: 0,
              present: 0,
              absent: 0,
              late: 0,
              excused: 0,
              total: 0,
            }
          }
          const bucket = acc[klass.department]
          bucket.classes += 1
          bucket.students += state.students.filter((student) => student.class_id === klass.id).length
          const classSessionIds = new Set(
            completed.filter((session) => session.class_id === klass.id).map((session) => session.id),
          )
          const classRecords = records.filter((record) => classSessionIds.has(record.session_id))
          const classCounts = countsFor(classRecords)
          bucket.sessions += classSessionIds.size
          bucket.present += classCounts.present
          bucket.absent += classCounts.absent
          bucket.late += classCounts.late
          bucket.excused += classCounts.excused
          bucket.total += classCounts.total
          return acc
        }, {}),
      ).map((bucket) => ({
        ...bucket,
        rate: bucket.total ? Math.round(((bucket.present + bucket.late + bucket.excused) / bucket.total) * 100) : 0,
      }))

      const teachers = state.profiles
        .filter((profile) => profile.role === 'teacher')
        .map((profile) => {
          const stats = teacherStats(state, profile.id, addDays(now, -45), now)
          return {
            id: profile.id,
            full_name: profile.full_name,
            email: profile.email,
            department: profile.department,
            status: profile.status,
            classes: stats.classIds.size,
            students: stats.students,
            sessions: stats.completed.length,
            rate: stats.counts.rate,
            absences: stats.counts.absent,
          }
        })

      const classRows = state.classes.map((klass) => classView(klass))

      return clone({
        institution: state.institution,
        stats: {
          students: state.students.length,
          teachers: state.profiles.filter((profile) => profile.role === 'teacher').length,
          classes: state.classes.length,
          attendance_rate: counts.rate,
          sessions_today: today.length,
          at_risk: atRisk.length,
          absences: counts.absent,
          late: counts.late,
          sessions: completed.length,
        },
        trend: trendBuckets(state, completed, 8),
        departments: departments.sort((a, b) => b.total - a.total),
        teachers: teachers.sort((a, b) => b.rate - a.rate),
        classes: classRows,
        at_risk: atRisk
          .slice(0, 6)
          .map(({ student, counts: c }) => ({
            id: student.id,
            full_name: student.full_name,
            class_code: state.classes.find((klass) => klass.id === student.class_id)?.code ?? '—',
            rate: c.rate,
            absences: c.absent,
          })),
        recent_sessions: state.sessions
          .filter((session) => session.status !== 'scheduled')
          .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
          .slice(0, 5)
          .map((session) => sessionView(state, session)),
        activity: state.activity
          .slice()
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, 6)
          .map((entry) => ({
            ...entry,
            actor_name: state.profiles.find((item) => item.id === entry.actor_id)?.full_name ?? 'System',
          })),
      })
    },

    async studentDashboard() {
      await delay()
      const profile = requireTeacher()
      const student =
        state.students.find((item) => item.profile_id === profile.id) ??
        state.students.find((item) => item.email?.toLowerCase() === profile.email?.toLowerCase())
      if (!student) fail('No student record is linked to this account yet.', 'not_found')
      const klass = state.classes.find((item) => item.id === student.class_id)
      const history = state.attendance
        .filter((record) => record.student_id === student.id)
        .map((record) => {
          const session = state.sessions.find((item) => item.id === record.session_id)
          const module = state.modules.find((item) => item.id === session?.module_id)
          return {
            id: record.id,
            session_id: record.session_id,
            module_name: module?.name ?? '—',
            module_code: module?.code ?? '—',
            teacher_name: state.profiles.find((item) => item.id === session?.teacher_id)?.full_name ?? '—',
            starts_at: session?.starts_at,
            status: record.status,
            minutes_late: record.minutes_late,
            note: record.note,
            method: record.method,
          }
        })
        .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
      const counts = countsFor(history)
      const moduleRows = state.modules
        .filter((module) => module.class_id === klass?.id)
        .map((module) => {
          const items = history.filter((item) => item.module_code === module.code)
          const moduleCounts = countsFor(items)
          return {
            id: module.id,
            name: module.name,
            code: module.code,
            rate: moduleCounts.rate,
            total: moduleCounts.total,
            absent: moduleCounts.absent,
            late: moduleCounts.late,
          }
        })
      const upcoming = state.sessions
        .filter(
          (session) =>
            session.class_id === klass?.id &&
            new Date(session.starts_at) > new Date() &&
            session.status === 'scheduled',
        )
        .sort((a, b) => new Date(a.starts_at) - new Date(b.starts_at))
        .slice(0, 5)
        .map((session) => sessionView(state, session))

      return clone({
        profile,
        institution: state.institution,
        student: { ...student, class_name: klass?.name, class_code: klass?.code },
        class: klass ? classView(klass) : null,
        stats: {
          rate: counts.rate,
          present: counts.present,
          absent: counts.absent,
          late: counts.late,
          excused: counts.excused,
          sessions: counts.total,
        },
        history: history.slice(0, 60),
        by_module: moduleRows,
        upcoming,
        notifications: state.notifications
          .filter((item) => item.user_id === profile.id)
          .slice(0, 5),
      })
    },

    /* ----------------------------- classes ---------------------------- */
    async listClasses({ query = '', teacherId } = {}) {
      await delay()
      const profile = requireTeacher()
      const scoped =
        profile.role === 'admin'
          ? state.classes
          : state.classes.filter((klass) => klass.teacher_id === (teacherId ?? profile.id))
      const search = query.trim().toLowerCase()
      return clone(
        scoped
          .filter(
            (klass) =>
              !search ||
              klass.name.toLowerCase().includes(search) ||
              klass.code.toLowerCase().includes(search) ||
              klass.department.toLowerCase().includes(search),
          )
          .map((klass) => classView(klass)),
      )
    },

    async getClass(classId) {
      await delay()
      const profile = requireTeacher()
      const klass = profile.role === 'admin' ? state.classes.find((item) => item.id === classId) : guardClass(classId, profile)
      if (!klass) fail('Class not found.', 'not_found')
      const modules = state.modules.filter((module) => module.class_id === classId)
      const roster = state.students
        .filter((student) => student.class_id === classId)
        .map((student) => studentView(student))
      const sessions = state.sessions
        .filter((session) => session.class_id === classId)
        .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
        .slice(0, 12)
        .map((session) => sessionView(state, session))
      return clone({
        klass: classView(klass),
        modules,
        roster,
        sessions,
        trend: trendBuckets(state, state.sessions.filter((s) => s.class_id === classId), 8),
      })
    },

    async createClass(payload) {
      await delay(160)
      const profile = requireTeacher()
      const duplicate = state.classes.find(
        (klass) => klass.code.toLowerCase() === payload.code?.trim().toLowerCase(),
      )
      if (duplicate) fail('A class with this code already exists.', 'duplicate')
      const klass = {
        id: uid('class'),
        institution_id: state.institution.id,
        name: payload.name?.trim(),
        code: payload.code?.trim().toUpperCase(),
        level: payload.level || '1ère année',
        department: payload.department || 'Génie Informatique',
        academic_year: state.institution.academic_year,
        teacher_id: payload.teacher_id || profile.id,
        room: payload.room || null,
        color: payload.color || 'indigo',
        size: 0,
        status: 'active',
        created_at: new Date().toISOString(),
      }
      if (!klass.name || !klass.code) fail('Class name and code are required.', 'validation')
      state.classes.push(klass)
      state.activity.unshift(activityEntry(state, profile, 'class.created', 'class', klass.id, { name: klass.name }))
      saveStore()
      return clone(classView(klass))
    },

    async updateClass(classId, payload) {
      await delay(160)
      const profile = requireTeacher()
      const klass = profile.role === 'admin' ? state.classes.find((item) => item.id === classId) : guardClass(classId, profile)
      if (!klass) fail('Class not found.', 'not_found')
      Object.assign(klass, payload)
      if (payload.code) klass.code = payload.code.trim().toUpperCase()
      saveStore()
      return clone(classView(klass))
    },

    async archiveClass(classId) {
      await delay(140)
      const profile = requireTeacher()
      const klass = profile.role === 'admin' ? state.classes.find((item) => item.id === classId) : guardClass(classId, profile)
      if (!klass) fail('Class not found.', 'not_found')
      klass.status = klass.status === 'archived' ? 'active' : 'archived'
      state.activity.unshift(
        activityEntry(state, profile, 'class.archived', 'class', klass.id, { name: klass.name, status: klass.status }),
      )
      saveStore()
      return clone(classView(klass))
    },

    /* ----------------------------- modules ---------------------------- */
    async listModules({ classId } = {}) {
      await delay()
      const profile = requireTeacher()
      const allowed = profile.role === 'admin' ? null : teacherClassIds(profile)
      const items = state.modules.filter(
        (module) => (!classId || module.class_id === classId) && (!allowed || allowed.has(module.class_id)),
      )
      return clone(
        items.map((module) => ({
          ...module,
          class_name: state.classes.find((klass) => klass.id === module.class_id)?.name ?? '—',
          class_code: state.classes.find((klass) => klass.id === module.class_id)?.code ?? '—',
          teacher_name: state.profiles.find((item) => item.id === module.teacher_id)?.full_name ?? '—',
        })),
      )
    },

    async createModule(payload) {
      await delay(150)
      const profile = requireTeacher()
      guardClass(payload.class_id, profile)
      const module = {
        id: uid('module'),
        institution_id: state.institution.id,
        class_id: payload.class_id,
        name: payload.name?.trim(),
        code: payload.code?.trim().toUpperCase(),
        credits: Number(payload.credits) || 0,
        hours: Number(payload.hours) || 0,
        teacher_id: payload.teacher_id || profile.id,
        created_at: new Date().toISOString(),
      }
      if (!module.name || !module.code) fail('Module name and code are required.', 'validation')
      state.modules.push(module)
      saveStore()
      return clone(module)
    },

    async updateModule(moduleId, payload) {
      await delay(140)
      const profile = requireTeacher()
      const module = state.modules.find((item) => item.id === moduleId)
      if (!module) fail('Module not found.', 'not_found')
      guardClass(module.class_id, profile)
      Object.assign(module, payload)
      saveStore()
      return clone(module)
    },

    async deleteModule(moduleId) {
      await delay(140)
      const profile = requireTeacher()
      const module = state.modules.find((item) => item.id === moduleId)
      if (!module) fail('Module not found.', 'not_found')
      guardClass(module.class_id, profile)
      const used = state.sessions.some((session) => session.module_id === moduleId)
      if (used) fail('This module already has sessions and cannot be deleted.', 'conflict')
      state.modules = state.modules.filter((item) => item.id !== moduleId)
      saveStore()
      return { ok: true }
    },

    /* ---------------------------- students ---------------------------- */
    async listStudents({ classId, query = '', status, risk } = {}) {
      await delay()
      const profile = requireTeacher()
      const allowed = profile.role === 'admin' ? null : teacherClassIds(profile)
      const search = query.trim().toLowerCase()
      const items = state.students
        .filter((student) => (!classId || student.class_id === classId) && (!allowed || allowed.has(student.class_id)))
        .filter((student) => !status || student.status === status)
        .filter(
          (student) =>
            !search ||
            student.full_name.toLowerCase().includes(search) ||
            student.email.toLowerCase().includes(search) ||
            student.student_number.toLowerCase().includes(search),
        )
        .map((student) => studentView(student))
      const filtered = risk === 'at-risk' ? items.filter((item) => item.sessions_count >= 3 && item.attendance_rate < 75) : items
      return clone(filtered.sort((a, b) => a.full_name.localeCompare(b.full_name)))
    },

    async getStudent(studentId) {
      await delay()
      const profile = requireTeacher()
      const student = state.students.find((item) => item.id === studentId)
      if (!student) fail('Student not found.', 'not_found')
      if (profile.role !== 'admin' && !teacherClassIds(profile).has(student.class_id)) {
        fail('You do not have access to this student.', 'forbidden')
      }
      const history = state.attendance
        .filter((record) => record.student_id === studentId)
        .map((record) => {
          const session = state.sessions.find((item) => item.id === record.session_id)
          return {
            ...record,
            module_name: state.modules.find((module) => module.id === session?.module_id)?.name ?? '—',
            starts_at: session?.starts_at,
            teacher_name: state.profiles.find((item) => item.id === session?.teacher_id)?.full_name ?? '—',
          }
        })
        .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
      return clone({ student: studentView(student), history })
    },

    async createStudent(payload) {
      await delay(160)
      const profile = requireTeacher()
      guardClass(payload.class_id, profile)
      const duplicate = state.students.find(
        (student) =>
          student.student_number.toLowerCase() === String(payload.student_number).trim().toLowerCase(),
      )
      if (duplicate) fail('This student number is already registered.', 'duplicate')
      const klass = state.classes.find((item) => item.id === payload.class_id)
      const student = {
        id: uid('student'),
        institution_id: state.institution.id,
        class_id: payload.class_id,
        full_name: payload.full_name?.trim(),
        email: payload.email?.trim().toLowerCase(),
        student_number: payload.student_number?.trim().toUpperCase(),
        program: payload.program || klass.department,
        level: payload.level || klass.level,
        phone: payload.phone || null,
        status: payload.status || 'active',
        created_at: new Date().toISOString(),
      }
      if (!student.full_name || !student.email || !student.student_number) {
        fail('Full name, email and student number are required.', 'validation')
      }
      state.students.push(student)
      state.activity.unshift(
        activityEntry(state, profile, 'student.created', 'student', student.id, { name: student.full_name }),
      )
      saveStore()
      return clone(studentView(student))
    },

    async updateStudent(studentId, payload) {
      await delay(150)
      const profile = requireTeacher()
      const student = state.students.find((item) => item.id === studentId)
      if (!student) fail('Student not found.', 'not_found')
      if (profile.role !== 'admin' && !teacherClassIds(profile).has(student.class_id)) {
        fail('You do not have access to this student.', 'forbidden')
      }
      Object.assign(student, payload)
      saveStore()
      return clone(studentView(student))
    },

    async deleteStudent(studentId) {
      await delay(140)
      const profile = requireTeacher()
      const student = state.students.find((item) => item.id === studentId)
      if (!student) fail('Student not found.', 'not_found')
      if (profile.role !== 'admin' && !teacherClassIds(profile).has(student.class_id)) {
        fail('You do not have access to this student.', 'forbidden')
      }
      state.students = state.students.filter((item) => item.id !== studentId)
      state.attendance = state.attendance.filter((item) => item.student_id !== studentId)
      saveStore()
      return { ok: true }
    },

    async importStudents(classId, rows) {
      await delay(320)
      const profile = requireTeacher()
      guardClass(classId, profile)
      const klass = state.classes.find((item) => item.id === classId)
      const created = []
      const errors = []
      rows.forEach((row, index) => {
        const studentNumber = String(row.student_number ?? '').trim().toUpperCase()
        const email = String(row.email ?? '').trim().toLowerCase()
        const fullName = String(row.full_name ?? '').trim()
        if (!fullName || !studentNumber || !email) {
          errors.push({ row: index + 1, message: 'Missing required field.' })
          return
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          errors.push({ row: index + 1, message: 'Invalid email address.' })
          return
        }
        if (
          state.students.some(
            (student) =>
              student.student_number.toLowerCase() === studentNumber.toLowerCase() ||
              student.email.toLowerCase() === email,
          )
        ) {
          errors.push({ row: index + 1, message: `${studentNumber} already exists.` })
          return
        }
        const student = {
          id: uid('student'),
          institution_id: state.institution.id,
          class_id: classId,
          full_name: fullName,
          email,
          student_number: studentNumber,
          program: row.program || klass.department,
          level: row.level || klass.level,
          phone: row.phone || null,
          status: 'active',
          created_at: new Date().toISOString(),
        }
        state.students.push(student)
        created.push(student)
      })
      if (created.length) {
        state.activity.unshift(
          activityEntry(state, profile, 'student.imported', 'class', classId, {
            class: klass.code,
            count: created.length,
          }),
        )
      }
      saveStore()
      return { created: created.length, errors, total: rows.length }
    },

    /* ---------------------------- sessions ---------------------------- */
    async listSessions(filters = {}) {
      await delay()
      const profile = requireTeacher()
      const scoped = { ...filters }
      if (profile.role !== 'admin' && !scoped.teacherId) scoped.teacherId = profile.id
      if (profile.role !== 'admin' && scoped.teacherId && scoped.teacherId !== profile.id) {
        fail('You do not have access to other teachers’ sessions.', 'forbidden')
      }
      return clone(filterSessions(state, scoped).map((session) => sessionView(state, session)))
    },

    async getSession(sessionId) {
      await delay()
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      const roster = state.students
        .filter((student) => student.class_id === session.class_id && student.status === 'active')
        .sort((a, b) => a.full_name.localeCompare(b.full_name))
        .map((student) => {
          const record = state.attendance.find(
            (item) => item.session_id === sessionId && item.student_id === student.id,
          )
          return {
            student_id: student.id,
            full_name: student.full_name,
            student_number: student.student_number,
            email: student.email,
            avatar_url: student.avatar_url ?? null,
            status: record?.status ?? null,
            minutes_late: record?.minutes_late ?? 0,
            note: record?.note ?? '',
            method: record?.method ?? null,
            marked_at: record?.marked_at ?? null,
          }
        })
      return clone({ session: sessionView(state, session), roster })
    },

    async saveAttendance(sessionId, records) {
      await delay(220)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      const allowed = new Set(
        state.students.filter((student) => student.class_id === session.class_id).map((student) => student.id),
      )
      records.forEach((record) => {
        if (!allowed.has(record.student_id)) fail('Student does not belong to this class.', 'validation')
        if (!record.status) {
          const index = state.attendance.findIndex(
            (item) => item.session_id === sessionId && item.student_id === record.student_id,
          )
          if (index >= 0) state.attendance.splice(index, 1)
          return
        }
        if (!['present', 'absent', 'late', 'excused'].includes(record.status)) {
          fail('Invalid attendance status.', 'validation')
        }
        const existing = state.attendance.find(
          (item) => item.session_id === sessionId && item.student_id === record.student_id,
        )
        const payload = {
          status: record.status,
          minutes_late: record.status === 'late' ? Number(record.minutes_late) || 0 : 0,
          note: record.note?.trim() || null,
          method: record.method || 'manual',
          marked_by: profile.id,
          marked_at: new Date().toISOString(),
        }
        if (existing) Object.assign(existing, payload)
        else {
          state.attendance.push({
            id: uid('att'),
            session_id: sessionId,
            student_id: record.student_id,
            ...payload,
          })
        }
      })
      session.attendance_taken = state.attendance.some((item) => item.session_id === sessionId)
      const counts = countsFor(state.attendance.filter((item) => item.session_id === sessionId))
      state.activity.unshift(
        activityEntry(state, profile, 'attendance.saved', 'session', sessionId, {
          class: state.classes.find((klass) => klass.id === session.class_id)?.code,
          module: state.modules.find((module) => module.id === session.module_id)?.name,
          present: counts.present + counts.late,
          total: counts.total,
        }),
      )
      saveStore()
      return { session: clone(sessionView(state, session)), saved: records.length }
    },

    async createSession(payload) {
      await delay(170)
      const profile = requireTeacher()
      guardClass(payload.class_id, profile)
      const module = state.modules.find((item) => item.id === payload.module_id)
      if (!module) fail('Module not found.', 'not_found')
      const repeat = Math.max(1, Math.min(16, Number(payload.repeatWeeks) || 1))
      const created = []
      for (let index = 0; index < repeat; index += 1) {
        const startsAt = addWeeks(new Date(payload.starts_at), index)
        const endsAt = addWeeks(new Date(payload.ends_at), index)
        const conflict = state.sessions.find(
          (session) =>
            session.status !== 'cancelled' &&
            (session.teacher_id === (payload.teacher_id || profile.id) || session.class_id === payload.class_id) &&
            new Date(session.starts_at) < endsAt &&
            new Date(session.ends_at) > startsAt,
        )
        if (conflict) {
          if (index === 0) fail('This time slot conflicts with another session.', 'conflict')
          continue
        }
        const session = {
          id: uid('session'),
          institution_id: state.institution.id,
          class_id: payload.class_id,
          module_id: payload.module_id,
          teacher_id: payload.teacher_id || module.teacher_id || profile.id,
          starts_at: startsAt.toISOString(),
          ends_at: endsAt.toISOString(),
          original_starts_at: null,
          room: payload.room || state.classes.find((klass) => klass.id === payload.class_id)?.room,
          status: 'scheduled',
          notes: payload.notes || null,
          cancelled_reason: null,
          created_at: new Date().toISOString(),
          attendance_taken: false,
        }
        state.sessions.push(session)
        created.push(session)
      }
      state.activity.unshift(
        activityEntry(state, profile, 'session.created', 'session', created[0]?.id, {
          class: state.classes.find((klass) => klass.id === payload.class_id)?.code,
          module: module.name,
          count: created.length,
        }),
      )
      saveStore()
      return { created: created.length, sessions: created.map((session) => sessionView(state, session)) }
    },

    async updateSession(sessionId, payload) {
      await delay(150)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      Object.assign(session, payload)
      saveStore()
      return clone(sessionView(state, session))
    },

    async cancelSession(sessionId, reason) {
      await delay(160)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      session.status = 'cancelled'
      session.cancelled_reason = reason?.trim() || 'Session cancelled by the teacher.'
      state.activity.unshift(
        activityEntry(state, profile, 'session.cancelled', 'session', sessionId, {
          class: state.classes.find((klass) => klass.id === session.class_id)?.code,
          reason: session.cancelled_reason,
        }),
      )
      saveStore()
      return clone(sessionView(state, session))
    },

    async rescheduleSession(sessionId, { starts_at, ends_at, room, reason }) {
      await delay(180)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      const conflict = state.sessions.find(
        (item) =>
          item.id !== sessionId &&
          item.status !== 'cancelled' &&
          (item.teacher_id === session.teacher_id || item.class_id === session.class_id) &&
          new Date(item.starts_at) < new Date(ends_at) &&
          new Date(item.ends_at) > new Date(starts_at),
      )
      if (conflict) fail('The new time conflicts with another session.', 'conflict')
      session.original_starts_at = session.original_starts_at ?? session.starts_at
      session.starts_at = new Date(starts_at).toISOString()
      session.ends_at = new Date(ends_at).toISOString()
      session.room = room || session.room
      session.status = 'scheduled'
      session.reschedule_reason = reason?.trim() || null
      state.activity.unshift(
        activityEntry(state, profile, 'session.rescheduled', 'session', sessionId, {
          class: state.classes.find((klass) => klass.id === session.class_id)?.code,
          to: format(new Date(starts_at), 'EEE d MMM · HH:mm'),
        }),
      )
      notify(state, session.teacher_id, {
        kind: 'schedule',
        title: 'Session rescheduled',
        body: `${state.modules.find((module) => module.id === session.module_id)?.name} moved to ${format(new Date(starts_at), 'EEEE d MMMM · HH:mm')}.`,
        link: '/teacher/timetable',
      })
      saveStore()
      return clone(sessionView(state, session))
    },

    async postponeSession(sessionId, { starts_at, ends_at, reason }) {
      await delay(180)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      const conflict = state.sessions.find(
        (item) =>
          item.id !== sessionId &&
          item.status !== 'cancelled' &&
          (item.teacher_id === session.teacher_id || item.class_id === session.class_id) &&
          new Date(item.starts_at) < new Date(ends_at) &&
          new Date(item.ends_at) > new Date(starts_at),
      )
      if (conflict) fail('The new time conflicts with another session.', 'conflict')
      session.original_starts_at = session.original_starts_at ?? session.starts_at
      session.starts_at = new Date(starts_at).toISOString()
      session.ends_at = new Date(ends_at).toISOString()
      session.status = 'postponed'
      session.postpone_reason = reason?.trim() || null
      state.activity.unshift(
        activityEntry(state, profile, 'session.postponed', 'session', sessionId, {
          class: state.classes.find((klass) => klass.id === session.class_id)?.code,
          to: format(new Date(starts_at), 'EEE d MMM · HH:mm'),
        }),
      )
      saveStore()
      return clone(sessionView(state, session))
    },

    async importSessions(classId, rows, weeks = 8) {
      await delay(360)
      const profile = requireTeacher()
      const klass = guardClass(classId, profile)
      const modules = state.modules.filter((module) => module.class_id === classId)
      const created = []
      const errors = []
      const monday = startOfWeek(new Date(), { weekStartsOn: 1 })
      rows.forEach((row, index) => {
        const module = modules.find(
          (item) =>
            item.code.toLowerCase() === String(row.module ?? '').trim().toLowerCase() ||
            item.name.toLowerCase() === String(row.module ?? '').trim().toLowerCase(),
        )
        const dayIndex = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(
          String(row.day ?? '').trim().toLowerCase(),
        )
        if (!module) {
          errors.push({ row: index + 1, message: `Unknown module “${row.module}”.` })
          return
        }
        if (dayIndex < 0) {
          errors.push({ row: index + 1, message: 'Day must be Monday–Saturday.' })
          return
        }
        if (!/^\d{2}:\d{2}$/.test(row.start) || !/^\d{2}:\d{2}$/.test(row.end)) {
          errors.push({ row: index + 1, message: 'Times must use HH:MM.' })
          return
        }
        for (let week = 0; week < weeks; week += 1) {
          const date = addDays(monday, dayIndex + week * 7)
          const [sh, sm] = row.start.split(':').map(Number)
          const [eh, em] = row.end.split(':').map(Number)
          const startsAt = new Date(date)
          startsAt.setHours(sh, sm, 0, 0)
          const endsAt = new Date(date)
          endsAt.setHours(eh, em, 0, 0)
          if (startsAt < new Date()) continue
          const conflict = state.sessions.find(
            (session) =>
              session.status !== 'cancelled' &&
              (session.teacher_id === module.teacher_id || session.class_id === classId) &&
              new Date(session.starts_at) < endsAt &&
              new Date(session.ends_at) > startsAt,
          )
          if (conflict) continue
          const session = {
            id: uid('session'),
            institution_id: state.institution.id,
            class_id: classId,
            module_id: module.id,
            teacher_id: module.teacher_id,
            starts_at: startsAt.toISOString(),
            ends_at: endsAt.toISOString(),
            original_starts_at: null,
            room: row.room || klass.room,
            status: 'scheduled',
            notes: null,
            cancelled_reason: null,
            created_at: new Date().toISOString(),
            attendance_taken: false,
          }
          state.sessions.push(session)
          created.push(session)
        }
      })
      if (created.length) {
        state.activity.unshift(
          activityEntry(state, profile, 'timetable.imported', 'class', classId, {
            class: klass.code,
            sessions: created.length,
          }),
        )
      }
      saveStore()
      return { created: created.length, errors, weeks }
    },

    /* --------------------------- attendance --------------------------- */
    async createAttendanceToken(sessionId, seconds = 10) {
      await delay(150)
      const profile = requireTeacher()
      const session = guardSession(sessionId, profile)
      state.tokens = state.tokens.filter((token) => new Date(token.expires_at) > new Date())
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
      let code = ''
      for (let i = 0; i < 5; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)]
      const token = {
        id: uid('token'),
        session_id: session.id,
        code,
        token: uid('qr'),
        expires_at: new Date(Date.now() + seconds * 1000).toISOString(),
        created_at: new Date().toISOString(),
        created_by: profile.id,
        active: true,
      }
      state.tokens.push(token)
      saveStore()
      return clone(token)
    },

    async publicCheckIn(token, studentNumber) {
      await delay(200)
      const entry = state.tokens.find((item) => item.token === token || item.code === token)
      if (!entry) fail('This check-in code is not recognised.', 'invalid_code')
      if (new Date(entry.expires_at) < new Date()) fail('This check-in code has expired.', 'expired')
      const session = state.sessions.find((item) => item.id === entry.session_id)
      if (!session) fail('Session not found.', 'not_found')
      if (session.status === 'cancelled') fail('This session has been cancelled.', 'cancelled')
      const student = state.students.find(
        (item) => item.student_number.toLowerCase() === String(studentNumber).trim().toLowerCase(),
      )
      if (!student) fail('No student matches this student number.', 'not_found')
      if (student.class_id !== session.class_id) fail('You are not enrolled in this class.', 'forbidden')
      const existing = state.attendance.find(
        (item) => item.session_id === session.id && item.student_id === student.id,
      )
      const late = new Date() > new Date(new Date(session.starts_at).getTime() + 10 * 60000)
      const status = late ? 'late' : 'present'
      if (existing) {
        if (['present', 'late'].includes(existing.status)) {
          return clone({
            already: true,
            status: existing.status,
            student: { full_name: student.full_name, student_number: student.student_number },
            session: sessionView(state, session),
          })
        }
        existing.status = status
        existing.method = 'qr'
        existing.marked_at = new Date().toISOString()
        existing.marked_by = session.teacher_id
      } else {
        state.attendance.push({
          id: uid('att'),
          session_id: session.id,
          student_id: student.id,
          status,
          minutes_late: late ? Math.max(1, Math.round((Date.now() - new Date(session.starts_at).getTime()) / 60000)) : 0,
          note: null,
          method: 'qr',
          marked_by: session.teacher_id,
          marked_at: new Date().toISOString(),
        })
      }
      session.attendance_taken = true
      saveStore()
      return clone({
        already: false,
        status,
        student: { full_name: student.full_name, student_number: student.student_number },
        session: sessionView(state, session),
      })
    },

    async getPublicSession(token) {
      await delay(120)
      const entry = state.tokens.find((item) => item.token === token || item.code === token)
      if (!entry) fail('This check-in code is not recognised.', 'invalid_code')
      if (new Date(entry.expires_at) < new Date()) fail('This check-in code has expired.', 'expired')
      const session = state.sessions.find((item) => item.id === entry.session_id)
      if (!session) fail('Session not found.', 'not_found')
      return clone({
        session: sessionView(state, session),
        expires_at: entry.expires_at,
        institution: state.institution,
      })
    },

    /* ----------------------------- reports ---------------------------- */
    async reportSummary(filters = {}) {
      await delay(180)
      const profile = requireTeacher()
      const from = filters.from ? new Date(filters.from) : addDays(new Date(), -30)
      const to = filters.to ? new Date(`${filters.to}T23:59:59`) : new Date()
      const scoped = {
        from,
        to,
        classId: filters.classId,
        moduleId: filters.moduleId,
        teacherId: profile.role === 'admin' ? filters.teacherId : profile.id,
        status: 'completed',
      }
      const sessions = filterSessions(state, scoped)
      const ids = new Set(sessions.map((session) => session.id))
      const records = state.attendance.filter((record) => ids.has(record.session_id))
      const counts = countsFor(records)

      const byClass = Object.values(
        sessions.reduce((acc, session) => {
          if (!acc[session.class_id]) {
            acc[session.class_id] = { id: session.class_id, sessionIds: new Set(), sessionCount: 0 }
          }
          acc[session.class_id].sessionIds.add(session.id)
          acc[session.class_id].sessionCount += 1
          return acc
        }, {}),
      ).map((row) => {
        const klass = state.classes.find((item) => item.id === row.id)
        const classRecords = records.filter((record) => row.sessionIds.has(record.session_id))
        const classCounts = countsFor(classRecords)
        return {
          id: row.id,
          name: klass?.name ?? '—',
          code: klass?.code ?? '—',
          teacher_name: state.profiles.find((item) => item.id === klass?.teacher_id)?.full_name ?? '—',
          students: state.students.filter((student) => student.class_id === row.id).length,
          sessions: row.sessionCount,
          present: classCounts.present,
          absent: classCounts.absent,
          late: classCounts.late,
          excused: classCounts.excused,
          total: classCounts.total,
          rate: classCounts.rate,
        }
      })

      const byModule = Object.values(
        sessions.reduce((acc, session) => {
          if (!acc[session.module_id]) acc[session.module_id] = { id: session.module_id, sessionIds: new Set() }
          acc[session.module_id].sessionIds.add(session.id)
          return acc
        }, {}),
      ).map((row) => {
        const module = state.modules.find((item) => item.id === row.id)
        const moduleRecords = records.filter((record) => row.sessionIds.has(record.session_id))
        const moduleCounts = countsFor(moduleRecords)
        return {
          id: row.id,
          name: module?.name ?? '—',
          code: module?.code ?? '—',
          class_code: state.classes.find((klass) => klass.id === module?.class_id)?.code ?? '—',
          sessions: row.sessionIds.size,
          rate: moduleCounts.rate,
          absent: moduleCounts.absent,
          late: moduleCounts.late,
          total: moduleCounts.total,
        }
      })

      const studentRows = Object.values(
        records.reduce((acc, record) => {
          if (!acc[record.student_id]) acc[record.student_id] = { id: record.student_id, records: [] }
          acc[record.student_id].records.push(record)
          return acc
        }, {}),
      ).map((row) => {
        const student = state.students.find((item) => item.id === row.id)
        const studentCounts = countsFor(row.records)
        return {
          id: row.id,
          full_name: student?.full_name ?? '—',
          student_number: student?.student_number ?? '—',
          class_code: state.classes.find((klass) => klass.id === student?.class_id)?.code ?? '—',
          class_id: student?.class_id,
          present: studentCounts.present,
          absent: studentCounts.absent,
          late: studentCounts.late,
          excused: studentCounts.excused,
          total: studentCounts.total,
          rate: studentCounts.rate,
        }
      })

      const sessionsRows = sessions
        .sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))
        .map((session) => {
          const view = sessionView(state, session)
          return {
            id: view.id,
            starts_at: view.starts_at,
            class_code: view.class_code,
            module_name: view.module_name,
            teacher_name: view.teacher_name,
            status: view.status,
            rate: view.attendance_rate,
            present: view.present,
            absent: view.absent,
            late: view.late,
            total: view.total,
          }
        })

      return clone({
        kpis: {
          rate: counts.rate,
          present: counts.present,
          absent: counts.absent,
          late: counts.late,
          excused: counts.excused,
          total: counts.total,
          sessions: sessions.length,
          students: studentRows.length,
          threshold: state.settings.attendance_threshold,
        },
        by_class: byClass.sort((a, b) => b.rate - a.rate),
        by_module: byModule.sort((a, b) => b.rate - a.rate),
        by_student: studentRows.sort((a, b) => a.rate - b.rate),
        sessions: sessionsRows,
        trend: trendBuckets(state, sessions, 8),
        range: { from: from.toISOString(), to: to.toISOString() },
        teachers: (profile.role === 'admin' ? state.profiles.filter((item) => item.role === 'teacher') : [profile]).map((item) => ({ id: item.id, full_name: item.full_name })),
        classes: (profile.role === 'admin' ? state.classes : state.classes.filter((item) => item.teacher_id === profile.id)).map((item) => ({ id: item.id, name: item.name, code: item.code })),
        modules: (profile.role === 'admin' ? state.modules : state.modules.filter((item) => item.teacher_id === profile.id)).map((item) => ({ id: item.id, name: item.name, code: item.code, class_id: item.class_id })),
      })
    },

    /* --------------------------- admin -------------------------------- */
    async listTeachers({ query = '', status } = {}) {
      await delay()
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      const search = query.trim().toLowerCase()
      const now = new Date()
      return clone(
        state.profiles
          .filter((item) => item.role === 'teacher')
          .filter((item) => !status || item.status === status)
          .filter(
            (item) =>
              !search ||
              item.full_name.toLowerCase().includes(search) ||
              item.email.toLowerCase().includes(search) ||
              item.department?.toLowerCase().includes(search),
          )
          .map((item) => {
            const stats = teacherStats(state, item.id, addDays(now, -45), now)
            return {
              ...item,
              classes: stats.classIds.size,
              students: stats.students,
              sessions: stats.completed.length,
              rate: stats.counts.rate,
              absences: stats.counts.absent,
            }
          })
          .sort((a, b) => a.full_name.localeCompare(b.full_name)),
      )
    },

    async createTeacher(payload) {
      await delay(180)
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      if (state.profiles.some((item) => item.email.toLowerCase() === payload.email?.trim().toLowerCase())) {
        fail('A user with this email already exists.', 'duplicate')
      }
      const teacher = {
        id: uid('profile'),
        institution_id: state.institution.id,
        clerk_id: null,
        role: 'teacher',
        full_name: payload.full_name?.trim(),
        email: payload.email?.trim().toLowerCase(),
        avatar_url: null,
        phone: payload.phone || null,
        department: payload.department || null,
        title: payload.title || 'Enseignant',
        status: 'invited',
        preferences: {},
        created_at: new Date().toISOString(),
      }
      if (!teacher.full_name || !teacher.email) fail('Full name and email are required.', 'validation')
      state.profiles.push(teacher)
      notify(state, profile.id, {
        kind: 'teacher',
        title: 'Teacher invited',
        body: `${teacher.full_name} has been invited to join ${state.institution.short_name}.`,
        link: '/admin/teachers',
      })
      saveStore()
      return clone(teacher)
    },

    async updateTeacher(teacherId, payload) {
      await delay(150)
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      const teacher = state.profiles.find((item) => item.id === teacherId && item.role === 'teacher')
      if (!teacher) fail('Teacher not found.', 'not_found')
      Object.assign(teacher, payload)
      saveStore()
      return clone(teacher)
    },

    async setTeacherStatus(teacherId, status) {
      await delay(150)
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      const teacher = state.profiles.find((item) => item.id === teacherId && item.role === 'teacher')
      if (!teacher) fail('Teacher not found.', 'not_found')
      teacher.status = status
      saveStore()
      return clone(teacher)
    },

    async listInstitutionStudents(filters = {}) {
      await delay()
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      return backend.listStudents(filters)
    },

    async listAllSessions(filters = {}) {
      await delay()
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      return clone(filterSessions(state, filters).map((session) => sessionView(state, session)))
    },

    /* ------------------------- notifications -------------------------- */
    async listNotifications() {
      await delay()
      const profile = requireTeacher()
      return clone(
        state.notifications
          .filter((item) => item.user_id === profile.id)
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .map((item) => ({
            ...item,
            actor_name: state.profiles.find((person) => person.id === item.actor_id)?.full_name ?? null,
          })),
      )
    },

    async markNotificationRead(notificationId) {
      await delay(80)
      const profile = requireTeacher()
      const item = state.notifications.find(
        (notification) => notification.id === notificationId && notification.user_id === profile.id,
      )
      if (item) item.read_at = new Date().toISOString()
      saveStore()
      return { ok: true }
    },

    async markAllNotificationsRead() {
      await delay(120)
      const profile = requireTeacher()
      state.notifications.forEach((item) => {
        if (item.user_id === profile.id && !item.read_at) item.read_at = new Date().toISOString()
      })
      saveStore()
      return { ok: true }
    },

    async clearNotifications() {
      await delay(120)
      const profile = requireTeacher()
      state.notifications = state.notifications.filter((item) => item.user_id !== profile.id)
      saveStore()
      return { ok: true }
    },

    /* --------------------------- settings ----------------------------- */
    async getSettings() {
      await delay(80)
      const profile = requireTeacher()
      return clone({
        profile,
        institution: state.institution,
        settings: state.settings,
      })
    },

    async updateProfile(payload) {
      await delay(150)
      const profile = requireTeacher()
      Object.assign(profile, payload)
      saveStore()
      return clone(profile)
    },

    async updateInstitution(payload) {
      await delay(160)
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      Object.assign(state.institution, payload)
      saveStore()
      return clone(state.institution)
    },

    async updateSettings(payload) {
      await delay(140)
      const profile = requireTeacher()
      if (profile.role !== 'admin') fail('Administrator access required.', 'forbidden')
      Object.assign(state.settings, payload)
      saveStore()
      return clone(state.settings)
    },

    async listActivity(limit = 20) {
      await delay()
      return clone(
        state.activity
          .slice()
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
          .slice(0, limit)
          .map((entry) => ({
            ...entry,
            actor_name: state.profiles.find((item) => item.id === entry.actor_id)?.full_name ?? 'System',
          })),
      )
    },

    async search(query) {
      await delay(60)
      const profile = requireTeacher()
      const term = query.trim().toLowerCase()
      if (term.length < 2) return { students: [], classes: [], sessions: [] }
      const allowed = profile.role === 'admin' ? null : teacherClassIds(profile)
      return clone({
        students: state.students
          .filter(
            (student) =>
              (!allowed || allowed.has(student.class_id)) &&
              (student.full_name.toLowerCase().includes(term) ||
                student.student_number.toLowerCase().includes(term) ||
                student.email.toLowerCase().includes(term)),
          )
          .slice(0, 5)
          .map((student) => studentView(student)),
        classes: state.classes
          .filter(
            (klass) =>
              (!allowed || allowed.has(klass.id)) &&
              (klass.name.toLowerCase().includes(term) || klass.code.toLowerCase().includes(term)),
          )
          .slice(0, 4)
          .map((klass) => classView(klass)),
        sessions: filterSessions(state, {
          teacherId: profile.role === 'admin' ? undefined : profile.id,
        })
          .filter(
            (session) =>
              state.modules.find((module) => module.id === session.module_id)?.name.toLowerCase().includes(term) ||
              state.classes.find((klass) => klass.id === session.class_id)?.code.toLowerCase().includes(term),
          )
          .slice(0, 4)
          .map((session) => sessionView(state, session)),
      })
    },
  }

  return backend
}
