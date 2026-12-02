import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Globe2,
  GraduationCap,
  Languages,
  LineChart,
  Plug,
  QrCode,
  Rocket,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Target,
  TrendingDown,
  Users,
  Wand2,
  WifiOff,
} from 'lucide-react'
import { useAuthContext, ROLE_HOME } from '../../lib/auth'
import { Badge, LinkButton } from '../../components/ui'

const FEATURES = [
  {
    icon: ClipboardCheck,
    title: 'Attendance in seconds',
    body: 'Manual marking, a live rotating QR code and optional face-assisted check-in — all from one session screen.',
  },
  {
    icon: Wand2,
    title: 'AI timetable import',
    body: 'Photograph a printed schedule and let ClassTrack extract days, rooms, modules and classes into an editable preview.',
  },
  {
    icon: BarChart3,
    title: 'Reports that hold up',
    body: 'Attendance rates by student, class, module and teacher, with PDF and Excel exports for academic councils.',
  },
  {
    icon: CalendarDays,
    title: 'Schedule changes, handled',
    body: 'Cancel, postpone or reschedule a session. History stays intact and every change is logged.',
  },
  {
    icon: Users,
    title: 'Roster management',
    body: 'Import Excel or CSV lists, validate every row and confirm before anything is written to the database.',
  },
  {
    icon: ShieldCheck,
    title: 'Role-aware by design',
    body: 'Teachers see their classes, administrators see the institution, students see only their own record.',
  },
]

const STEPS = [
  { number: '01', title: 'Import your classes', body: 'Create a class manually, import an Excel roster, or extract a student list from a photo.' },
  { number: '02', title: 'Publish the timetable', body: 'Build the week by hand, import an image, or generate a prompt for ChatGPT or Claude.' },
  { number: '03', title: 'Take attendance', body: 'Open the live session, mark present, absent or late, and export the evidence.' },
]

const PROBLEMS = [
  {
    icon: FileText,
    title: 'Paper registers get lost',
    body: 'A sheet left in a classroom or damaged in a bag can erase weeks of proof. Rebuilding it from memory is guesswork.',
  },
  {
    icon: Clock,
    title: 'Hours disappear into manual tracking',
    body: 'Re-typing names, recounting rows and copying totals into spreadsheets steals time that belongs to teaching.',
  },
  {
    icon: TrendingDown,
    title: 'No early warning for each student',
    body: 'Knowing who is slipping below the attendance threshold means recalculating every rate by hand, one name at a time.',
  },
  {
    icon: AlertTriangle,
    title: 'Disputes without evidence',
    body: 'When a student or a council asks for proof, scattered notes and half-finished sheets rarely tell the whole story.',
  },
]

const TOOLS = [
  {
    name: 'React',
    logo: '/logos/react.svg',
    role: 'Interface layer',
    body: 'A fast, accessible workspace for teachers, students and administrators.',
  },
  {
    name: 'Clerk',
    logo: '/logos/clerk.svg',
    role: 'Authentication',
    body: 'Secure sign-in, session handling and role-aware onboarding.',
  },
  {
    name: 'Supabase',
    logo: '/logos/supabase.svg',
    role: 'Database & storage',
    body: 'Postgres records, row-level access rules and durable attendance history.',
  },
  {
    name: 'Gemini AI',
    logo: '/logos/gemini.svg',
    role: 'Timetable extraction',
    body: 'Turns a photo of a printed schedule into an editable weekly timetable.',
  },
  {
    name: 'Cloudflare',
    logo: '/logos/cloudflare.svg',
    role: 'Hosting & delivery',
    body: 'Global edge delivery that keeps check-in fast from any campus network.',
  },
]

const VISIONS = [
  {
    icon: Target,
    title: 'Every session, verifiable',
    body: 'Attendance evidence that is captured in seconds, stored safely and trusted by academic councils.',
  },
  {
    icon: Rocket,
    title: 'Less admin, more teaching',
    body: 'Automate rosters, timetables and reports so teachers can spend their energy on students, not paperwork.',
  },
  {
    icon: Globe2,
    title: 'One platform for every campus',
    body: 'A calm, dependable standard for Moroccan engineering schools, universities and vocational institutes.',
  },
]

