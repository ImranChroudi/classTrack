import { toError } from '../supabase'

const clean = (value) => (value === '' ? null : value)

const mapClass = (row) => ({
  ...row,
  students_count: Number(row.students_count ?? 0),
  modules_count: Number(row.modules_count ?? 0),
  attendance_rate: Number(row.attendance_rate ?? 0),
})

export function createCloudBackend(client) {
  let profileCache = null

  const rpc = async (fn, args = {}) => {
    const { data, error } = await client.rpc(fn, args)
    if (error) throw toError(error)
    return data
  }

  const select = async (table, build) => {
    let query = client.from(table).select('*')
    if (build) query = build(query)
    const { data, error } = await query
    if (error) throw toError(error)
    return data ?? []
  }

  // Row-level security is the real guard, but the app also scopes explicitly so
  // a teacher never sees another teacher's classes or rosters even if a policy
  // is missing in a particular Supabase project. Returns null for admins, which
  // means "no restriction".
  const scopedClassIds = async () => {
    if (!profileCache?.id) return []
    if (profileCache.role === 'admin') return null
    const { data, error } = await client.from('classes').select('id').eq('teacher_id', profileCache.id)
    if (error) throw toError(error)
    return (data ?? []).map((row) => row.id)
  }

  // A session cannot overlap an existing one for the same teacher or the same
  // class. Cancelled sessions are ignored.
  const findSessionConflict = async ({ startsAt, endsAt, classId, teacherId, excludeId }) => {
    let query = client
      .from('sessions')
      .select('id, starts_at, ends_at')
      .neq('status', 'cancelled')
      .lt('starts_at', endsAt)
      .gt('ends_at', startsAt)
    query = teacherId
      ? query.or(`teacher_id.eq.${teacherId},class_id.eq.${classId}`)
      : query.eq('class_id', classId)
    if (excludeId) query = query.neq('id', excludeId)
    const { data, error } = await query.limit(1)
    if (error) throw toError(error)
    return data?.[0] ?? null
  }

  const backend = {
    mode: 'cloud',

    async health() {
      const data = await rpc('app_health')
      return data
    },

    async getProfile(_clerkId, _email) {
      const data = await rpc('get_my_profile')
      if (data?.profile) profileCache = data.profile
      return data
    },

    async syncProfile({ fullName, email, avatarUrl, role }) {
      const data = await rpc('sync_profile', {
        p_full_name: fullName,
        p_email: email,
        p_avatar_url: avatarUrl,
        p_role: role ?? null,
      })
      profileCache = data?.profile ?? null
      return data
    },

    async signOut() {
      profileCache = null
      await client.auth.signOut().catch(() => {})
    },

    async teacherDashboard() {
      return rpc('teacher_dashboard')
    },

    async adminOverview() {
      return rpc('admin_overview')
    },

    async studentDashboard() {
      return rpc('student_dashboard')
    },

    /* ------------------------------ classes ------------------------------ */
    async listClasses({ query = '' } = {}) {
      const allowed = await scopedClassIds()
      if (allowed && allowed.length === 0) return []
      let builder = (q) => {
        let next = q.eq('status', 'active')
        if (allowed) next = next.in('id', allowed)
        return next.order('name')
      }
      if (query.trim()) {
        builder = (q) => {
          let next = q
            .eq('status', 'active')
            .or(`name.ilike.%${query.trim()}%,code.ilike.%${query.trim()}%,department.ilike.%${query.trim()}%`)
          if (allowed) next = next.in('id', allowed)
          return next.order('name')
        }
      }
      const rows = await select('class_overview', builder)
      return rows.map(mapClass)
    },

    async getClass(classId) {
      return rpc('class_detail', { p_class_id: classId })
    },

    async createClass(payload) {
      const institutionId = profileCache?.institution_id
      const { data, error } = await client
        .from('classes')
        .insert({
          institution_id: institutionId,
          name: payload.name.trim(),
          code: payload.code.trim().toUpperCase(),
          level: payload.level,
          department: payload.department,
          academic_year: payload.academic_year ?? null,
          teacher_id: payload.teacher_id ?? profileCache?.id,
          room: clean(payload.room),
          color: payload.color ?? 'indigo',
        })
        .select('id')
        .single()
      if (error) throw toError(error)
      return backend.getClass(data.id)
    },

    async updateClass(classId, payload) {
      const { error } = await client.from('classes').update(payload).eq('id', classId)
      if (error) throw toError(error)
      return backend.getClass(classId)
    },

    async archiveClass(classId) {
      const { data: current, error: readError } = await client
        .from('classes')
        .select('status')
        .eq('id', classId)
        .single()
      if (readError) throw toError(readError)
      const next = current.status === 'archived' ? 'active' : 'archived'
      const { error } = await client.from('classes').update({ status: next }).eq('id', classId)
      if (error) throw toError(error)
      return { ...(await backend.getClass(classId)), status: next }
    },

    /* ------------------------------ modules ------------------------------ */
    async listModules({ classId } = {}) {
      const allowed = await scopedClassIds()
      if (allowed && allowed.length === 0) return []
      if (classId && allowed && !allowed.includes(classId)) return []
      const rows = await select('module_overview', (q) => {
        let next = q
        if (allowed) next = next.in('class_id', allowed)
        if (classId) next = next.eq('class_id', classId)
        return next.order('name')
      })
      return rows
    },

    async createModule(payload) {
      const { data, error } = await client
        .from('modules')
        .insert({
          institution_id: profileCache?.institution_id,
          class_id: payload.class_id,
          name: payload.name.trim(),
          code: payload.code.trim().toUpperCase(),
          credits: Number(payload.credits) || 0,
          hours: Number(payload.hours) || 0,
          teacher_id: payload.teacher_id ?? profileCache?.id,
        })
        .select('*')
        .single()
      if (error) throw toError(error)
      return data
    },

    async updateModule(moduleId, payload) {
      const { data, error } = await client.from('modules').update(payload).eq('id', moduleId).select('*').single()
      if (error) throw toError(error)
      return data
    },

    async deleteModule(moduleId) {
      const { error } = await client.from('modules').delete().eq('id', moduleId)
      if (error) throw toError(error)
      return { ok: true }
    },

    /* ------------------------------ students ----------------------------- */
    async listStudents({ classId, query = '', status } = {}) {
      const allowed = await scopedClassIds()
      if (allowed && allowed.length === 0) return []
      if (classId && allowed && !allowed.includes(classId)) return []
      let builder = (q) => q.order('full_name')
      builder = (q) => {
        let next = q
        if (allowed) next = next.in('class_id', allowed)
        if (classId) next = next.eq('class_id', classId)
        if (status) next = next.eq('status', status)
        if (query.trim()) {
          const term = query.trim()
          next = next.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,student_number.ilike.%${term}%`)
        }
        return next.order('full_name')
      }
      const rows = await select('student_overview', builder)
      return rows.map((row) => ({
        ...row,
        attendance_rate: Number(row.attendance_rate ?? 0),
        sessions_count: Number(row.sessions_count ?? 0),
      }))
    },

    async getStudent(studentId) {
      return rpc('student_detail', { p_student_id: studentId })
    },

    async createStudent(payload) {
      if (!profileCache?.institution_id) {
        throw new Error('Your Supabase profile is not loaded. Reload the page and sign in again before adding students.')
      }
      if (!payload.class_id) {
        throw new Error('Choose a class before adding a student.')
      }
      const { data, error } = await client
        .from('students')
        .insert({
          institution_id: profileCache.institution_id,
          class_id: payload.class_id,
          full_name: payload.full_name.trim(),
          email: payload.email.trim().toLowerCase(),
          student_number: payload.student_number.trim().toUpperCase(),
          program: clean(payload.program),
          level: clean(payload.level),
          phone: clean(payload.phone),
          status: payload.status ?? 'active',
        })
        .select('*')
        .single()
      if (error) throw toError(error)
      return data
    },

    async updateStudent(studentId, payload) {
      const { data, error } = await client.from('students').update(payload).eq('id', studentId).select('*').single()
      if (error) throw toError(error)
      return data
    },

    async deleteStudent(studentId) {
      const { error } = await client.from('students').delete().eq('id', studentId)
      if (error) throw toError(error)
      return { ok: true }
    },

    async importStudents(classId, rows) {
      return rpc('import_students', { p_class_id: classId, p_students: rows })
    },

    /* ------------------------------ sessions ----------------------------- */
    async listSessions(filters = {}) {
      const scoped = { ...filters }
      if (profileCache && profileCache.role !== 'admin') {
        if (scoped.teacherId && scoped.teacherId !== profileCache.id) return []
        scoped.teacherId = profileCache.id
      }
      let builder = (q) => q.order('starts_at')
      builder = (q) => {
        let next = q
        if (scoped.from) next = next.gte('starts_at', scoped.from)
        if (scoped.to) next = next.lte('starts_at', scoped.to)
        if (scoped.classId) next = next.eq('class_id', scoped.classId)
        if (scoped.moduleId) next = next.eq('module_id', scoped.moduleId)
        if (scoped.teacherId) next = next.eq('teacher_id', scoped.teacherId)
        if (scoped.status) next = next.eq('status', scoped.status)
        if (scoped.upcoming) next = next.gte('ends_at', new Date().toISOString())
        return next.order('starts_at')
      }
      const rows = await select('session_overview', builder)
      return rows.map((row) => ({
        ...row,
        attendance_rate: Number(row.attendance_rate ?? 0),
        is_live:
          row.status === 'scheduled' &&
          new Date(row.starts_at) <= new Date(Date.now() + 10 * 60000) &&
          new Date(row.ends_at) >= new Date(),
        is_past: new Date(row.ends_at) < new Date(),
      }))
    },

    async getSession(sessionId) {
      return rpc('session_attendance', { p_session_id: sessionId })
    },

    async saveAttendance(sessionId, records) {
      return rpc('save_attendance', { p_session_id: sessionId, p_records: records })
    },

    async createSession(payload) {
      const rows = []
      const repeat = Math.max(1, Math.min(16, Number(payload.repeatWeeks) || 1))
      const baseStart = new Date(payload.starts_at)
      const baseEnd = new Date(payload.ends_at)
      const teacherId = payload.teacher_id ?? profileCache?.id
      for (let index = 0; index < repeat; index += 1) {
        const start = new Date(baseStart)
        start.setDate(start.getDate() + index * 7)
        const end = new Date(baseEnd)
        end.setDate(end.getDate() + index * 7)
        const conflict = await findSessionConflict({
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          classId: payload.class_id,
          teacherId,
        })
        if (conflict) {
          if (index === 0) {
            throw new Error('This time slot conflicts with another session. Choose a different time.')
          }
          continue
        }
        rows.push({
          institution_id: profileCache?.institution_id,
          class_id: payload.class_id,
          module_id: payload.module_id,
          teacher_id: teacherId,
          starts_at: start.toISOString(),
          ends_at: end.toISOString(),
          room: clean(payload.room),
          notes: clean(payload.notes),
          status: 'scheduled',
        })
      }
      if (!rows.length) {
        throw new Error('Every selected week conflicts with an existing session. Choose a different time.')
      }
      const { data, error } = await client.from('sessions').insert(rows).select('*')
      if (error) throw toError(error)
      return { created: data.length, sessions: data }
    },

    async updateSession(sessionId, payload) {
      const { data, error } = await client.from('sessions').update(payload).eq('id', sessionId).select('*').single()
      if (error) throw toError(error)
      return data
    },

    async cancelSession(sessionId, reason) {
      return rpc('cancel_session', { p_session_id: sessionId, p_reason: reason })
    },

    async rescheduleSession(sessionId, payload) {
      const { data: session, error: sessionError } = await client
        .from('sessions')
        .select('id, class_id, teacher_id')
        .eq('id', sessionId)
        .single()
      if (sessionError) throw toError(sessionError)
      const conflict = await findSessionConflict({
        startsAt: payload.starts_at,
        endsAt: payload.ends_at,
        classId: session.class_id,
        teacherId: session.teacher_id,
        excludeId: sessionId,
      })
      if (conflict) throw new Error('The new time conflicts with another session. Choose a different time.')
      return rpc('reschedule_session', {
        p_session_id: sessionId,
        p_starts_at: payload.starts_at,
        p_ends_at: payload.ends_at,
        p_room: clean(payload.room),
        p_reason: clean(payload.reason),
      })
    },

    async postponeSession(sessionId, payload) {
      const { data: session, error: sessionError } = await client
        .from('sessions')
        .select('id, class_id, teacher_id')
        .eq('id', sessionId)
        .single()
      if (sessionError) throw toError(sessionError)
      const conflict = await findSessionConflict({
        startsAt: payload.starts_at,
        endsAt: payload.ends_at,
        classId: session.class_id,
        teacherId: session.teacher_id,
        excludeId: sessionId,
      })
      if (conflict) throw new Error('The new time conflicts with another session. Choose a different time.')
      return rpc('postpone_session', {
        p_session_id: sessionId,
        p_starts_at: payload.starts_at,
        p_ends_at: payload.ends_at,
        p_reason: clean(payload.reason),
      })
    },

    async importSessions(classId, rows, weeks = 8) {
      return rpc('import_timetable', {
        p_class_id: classId,
        p_rows: rows,
        p_weeks: weeks,
      })
    },

    /* ----------------------------- attendance ---------------------------- */
    async createAttendanceToken(sessionId, seconds = 10) {
      return rpc('create_attendance_token', { p_session_id: sessionId, p_seconds: seconds })
    },

    async getPublicSession(token) {
      return rpc('public_session', { p_token: token })
    },

    async publicCheckIn(token, studentNumber) {
      return rpc('public_check_in', { p_token: token, p_student_number: studentNumber })
    },

    /* ------------------------------- reports ----------------------------- */
    async reportSummary(filters = {}) {
      return rpc('report_summary', {
        p_from: filters.from ?? null,
        p_to: filters.to ?? null,
        p_class_id: filters.classId ?? null,
        p_module_id: filters.moduleId ?? null,
        p_teacher_id: filters.teacherId ?? null,
      })
    },

    /* -------------------------------- admin ------------------------------ */
    async listTeachers({ query = '', status } = {}) {
      let builder = (q) => q.order('full_name')
      builder = (q) => {
        let next = q
        if (status) next = next.eq('status', status)
        if (query.trim()) {
          const term = query.trim()
          next = next.or(`full_name.ilike.%${term}%,email.ilike.%${term}%,department.ilike.%${term}%`)
        }
        return next.order('full_name')
      }
      const rows = await select('teacher_overview', builder)
      return rows.map((row) => ({
        ...row,
        rate: Number(row.rate ?? 0),
        classes: Number(row.classes ?? 0),
        students: Number(row.students ?? 0),
        sessions: Number(row.sessions ?? 0),
      }))
    },

    async createTeacher(payload) {
      const { data, error } = await client
        .from('profiles')
        .insert({
          institution_id: profileCache?.institution_id,
          role: 'teacher',
          full_name: payload.full_name.trim(),
          email: payload.email.trim().toLowerCase(),
          phone: clean(payload.phone),
          department: clean(payload.department),
          title: clean(payload.title) ?? 'Enseignant',
          status: 'invited',
        })
        .select('*')
        .single()
      if (error) throw toError(error)
      return data
    },

    async updateTeacher(teacherId, payload) {
      const { data, error } = await client.from('profiles').update(payload).eq('id', teacherId).select('*').single()
      if (error) throw toError(error)
      return data
    },

    async setTeacherStatus(teacherId, status) {
      const { data, error } = await client.from('profiles').update({ status }).eq('id', teacherId).select('*').single()
      if (error) throw toError(error)
      return data
    },

    async listInstitutionStudents(filters = {}) {
      return backend.listStudents(filters)
    },

    async listAllSessions(filters = {}) {
      return backend.listSessions(filters)
    },

    /* ---------------------------- notifications -------------------------- */
    async listNotifications() {
      return select('notifications', (q) =>
        q.eq('user_id', profileCache?.id).order('created_at', { ascending: false }),
      )
    },

    async markNotificationRead(notificationId) {
      const { error } = await client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', notificationId)
      if (error) throw toError(error)
      return { ok: true }
    },

    async markAllNotificationsRead() {
      const { error } = await client
        .from('notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('user_id', profileCache?.id)
        .is('read_at', null)
      if (error) throw toError(error)
      return { ok: true }
    },

    async clearNotifications() {
      const { error } = await client.from('notifications').delete().eq('user_id', profileCache?.id)
      if (error) throw toError(error)
      return { ok: true }
    },

    /* ------------------------------- settings ---------------------------- */
    async getSettings() {
      const { data: profile, error: profileError } = await client
        .from('profiles')
        .select('*')
        .eq('id', profileCache?.id)
        .single()
      if (profileError) throw toError(profileError)
      const { data: institution, error: institutionError } = await client
        .from('institutions')
        .select('*')
        .eq('id', profileCache?.institution_id)
        .single()
      if (institutionError) throw toError(institutionError)
      const { data: settings } = await client
        .from('institution_settings')
        .select('*')
        .eq('institution_id', profileCache?.institution_id)
        .maybeSingle()
      return { profile, institution, settings: settings ?? {} }
    },

    async updateProfile(payload) {
      const { data, error } = await client
        .from('profiles')
        .update(payload)
        .eq('id', profileCache?.id)
        .select('*')
        .single()
      if (error) throw toError(error)
      profileCache = data
      return data
    },

    async updateInstitution(payload) {
      const { data, error } = await client
        .from('institutions')
        .update(payload)
        .eq('id', profileCache?.institution_id)
        .select('*')
        .single()
      if (error) throw toError(error)
      return data
    },

    async updateSettings(payload) {
      const { data, error } = await client
        .from('institution_settings')
        .upsert({ institution_id: profileCache?.institution_id, ...payload }, { onConflict: 'institution_id' })
        .select('*')
        .single()
      if (error) throw toError(error)
      return data
    },

    async listActivity(limit = 20) {
      return select('activity_log', (q) => q.order('created_at', { ascending: false }).limit(limit))
    },

    async search(query) {
      const term = query.trim()
      if (term.length < 2) return { students: [], classes: [], sessions: [] }
      const [students, classes, sessions] = await Promise.all([
        select('student_overview', (q) =>
          q.or(`full_name.ilike.%${term}%,student_number.ilike.%${term}%,email.ilike.%${term}%`).limit(5),
        ),
        select('class_overview', (q) => q.or(`name.ilike.%${term}%,code.ilike.%${term}%`).limit(4)),
        select('session_overview', (q) =>
          q.or(`module_name.ilike.%${term}%,class_code.ilike.%${term}%`).limit(4),
        ),
      ])
      return { students, classes, sessions }
    },
  }

  return backend
}
