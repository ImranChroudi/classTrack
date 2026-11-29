import { addDays, setHours, setMinutes, startOfWeek, subDays } from 'date-fns'

/* Deterministic pseudo-random generator so every reload shows the same institution. */
const mulberry32 = (seed) => {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (value = '') => {
  let h = 2166136261
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

const FIRST_M = [
  'Youssef', 'Mehdi', 'Omar', 'Hamza', 'Reda', 'Anas', 'Yassine', 'Karim', 'Amine', 'Ilyas',
  'Adam', 'Ayoub', 'Bilal', 'Ibrahim', 'Ismael', 'Khalil', 'Marouane', 'Nabil', 'Othmane', 'Rachid',
  'Sami', 'Taha', 'Walid', 'Ziad', 'Soufiane', 'Abdelilah', 'Aymane', 'Hatim', 'Jad', 'Mounir',
]
const FIRST_F = [
  'Salma', 'Aya', 'Imane', 'Nada', 'Khadija', 'Zineb', 'Sofia', 'Hajar', 'Meryem', 'Rim',
  'Sara', 'Lina', 'Ghita', 'Malak', 'Amal', 'Asmae', 'Chaimae', 'Douae', 'Hafsa', 'Ikram',
  'Kenza', 'Lamiae', 'Maryam', 'Nour', 'Oumaima', 'Rania', 'Sanae', 'Yasmine', 'Zahra', 'Ihsane',
]
const LAST = [
  'El Amrani', 'Bennani', 'Ouazzani', 'El Idrissi', 'Benjelloun', 'Tazi', 'Berrada', 'Chraibi',
  'Alaoui', 'Sbai', 'Bouzid', 'Fassi', 'Naciri', 'Lahlou', 'Benali', 'Moutaouakil', 'Kettani',
  'Zeroual', 'Ghali', 'Bakkali', 'El Fassi', 'Bouhaddou', 'Cherkaoui', 'Daoudi', 'El Khattabi',
  'Fikri', 'Guedira', 'Haddad', 'Iraqi', 'Jebli', 'Kabbaj', 'Mansouri', 'Nejjar', 'Ouali',
  'Rachidi', 'Saidi', 'Tahiri', 'Zniber', 'Bennis', 'Sekkat',
]

const emailFor = (first, last) =>
  `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z.]/g, '')

const at = (weekStartDate, day, time) => {
  const [hours, minutes] = time.split(':').map(Number)
  return setMinutes(setHours(addDays(weekStartDate, day - 1), hours), minutes)
}

const iso = (date) => date.toISOString()

export const INSTITUTION = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Institut Supérieur des Sciences Appliquées',
  short_name: 'ISSA Casablanca',
  city: 'Casablanca',
  country: 'Maroc',
  timezone: 'Africa/Casablanca',
  academic_year: '2026–2027',
  logo_url: null,
}

const TEACHERS = [
  {
    id: '22222222-2222-4222-8222-222222222201',
    full_name: 'Dr. Youssef El Amrani',
    email: 'y.elamrani@issa.ma',
    department: 'Génie Informatique',
    title: 'Professeur d’enseignement supérieur',
    phone: '+212 6 61 24 88 10',
    status: 'active',
    role: 'teacher',
  },
  {
    id: '22222222-2222-4222-8222-222222222202',
    full_name: 'Dr. Salma Bennani',
    email: 's.bennani@issa.ma',
    department: 'Ingénierie des Données',
    title: 'Maître de conférences',
    phone: '+212 6 62 17 43 09',
    status: 'active',
    role: 'teacher',
  },
  {
    id: '22222222-2222-4222-8222-222222222203',
    full_name: 'Pr. Mehdi Ouazzani',
    email: 'm.ouazzani@issa.ma',
    department: 'Génie Électrique',
    title: 'Professeur habilité',
    phone: '+212 6 63 90 12 74',
    status: 'active',
    role: 'teacher',
  },
  {
    id: '22222222-2222-4222-8222-222222222204',
    full_name: 'Dr. Imane Tazi',
    email: 'i.tazi@issa.ma',
    department: 'Génie Mécanique',
    title: 'Maître de conférences',
    phone: '+212 6 64 55 31 26',
    status: 'active',
    role: 'teacher',
  },
]

const ADMIN = {
  id: '33333333-3333-4333-8333-333333333301',
  full_name: 'Nadia El Fassi',
  email: 'n.elfassi@issa.ma',
  department: 'Direction des études',
  title: 'Directrice des études',
  phone: '+212 6 60 11 22 33',
  status: 'active',
  role: 'admin',
}

const CLASSES = [
  {
    id: '44444444-4444-4444-8444-444444444401',
    code: 'GI-3A',
    name: 'Génie Informatique — 3A',
    level: '3ème année',
    department: 'Génie Informatique',
    teacher_id: TEACHERS[0].id,
    room: 'Salle B07',
    color: 'indigo',
    size: 32,
  },
  {
    id: '44444444-4444-4444-8444-444444444402',
    code: 'GI-2B',
    name: 'Génie Informatique — 2B',
    level: '2ème année',
    department: 'Génie Informatique',
    teacher_id: TEACHERS[1].id,
    room: 'Salle A12',
    color: 'blue',
    size: 28,
  },
  {
    id: '44444444-4444-4444-8444-444444444403',
    code: 'GE-3A',
    name: 'Génie Électrique — 3A',
    level: '3ème année',
    department: 'Génie Électrique',
    teacher_id: TEACHERS[2].id,
    room: 'Labo Électronique',
    color: 'amber',
    size: 24,
  },
  {
    id: '44444444-4444-4444-8444-444444444404',
    code: 'GM-1A',
    name: 'Génie Mécanique — 1A',
    level: '1ère année',
    department: 'Génie Mécanique',
    teacher_id: TEACHERS[3].id,
    room: 'Salle C21',
    color: 'rose',
    size: 30,
  },
  {
    id: '44444444-4444-4444-8444-444444444405',
    code: 'ID-2A',
    name: 'Ingénierie des Données — 2A',
    level: '2ème année',
    department: 'Ingénierie des Données',
    teacher_id: TEACHERS[0].id,
    room: 'Labo Informatique 3',
    color: 'emerald',
    size: 26,
  },
  {
    id: '44444444-4444-4444-8444-444444444406',
    code: 'GC-3B',
    name: 'Génie Civil — 3B',
    level: '3ème année',
    department: 'Génie Civil',
    teacher_id: TEACHERS[2].id,
    room: 'Salle de Projets',
    color: 'violet',
    size: 22,
  },
]

const MODULE_PLAN = {
  '44444444-4444-4444-8444-444444444401': [
    { code: 'DWA-301', name: 'Développement Web Avancé', credits: 6, hours: 48, teacher: 0 },
    { code: 'BDA-302', name: 'Bases de Données Avancées', credits: 5, hours: 42, teacher: 0 },
    { code: 'IA-303', name: 'Intelligence Artificielle', credits: 6, hours: 48, teacher: 1 },
    { code: 'GL-304', name: 'Génie Logiciel', credits: 4, hours: 36, teacher: 2 },
    { code: 'RS-305', name: 'Réseaux & Sécurité', credits: 5, hours: 42, teacher: 3 },
  ],
  '44444444-4444-4444-8444-444444444402': [
    { code: 'POO-201', name: 'Programmation Orientée Objet', credits: 6, hours: 48, teacher: 1 },
    { code: 'ASD-202', name: 'Algorithmes & Structures de Données', credits: 6, hours: 48, teacher: 1 },
    { code: 'WEB-203', name: 'Développement Web Front-end', credits: 5, hours: 42, teacher: 0 },
    { code: 'MATH-204', name: 'Probabilités & Statistiques', credits: 4, hours: 36, teacher: 3 },
  ],
  '44444444-4444-4444-8444-444444444403': [
    { code: 'ELN-301', name: 'Électronique de Puissance', credits: 6, hours: 48, teacher: 2 },
    { code: 'AUTO-302', name: 'Automatique & Régulation', credits: 5, hours: 42, teacher: 2 },
    { code: 'EMB-303', name: 'Systèmes Embarqués', credits: 6, hours: 48, teacher: 3 },
    { code: 'ENR-304', name: 'Énergies Renouvelables', credits: 4, hours: 36, teacher: 2 },
  ],
  '44444444-4444-4444-8444-444444444404': [
    { code: 'MECA-101', name: 'Mécanique des Solides', credits: 6, hours: 48, teacher: 3 },
    { code: 'DESS-102', name: 'Dessin Technique', credits: 4, hours: 36, teacher: 2 },
    { code: 'THERMO-103', name: 'Thermodynamique Appliquée', credits: 5, hours: 42, teacher: 3 },
    { code: 'MAT-104', name: 'Science des Matériaux', credits: 5, hours: 42, teacher: 2 },
  ],
  '44444444-4444-4444-8444-444444444405': [
    { code: 'DATA-201', name: 'Data Engineering', credits: 6, hours: 48, teacher: 0 },
    { code: 'ML-202', name: 'Machine Learning', credits: 6, hours: 48, teacher: 1 },
    { code: 'STAT-203', name: 'Statistiques Appliquées', credits: 4, hours: 36, teacher: 3 },
    { code: 'CLOUD-204', name: 'Cloud & DevOps', credits: 5, hours: 42, teacher: 0 },
  ],
  '44444444-4444-4444-8444-444444444406': [
    { code: 'STR-301', name: 'Résistance des Matériaux', credits: 6, hours: 48, teacher: 2 },
    { code: 'BET-302', name: 'Béton Armé', credits: 5, hours: 42, teacher: 3 },
    { code: 'TOPO-303', name: 'Topographie', credits: 4, hours: 36, teacher: 2 },
    { code: 'GEST-304', name: 'Gestion de Chantier', credits: 5, hours: 42, teacher: 1 },
  ],
}

const SLOT_PLAN = {
  '44444444-4444-4444-8444-444444444401': [
    { day: 1, start: '08:30', end: '10:00', module: 0, room: 'Labo Informatique 1' },
    { day: 1, start: '10:15', end: '11:45', module: 1, room: 'Salle B07' },
    { day: 2, start: '13:30', end: '15:00', module: 2, room: 'Amphi A' },
    { day: 3, start: '08:30', end: '10:00', module: 3, room: 'Salle B07' },
    { day: 4, start: '10:15', end: '11:45', module: 4, room: 'Labo Réseaux' },
    { day: 5, start: '15:15', end: '16:45', module: 0, room: 'Labo Informatique 3' },
  ],
  '44444444-4444-4444-8444-444444444402': [
    { day: 1, start: '13:30', end: '15:00', module: 0, room: 'Salle A12' },
    { day: 2, start: '08:30', end: '10:00', module: 1, room: 'Salle A12' },
    { day: 3, start: '10:15', end: '11:45', module: 2, room: 'Labo Informatique 1' },
    { day: 4, start: '13:30', end: '15:00', module: 3, room: 'Amphi B' },
  ],
  '44444444-4444-4444-8444-444444444403': [
    { day: 1, start: '10:15', end: '11:45', module: 0, room: 'Labo Électronique' },
    { day: 2, start: '10:15', end: '11:45', module: 1, room: 'Salle C21' },
    { day: 4, start: '08:30', end: '10:00', module: 2, room: 'Labo Électronique' },
    { day: 5, start: '13:30', end: '15:00', module: 3, room: 'Amphi A' },
  ],
  '44444444-4444-4444-8444-444444444404': [
    { day: 1, start: '15:15', end: '16:45', module: 0, room: 'Salle C21' },
    { day: 3, start: '13:30', end: '15:00', module: 1, room: 'Salle C21' },
    { day: 4, start: '15:15', end: '16:45', module: 2, room: 'Salle C21' },
    { day: 5, start: '08:30', end: '10:00', module: 3, room: 'Amphi B' },
  ],
  '44444444-4444-4444-8444-444444444405': [
    { day: 2, start: '10:15', end: '11:45', module: 0, room: 'Labo Informatique 3' },
    { day: 3, start: '15:15', end: '16:45', module: 1, room: 'Labo Informatique 3' },
    { day: 4, start: '08:30', end: '10:00', module: 2, room: 'Salle B07' },
    { day: 5, start: '10:15', end: '11:45', module: 3, room: 'Labo Informatique 1' },
  ],
  '44444444-4444-4444-8444-444444444406': [
    { day: 1, start: '08:30', end: '10:00', module: 0, room: 'Salle de Projets' },
    { day: 2, start: '15:15', end: '16:45', module: 1, room: 'Salle de Projets' },
    { day: 4, start: '10:15', end: '11:45', module: 2, room: 'Salle C21' },
    { day: 5, start: '10:15', end: '11:45', module: 3, room: 'Amphi B' },
  ],
}

const studentName = (index, offset) => {
  const rng = mulberry32(hash(`student-${index}-${offset}`))
  const female = rng() > 0.48
  const first = (female ? FIRST_F : FIRST_M)[(index * 7 + offset * 3 + Math.floor(rng() * 9)) % 30]
  const last = LAST[(index * 11 + offset * 5 + Math.floor(rng() * 13)) % LAST.length]
  return { first, last, female }
}

const buildStudents = (classes) => {
  const students = []
  const reliabilities = {}
  classes.forEach((klass, classIndex) => {
    for (let i = 0; i < klass.size; i += 1) {
      const { first, last } = studentName(i, classIndex)
      const id = `55555555-5555-4555-8555-${String(classIndex + 1).padStart(2, '0')}${String(i + 1).padStart(4, '0')}`
      const studentNumber = `${klass.code.startsWith('GI') ? '2024' : '2025'}-${klass.code.slice(0, 2)}-${String(100 + classIndex * 40 + i).padStart(4, '0')}`
      const rng = mulberry32(hash(id))
      const reliability = i === 3 || i === 11 ? 0.46 + rng() * 0.1 : 0.72 + rng() * 0.25
      reliabilities[id] = reliability
      students.push({
        id,
        institution_id: INSTITUTION.id,
        class_id: klass.id,
        full_name: `${first} ${last}`,
        email: `${emailFor(first, last)}${classIndex + 1}@etu.issa.ma`,
        student_number: studentNumber,
        program: klass.department,
        level: klass.level,
        phone: `+212 6 ${String(10 + classIndex).padStart(2, '0')} ${String(20 + i).padStart(2, '0')} ${String(30 + i).padStart(2, '0')} ${String(40 + i).padStart(2, '0')}`,
        status: i === 27 ? 'suspended' : 'active',
        created_at: iso(subDays(new Date(), 90 - i)),
      })
    }
  })
  return { students, reliabilities }
}

export function createSeed() {
  const now = new Date()
  const monday = startOfWeek(now, { weekStartsOn: 1 })
  const profiles = [
    ADMIN,
    ...TEACHERS.map((teacher) => ({ ...teacher, institution_id: INSTITUTION.id })),
  ].map((profile) => ({
    institution_id: INSTITUTION.id,
    avatar_url: null,
    clerk_id: null,
    preferences: {},
    created_at: iso(subDays(now, 240)),
    ...profile,
  }))

  const classes = CLASSES.map((klass) => ({
    institution_id: INSTITUTION.id,
    academic_year: INSTITUTION.academic_year,
    status: 'active',
    created_at: iso(subDays(now, 120)),
    ...klass,
  }))

  const modules = []
  Object.entries(MODULE_PLAN).forEach(([classId, list]) => {
    list.forEach((mod, index) => {
      modules.push({
        id: `66666666-6666-4666-8666-${classId.slice(-2)}${String(index + 1).padStart(2, '0')}`,
        institution_id: INSTITUTION.id,
        class_id: classId,
        name: mod.name,
        code: mod.code,
        credits: mod.credits,
        hours: mod.hours,
        teacher_id: classes.find((klass) => klass.id === classId)?.teacher_id ?? TEACHERS[mod.teacher].id,
        created_at: iso(subDays(now, 118)),
      })
    })
  })

  const { students, reliabilities } = buildStudents(CLASSES)
  const modulesByClass = {}
  modules.forEach((mod) => {
    modulesByClass[mod.class_id] = modulesByClass[mod.class_id] || []
    modulesByClass[mod.class_id].push(mod)
  })
  const studentsByClass = {}
  students.forEach((student) => {
    studentsByClass[student.class_id] = studentsByClass[student.class_id] || []
    studentsByClass[student.class_id].push(student)
  })

  const sessions = []
  const attendance = []
  const rng = mulberry32(20261127)

  for (let weekOffset = -5; weekOffset <= 2; weekOffset += 1) {
    const weekMonday = addDays(monday, weekOffset * 7)
    Object.entries(SLOT_PLAN).forEach(([classId, slots]) => {
      slots.forEach((slot) => {
        const module = modulesByClass[classId][slot.module]
        const startsAt = at(weekMonday, slot.day, slot.start)
        const endsAt = at(weekMonday, slot.day, slot.end)
        if (startsAt < subDays(now, 36) || startsAt > addDays(now, 15)) return
        let status = endsAt < now ? 'completed' : 'scheduled'
        if (weekOffset === -3 && slot.day === 3) status = 'cancelled'
        if (weekOffset === 1 && slot.day === 2 && classId.endsWith('01')) status = 'postponed'
        sessions.push({
          id: `77777777-7777-4777-8777-${String(sessions.length + 1).padStart(6, '0')}`,
          institution_id: INSTITUTION.id,
          class_id: classId,
          module_id: module.id,
          teacher_id: module.teacher_id,
          starts_at: iso(startsAt),
          ends_at: iso(endsAt),
          original_starts_at: status === 'postponed' ? iso(addDays(startsAt, 1)) : null,
          room: slot.room,
          status,
          notes: null,
          cancelled_reason: status === 'cancelled' ? 'Enseignant en déplacement — séance reportée à la semaine suivante.' : null,
          created_at: iso(subDays(startsAt, 7)),
          attendance_taken: status === 'completed',
        })
        if (status !== 'completed') return
        const roster = studentsByClass[classId] || []
        roster.forEach((student) => {
          const reliability = reliabilities[student.id] ?? 0.85
          const roll = rng()
          let attendanceStatus = 'present'
          let minutesLate = 0
          if (roll > reliability + 0.17) attendanceStatus = 'absent'
          else if (roll > reliability + 0.05) attendanceStatus = 'excused'
          else if (roll > reliability) {
            attendanceStatus = 'late'
            minutesLate = 5 + Math.floor(rng() * 25)
          }
          const note =
            attendanceStatus === 'absent' && rng() > 0.72
              ? 'Absence signalée par le délégué de classe.'
              : attendanceStatus === 'late' && rng() > 0.6
                ? 'Retard — transport interrompu.'
                : null
          attendance.push({
            id: `88888888-8888-4888-8888-${String(attendance.length + 1).padStart(6, '0')}`,
            session_id: sessions[sessions.length - 1].id,
            student_id: student.id,
            status: attendanceStatus,
            minutes_late: minutesLate,
            note,
            method: rng() > 0.82 ? 'qr' : 'manual',
            marked_by: module.teacher_id,
            marked_at: iso(endsAt),
          })
        })
      })
    })
  }

  /* A live session so the teacher dashboard always has something to act on. */
  const spotlightModule = modulesByClass['44444444-4444-4444-8444-444444444401'][0]
  const spotlightStart = new Date(now.getTime() - 12 * 60 * 1000)
  const spotlightEnd = new Date(now.getTime() + 78 * 60 * 1000)
  sessions.push({
    id: '77777777-7777-4777-8777-000999',
    institution_id: INSTITUTION.id,
    class_id: '44444444-4444-4444-8444-444444444401',
    module_id: spotlightModule.id,
    teacher_id: TEACHERS[0].id,
    starts_at: iso(spotlightStart),
    ends_at: iso(spotlightEnd),
    original_starts_at: null,
    room: 'Labo Informatique 1',
    status: 'scheduled',
    notes: null,
    cancelled_reason: null,
    created_at: iso(subDays(now, 1)),
    attendance_taken: false,
  })

  const notifications = [
    {
      id: '99999999-9999-4999-8999-000000000001',
      user_id: TEACHERS[0].id,
      institution_id: INSTITUTION.id,
      kind: 'attendance',
      title: '3 absences consécutives — Aya El Idrissi',
      body: 'Aya El Idrissi (GI-3A) has missed three consecutive DWA-301 sessions. Consider an academic follow-up.',
      link: '/teacher/students',
      read_at: null,
      created_at: iso(new Date(now.getTime() - 42 * 60 * 1000)),
    },
    {
      id: '99999999-9999-4999-8999-000000000002',
      user_id: TEACHERS[0].id,
      institution_id: INSTITUTION.id,
      kind: 'schedule',
      title: 'Room change — IA-303 on Tuesday',
      body: 'Intelligence Artificielle moves from Amphi A to Amphi Ibn Rochd for the next two weeks.',
      link: '/teacher/timetable',
      read_at: null,
      created_at: iso(new Date(now.getTime() - 3 * 60 * 60 * 1000)),
    },
    {
      id: '99999999-9999-4999-8999-000000000003',
      user_id: TEACHERS[0].id,
      institution_id: INSTITUTION.id,
      kind: 'report',
      title: 'October attendance report is ready',
      body: 'Your monthly attendance summary for GI-3A and ID-2A has been generated and is available in Reports.',
      link: '/teacher/reports',
      read_at: iso(new Date(now.getTime() - 26 * 60 * 60 * 1000)),
      created_at: iso(new Date(now.getTime() - 30 * 60 * 60 * 1000)),
    },
    {
      id: '99999999-9999-4999-8999-000000000004',
      user_id: ADMIN.id,
      institution_id: INSTITUTION.id,
      kind: 'system',
      title: 'Institution attendance below target',
      body: 'Génie Civil — 3B is at 71% attendance this month, below the 75% institutional threshold.',
      link: '/admin/reports',
      read_at: null,
      created_at: iso(new Date(now.getTime() - 2 * 60 * 60 * 1000)),
    },
    {
      id: '99999999-9999-4999-8999-000000000005',
      user_id: ADMIN.id,
      institution_id: INSTITUTION.id,
      kind: 'teacher',
      title: 'New teacher account pending activation',
      body: 'Dr. Imane Tazi has completed onboarding and is waiting for institutional activation.',
      link: '/admin/teachers',
      read_at: null,
      created_at: iso(new Date(now.getTime() - 8 * 60 * 60 * 1000)),
    },
  ]

  const activity = [
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
      institution_id: INSTITUTION.id,
      actor_id: TEACHERS[0].id,
      action: 'attendance.saved',
      entity_type: 'session',
      entity_id: spotlightModule.id,
      meta: { class: 'GI-3A', module: 'Développement Web Avancé', present: 27, total: 32 },
      created_at: iso(new Date(now.getTime() - 55 * 60 * 1000)),
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
      institution_id: INSTITUTION.id,
      actor_id: TEACHERS[1].id,
      action: 'session.rescheduled',
      entity_type: 'session',
      entity_id: '77777777-7777-4777-8777-000000000012',
      meta: { class: 'GI-2B', module: 'Algorithmes & Structures de Données', to: 'Thursday 10:15' },
      created_at: iso(new Date(now.getTime() - 2.4 * 60 * 60 * 1000)),
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',
      institution_id: INSTITUTION.id,
      actor_id: ADMIN.id,
      action: 'student.imported',
      entity_type: 'class',
      entity_id: CLASSES[3].id,
      meta: { class: 'GM-1A', count: 30 },
      created_at: iso(new Date(now.getTime() - 5 * 60 * 60 * 1000)),
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000004',
      institution_id: INSTITUTION.id,
      actor_id: TEACHERS[2].id,
      action: 'timetable.imported',
      entity_type: 'class',
      entity_id: CLASSES[2].id,
      meta: { class: 'GE-3A', sessions: 4 },
      created_at: iso(new Date(now.getTime() - 22 * 60 * 60 * 1000)),
    },
    {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-000000000005',
      institution_id: INSTITUTION.id,
      actor_id: TEACHERS[3].id,
      action: 'attendance.saved',
      entity_type: 'session',
      entity_id: '77777777-7777-4777-8777-000000000020',
      meta: { class: 'GM-1A', module: 'Mécanique des Solides', present: 24, total: 30 },
      created_at: iso(new Date(now.getTime() - 26 * 60 * 60 * 1000)),
    },
  ]

  return {
    version: 2,
    institution: INSTITUTION,
    profiles,
    identity: {},
    classes,
    modules,
    students,
    sessions,
    attendance,
    tokens: [],
    notifications,
    activity,
    settings: {
      attendance_threshold: 75,
      late_after_minutes: 10,
      qr_rotation_minutes: 10,
      face_recognition_enabled: false,
      email_alerts: true,
      weekly_digest: true,
    },
  }
}
