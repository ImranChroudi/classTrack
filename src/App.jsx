import { ClerkProvider } from '@clerk/react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import {
  AuthProvider,
  ClerkIdentityProvider,
  LocalIdentityProvider,
  ROLE_HOME,
  useAuthContext,
} from './lib/auth'
import { AppShell } from './components/layout/AppShell'
import { ErrorState, PageLoader } from './components/ui'

import Landing from './pages/public/Landing'
import { SignInPage, SignUpPage } from './pages/public/AuthPages'
import Onboarding from './pages/public/Onboarding'
import PublicCheckIn from './pages/public/PublicCheckIn'
import NotFound from './pages/public/NotFound'

import TeacherDashboard from './pages/teacher/Dashboard'
import Classes from './pages/teacher/Classes'
import ClassDetail from './pages/teacher/ClassDetail'
import TeacherStudents from './pages/teacher/Students'
import Timetable from './pages/teacher/Timetable'
import AttendanceList from './pages/teacher/Attendance'
import AttendanceSession from './pages/teacher/AttendanceSession'
import TeacherReports from './pages/teacher/Reports'
import TeacherNotifications from './pages/teacher/Notifications'
import TeacherSettings from './pages/teacher/Settings'

import AdminOverview from './pages/admin/Overview'
import AdminTeachers from './pages/admin/Teachers'
import AdminStudents from './pages/admin/Students'
import AdminClasses from './pages/admin/Classes'
import AdminAttendance from './pages/admin/Attendance'
import AdminReports from './pages/admin/Reports'
import AdminSettings from './pages/admin/Settings'

import StudentDashboard from './pages/student/Dashboard'
import StudentCheckIn from './pages/student/CheckIn'
import StudentSettings from './pages/student/Settings'

function FullScreenError({ error, onRetry }) {
  return (
    <div className="page-loader" style={{ padding: 24 }}>
      <div style={{ maxWidth: 460, width: '100%' }}>
        <ErrorState
          title="We could not load your workspace"
          message={error?.message ?? 'Unexpected error.'}
          onRetry={onRetry}
        />
      </div>
    </div>
  )
}

function AuthGate({ role }) {
  const auth = useAuthContext()
  const location = useLocation()

  if (!auth.ready) return <PageLoader />
  if (auth.error) return <FullScreenError error={auth.error} onRetry={auth.refresh} />
  if (!auth.profile) {
    if (auth.needsOnboarding) return <Navigate to="/onboarding" replace state={{ from: location.pathname }} />
    return <Navigate to="/sign-in" replace />
  }
  if (role && auth.profile.role !== role) {
    return <Navigate to={ROLE_HOME[auth.profile.role] ?? '/app'} replace />
  }
  return <AppShell />
}

function RoleRedirect() {
  const auth = useAuthContext()
  if (!auth.ready) return <PageLoader />
  if (!auth.profile) return <Navigate to={auth.needsOnboarding ? '/onboarding' : '/sign-in'} replace />
  return <Navigate to={ROLE_HOME[auth.profile.role] ?? '/app'} replace />
}

function OnboardingGate() {
  const auth = useAuthContext()
  if (!auth.ready) return <PageLoader />
  if (auth.profile) return <Navigate to={ROLE_HOME[auth.profile.role] ?? '/app'} replace />
  if (auth.error) return <FullScreenError error={auth.error} onRetry={auth.refresh} />
  return <Onboarding />
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route path="/sign-up/*" element={<SignUpPage />} />
      <Route path="/check-in" element={<PublicCheckIn />} />
      <Route path="/onboarding" element={<OnboardingGate />} />
      <Route path="/app" element={<RoleRedirect />} />

      <Route element={<AuthGate role="teacher" />}>
        <Route path="/teacher" element={<Navigate to="/teacher/dashboard" replace />} />
        <Route path="/teacher/dashboard" element={<TeacherDashboard />} />
        <Route path="/teacher/classes" element={<Classes />} />
        <Route path="/teacher/classes/:classId" element={<ClassDetail />} />
        <Route path="/teacher/students" element={<TeacherStudents />} />
        <Route path="/teacher/timetable" element={<Timetable />} />
        <Route path="/teacher/attendance" element={<AttendanceList />} />
        <Route path="/teacher/attendance/:sessionId" element={<AttendanceSession />} />
        <Route path="/teacher/reports" element={<TeacherReports />} />
        <Route path="/teacher/notifications" element={<TeacherNotifications />} />
        <Route path="/teacher/settings" element={<TeacherSettings />} />
      </Route>

      <Route element={<AuthGate role="admin" />}>
        <Route path="/admin" element={<Navigate to="/admin/overview" replace />} />
        <Route path="/admin/overview" element={<AdminOverview />} />
        <Route path="/admin/teachers" element={<AdminTeachers />} />
        <Route path="/admin/students" element={<AdminStudents />} />
        <Route path="/admin/classes" element={<AdminClasses />} />
        <Route path="/admin/classes/:classId" element={<ClassDetail />} />
        <Route path="/admin/attendance" element={<AdminAttendance />} />
        <Route path="/admin/reports" element={<AdminReports />} />
        <Route path="/admin/settings" element={<AdminSettings />} />
      </Route>

      <Route element={<AuthGate role="student" />}>
        <Route path="/student" element={<Navigate to="/student/dashboard" replace />} />
        <Route path="/student/dashboard" element={<StudentDashboard />} />
        <Route path="/student/check-in" element={<StudentCheckIn />} />
        <Route path="/student/settings" element={<StudentSettings />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

export default function App({ demoAuth, clerkKey }) {
  if (demoAuth) {
    return (
      <LocalIdentityProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </LocalIdentityProvider>
    )
  }

  return (
    <ClerkProvider
      publishableKey={clerkKey}
      afterSignOutUrl="/"
      signInFallbackRedirectUrl="/app"
      signUpFallbackRedirectUrl="/app"
    >
      <ClerkIdentityProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ClerkIdentityProvider>
    </ClerkProvider>
  )
}
