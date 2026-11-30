-- ============================================================================
-- ClassTrack v2 — ISSA Casablanca demo seed
-- ----------------------------------------------------------------------------
-- Run after supabase/migrations/0001_classtrack_v2.sql.
--
-- The seed is deterministic relative to the current week: sessions are created
-- for the previous five weeks and the next two weeks, with realistic
-- attendance for every completed session. A live "spotlight" session is added
-- so the teacher dashboard always has a session that can be started.
--
-- It is safe to re-run: the script truncates the demo institution first.
-- ============================================================================

begin;

truncate table public.institutions cascade;

-- ----------------------------------------------------------------------------
-- Institution
-- ----------------------------------------------------------------------------

insert into public.institutions (
  id, name, short_name, city, country, academic_year, email, phone, address
) values (
  '11111111-1111-4111-8111-111111111111',
  'Institut Supérieur des Sciences Appliquées',
  'ISSA Casablanca',
  'Casablanca',
  'Maroc',
  '2026–2027',
  'contact@issa.ma',
  '+212 5 22 00 00 00',
  'Boulevard Mohammed V, Casablanca'
);

-- ----------------------------------------------------------------------------
-- Profiles: administration and teaching staff
-- ----------------------------------------------------------------------------

insert into public.profiles (
  id, institution_id, clerk_id, role, full_name, email, avatar_url, phone,
  department, title, status, preferences
) values
  (
    '33333333-3333-4333-8333-333333333301',
    '11111111-1111-4111-8111-111111111111',
    null, 'admin', 'Nadia El Fassi', 'n.elfassi@issa.ma', null,
    '+212 6 60 11 22 33', 'Direction des études', 'Directrice des études',
    'active', '{}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222201',
    '11111111-1111-4111-8111-111111111111',
    null, 'teacher', 'Dr. Youssef El Amrani', 'y.elamrani@issa.ma', null,
    '+212 6 61 24 88 10', 'Génie Informatique', 'Professeur d’enseignement supérieur',
    'active', '{}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222202',
    '11111111-1111-4111-8111-111111111111',
    null, 'teacher', 'Dr. Salma Bennani', 's.bennani@issa.ma', null,
    '+212 6 62 17 43 09', 'Ingénierie des Données', 'Maître de conférences',
    'active', '{}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222203',
    '11111111-1111-4111-8111-111111111111',
    null, 'teacher', 'Pr. Mehdi Ouazzani', 'm.ouazzani@issa.ma', null,
    '+212 6 63 90 12 74', 'Génie Électrique', 'Professeur habilité',
    'active', '{}'::jsonb
  ),
  (
    '22222222-2222-4222-8222-222222222204',
    '11111111-1111-4111-8111-111111111111',
    null, 'teacher', 'Dr. Imane Tazi', 'i.tazi@issa.ma', null,
    '+212 6 64 55 31 26', 'Génie Mécanique', 'Maître de conférences',
    'active', '{}'::jsonb
  );

-- ----------------------------------------------------------------------------
-- Classes
-- ----------------------------------------------------------------------------

drop table if exists seed_classes;
create temporary table seed_classes (
  class_index int primary key,
  id uuid not null,
  code text not null,
  name text not null,
  level text not null,
  department text not null,
  teacher_id uuid not null,
  room text not null,
  color text not null,
  size int not null
);

