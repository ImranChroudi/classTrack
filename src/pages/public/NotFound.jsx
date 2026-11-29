import { Link } from 'react-router-dom'
import { ArrowLeft, Compass, GraduationCap } from 'lucide-react'
import { useAuthContext, ROLE_HOME } from '../../lib/auth'

export default function NotFound() {
  const auth = useAuthContext()
  const home = auth.profile ? ROLE_HOME[auth.profile.role] ?? '/' : '/'

  return (
    <div className="checkin-shell">
      <div className="card card-pad-lg" style={{ maxWidth: 460, width: '100%', textAlign: 'center' }}>
        <span className="brand-mark" style={{ margin: '0 auto 16px' }}>
          <GraduationCap size={20} />
        </span>
        <div className="eyebrow">Error 404</div>
        <h1 style={{ marginTop: 6 }}>This page is not on the timetable</h1>
        <p className="small muted mt-8" style={{ lineHeight: 1.65 }}>
          The link may be out of date, or the page belongs to a different role. Head back to your
          workspace and try again.
        </p>
        <div className="row gap-8 mt-20" style={{ justifyContent: 'center' }}>
          <Link to={home} className="btn btn-primary">
            <ArrowLeft size={15} /> Back to workspace
          </Link>
          <Link to="/check-in" className="btn btn-secondary">
            <Compass size={15} /> Student check-in
          </Link>
        </div>
      </div>
    </div>
  )
}