const ROADMAP = [
  {
    icon: Camera,
    title: 'Face-assisted check-in',
    body: 'Camera verification for large lecture halls and exam rooms, always confirmed by the teacher before saving.',
    status: 'Next',
    tone: 'success',
  },
  {
    icon: WifiOff,
    title: 'Offline attendance mode',
    body: 'Keep marking the register when campus Wi-Fi drops, then sync safely the moment the connection returns.',
    status: 'Next',
    tone: 'success',
  },
  {
    icon: Smartphone,
    title: 'Student app with absence alerts',
    body: 'A mobile record for students, with reminders before a session and alerts when their rate falls below the threshold.',
    status: 'Planned',
    tone: 'warning',
  },
  {
    icon: Plug,
    title: 'Moodle & Google Classroom sync',
    body: 'Import rosters and push attendance back to the tools faculties already use, without duplicate data entry.',
    status: 'Planned',
    tone: 'warning',
  },
  {
    icon: LineChart,
    title: 'Institution early-warning analytics',
    body: 'Spot departments, modules and students at risk across the whole institution before the exam session arrives.',
    status: 'Exploring',
    tone: 'neutral',
  },
  {
    icon: Languages,
    title: 'Arabic, French and English',
    body: 'A fully translated interface with right-to-left support, so every teacher works in the language they think in.',
    status: 'Exploring',
    tone: 'neutral',
  },
]

