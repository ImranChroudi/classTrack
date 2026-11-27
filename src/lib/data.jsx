import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { classes as seedClasses, institution as mockInstitution, students as seedStudents } from '../data/mockData'
import { useAuth } from './auth'
import { createSupabaseClient, hasSupabaseConfig, supabase } from './supabase'
import {
  classInputSchema,
  issuesFromError,
  moduleInputSchema,
  studentInputSchema,
  validateImportRows,
} from './validation'

const STORAGE_PREFIX = 'classtrack.workspace.v2'

const SEED_MODULES = [
  {
    id: 'mod-ds',
    code: 'MOD-DS',
    title: 'Data Structures & Algorithms',
    description: 'Core algorithmic thinking, trees, graphs and complexity analysis.',
    color: '#2563EB',
    classIds: ['cs301', 'cs220'],
    isArchived: false,
  },
  {
    id: 'mod-db',
    code: 'MOD-DB',
    title: 'Relational Database Systems',
    description: 'Modelling, SQL, transactions and query optimisation.',
    color: '#7C3AED',
    classIds: ['cs305'],
    isArchived: false,
  },
  {
    id: 'mod-hci',
    code: 'MOD-HCI',
    title: 'Interaction Design',
    description: 'Usability, accessibility and prototyping methods.',
    color: '#0D9488',
    classIds: ['cs410'],
    isArchived: false,
  },
]

function newId(prefix) {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return `${prefix}-${crypto.randomUUID()}`
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function seedWorkspace() {
  return {
    classes: seedClasses.map((item) => ({
      ...item,
      moduleIds: SEED_MODULES.filter((module) => module.classIds.includes(item.id)).map((module) => module.id),
    })),
    modules: SEED_MODULES.map((item) => ({ ...item })),
    students: seedStudents.map((item) => ({ ...item })),
  }
}

function loadWorkspace(storageKey) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return seedWorkspace()
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed.classes) || !Array.isArray(parsed.modules) || !Array.isArray(parsed.students)) {
      return seedWorkspace()
    }
    return parsed
  } catch {
    return seedWorkspace()
  }
}

function requireEdit(role) {
  if (role !== 'teacher' && role !== 'admin') {
    throw new Error('You do not have permission to change class or student records.')
  }
}

function formatError(error) {
  return issuesFromError(error).map((issue) => `${issue.field}: ${issue.message}`).join(' · ') || 'Invalid data.'
}

function attendanceValue(value) {
  return value === null || value === undefined ? null : Number(value)
}

/** The database snapshot is intentionally close to the UI model, but fill in
 *  presentation defaults so both storage modes render identically. */
function mapClassRow(row) {
  const days = Array.isArray(row.days) ? row.days : []
  const start = String(row.start ?? '09:00').slice(0, 5)
  const end = String(row.end ?? '10:30').slice(0, 5)
  return {
    ...row,
    days,
    start,
    end,
    schedule: row.schedule || `${days.join(' & ') || 'TBD'} · ${start} – ${end}`,
    attendance: attendanceValue(row.attendance),
    students: Number(row.students ?? 0),
    sessions: Number(row.sessions ?? 0),
    moduleIds: Array.isArray(row.moduleIds) ? row.moduleIds : [],
    teacher: row.teacher || 'Teacher',
    term: row.term || 'Current term',
    room: row.room || 'TBD',
    color: row.color || '#2563EB',
    tint: '#EFF6FF',
    nextSession: row.nextSession || 'Schedule pending',
    isArchived: Boolean(row.isArchived),
    status: row.status ?? (row.isArchived ? 'archived' : 'active'),
  }
}