insert into seed_classes values
  (1, '44444444-4444-4444-8444-444444444401', 'GI-3A', 'Génie Informatique — 3A', '3ème année', 'Génie Informatique', '22222222-2222-4222-8222-222222222201', 'Salle B07', 'indigo', 32),
  (2, '44444444-4444-4444-8444-444444444402', 'GI-2B', 'Génie Informatique — 2B', '2ème année', 'Génie Informatique', '22222222-2222-4222-8222-222222222202', 'Salle A12', 'blue', 28),
  (3, '44444444-4444-4444-8444-444444444403', 'GE-3A', 'Génie Électrique — 3A', '3ème année', 'Génie Électrique', '22222222-2222-4222-8222-222222222203', 'Labo Électronique', 'amber', 24),
  (4, '44444444-4444-4444-8444-444444444404', 'GM-1A', 'Génie Mécanique — 1A', '1ère année', 'Génie Mécanique', '22222222-2222-4222-8222-222222222204', 'Salle C21', 'rose', 30),
  (5, '44444444-4444-4444-8444-444444444405', 'ID-2A', 'Ingénierie des Données — 2A', '2ème année', 'Ingénierie des Données', '22222222-2222-4222-8222-222222222201', 'Labo Informatique 3', 'emerald', 26),
  (6, '44444444-4444-4444-8444-444444444406', 'GC-3B', 'Génie Civil — 3B', '3ème année', 'Génie Civil', '22222222-2222-4222-8222-222222222203', 'Salle de Projets', 'violet', 22);

insert into public.classes (
  id, institution_id, teacher_id, name, code, level, department,
  academic_year, room, color, status
)
select
  id,
  '11111111-1111-4111-8111-111111111111',
  teacher_id,
  name,
  code,
  level,
  department,
  '2026–2027',
  room,
  color,
  'active'
from seed_classes;

-- ----------------------------------------------------------------------------
-- Modules
-- ----------------------------------------------------------------------------

drop table if exists seed_modules;
create temporary table seed_modules (
  class_index int not null,
  ord int not null,
  name text not null,
  code text not null,
  credits int not null,
  hours int not null,
  primary key (class_index, ord)
);

insert into seed_modules values
  (1, 1, 'Développement Web Avancé', 'DWA-301', 6, 48),
  (1, 2, 'Bases de Données Avancées', 'BDA-302', 5, 42),
  (1, 3, 'Intelligence Artificielle', 'IA-303', 6, 48),
  (1, 4, 'Génie Logiciel', 'GL-304', 4, 36),
  (1, 5, 'Réseaux & Sécurité', 'RS-305', 5, 42),

  (2, 1, 'Programmation Orientée Objet', 'POO-201', 6, 48),
  (2, 2, 'Algorithmes & Structures de Données', 'ASD-202', 6, 48),
  (2, 3, 'Développement Web Front-end', 'WEB-203', 5, 42),
  (2, 4, 'Probabilités & Statistiques', 'MATH-204', 4, 36),

  (3, 1, 'Électronique de Puissance', 'ELN-301', 6, 48),
  (3, 2, 'Automatique & Régulation', 'AUTO-302', 5, 42),
  (3, 3, 'Systèmes Embarqués', 'EMB-303', 6, 48),
  (3, 4, 'Énergies Renouvelables', 'ENR-304', 4, 36),

  (4, 1, 'Mécanique des Solides', 'MECA-101', 6, 48),
  (4, 2, 'Dessin Technique', 'DESS-102', 4, 36),
  (4, 3, 'Thermodynamique Appliquée', 'THERMO-103', 5, 42),
  (4, 4, 'Science des Matériaux', 'MAT-104', 5, 42),

  (5, 1, 'Data Engineering', 'DATA-201', 6, 48),
  (5, 2, 'Machine Learning', 'ML-202', 6, 48),
  (5, 3, 'Statistiques Appliquées', 'STAT-203', 4, 36),
  (5, 4, 'Cloud & DevOps', 'CLOUD-204', 5, 42),

  (6, 1, 'Résistance des Matériaux', 'STR-301', 6, 48),
  (6, 2, 'Béton Armé', 'BET-302', 5, 42),
  (6, 3, 'Topographie', 'TOPO-303', 4, 36),
  (6, 4, 'Gestion de Chantier', 'GEST-304', 5, 42);

insert into public.modules (
  id, institution_id, class_id, teacher_id, name, code, credits, hours
)
select
  ('66666666-6666-4666-8666-' || lpad((sc.class_index * 100 + sm.ord)::text, 12, '0'))::uuid,
  '11111111-1111-4111-8111-111111111111',
  sc.id,
  sc.teacher_id,
  sm.name,
  sm.code,
  sm.credits,
  sm.hours
from seed_modules sm
join seed_classes sc using (class_index);

