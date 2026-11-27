import { useState } from 'react'
import { LogoMark } from '../components/Icons'
import { Button, Field } from '../components/ui'
import { useAuth } from '../lib/auth'

export default function Register() {
  const { signUp, verifySignUpCode, profileError, profileSyncing } = useAuth()
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accountType, setAccountType] = useState('student')
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    setLoading(true)
    try {
      if (needsCode) {
        const { error: err } = await verifySignUpCode(code.trim())
        if (err) setError(err.message)
        else setMessage('Email verified. Redirecting to your workspace…')
        return
      }
      const { data, error: err } = await signUp(email, password, {
        first_name: firstName,
        last_name: lastName,
        role: accountType,
      })
      if (err) setError(err.message)
      else if (!data?.session) {
        setNeedsCode(true)
        setMessage('Account created. Enter the verification code sent by Clerk to your email.')
      } else setMessage('Account created. Redirecting to your workspace…')
    } catch (err) {
      setError(err.message || 'Unable to create your account.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth">
      <aside className="auth__aside">
        <div className="auth__brand">
          <LogoMark size={38} />
          <span>
            <span className="brand-name">Class<span>Track</span></span>
            <span className="auth__sub">Attendance platform</span>
          </span>
        </div>
        <div className="auth__content">
          <h1 className="auth__title">Create your account</h1>
          <p className="auth__text">Anyone can create a ClassTrack account. Teacher and administrator access is assigned by your institution after sign-up.</p>
        </div>
      </aside>
      <main className="auth__main">
        <div className="auth-form">
          <h2 className="auth-form__title">Create account</h2>
          <p className="auth-form__sub">Sign up with your institutional email. Your institution can grant teacher or administrator access.</p>
          <form onSubmit={handleSubmit}>
            <div className="stack--sm" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Field label="First name">
                <input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
              </Field>
              <Field label="Last name">
                <input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
              </Field>
              <Field label="Account type">
                <select className="input" value={accountType} onChange={(event) => setAccountType(event.target.value)}>
                  <option value="student">Student</option>
                  <option value="teacher">Teacher (requires institution approval)</option>
                </select>
              </Field>
              <Field label="Institutional email">
                <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </Field>
              <Field label="Password">
                <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} disabled={needsCode} />
              </Field>
              {needsCode && (
                <Field label="Verification code">
                  <input className="input" value={code} onChange={(e) => setCode(e.target.value)} required />
                </Field>
              )}
            </div>
            {error && <p style={{ color: '#DC2626', marginTop: 12 }}>{error}</p>}
            {message && <p style={{ color: '#059669', marginTop: 12 }}>{message}</p>}
            {profileSyncing && <p style={{ color: '#2563EB', marginTop: 12 }}>Syncing your profile with Supabase…</p>}
            {profileError && <p style={{ color: '#DC2626', marginTop: 12 }}>{profileError}</p>}
            <Button variant="primary" size="lg" className="btn--block" type="submit" disabled={loading} iconRight="arrowRight" style={{ marginTop: 16 }}>
              {loading ? (needsCode ? 'Verifying…' : 'Creating…') : (needsCode ? 'Verify email' : 'Create account')}
            </Button>
          </form>
          <div className="row" style={{ marginTop: 18, justifyContent: 'center', gap: 6 }}>
            <span className="tiny muted">Already have an account?</span>
            <a href="#/login" className="card-link" style={{ fontSize: 11.5 }}>Sign in</a>
          </div>
        </div>
      </main>
    </div>
  )
}