export default function Landing() {
  const auth = useAuthContext()
  const openTarget = auth.profile ? ROLE_HOME[auth.profile.role] ?? '/app' : '/sign-in'

  return (
    <div className="landing">
      <header className="landing-nav">
        <Link to="/" className="brand" style={{ height: 'auto', padding: 0, border: 0 }}>
          <span className="brand-mark">
            <GraduationCap size={19} />
          </span>
          <span>
            <span className="brand-name" style={{ display: 'block' }}>ClassTrack</span>
            <span className="brand-sub">Attendance intelligence</span>
          </span>
        </Link>
        <nav className="landing-nav-links" aria-label="Product">
          <a href="#problems">Problems</a>
          <a href="#features">Features</a>
          <a href="#roles">Roles</a>
          <a href="#roadmap">Roadmap</a>
          <Link to="/check-in">Student check-in</Link>
        </nav>
        <div className="row gap-8">
          {auth.profile ? (
            <LinkButton to={openTarget} variant="primary" size="sm" icon={ArrowRight}>
              Open workspace
            </LinkButton>
          ) : (
            <>
              <Link to="/sign-in" className="btn btn-ghost btn-sm">Sign in</Link>
              <LinkButton to="/sign-up" variant="primary" size="sm">Get started</LinkButton>
            </>
          )}
        </div>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-inner">
          <div>
            <span className="landing-kicker">
              <span className="status-dot present" /> Built for Moroccan higher education
            </span>
            <h1>
              Every class
              <br />
              <span className="grad">accounted for.</span>
            </h1>
            <p className="lh-sub">
              ClassTrack replaces paper registers and scattered spreadsheets with one calm workspace for
              attendance, timetables and academic reporting — for engineering schools, universities and
              vocational institutes.
            </p>
            <div className="landing-cta">
              <LinkButton to={auth.profile ? openTarget : '/sign-up'} variant="primary" size="lg" iconRight={ArrowRight}>
                {auth.profile ? 'Open workspace' : 'Start free'}
              </LinkButton>
              <Link to="/check-in" className="btn btn-secondary btn-lg">
                <QrCode size={16} /> I have a check-in code
              </Link>
            </div>
            <div className="landing-proof">
              <span className="lp"><CheckCircle2 size={13} color="#059669" /> Clerk-secured sign-in</span>
              <span className="lp"><CheckCircle2 size={13} color="#059669" /> Supabase persistence</span>
              <span className="lp"><CheckCircle2 size={13} color="#059669" /> Export-ready reports</span>
            </div>
          </div>

          <div className="landing-preview" aria-hidden="true">
            <div className="lp-bar">
              <span className="dot" /><span className="dot" /><span className="dot" />
              <span style={{ marginLeft: 8, fontSize: 7, color: '#94a3b8' }}>classtrack.app/teacher/dashboard</span>
            </div>
            <div className="lp-body">
              <div className="lp-side">
                <div className="lps-brand"><span /> ClassTrack</div>
                {['Dashboard', 'My Classes', 'Students', 'Timetable', 'Attendance', 'Reports'].map((item, index) => (
                  <div key={item} className={`lps-item ${index === 0 ? 'active' : ''}`}>
                    <i /> {item}
                  </div>
                ))}
              </div>
              <div className="lp-main">
                <div className="lp-hero">
                  <div className="lph-k">Session in progress</div>
                  <div className="lph-t">Développement Web Avancé</div>
                  <div className="lph-s">GI-3A · Labo Informatique 1 · 32 students</div>
                  <span className="lph-btn">Take attendance</span>
                </div>
                <div className="lp-stats">
                  {[
                    ['Attendance', '92%', '+4.1%'],
                    ['Students', '186', '6 classes'],
                    ['At risk', '7', 'below 75%'],
                  ].map(([label, value, delta]) => (
                    <div key={label} className="lp-stat">
                      <div className="lps-k">{label}</div>
                      <div className="lps-v">{value}</div>
                      <div className="lps-d">{delta}</div>
                    </div>
                  ))}
                </div>
                <div className="lp-rows">
                  {[
                    ['Aya El Idrissi', 'Present'],
                    ['Mehdi Ouazzani', 'Present'],
                    ['Salma Bennani', 'Late'],
                    ['Omar Benjelloun', 'Absent'],
                  ].map(([name, status]) => (
                    <div key={name} className="lp-row">
                      <span className="lpr-dot" style={{ background: status === 'Absent' ? '#f43f5e' : status === 'Late' ? '#f59e0b' : '#10b981' }} />
                      <span className="lpr-name">{name}</span>
                      <span className="lpr-pill" style={status === 'Absent' ? { background: '#fff1f2', color: '#be123c' } : status === 'Late' ? { background: '#fffbeb', color: '#b45309' } : {}}>{status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="problems">
        <div className="landing-section-head">
          <span className="eyebrow">Problems faced by teachers</span>
          <h2>Attendance still runs on paper, memory and late-night spreadsheets</h2>
          <p>
            Before a single grade is discussed, someone has to reconstruct who was in the room. These are the
            four costs teachers carry every week.
          </p>
        </div>
        <div className="problem-grid">
          {PROBLEMS.map((problem) => (
            <article key={problem.title} className="problem">
              <span className="p-icon"><problem.icon size={18} /></span>
              <div>
                <h3>{problem.title}</h3>
                <p>{problem.body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section alt" id="features">
        <div className="landing-section-head">
          <span className="eyebrow">The platform</span>
          <h2>Built around the way teaching actually works</h2>
          <p>
            No generic school dashboard. ClassTrack is opinionated about attendance, academic evidence and
            the five minutes before a lecture starts.
          </p>
        </div>
        <div className="feature-grid">
          {FEATURES.map((feature) => (
            <article key={feature.title} className="feature">
              <span className="f-icon"><feature.icon size={18} /></span>
              <h3>{feature.title}</h3>
              <p>{feature.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section" id="how">
        <div className="landing-section-head">
          <span className="eyebrow">From zero to first session</span>
          <h2>Three steps. One afternoon.</h2>
          <p>Bring your existing spreadsheets, photos and timetables. ClassTrack meets you where your data already lives.</p>
        </div>
        <div className="grid grid-3">
          {STEPS.map((step) => (
            <div key={step.number} className="card card-pad">
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <span className="eyebrow" style={{ color: 'var(--indigo-500)' }}>{step.number}</span>
                <Badge tone="success" icon={Check}>Ready</Badge>
              </div>
              <h3 style={{ marginTop: 12 }}>{step.title}</h3>
              <p className="small muted" style={{ marginTop: 5, lineHeight: 1.65 }}>{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section alt" id="roles">
        <div className="landing-section-head">
          <span className="eyebrow">One workspace, three lenses</span>
          <h2>Everyone sees exactly what they should</h2>
        </div>
        <div className="grid grid-3">
          {[
            {
              icon: BookOpen,
              title: 'Teachers',
              body: 'Personal classes, live sessions, rosters, schedule changes and module-level reports.',
              points: ['Start attendance in one click', 'Import students from Excel', 'Cancel or reschedule a session'],
            },
            {
              icon: ShieldCheck,
              title: 'Administrators',
              body: 'Institution-wide attendance, teacher workload, department performance and exportable evidence.',
              points: ['Monitor every department', 'Activate teacher accounts', 'Download institutional reports'],
            },
            {
              icon: Users,
              title: 'Students',
              body: 'A personal attendance record, module-by-module rates and QR check-in from any phone.',
              points: ['See your own history', 'Scan a live session code', 'Know where you stand'],
            },
          ].map((role) => (
            <div key={role.title} className="card card-pad-lg">
              <span className="stat-icon" style={{ width: 40, height: 40, borderRadius: 11 }}>
                <role.icon size={19} />
              </span>
              <h3 style={{ marginTop: 14 }}>{role.title}</h3>
              <p className="small muted" style={{ marginTop: 5, lineHeight: 1.65 }}>{role.body}</p>
              <div className="stack gap-8 mt-16">
                {role.points.map((point) => (
                  <div key={point} className="row gap-8 small">
                    <CheckCircle2 size={14} color="#059669" />
                    <span className="ink-2">{point}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section" id="stack">
        <div className="landing-section-head">
          <span className="eyebrow">Built with tools you can trust</span>
          <h2>A small, proven stack behind every check-in</h2>
          <p>Each layer has one job. Together they keep sign-in secure, attendance durable and the interface quick on any phone.</p>
        </div>
        <div className="tool-grid">
          {TOOLS.map((tool) => (
            <article key={tool.name} className="tool-card">
              <span className="tool-logo">
                <img src={tool.logo} alt={`${tool.name} logo`} loading="lazy" width="24" height="24" />
              </span>
              <h3>{tool.name}</h3>
              <span className="tool-role">{tool.role}</span>
              <p>{tool.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section alt" id="vision">
        <div className="landing-section-head">
          <span className="eyebrow">What we stand for</span>
          <h2>Attendance that earns trust, without costing teachers their evening</h2>
          <p>
            ClassTrack is not a dashboard for its own sake. It is a commitment to evidence, fairness and time
            returned to the classroom.
          </p>
        </div>
        <div className="vision-grid">
          {VISIONS.map((vision) => (
            <article key={vision.title} className="vision-card">
              <span className="v-icon"><vision.icon size={19} /></span>
              <h3>{vision.title}</h3>
              <p>{vision.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section">
        <div className="grid grid-2" style={{ alignItems: 'center', gap: 40 }}>
          <div>
            <span className="eyebrow" style={{ color: 'var(--indigo-600)' }}>AI-assisted setup</span>
            <h2 style={{ fontSize: 28, marginTop: 8 }}>Your timetable is already on paper. Let it become data.</h2>
            <p className="small muted mt-12" style={{ lineHeight: 1.7, maxWidth: 470 }}>
              Upload a photo of the faculty timetable. ClassTrack extracts each slot into an editable table,
              flags ambiguous rooms and asks you to confirm before anything is saved. You can also copy a
              ready-made prompt into ChatGPT or Claude and paste the JSON back.
            </p>
            <div className="stack gap-10 mt-20">
              {[
                'Editable extraction preview with row-level validation',
                'Weekly recurrence across the academic term',
                'Nothing is written until you confirm',
              ].map((item) => (
                <div key={item} className="row gap-8 small">
                  <span className="badge badge-primary" style={{ width: 20, height: 20, padding: 0, justifyContent: 'center' }}>
                    <Check size={11} />
                  </span>
                  {item}
                </div>
              ))}
            </div>
          </div>
          <div className="card card-pad-lg" style={{ background: 'linear-gradient(160deg, #fff, #f8faff)' }}>
            <div className="row gap-10">
              <span className="stat-icon"><Sparkles size={17} /></span>
              <div>
                <div className="small strong">Extraction preview</div>
                <div className="xs muted">4 sessions found · 1 warning</div>
              </div>
              <Badge tone="warning" className="ml-auto">Review</Badge>
            </div>
            <div className="stack gap-8 mt-16">
              {[
                ['Monday', '08:30', 'Développement Web', 'Labo 1', true],
                ['Tuesday', '13:30', 'Intelligence Artificielle', 'Amphi A', true],
                ['Wednesday', '08:30', 'Génie Logiciel', 'Salle B07', true],
                ['Thursday', '10:15', 'Réseaux & Sécurité', '', false],
              ].map(([day, time, module, room, ok]) => (
                <div key={`${day}-${module}`} className="row gap-10" style={{ padding: '8px 10px', border: '1px solid var(--line)', borderRadius: 9, background: ok ? '#fff' : '#fff8f8' }}>
                  <span className="xs muted" style={{ width: 34 }}>{day.slice(0, 3)}</span>
                  <span className="small tabular" style={{ width: 42 }}>{time}</span>
                  <span className="small strong truncate grow">{module}</span>
                  <span className="xs muted">{room || 'Room?'}</span>
                  {ok ? <CheckCircle2 size={13} color="#10b981" /> : <Clock size={13} color="#f59e0b" />}
                </div>
              ))}
            </div>
            <div className="row between mt-16">
              <span className="xs muted">Nothing saved yet</span>
              <span className="btn btn-primary btn-sm" aria-hidden="true">Confirm import</span>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section alt" id="roadmap">
        <div className="landing-section-head">
          <span className="eyebrow">The road ahead</span>
          <h2>Our vision for the future</h2>
          <p>
            ClassTrack today replaces the paper register. Tomorrow it should give every teacher and student a
            complete, trustworthy picture of the term — without adding a single extra task.
          </p>
        </div>

        <div className="roadmap-vision">
          <span className="rv-icon"><Sparkles size={19} /></span>
          <p>
            <strong>By 2030,</strong> every classroom in Morocco should have a digital attendance record that is
            as easy to trust as it is to take. No lost sheets, no end-of-term reconstruction, and no student
            slipping through the cracks unnoticed.
          </p>
        </div>

        <div className="roadmap-grid">
          {ROADMAP.map((item) => (
            <article key={item.title} className="roadmap-card">
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <span className="r-icon"><item.icon size={18} /></span>
                <Badge tone={item.tone}>{item.status}</Badge>
              </div>
              <h3>{item.title}</h3>
              <p>{item.body}</p>
            </article>
          ))}
        </div>

        <p className="roadmap-note">
          Priorities are shaped with teachers and administrators. Have a workflow we should support next?
          <a href="mailto:hello@classtrack.app"> Tell us</a>.
        </p>
      </section>

      <div className="landing-cta-band">
        <div>
          <h2>Ready for the next lecture?</h2>
          <p>Set up your first class in minutes. No credit card, no installation.</p>
        </div>
        <div className="row gap-10">
          <LinkButton to={auth.profile ? openTarget : '/sign-up'} variant="primary" size="lg" iconRight={ArrowRight}>
            {auth.profile ? 'Open workspace' : 'Create your workspace'}
          </LinkButton>
          <Link to="/check-in" className="btn btn-ghost btn-lg" style={{ color: '#e0e7ff', borderColor: 'rgba(255,255,255,.25)' }}>
            Student check-in
          </Link>
        </div>
      </div>

      <footer className="landing-footer">
        <div className="row gap-8">
          <span className="brand-mark" style={{ width: 26, height: 26, borderRadius: 7 }}>
            <GraduationCap size={14} />
          </span>
          <span>© {new Date().getFullYear()} ClassTrack. Built for higher education in Morocco.</span>
        </div>
        <div className="row gap-16">
          <span>Casablanca · Africa/Casablanca</span>
          <Link to="/sign-in">Sign in</Link>
          <Link to="/check-in">Check in</Link>
        </div>
      </footer>
    </div>
  )
}