function mapSnapshotRow(row) {
  const cls = row.classes?.[0]
  return {
    id: row.id,
    number: row.student_number,
    studentNumber: row.student_number,
    firstName: row.first_name,
    lastName: row.last_name,
    name: `${row.first_name} ${row.last_name}`.trim(),
    email: row.email,
    classId: cls?.id ?? '',
    classCode: cls?.code ?? '',
    className: cls?.title ?? '',
    program: row.program,
    year: row.year_level,
    yearLevel: row.year_level,
    // Students with no completed sessions have no rate; do not invent 100%.
    attendance: attendanceValue(row.attendance_rate),
    absences: Number(row.absent_count ?? 0),
    late: Number(row.late_count ?? 0),
    sessions: Number(row.records ?? 0),
    risk: row.risk_level || 'healthy',
    lastSeen: '—',
    phone: row.phone || '—',
    color: '#2563EB',
  }
}

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const { role, profile, session, isSignedIn, getSupabaseToken } = useAuth()
  const userId = session?.user?.id ?? ''
  const storageKey = useMemo(() => `${STORAGE_PREFIX}.${userId || 'guest'}`, [userId])

  const [workspace, setWorkspace] = useState(() => loadWorkspace(storageKey))
  const loadedKeyRef = useRef(storageKey)
  const [dbMode, setDbMode] = useState(false)
  const modeRef = useRef('local')
  const clientRef = useRef(null)
  const hydrationRef = useRef(null)
  const refreshSeqRef = useRef(0)
  const [syncError, setSyncError] = useState('')
  const [institution, setInstitution] = useState(mockInstitution)

  const setMode = useCallback((mode) => {
    modeRef.current = mode
    setDbMode(mode)
  }, [])

  // Switching accounts must never expose the previous account's local roster.
  useEffect(() => {
    if (loadedKeyRef.current === storageKey) return
    loadedKeyRef.current = storageKey
    // Invalidate any in-flight snapshot from the previous account.
    refreshSeqRef.current += 1
    clientRef.current = null
    setMode('local')
    setSyncError('')
    setInstitution(mockInstitution)
    setWorkspace(loadWorkspace(storageKey))
  }, [setMode, storageKey])

  useEffect(() => {
    if (loadedKeyRef.current !== storageKey) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(workspace))
    } catch {
      // Storage can be unavailable (private browsing); the in-memory workspace still works.
    }
  }, [storageKey, workspace])

  const refreshFromDatabase = useCallback(async () => {
    const seq = ++refreshSeqRef.current
    const isCurrent = () => refreshSeqRef.current === seq
    try {
      let client = null
      // Clerk is the app's auth provider. Its signed token must take priority
      // over any Supabase Auth session left in localStorage by another account.
      if (isSignedIn && hasSupabaseConfig && typeof getSupabaseToken === 'function') {
        const token = await getSupabaseToken()
        if (!isCurrent()) return
        if (token) client = createSupabaseClient({ accessToken: getSupabaseToken })
      } else if (supabase) {
        const { data } = await supabase.auth.getSession()
        if (!isCurrent()) return
        if (data?.session) client = supabase
      }
      if (!client) {
        if (!isCurrent()) return
        clientRef.current = null
        setMode('local')
        setInstitution(mockInstitution)
        setSyncError(
          !hasSupabaseConfig
            ? ''
            : isSignedIn
              ? 'Database sync requires the Clerk provider to be enabled in Supabase and a linked profile. Working locally.'
              : 'Database sync is not connected. Sign in to sync your workspace.',
        )
        return
      }
      clientRef.current = client
      const { data, error } = await client.rpc('rpc_workspace_snapshot')
      if (!isCurrent()) return
      if (error) throw error
      if (!data?.classes || !data?.modules || !data?.students) {
        throw new Error('The database returned an incomplete workspace.')
      }
      setMode('database')
      setSyncError('')
      setWorkspace({
        classes: data.classes.map(mapClassRow),
        modules: data.modules,
        students: data.students.map(mapSnapshotRow),
      })
      const { data: institutionRow } = await client.rpc('rpc_my_institution')
      if (isCurrent() && institutionRow) setInstitution(institutionRow)
    } catch (error) {
      if (!isCurrent()) return
      clientRef.current = null
      setMode('local')
      setSyncError(error?.message || 'The database could not be reached. Working locally.')
    }
  }, [getSupabaseToken, isSignedIn, setMode])

  useEffect(() => {
    // The RPC result is external state; the callback only writes after an await.
    // oxlint-disable-next-line react/set-state-in-effect
    hydrationRef.current = refreshFromDatabase()
  }, [refreshFromDatabase])

  const runMutation = useCallback(
    async (rpc, args, localUpdater) => {
      requireEdit(role)
      // Never let a fast local save race the initial snapshot.
      if (hydrationRef.current) await hydrationRef.current
      if (modeRef.current === 'database' && clientRef.current) {
        const { error } = await clientRef.current.rpc(rpc, args)
        if (error) throw new Error(error.message || 'The database rejected this change.')
        await refreshFromDatabase()
        return
      }
      localUpdater()
    },
    [refreshFromDatabase, role],
  )

  const classes = useMemo(
    () =>
      workspace.classes.map((item) => ({
        ...item,
        students: workspace.students.filter((student) => student.classId === item.id).length,
        isArchived: Boolean(item.isArchived || item.status === 'archived'),
        status: item.status ?? (item.isArchived ? 'archived' : 'active'),
      })),
    [workspace.classes, workspace.students],
  )

  const modules = useMemo(
    () =>
      workspace.modules.map((item) => ({
        ...item,
        classIds: Array.isArray(item.classIds) ? item.classIds : [],
        isArchived: Boolean(item.isArchived),
      })),
    [workspace.modules],
  )

  const activeClasses = useMemo(() => classes.filter((item) => !item.isArchived), [classes])

  const saveClass = useCallback(
    async (input, id = null) => {
      const parsed = classInputSchema.safeParse(input)
      if (!parsed.success) throw new Error(formatError(parsed.error))
      const value = parsed.data
      const duplicate = classes.find(
        (item) => item.code.toUpperCase() === value.code && item.id !== id,
      )
      if (duplicate) throw new Error(`Class code ${value.code} is already in use.`)

      const schedule = `${value.days.join(' & ') || 'TBD'} · ${value.start} – ${value.end}`
      const existing = workspace.classes.find((item) => item.id === id)
      const record = {
        ...(existing ?? {}),
        id: id ?? newId('class'),
        code: value.code,
        title: value.title,
        description: value.description,
        room: value.room || 'TBD',
        teacher: profile ? `${profile.first_name} ${profile.last_name}`.trim() : 'Teacher',
        teacherId: profile?.id ?? 'u-teacher-1',
        department: existing?.department ?? 'Computer Science',
        term: existing?.term ?? 'Fall 2026',
        days: value.days,
        schedule,
        time: value.start,
        expectedStudents: value.expectedStudents,
        color: value.color,
        tint: existing?.tint ?? '#EFF6FF',
        sessions: existing?.sessions ?? 0,
        attendance: existing?.attendance ?? null,
        nextSession: existing?.nextSession ?? 'Schedule pending',
        isArchived: value.isArchived,
        status: value.isArchived ? 'archived' : 'active',
        moduleIds: existing?.moduleIds ?? [],
      }

      await runMutation(
        'rpc_save_class',
        {
          p_id: id,
          p_code: value.code,
          p_title: value.title,
          p_description: value.description,
          p_room: value.room,
          p_expected_students: value.expectedStudents,
          p_color: value.color,
          p_start_time: value.start,
          p_end_time: value.end,
          p_days: value.days,
          p_is_archived: value.isArchived,
        },
        () =>
          setWorkspace((current) => ({
            ...current,
            classes: id
              ? current.classes.map((item) => (item.id === id ? record : item))
              : [record, ...current.classes],
          })),
      )
      return record
    },
    [classes, profile, runMutation, workspace.classes],
  )

  const deleteClass = useCallback(
    async (id) => {
      const cls = workspace.classes.find((item) => item.id === id)
      if (!cls) return
      const fallback = workspace.classes.find((item) => item.id !== id && !item.isArchived && item.status !== 'archived')
      await runMutation('rpc_delete_class', { p_id: id }, () =>
        setWorkspace((current) => ({
          ...current,
          // Mirror the RPC: archive instead of erasing history.
          classes: current.classes.map((item) =>
            item.id === id ? { ...item, isArchived: true, status: 'archived' } : item,
          ),
          students: current.students.map((student) => {
            if (student.classId !== id) return student
            if (!fallback) return { ...student, classId: '', classCode: '', className: '' }
            return {
              ...student,
              classId: fallback.id,
              classCode: fallback.code,
              className: fallback.title,
            }
          }),
        })),
      )
    },
    [runMutation, workspace.classes],
  )

  const saveModule = useCallback(
    async (input, id = null) => {
      const parsed = moduleInputSchema.safeParse(input)
      if (!parsed.success) throw new Error(formatError(parsed.error))
      const value = parsed.data
      const duplicate = modules.find((item) => item.code === value.code && item.id !== id)
      if (duplicate) throw new Error(`Module code ${value.code} is already in use.`)
      const existing = workspace.modules.find((item) => item.id === id)
      const knownClassIds = value.classIds.filter((classId) => classes.some((item) => item.id === classId))
      const record = {
        ...(existing ?? {}),
        id: id ?? newId('mod'),
        code: value.code,
        title: value.title,
        description: value.description,
        color: value.color,
        classIds: knownClassIds,
        isArchived: value.isArchived,
      }

      await runMutation(
        'rpc_save_module',
        {
          p_id: id,
          p_code: value.code,
          p_title: value.title,
          p_description: value.description,
          p_color: value.color,
          p_class_ids: knownClassIds,
          p_is_archived: value.isArchived,
        },
        () =>
          setWorkspace((current) => ({
            ...current,
            modules: id
              ? current.modules.map((item) => (item.id === id ? record : item))
              : [record, ...current.modules],
            classes: current.classes.map((item) => {
              const attached = knownClassIds.includes(item.id)
              const stillAttached = (item.moduleIds ?? []).includes(record.id)
              if (attached === stillAttached) return item
              return {
                ...item,
                moduleIds: attached
                  ? [...new Set([...(item.moduleIds ?? []), record.id])]
                  : (item.moduleIds ?? []).filter((moduleId) => moduleId !== record.id),
              }
            }),
          })),
      )
      return record
    },
    [classes, modules, runMutation, workspace.modules],
  )

  const deleteModule = useCallback(
    async (id) => {
      await runMutation('rpc_delete_module', { p_id: id }, () =>
        setWorkspace((current) => ({
          ...current,
          // Archive only: existing links, sessions and attendance stay intact.
          modules: current.modules.map((module) =>
            module.id === id ? { ...module, isArchived: true } : module,
          ),
        })),
      )
    },
    [runMutation],
  )

  const makeStudentRecord = useCallback(
    (value, existing) => {
      const cls = classes.find((item) => item.id === value.classId)
      if (!cls) throw new Error('Select a valid class for this student.')
      return {
        ...(existing ?? {}),
        id: existing?.id ?? newId('st'),
        number: value.studentNumber,
        studentNumber: value.studentNumber,
        firstName: value.firstName,
        lastName: value.lastName,
        name: `${value.firstName} ${value.lastName}`.trim(),
        email: value.email,
        classId: cls.id,
        classCode: cls.code,
        className: cls.title,
        program: value.program,
        year: value.yearLevel,
        yearLevel: value.yearLevel,
        attendance: existing?.attendance ?? null,
        absences: existing?.absences ?? 0,
        late: existing?.late ?? 0,
        sessions: existing?.sessions ?? cls.sessions ?? 0,
        risk: existing?.risk ?? 'healthy',
        lastSeen: existing?.lastSeen ?? 'Just now',
        phone: existing?.phone ?? '—',
        color: existing?.color ?? '#2563EB',
      }
    },
    [classes],
  )

  const saveStudent = useCallback(
    async (input, id = null) => {
      const parsed = studentInputSchema.safeParse(input)
      if (!parsed.success) throw new Error(formatError(parsed.error))
      const value = parsed.data
      const clash = workspace.students.find((student) => {
        if (student.deletedAt || student.deleted_at || student.isDeleted) return false
        if (student.id === id) return false
        const number = String(student.number ?? student.studentNumber ?? '').toUpperCase()
        return number === String(value.studentNumber).toUpperCase()
          || student.email.toLowerCase() === value.email.toLowerCase()
      })
      if (clash) {
        const sameNumber = String(clash.number ?? clash.studentNumber ?? '').toUpperCase() === String(value.studentNumber).toUpperCase()
        throw new Error(
          sameNumber
            ? `Student ID ${value.studentNumber} already belongs to ${clash.name}.`
            : `Email ${value.email} already belongs to ${clash.name}.`,
        )
      }
      const existing = workspace.students.find((student) => student.id === id)
      const record = makeStudentRecord(value, existing)

      await runMutation(
        'rpc_upsert_student',
        {
          p_id: id,
          p_student_number: record.number,
          p_first_name: record.firstName,
          p_last_name: record.lastName,
          p_email: record.email,
          p_program: record.program,
          p_year_level: record.yearLevel,
          p_class_id: record.classId,
        },
        () =>
          setWorkspace((current) => ({
            ...current,
            students: id
              ? current.students.map((student) => (student.id === id ? record : student))
              : [record, ...current.students],
          })),
      )
      return record
    },
    [makeStudentRecord, runMutation, workspace.students],
  )

  const deleteStudent = useCallback(
    async (id) => {
      await runMutation('rpc_delete_student', { p_id: id }, () =>
        setWorkspace((current) => ({
          ...current,
          students: current.students.filter((student) => student.id !== id),
        })),
      )
    },
    [runMutation],
  )

  /**
   * Final import step only. Every row is revalidated against the live roster,
   * then all records are written atomically (one SQL transaction in DB mode).
   */
  const commitImport = useCallback(
    async (rows, meta = {}) => {
      requireEdit(role)
      if (hydrationRef.current) await hydrationRef.current
      const included = rows.filter((row) => row.included)
      if (included.length === 0) throw new Error('No valid rows are selected for import.')

      // Keep the full preview totals for the final report; validation below is
      // only for the rows the teacher chose to save.
      const previewSummary = {
        total: rows.length,
        ready: rows.filter((row) => row.included && row.status === 'ready').length,
        errors: rows.filter((row) => row.status === 'error').length,
        skipped: rows.filter((row) => row.status === 'ready' && !row.included).length,
      }

      const { rows: validated } = validateImportRows(
        included.map((row) => ({ rowNumber: row.rowNumber, data: { ...row.data } })),
        workspace.students,
      )
      if (validated.some((row) => row.status === 'error')) {
        throw new Error('Some rows became invalid. Correct or skip them before confirming.')
      }

      if (modeRef.current === 'database' && clientRef.current) {
        const fileName = String(meta.fileName ?? '')
        const { data: importedCount, error } = await clientRef.current.rpc('rpc_commit_student_import', {
          p_class_id: null,
          p_rows: validated.map((row) => ({
            class_id: row.data.classId,
            student_number: row.data.studentNumber,
            first_name: row.data.firstName,
            last_name: row.data.lastName,
            email: row.data.email,
            program: row.data.program,
            year_level: Number(row.data.yearLevel),
          })),
          p_file_name: fileName,
          p_kind: fileName.toLowerCase().endsWith('.csv') ? 'students_csv' : 'students_xlsx',
        })
        if (error) throw new Error(error.message || 'The database rejected the import.')
        await refreshFromDatabase()
        return { ...previewSummary, imported: Number(importedCount ?? validated.length) }
      }

      const records = validated.map((row) => makeStudentRecord(row.data, null))
      setWorkspace((current) => ({ ...current, students: [...records, ...current.students] }))
      return { ...previewSummary, imported: records.length }
    },
    [makeStudentRecord, refreshFromDatabase, role, workspace.students],
  )

  const value = useMemo(
    () => ({
      classes,
      modules,
      activeClasses,
      students: workspace.students,
      canEdit: role === 'teacher' || role === 'admin',
      institution,
      mode: dbMode ? 'database' : 'local',
      syncError,
      saveClass,
      deleteClass,
      saveModule,
      deleteModule,
      saveStudent,
      deleteStudent,
      commitImport,
      refresh: refreshFromDatabase,
    }),
    [
      activeClasses,
      classes,
      commitImport,
      dbMode,
      institution,
      deleteClass,
      deleteModule,
      deleteStudent,
      modules,
      refreshFromDatabase,
      role,
      saveClass,
      saveModule,
      saveStudent,
      syncError,
      workspace.students,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

// oxlint-disable-next-line react/only-export-components
export function useData() {
  const context = useContext(DataContext)
  if (!context) throw new Error('useData must be used within DataProvider')
  return context
}