-- ----------------------------------------------------------------------------
-- Students
-- ----------------------------------------------------------------------------

drop table if exists seed_first_names;
create temporary table seed_first_names (idx int primary key, name text not null);
insert into seed_first_names values
  (1, 'Youssef'), (2, 'Mehdi'), (3, 'Omar'), (4, 'Hamza'), (5, 'Reda'),
  (6, 'Anas'), (7, 'Yassine'), (8, 'Karim'), (9, 'Amine'), (10, 'Ilyas'),
  (11, 'Adam'), (12, 'Ayoub'), (13, 'Bilal'), (14, 'Ibrahim'), (15, 'Ismael'),
  (16, 'Khalil'), (17, 'Marouane'), (18, 'Nabil'), (19, 'Othmane'), (20, 'Rachid'),
  (21, 'Sami'), (22, 'Taha'), (23, 'Walid'), (24, 'Ziad'), (25, 'Soufiane'),
  (26, 'Abdelilah'), (27, 'Aymane'), (28, 'Hatim'), (29, 'Jad'), (30, 'Mounir'),
  (31, 'Salma'), (32, 'Aya'), (33, 'Imane'), (34, 'Nada'), (35, 'Khadija'),
  (36, 'Zineb'), (37, 'Sofia'), (38, 'Hajar'), (39, 'Meryem'), (40, 'Rim'),
  (41, 'Sara'), (42, 'Lina'), (43, 'Ghita'), (44, 'Malak'), (45, 'Amal'),
  (46, 'Asmae'), (47, 'Chaimae'), (48, 'Douae'), (49, 'Hafsa'), (50, 'Ikram'),
  (51, 'Kenza'), (52, 'Lamiae'), (53, 'Maryam'), (54, 'Nour'), (55, 'Oumaima'),
  (56, 'Rania'), (57, 'Sanae'), (58, 'Yasmine'), (59, 'Zahra'), (60, 'Ihsane');

drop table if exists seed_last_names;
create temporary table seed_last_names (idx int primary key, name text not null);
insert into seed_last_names values
  (1, 'El Amrani'), (2, 'Bennani'), (3, 'Ouazzani'), (4, 'El Idrissi'), (5, 'Benjelloun'),
  (6, 'Tazi'), (7, 'Berrada'), (8, 'Chraibi'), (9, 'Alaoui'), (10, 'Sbai'),
  (11, 'Bouzid'), (12, 'Fassi'), (13, 'Naciri'), (14, 'Lahlou'), (15, 'Benali'),
  (16, 'Moutaouakil'), (17, 'Kettani'), (18, 'Zeroual'), (19, 'Ghali'), (20, 'Bakkali'),
  (21, 'El Fassi'), (22, 'Bouhaddou'), (23, 'Cherkaoui'), (24, 'Daoudi'), (25, 'El Khattabi'),
  (26, 'Fikri'), (27, 'Guedira'), (28, 'Haddad'), (29, 'Iraqi'), (30, 'Jebli'),
  (31, 'Kabbaj'), (32, 'Mansouri'), (33, 'Nejjar'), (34, 'Ouali'), (35, 'Rachidi'),
  (36, 'Saidi'), (37, 'Tahiri'), (38, 'Zniber'), (39, 'Bennis'), (40, 'Sekkat');

insert into public.students (
  id, institution_id, class_id, profile_id, full_name, email, student_number,
  program, level, phone, status, created_at
)
select
  ('55555555-5555-4555-8555-' || lpad((sc.class_index * 10000 + g.i)::text, 12, '0'))::uuid,
  '11111111-1111-4111-8111-111111111111',
  sc.id,
  null,
  fn.name || ' ' || ln.name,
  regexp_replace(lower(fn.name || '.' || ln.name), '[^a-z.]', '', 'g')
    || sc.class_index
    || lpad(g.i::text, 2, '0')
    || '@etu.issa.ma',
  (case when sc.code like 'GI%' then '2024' else '2025' end)
    || '-' || left(sc.code, 2) || '-'
    || lpad((100 + sc.class_index * 40 + g.i)::text, 4, '0'),
  sc.department,
  sc.level,
  '+212 6 '
    || lpad((10 + sc.class_index)::text, 2, '0') || ' '
    || lpad((20 + g.i)::text, 2, '0') || ' '
    || lpad((30 + g.i)::text, 2, '0') || ' '
    || lpad((40 + g.i)::text, 2, '0'),
  case when g.i = 27 then 'suspended' else 'active' end,
  now() - interval '90 days'
