import { Link, Navigate, useNavigate } from 'react-router-dom'
import { SignIn, SignUp } from '@clerk/react'
import {
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { ROLE_HOME, useAuthContext } from '../../lib/auth'

const clerkAppearance = {
  variables: {
    colorPrimary: '#3730A3',
    colorText: '#0f172a',
    colorTextSecondary: '#64748b',
    colorBackground: '#ffffff',
    colorInputBackground: '#ffffff',
    colorInputText: '#0f172a',
    borderRadius: '10px',
    fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
    fontSize: '13.5px',
  },
  elements: {
    rootBox: { width: '100%' },
    card: { boxShadow: 'none', border: 'none', background: 'transparent', padding: 0 },
    headerTitle: { display: 'none' },
    headerSubtitle: { display: 'none' },
    footer: { background: 'transparent', padding: 0 },
    formButtonPrimary: { fontSize: '13px', fontWeight: 600, height: '40px' },
    formFieldInput: { height: '40px' },
  },
}

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="auth-shell">
      <aside className="auth-aside">
        <Link to="/" className="row gap-10" style={{ color: '#fff', textDecoration: 'none' }}>
          <span className="brand-mark" style={{ background: 'rgba(255,255,255,.14)', boxShadow: 'none', border: '1px solid rgba(255,255,255,.2)' }}>
            <GraduationCap size={19} />
          </span>
          <span>
            <span style={{ display: 'block', fontSize: 16, fontWeight: 700, letterSpacing: '-0.03em' }}>ClassTrack</span>
            <span style={{ display: 'block', fontSize: 9.5, letterSpacing: '.12em', textTransform: 'uppercase', color: '#a5b4fc', fontWeight: 650 }}>Attendance intelligence</span>
          </span>
        </Link>

        <div className="auth-quote">
          <div className="badge" style={{ background: 'rgba(255,255,255,.1)', color: '#c7d2fe', border: '1px solid rgba(255,255,255,.14)', marginBottom: 18 }}>
            <Sparkles size={11} /> Designed for Moroccan campuses
          </div>
          <h2>Attendance, timetables and academic evidence in one calm place.</h2>
          <p>
            From the first register of the semester to the academic council report — ClassTrack keeps the
            record accurate without adding work to teaching.
          </p>
          <div className="auth-points">
            {[
              { icon: CheckCircle2, text: 'Live sessions derived from your timetable' },
              { icon: QrCode, text: 'QR check-in that works on any student phone' },
              { icon: ShieldCheck, text: 'Institution-wide reports with role-based access' },
            ].map((point) => (
              <div key={point.text} className="auth-point">
                <span className="ap-icon"><point.icon size={14} /></span>
                {point.text}
              </div>
            ))}
          </div>
        </div>

        <div className="small" style={{ color: '#818cf8', lineHeight: 1.6 }}>
          ISSA Casablanca · 2026–2027
          <br />
          <span style={{ color: '#6366f1' }}>A fictional institution used throughout the product.</span>
        </div>
      </aside>

      <main className="auth-main">
        <div className="auth-card">
          <div className="auth-brand mobile-only" style={{ marginBottom: 22 }}>
            <span className="brand-mark"><GraduationCap size={18} /></span>
            <span className="brand-name">ClassTrack</span>
          </div>
          <h1>{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          {children}
          <div className="auth-foot">
            {footer ?? 'Authentication is handled by Clerk. Your institution role is verified before any data is shown.'}
          </div>
        </div>
      </main>
    </div>
  )
}

function DemoAccess() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  return (
    <div>
      <div className="notice notice-info mb-16">
        <ShieldCheck size={16} />
        <div>
          <strong>Demo authentication is active.</strong> Clerk is bypassed in this local preview. Set
          <code style={{ fontSize: 11 }}> VITE_DEMO_AUTH=false </code> and a valid Clerk key to use real sign-in.
        </div>
      </div>
      <div className="role-picker mb-16">
        {[
          { icon: GraduationCap, title: 'Teacher workspace', sub: 'Youssef El Amrani · Génie Informatique' },
          { icon: ShieldCheck, title: 'Administrator', sub: 'Nadia El Fassi · Direction des études' },
          { icon: Users, title: 'Student', sub: 'Personal attendance history' },
        ].map((item) => (
          <div key={item.title} className="role-option" style={{ cursor: 'default' }}>
            <span className="ro-icon"><item.icon size={17} /></span>
            <span>
              <span className="ro-title" style={{ display: 'block' }}>{item.title}</span>
              <span className="ro-sub" style={{ display: 'block' }}>{item.sub}</span>
            </span>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-primary btn-lg btn-block"
        onClick={() => navigate(auth.profile ? ROLE_HOME[auth.profile.role] : '/app')}
      >
        Enter demo workspace <ArrowRight size={16} />
      </button>
      <p className="small muted mt-12" style={{ textAlign: 'center' }}>
        You will choose a role once, on the next screen.
      </p>
    </div>
  )
}

export function SignInPage() {
  const auth = useAuthContext()
  if (auth.profile) return <Navigate to={ROLE_HOME[auth.profile.role] ?? '/app'} replace />

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to open your classes, sessions and reports."
    >
      {auth.user.provider === 'local' ? (
        <DemoAccess />
      ) : (
        <>
          <SignIn routing="path" path="/sign-in" appearance={clerkAppearance} />
          <div className="auth-foot">
            New to ClassTrack? <Link to="/sign-up">Create an account</Link>
          </div>
        </>
      )}
    </AuthLayout>
  )
}

export function SignUpPage() {
  const auth = useAuthContext()
  if (auth.profile) return <Navigate to={ROLE_HOME[auth.profile.role] ?? '/app'} replace />

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Set up a teacher or student workspace in under a minute."
      footer="By continuing you agree to your institution's data policy. Teacher and student accounts are self-service; administrator roles are confirmed by your institution."
    >
      {auth.user.provider === 'local' ? (
        <DemoAccess />
      ) : (
        <>
          <SignUp routing="path" path="/sign-up" appearance={clerkAppearance} />
          <div className="auth-foot">
            Already have an account? <Link to="/sign-in">Sign in</Link>
          </div>
        </>
      )}
    </AuthLayout>
  )
}
