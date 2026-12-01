import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Building2, CheckCircle2, GraduationCap, ShieldCheck, Users } from 'lucide-react'
import { ROLE_HOME, useAuthContext } from '../../lib/auth'
import { AutofillButton, Badge, Button, Field, Input, Notice } from '../../components/ui'

const ROLES = [
  {
    value: 'teacher',
    icon: GraduationCap,
    title: 'Teacher',
    sub: 'Manage my classes, rosters, timetable and attendance.',
  },
  {
    value: 'admin',
    icon: ShieldCheck,
    title: 'Administrator',
    sub: 'Monitor the institution, teachers, classes and global reports.',
  },
  {
    value: 'student',
    icon: Users,
    title: 'Student',
    sub: 'View my personal attendance history and check in with a QR code.',
  },
]

export default function Onboarding() {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const isDemo = auth.mode === 'demo'
  // Administrators stay invitation-only; teachers and students can sign up directly.
  const roles = isDemo ? ROLES : ROLES.filter((item) => item.value !== 'admin')
  const [role, setRole] = useState('teacher')
  const [fullName, setFullName] = useState(auth.user.fullName ?? '')
  const [email, setEmail] = useState(auth.user.email ?? '')
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  const fillExample = () => {
    setFullName('Youssef El Amrani')
    if (!email.trim()) setEmail('y.elamrani@issa.ma')
    setError(null)
  }

  useEffect(() => {
    if (auth.profile) navigate(ROLE_HOME[auth.profile.role] ?? '/app', { replace: true })
  }, [auth.profile, navigate])

  const submit = async (event) => {
    event.preventDefault()
    if (!fullName.trim() || !email.trim()) {
      setError('Your name and email are required.')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await auth.completeOnboarding({ role, fullName: fullName.trim(), email: email.trim() })
    } catch (submitError) {
      setError(submitError.message)
      setSaving(false)
    }
  }

  return (
    <div className="checkin-shell" style={{ alignItems: 'flex-start', paddingTop: 48 }}>
      <div style={{ width: '100%', maxWidth: 620 }}>
        <div className="row between mb-20" style={{ flexWrap: 'wrap', gap: 12 }}>
          <div className="row gap-10">
            <span className="brand-mark"><GraduationCap size={19} /></span>
            <div>
              <div className="brand-name">ClassTrack</div>
              <div className="brand-sub">Workspace setup</div>
            </div>
          </div>
          <Badge tone="success" icon={CheckCircle2}>Identity verified by Clerk</Badge>
        </div>

        <div className="card card-pad-lg">
          <div className="eyebrow">One last step</div>
          <h1 style={{ marginTop: 6 }}>{isDemo ? 'How will you use ClassTrack?' : 'Complete your profile'}</h1>
          <p className="small muted mt-4" style={{ lineHeight: 1.6 }}>
            {isDemo
              ? 'This determines your navigation, permissions and the reports you can open. You can switch roles later by resetting the demo workspace.'
              : 'Choose the teacher workspace if you were invited to teach, or the student workspace if your institution already added you to a class roster. Administrator accounts are created by invitation only.'}
          </p>

          {auth.institution ? (
            <div className="panel-soft row gap-10 mt-16">
              <span className="stat-icon blue"><Building2 size={16} /></span>
              <div className="grow">
                <div className="small strong">{auth.institution.name}</div>
                <div className="xs muted">{auth.institution.city}, {auth.institution.country} · {auth.institution.academic_year}</div>
              </div>
              <Badge tone="outline">{auth.mode === 'demo' ? 'Demo' : 'Connected'}</Badge>
            </div>
          ) : null}

          <form onSubmit={submit} className="mt-20">
            <div className="role-picker" role="radiogroup" aria-label="Choose your role">
              {roles.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="radio"
                  aria-checked={role === item.value}
                  className={`role-option ${role === item.value ? 'selected' : ''}`}
                  onClick={() => setRole(item.value)}
                >
                  <span className="ro-icon"><item.icon size={18} /></span>
                  <span className="grow">
                    <span className="ro-title" style={{ display: 'block' }}>{item.title}</span>
                    <span className="ro-sub" style={{ display: 'block' }}>{item.sub}</span>
                  </span>
                  {role === item.value ? <CheckCircle2 size={18} className="ro-check" /> : null}
                </button>
              ))}
            </div>

            <div className="row between mt-20 mb-4">
              <span className="xs muted">Fill your details with a realistic example.</span>
              <AutofillButton onClick={fillExample} />
            </div>

            <div className="form-grid">
              <Field label="Full name" htmlFor="onboarding-name" required>
                <Input
                  id="onboarding-name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="e.g. Youssef El Amrani"
                  autoComplete="name"
                  required
                />
              </Field>
              <Field label="Email address" htmlFor="onboarding-email" required>
                <Input
                  id="onboarding-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@institution.ma"
                  autoComplete="email"
                  required
                />
              </Field>
            </div>

            {isDemo ? (
              <Notice tone="info" className="mt-16">
                <strong>Local demo.</strong> You can switch roles later by resetting the demo workspace in
                Settings. Data stays in this browser.
              </Notice>
            ) : (
              <Notice tone="info" className="mt-16">
                <strong>Invitation only.</strong> Teachers and administrators must be invited by the
                institution first. Use the exact name and email your administrator registered. Students
                must already exist in a class roster.
              </Notice>
            )}

            {error ? (
              <Notice tone="danger" className="mt-16">{error}</Notice>
            ) : null}

            <Button type="submit" variant="primary" size="lg" block className="mt-20" loading={saving}>
              Open my workspace
            </Button>
          </form>
        </div>

        <p className="xs muted-2 mt-16" style={{ textAlign: 'center' }}>
          Secured by Clerk · Data hosted on Supabase · Africa/Casablanca
        </p>
      </div>
    </div>
  )
}