from seed_classes sc
cross join lateral generate_series(1, sc.size) as g(i)
join seed_first_names fn on fn.idx = 1 + ((sc.class_index * 7 + g.i * 3) % 60)
join seed_last_names ln on ln.idx = 1 + ((sc.class_index * 11 + g.i * 5) % 40);

-- ----------------------------------------------------------------------------
-- Weekly timetable slots
-- ----------------------------------------------------------------------------

drop table if exists seed_slots;
create temporary table seed_slots (
  class_index int not null,
  day int not null,
  start_time time not null,
  end_time time not null,
  module_code text not null,
  room text not null
);

insert into seed_slots values
  (1, 1, '08:30', '10:00', 'DWA-301', 'Labo Informatique 1'),
  (1, 1, '10:15', '11:45', 'BDA-302', 'Salle B07'),
  (1, 2, '13:30', '15:00', 'IA-303', 'Amphi A'),
  (1, 3, '08:30', '10:00', 'GL-304', 'Salle B07'),
  (1, 4, '10:15', '11:45', 'RS-305', 'Labo Réseaux'),
  (1, 5, '15:15', '16:45', 'DWA-301', 'Labo Informatique 3'),

  (2, 1, '13:30', '15:00', 'POO-201', 'Salle A12'),
  (2, 2, '08:30', '10:00', 'ASD-202', 'Salle A12'),
  (2, 3, '10:15', '11:45', 'WEB-203', 'Labo Informatique 1'),
  (2, 4, '13:30', '15:00', 'MATH-204', 'Amphi B'),

  (3, 1, '10:15', '11:45', 'ELN-301', 'Labo Électronique'),
  (3, 2, '10:15', '11:45', 'AUTO-302', 'Salle C21'),
  (3, 4, '08:30', '10:00', 'EMB-303', 'Labo Électronique'),
  (3, 5, '13:30', '15:00', 'ENR-304', 'Amphi A'),

  (4, 1, '15:15', '16:45', 'MECA-101', 'Salle C21'),
  (4, 3, '13:30', '15:00', 'DESS-102', 'Salle C21'),
  (4, 4, '15:15', '16:45', 'THERMO-103', 'Salle C21'),
  (4, 5, '08:30', '10:00', 'MAT-104', 'Amphi B'),

  (5, 2, '10:15', '11:45', 'DATA-201', 'Labo Informatique 3'),
  (5, 3, '15:15', '16:45', 'ML-202', 'Labo Informatique 3'),
  (5, 4, '08:30', '10:00', 'STAT-203', 'Salle B07'),
  (5, 5, '10:15', '11:45', 'CLOUD-204', 'Labo Informatique 1'),

  (6, 1, '08:30', '10:00', 'STR-301', 'Salle de Projets'),
  (6, 2, '15:15', '16:45', 'BET-302', 'Salle de Projets'),
  (6, 4, '10:15', '11:45', 'TOPO-303', 'Salle C21'),
  (6, 5, '10:15', '11:45', 'GEST-304', 'Amphi B');

-- ----------------------------------------------------------------------------
-- Sessions: previous 5 weeks + current week + next 2 weeks
-- ----------------------------------------------------------------------------

with week_offsets as (
  select generate_series(-5, 2) as w
),
monday as (
  select date_trunc('week', now() at time zone 'Africa/Casablanca')::date as d
),
planned as (
  select
    sc.id as class_id,
    m.id as module_id,
    m.teacher_id,
    ((monday.d + (wo.w * 7 + ss.day - 1)) + ss.start_time) at time zone 'Africa/Casablanca' as starts_at,
    ((monday.d + (wo.w * 7 + ss.day - 1)) + ss.end_time) at time zone 'Africa/Casablanca' as ends_at,
    ss.room,
    wo.w,
    ss.day,
    case
      when wo.w = -3 and ss.day = 3 then 'cancelled'
      when wo.w = 1 and ss.day = 2 and right(sc.id::text, 2) = '01' then 'postponed'
      when (((monday.d + (wo.w * 7 + ss.day - 1)) + ss.end_time) at time zone 'Africa/Casablanca') < now() then 'completed'
      else 'scheduled'
    end as status
  from seed_slots ss
  join seed_classes sc using (class_index)
  join public.modules m on m.class_id = sc.id and m.code = ss.module_code
  cross join week_offsets wo
  cross join monday
)
insert into public.sessions (
  id, institution_id, class_id, module_id, teacher_id, starts_at, ends_at,
  original_starts_at, room, status, cancelled_reason, postpone_reason,
  created_at, attendance_taken
)
select
  ('77777777-7777-4777-8777-' || lpad((row_number() over (order by starts_at, class_id, module_id))::text, 12, '0'))::uuid,
  '11111111-1111-4111-8111-111111111111',
  class_id,
  module_id,
  teacher_id,
  starts_at,
  ends_at,
  case when status = 'postponed' then starts_at + interval '1 day' else null end,
  room,
  status,
  case when status = 'cancelled' then 'Enseignant en déplacement — séance reportée à la semaine suivante.' else null end,
  case when status = 'postponed' then 'Séance reportée — conflit d’emploi du temps.' else null end,
  starts_at - interval '7 days',
  status = 'completed'
from planned
where starts_at >= now() - interval '36 days'
  and starts_at <= now() + interval '15 days';

-- A live session so the teacher dashboard always has something to start.
insert into public.sessions (
  id, institution_id, class_id, module_id, teacher_id, starts_at, ends_at,
  room, status, created_at, attendance_taken
)
select
  '77777777-7777-4777-8777-000000000999',
  '11111111-1111-4111-8111-111111111111',
  sc.id,
  m.id,
  m.teacher_id,
  now() - interval '12 minutes',
  now() + interval '78 minutes',
  'Labo Informatique 1',
  'scheduled',
  now() - interval '1 day',
  false
from seed_classes sc
join public.modules m on m.class_id = sc.id and m.code = 'DWA-301'
where sc.class_index = 1;

-- ----------------------------------------------------------------------------
-- Attendance for every completed session
-- ----------------------------------------------------------------------------

with base as (
  select
    s.id as session_id,
    s.teacher_id,
    s.ends_at,
    st.id as student_id,
    case
      when (abs(hashtext(st.student_number)::bigint) % 17) = 0 then 0.52
      else 0.72 + (abs(hashtext(st.id::text)::bigint) % 25) / 100.0
    end as reliability,
    (abs(hashtext(s.id::text || st.id::text)::bigint) % 1000) / 1000.0 as roll,
    (abs(hashtext(s.id::text || st.id::text || 'late')::bigint) % 25) as late_min,
    (abs(hashtext(s.id::text || st.id::text || 'note')::bigint) % 100) as note_roll
  from public.sessions s
  join public.students st on st.class_id = s.class_id and st.status = 'active'
  where s.status = 'completed'
),
computed as (
  select
    base.*,
    case
      when roll > reliability + 0.17 then 'absent'
      when roll > reliability + 0.05 then 'excused'
      when roll > reliability then 'late'
      else 'present'
    end as status
  from base
)
insert into public.attendance (
  session_id, student_id, status, minutes_late, note, method, marked_by, marked_at
)
select
  session_id,
  student_id,
  status,
  case when status = 'late' then 5 + late_min else 0 end,
  case
    when status = 'absent' and note_roll > 72 then 'Absence signalée par le délégué de classe.'
    when status = 'late' and note_roll > 60 then 'Retard — transport interrompu.'
    else null
  end,
  case
    when (abs(hashtext(session_id::text || student_id::text || 'method')::bigint) % 100) > 82 then 'qr'
    else 'manual'
  end,
  teacher_id,
  ends_at
from computed;

-- ----------------------------------------------------------------------------
-- Notifications
-- ----------------------------------------------------------------------------

insert into public.notifications (
  id, user_id, actor_id, kind, title, body, link, read_at, created_at
) values
  (
    '99999999-9999-4999-8999-000000000001',
    '22222222-2222-4222-8222-222222222201',
    null,
    'attendance',
    '3 absences consécutives — Aya El Idrissi',
    'Aya El Idrissi (GI-3A) has missed three consecutive DWA-301 sessions. Consider an academic follow-up.',
    '/teacher/students',
    null,
    now() - interval '42 minutes'
  ),
  (
    '99999999-9999-4999-8999-000000000002',
    '22222222-2222-4222-8222-222222222201',
    null,
    'schedule',
    'Room change — IA-303 on Tuesday',
    'Intelligence Artificielle moves from Amphi A to Amphi Ibn Rochd for the next two weeks.',
    '/teacher/timetable',
    null,
    now() - interval '3 hours'
  ),
  (
    '99999999-9999-4999-8999-000000000003',
    '22222222-2222-4222-8222-222222222201',
    null,
    'report',
    'October attendance report is ready',
    'Your monthly attendance summary for GI-3A and ID-2A has been generated and is available in Reports.',
    '/teacher/reports',
    now() - interval '26 hours',
    now() - interval '30 hours'
  ),
  (
    '99999999-9999-4999-8999-000000000004',
    '33333333-3333-4333-8333-333333333301',
    null,
    'system',
    'Institution attendance below target',
    'Génie Civil — 3B is at 71% attendance this month, below the 75% institutional threshold.',
    '/admin/reports',
    null,
    now() - interval '2 hours'
  ),
  (
    '99999999-9999-4999-8999-000000000005',
    '33333333-3333-4333-8333-333333333301',
    null,
    'teacher',
    'New teacher account pending activation',
    'Dr. Imane Tazi has completed onboarding and is waiting for institutional activation.',
    '/admin/teachers',
    null,
    now() - interval '8 hours'
  );

-- ----------------------------------------------------------------------------
-- Activity log
-- ----------------------------------------------------------------------------

insert into public.activity_log (
  id, institution_id, actor_id, action, entity_type, entity_id, meta, created_at
) values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000001',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222201',
    'attendance.saved',
    'session',
    '77777777-7777-4777-8777-000000000999',
    '{"class": "GI-3A", "module": "Développement Web Avancé", "present": 27, "total": 32}'::jsonb,
    now() - interval '55 minutes'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000002',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222202',
    'session.rescheduled',
    'session',
    null,
    '{"class": "GI-2B", "module": "Algorithmes & Structures de Données", "to": "Thursday 10:15"}'::jsonb,
    now() - interval '2 hours 24 minutes'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000003',
    '11111111-1111-4111-8111-111111111111',
    '33333333-3333-4333-8333-333333333301',
    'student.imported',
    'class',
    '44444444-4444-4444-8444-444444444404',
    '{"class": "GM-1A", "count": 30}'::jsonb,
    now() - interval '5 hours'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000004',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222203',
    'timetable.imported',
    'class',
    '44444444-4444-4444-8444-444444444403',
    '{"class": "GE-3A", "sessions": 4}'::jsonb,
    now() - interval '22 hours'
  ),
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-000000000005',
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222204',
    'attendance.saved',
    'session',
    null,
    '{"class": "GM-1A", "module": "Mécanique des Solides", "present": 24, "total": 30}'::jsonb,
    now() - interval '26 hours'
  );

-- ----------------------------------------------------------------------------
-- Institution settings
-- ----------------------------------------------------------------------------

insert into public.institution_settings (
  institution_id, attendance_threshold, late_after_minutes, qr_rotation_minutes,
  face_recognition_enabled, email_alerts, weekly_digest
) values (
  '11111111-1111-4111-8111-111111111111',
  75,
  10,
  10,
  false,
  true,
  true
);

commit;
