import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  BellRing,
  Building2,
  CloudOff,
  Database,
  GraduationCap,
  KeyRound,
  LogOut,
  Mail,
  MapPin,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  UserRound,
  Users,
} from 'lucide-react'
import { useAuthContext } from '../lib/auth'
import { useAsync } from '../lib/hooks'
import { DEPARTMENTS } from '../lib/constants.js'
import { fmtDate } from '../lib/utils'
import {
  AutofillButton,
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardHead,
  ConfirmDialog,
  ErrorState,
  Field,
  Input,
  Notice,
  PageHeader,
  Select,
  Skeleton,
  Switch,
  useToast,
} from './ui'

const SECTIONS = [
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'institution', label: 'Institution', icon: Building2 },
  { key: 'preferences', label: 'Preferences', icon: BellRing },
  { key: 'attendance', label: 'Attendance rules', icon: SlidersHorizontal, adminOnly: true },
  { key: 'workspace', label: 'Workspace & data', icon: Database },
  { key: 'security', label: 'Security', icon: KeyRound },
]
export function SettingsWorkspace({ role = 'teacher' }) {
  const auth = useAuthContext()
  const navigate = useNavigate()
  const toast = useToast()
  const isAdmin = role === 'admin'
  const isStudent = role === 'student'
  const [section, setSection] = useState('profile')
  const [profileForm, setProfileForm] = useState({ full_name: '', email: '', phone: '', department: '', title: '' })
  const [preferences, setPreferences] = useState({ email_alerts: true, weekly_digest: true, schedule_changes: true, attendance_alerts: true, language: 'English' })
  const [institutionForm, setInstitutionForm] = useState({})
  const [rules, setRules] = useState({})
  const [saving, setSaving] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [resetting, setResetting] = useState(false)

  const settings = useAsync(
    () => auth.backend.getSettings(),
    [auth.backend, auth.profile?.id],
  )

  useEffect(() => {
    if (!settings.data) return
    const { profile, institution, settings: appSettings } = settings.data
    setProfileForm({
      full_name: profile?.full_name ?? '',
      email: profile?.email ?? '',
      phone: profile?.phone ?? '',
      department: profile?.department ?? '',
      title: profile?.title ?? '',
    })
    setPreferences({
      email_alerts: true,
      weekly_digest: true,
      schedule_changes: true,
      attendance_alerts: true,
      language: 'English',
      ...(profile?.preferences ?? {}),
    })
    setInstitutionForm({
      name: institution?.name ?? '',
      short_name: institution?.short_name ?? '',
      city: institution?.city ?? '',
      country: institution?.country ?? '',
      academic_year: institution?.academic_year ?? '',
      email: institution?.email ?? '',
      phone: institution?.phone ?? '',
      address: institution?.address ?? '',
    })
    setRules({
      attendance_threshold: appSettings?.attendance_threshold ?? 75,
      late_after_minutes: appSettings?.late_after_minutes ?? 10,
      qr_rotation_minutes: appSettings?.qr_rotation_minutes ?? 10,
      face_recognition_enabled: appSettings?.face_recognition_enabled ?? false,
      email_alerts: appSettings?.email_alerts ?? true,
      weekly_digest: appSettings?.weekly_digest ?? true,
    })
  }, [settings.data])

  const sections = useMemo(() => SECTIONS.filter((item) => !item.adminOnly || isAdmin), [isAdmin])
  const institution = settings.data?.institution

  const fillProfileExample = () => {
    setProfileForm({
      full_name: isStudent ? 'Aya El Idrissi' : 'Youssef El Amrani',
      email: isStudent ? 'aya.elidrissi@etu.issa.ma' : 'y.elamrani@issa.ma',
      phone: '+212 6 61 00 00 00',
      department: isStudent ? '' : 'Génie Informatique',
      title: isStudent ? '' : 'Enseignant',
    })
  }

  const fillInstitutionExample = () => {
    setInstitutionForm({
      name: 'Institut Supérieur des Sciences Appliquées',
      short_name: 'ISSA',
      city: 'Casablanca',
      country: 'Morocco',
      academic_year: '2026–2027',
      email: 'contact@issa.ma',
      phone: '+212 5 22 00 00 00',
      address: '12 Boulevard Mohammed V, Casablanca',
    })
  }

  const fillRulesExample = () => {
    setRules((prev) => ({
      ...prev,
      attendance_threshold: 75,
      late_after_minutes: 10,
      qr_rotation_minutes: 10,
      face_recognition_enabled: false,
      email_alerts: true,
      weekly_digest: true,
    }))
  }

  const saveProfile = async (event) => {
    event.preventDefault()
    if (!profileForm.full_name.trim() || !profileForm.email.trim()) {
      toast.error('Name and email are required')
      return
    }
    setSaving(true)
    try {
      await auth.backend.updateProfile({
        full_name: profileForm.full_name.trim(),
        email: profileForm.email.trim().toLowerCase(),
        phone: profileForm.phone.trim() || null,
        department: profileForm.department || null,
        title: profileForm.title.trim() || null,
      })
      await auth.refresh()
      toast.success('Profile updated')
      settings.reload()
    } catch (error) {
      toast.error('Could not update profile', error.message)
    } finally {
      setSaving(false)
    }
  }

  const savePreferences = async () => {
    setSaving(true)
    try {
      await auth.backend.updateProfile({ preferences })
      toast.success('Preferences saved')
      settings.reload()
    } catch (error) {
      toast.error('Could not save preferences', error.message)
    } finally {
      setSaving(false)
    }
  }

  const saveInstitution = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await auth.backend.updateInstitution(institutionForm)
      toast.success('Institution updated')
      await auth.refresh()
      settings.reload()
    } catch (error) {
      toast.error('Could not update institution', error.message)
    } finally {
      setSaving(false)
    }
  }

  const saveRules = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await auth.backend.updateSettings({
        attendance_threshold: Number(rules.attendance_threshold) || 75,
        late_after_minutes: Number(rules.late_after_minutes) || 10,
        qr_rotation_minutes: Number(rules.qr_rotation_minutes) || 10,
        face_recognition_enabled: Boolean(rules.face_recognition_enabled),
        email_alerts: Boolean(rules.email_alerts),
        weekly_digest: Boolean(rules.weekly_digest),
      })
      toast.success('Attendance rules saved')
      settings.reload()
    } catch (error) {
      toast.error('Could not save attendance rules', error.message)
    } finally {
      setSaving(false)
    }
  }

  const resetDemo = async () => {
    setResetting(true)
    try {
      await auth.backend.resetDemo?.()
      localStorage.removeItem('classtrack.demo.identity.v2')
      localStorage.removeItem('classtrack.auth.profile')
      window.location.href = '/'
    } catch (error) {
      toast.error('Could not reset the demo', error.message)
      setResetting(false)
    }
  }

  if (settings.loading && !settings.data) {
    return (
      <>
        <PageHeader eyebrow="Workspace" title="Settings" subtitle="Loading your preferences…" />
        <div className="settings-layout">
          <Skeleton style={{ height: 240, borderRadius: 12 }} />
          <Skeleton style={{ height: 380, borderRadius: 16 }} />
        </div>
      </>
    )
  }

  if (settings.error) {
    return (
      <>
        <PageHeader eyebrow="Workspace" title="Settings" />
        <ErrorState title="Could not load settings" message={settings.error.message} onRetry={settings.reload} />
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Your profile, institution and how ClassTrack behaves."
        actions={<Badge tone={auth.mode === 'demo' ? 'warning' : 'success'} dot>{auth.mode === 'demo' ? 'Local demo' : 'Cloud workspace'}</Badge>}
      />

      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Settings sections">
          {sections.map((item) => (
            <button key={item.key} type="button" className={section === item.key ? 'active' : ''} onClick={() => setSection(item.key)}>
              <item.icon size={15} /> {item.label}
            </button>
          ))}
        </nav>

        <div className="settings-section">
          {section === 'profile' ? (
            <Card>
              <CardHead title="Your profile" description="This is how you appear in registers, reports and notifications." />
              <CardBody>
                <div className="row gap-14 mb-20">
                  <Avatar name={profileForm.full_name || auth.profile?.full_name} size="xl" />
                  <div className="grow">
                    <div className="row gap-8" style={{ flexWrap: 'wrap' }}>
                      <h3 style={{ fontSize: 16 }}>{profileForm.full_name || 'Your name'}</h3>
                      <Badge tone="primary">{role === 'admin' ? 'Administrator' : role === 'student' ? 'Student' : 'Teacher'}</Badge>
                    </div>
                    <div className="small muted">{profileForm.email}</div>
                    <div className="xs muted-2 mt-4">
                      {isStudent ? 'Student account' : profileForm.title || 'Enseignant'} · Member since {fmtDate(auth.profile?.created_at, 'MMM yyyy')}
                    </div>
                  </div>
                </div>

                <form onSubmit={saveProfile}>
                  <div className="row between mb-12">
                    <span className="xs muted">Fill the form with a realistic example.</span>
                    <AutofillButton onClick={fillProfileExample} />
                  </div>
                  <div className="form-grid">
                    <Field label="Full name" htmlFor="settings-name" required className="span-2">
                      <Input id="settings-name" value={profileForm.full_name} onChange={(event) => setProfileForm((prev) => ({ ...prev, full_name: event.target.value }))} autoComplete="name" />
                    </Field>
                    <Field label="Email" htmlFor="settings-email" required>
                      <Input id="settings-email" type="email" value={profileForm.email} onChange={(event) => setProfileForm((prev) => ({ ...prev, email: event.target.value }))} autoComplete="email" />
                    </Field>
                    <Field label="Phone" htmlFor="settings-phone">
                      <Input id="settings-phone" value={profileForm.phone} onChange={(event) => setProfileForm((prev) => ({ ...prev, phone: event.target.value }))} placeholder="+212 6 61 00 00 00" autoComplete="tel" />
                    </Field>
                    {!isStudent ? (
                      <>
                        <Field label="Department" htmlFor="settings-department">
                          <Select id="settings-department" value={profileForm.department} onChange={(event) => setProfileForm((prev) => ({ ...prev, department: event.target.value }))}>
                            <option value="">Not set</option>
                            {DEPARTMENTS.map((department) => <option key={department} value={department}>{department}</option>)}
                          </Select>
                        </Field>
                        <Field label="Title" htmlFor="settings-title">
                          <Input id="settings-title" value={profileForm.title} onChange={(event) => setProfileForm((prev) => ({ ...prev, title: event.target.value }))} placeholder="Enseignant, Maître de conférences…" />
                        </Field>
                      </>
                    ) : null}
                  </div>
                  <div className="row between mt-16">
                    <span className="xs muted-2">Your role is managed by the institution.</span>
                    <Button type="submit" variant="primary" icon={Save} loading={saving}>Save profile</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : null}

          {section === 'institution' ? (
            <Card>
              <CardHead
                title="Institution"
                description={isAdmin ? 'Details shown on registers and exported reports.' : 'Your institution profile. Only administrators can edit it.'}
                actions={<Badge tone="outline">{institution?.short_name}</Badge>}
              />
              <CardBody>
                <div className="row gap-12 mb-20">
                  <span className="stat-icon" style={{ width: 46, height: 46, borderRadius: 13 }}><Building2 size={20} /></span>
                  <div>
                    <div className="strong">{institution?.name}</div>
                    <div className="small muted">{institution?.city}, {institution?.country} · {institution?.academic_year}</div>
                  </div>
                </div>

                <form onSubmit={saveInstitution}>
                  <fieldset disabled={!isAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
                    <div className="row between mb-12">
                      <span className="xs muted">Fill the form with a realistic example.</span>
                      <AutofillButton onClick={fillInstitutionExample} />
                    </div>
                    <div className="form-grid">
                      <Field label="Institution name" htmlFor="inst-name" className="span-2">
                        <Input id="inst-name" value={institutionForm.name ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, name: event.target.value }))} />
                      </Field>
                      <Field label="Short name" htmlFor="inst-short">
                        <Input id="inst-short" value={institutionForm.short_name ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, short_name: event.target.value }))} />
                      </Field>
                      <Field label="Academic year" htmlFor="inst-year">
                        <Input id="inst-year" value={institutionForm.academic_year ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, academic_year: event.target.value }))} placeholder="2026–2027" />
                      </Field>
                      <Field label="City" htmlFor="inst-city">
                        <Input id="inst-city" value={institutionForm.city ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, city: event.target.value }))} />
                      </Field>
                      <Field label="Country" htmlFor="inst-country">
                        <Input id="inst-country" value={institutionForm.country ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, country: event.target.value }))} />
                      </Field>
                      <Field label="Email" htmlFor="inst-email">
                        <Input id="inst-email" type="email" value={institutionForm.email ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, email: event.target.value }))} />
                      </Field>
                      <Field label="Phone" htmlFor="inst-phone">
                        <Input id="inst-phone" value={institutionForm.phone ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, phone: event.target.value }))} />
                      </Field>
                      <Field label="Address" htmlFor="inst-address" className="span-2">
                        <Input id="inst-address" value={institutionForm.address ?? ''} onChange={(event) => setInstitutionForm((prev) => ({ ...prev, address: event.target.value }))} />
                      </Field>
                    </div>
                  </fieldset>
                  {isAdmin ? (
                    <div className="row between mt-16">
                      <span className="xs muted-2">Appears on PDF and Excel exports.</span>
                      <Button type="submit" variant="primary" icon={Save} loading={saving}>Save institution</Button>
                    </div>
                  ) : (
                    <Notice tone="info" className="mt-16">Ask an administrator to update institution details.</Notice>
                  )}
                </form>
              </CardBody>
            </Card>
          ) : null}

          {section === 'preferences' ? (
            <Card>
              <CardHead title="Preferences" description="Control which updates reach you and how the workspace behaves." />
              <CardBody>
                <div className="settings-row">
                  <div className="grow">
                    <div className="sr-title">Attendance alerts</div>
                    <div className="sr-sub">Notify me when a student falls below the attendance threshold.</div>
                  </div>
                  <Switch label="" checked={preferences.attendance_alerts} onChange={(event) => setPreferences((prev) => ({ ...prev, attendance_alerts: event.target.checked }))} />
                </div>
                <div className="settings-row">
                  <div className="grow">
                    <div className="sr-title">Schedule changes</div>
                    <div className="sr-sub">Tell me when a session is cancelled, postponed or rescheduled.</div>
                  </div>
                  <Switch label="" checked={preferences.schedule_changes} onChange={(event) => setPreferences((prev) => ({ ...prev, schedule_changes: event.target.checked }))} />
                </div>
                <div className="settings-row">
                  <div className="grow">
                    <div className="sr-title">Weekly digest</div>
                    <div className="sr-sub">A Monday summary of attendance across my classes.</div>
                  </div>
                  <Switch label="" checked={preferences.weekly_digest} onChange={(event) => setPreferences((prev) => ({ ...prev, weekly_digest: event.target.checked }))} />
                </div>
                <div className="settings-row">
                  <div className="grow">
                    <div className="sr-title">Email notifications</div>
                    <div className="sr-sub">Send the alerts above to {profileForm.email || 'my email'}.</div>
                  </div>
                  <Switch label="" checked={preferences.email_alerts} onChange={(event) => setPreferences((prev) => ({ ...prev, email_alerts: event.target.checked }))} />
                </div>
                <div className="form-grid mt-16">
                  <Field label="Language" htmlFor="pref-language">
                    <Select id="pref-language" value={preferences.language} onChange={(event) => setPreferences((prev) => ({ ...prev, language: event.target.value }))}>
                      <option value="English">English</option>
                      <option value="Français">Français</option>
                      <option value="العربية">العربية</option>
                    </Select>
                  </Field>
                  <Field label="Time zone" htmlFor="pref-timezone">
                    <Input id="pref-timezone" value="Africa/Casablanca (GMT+1)" readOnly />
                  </Field>
                </div>
                <div className="row between mt-16">
                  <span className="xs muted-2">Interface language preference is saved to your profile.</span>
                  <Button variant="primary" icon={Save} onClick={savePreferences} loading={saving}>Save preferences</Button>
                </div>
              </CardBody>
            </Card>
          ) : null}

          {section === 'attendance' && isAdmin ? (
            <Card>
              <CardHead title="Attendance rules" description="Institution-wide thresholds applied to dashboards and reports." />
              <CardBody>
                <form onSubmit={saveRules}>
                  <div className="row between mb-12">
                    <span className="xs muted">Fill the form with realistic example rules.</span>
                    <AutofillButton onClick={fillRulesExample} />
                  </div>
                  <div className="form-grid">
                    <Field label="Attendance threshold (%)" htmlFor="rule-threshold" hint="Students below this rate are flagged at risk.">
                      <Input id="rule-threshold" type="number" min="0" max="100" value={rules.attendance_threshold ?? 75} onChange={(event) => setRules((prev) => ({ ...prev, attendance_threshold: event.target.value }))} />
                    </Field>
                    <Field label="Late after (minutes)" htmlFor="rule-late" hint="Check-ins after this window are marked late.">
                      <Input id="rule-late" type="number" min="0" max="60" value={rules.late_after_minutes ?? 10} onChange={(event) => setRules((prev) => ({ ...prev, late_after_minutes: event.target.value }))} />
                    </Field>
                    <Field label="QR code validity (minutes)" htmlFor="rule-qr">
                      <Input id="rule-qr" type="number" min="1" max="120" value={rules.qr_rotation_minutes ?? 10} onChange={(event) => setRules((prev) => ({ ...prev, qr_rotation_minutes: event.target.value }))} />
                    </Field>
                    <Field label="Institution alerts" htmlFor="rule-alerts">
                      <Select id="rule-alerts" value={rules.email_alerts ? 'yes' : 'no'} onChange={(event) => setRules((prev) => ({ ...prev, email_alerts: event.target.value === 'yes' }))}>
                        <option value="yes">Send attendance alerts</option>
                        <option value="no">Do not send alerts</option>
                      </Select>
                    </Field>
                  </div>

                  <div className="settings-row mt-16">
                    <div className="grow">
                      <div className="sr-title">Camera-assisted check-in</div>
                      <div className="sr-sub">Allow teachers to use the optional camera verification flow. No biometric templates are stored.</div>
                    </div>
                    <Switch label="" checked={Boolean(rules.face_recognition_enabled)} onChange={(event) => setRules((prev) => ({ ...prev, face_recognition_enabled: event.target.checked }))} />
                  </div>

                  <div className="settings-row">
                    <div className="grow">
                      <div className="sr-title">Weekly digest to administrators</div>
                      <div className="sr-sub">Send a Monday attendance summary to the direction des études.</div>
                    </div>
                    <Switch label="" checked={Boolean(rules.weekly_digest)} onChange={(event) => setRules((prev) => ({ ...prev, weekly_digest: event.target.checked }))} />
                  </div>

                  <Notice tone="info" className="mt-16">
                    Threshold changes apply immediately to dashboards. Historical reports are recalculated on open.
                  </Notice>

                  <div className="row between mt-16">
                    <span className="xs muted-2">Institution-wide · {institution?.short_name}</span>
                    <Button type="submit" variant="primary" icon={Save} loading={saving}>Save rules</Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          ) : null}

          {section === 'workspace' ? (
            <>
              <Card>
                <CardHead title="Workspace status" description="Where ClassTrack stores your data." />
                <CardBody>
                  <div className="settings-row">
                    <span className={`stat-icon ${auth.mode === 'demo' ? 'amber' : 'green'}`} style={{ width: 36, height: 36 }}>
                      {auth.mode === 'demo' ? <CloudOff size={17} /> : <Database size={17} />}
                    </span>
                    <div className="grow">
                      <div className="sr-title">{auth.mode === 'demo' ? 'Local demo workspace' : 'Supabase cloud workspace'}</div>
                      <div className="sr-sub">
                        {auth.mode === 'demo'
                          ? 'Data is stored in this browser only. Apply the Supabase schema and set your keys to enable multi-device persistence.'
                          : 'Data is persisted in Supabase and protected by row-level security linked to your Clerk identity.'}
                      </div>
                    </div>
                    <Badge tone={auth.mode === 'demo' ? 'warning' : 'success'}>{auth.mode === 'demo' ? 'Demo' : 'Cloud'}</Badge>
                  </div>
                  <div className="settings-row">
                    <span className="stat-icon blue" style={{ width: 36, height: 36 }}><ShieldCheck size={17} /></span>
                    <div className="grow">
                      <div className="sr-title">Authentication</div>
                      <div className="sr-sub">Signed in as {auth.profile?.email} · {auth.user.provider === 'clerk' ? 'Clerk' : 'Local demo identity'}.</div>
                    </div>
                    <Badge tone="outline">{auth.user.provider === 'clerk' ? 'Clerk' : 'Local'}</Badge>
                  </div>
                  <div className="settings-row">
                    <span className="stat-icon" style={{ width: 36, height: 36 }}><GraduationCap size={17} /></span>
                    <div className="grow">
                      <div className="sr-title">Academic year</div>
                      <div className="sr-sub">{institution?.academic_year} · {institution?.name}</div>
                    </div>
                  </div>
                </CardBody>
              </Card>

              <Card>
                <CardHead title="Demo data" description="Reset the sample institution, classes and attendance history." />
                <CardBody>
                  <Notice tone="warning">
                    Resetting replaces every class, student, session and attendance record in this browser with a fresh
                    demo dataset. This cannot be undone.
                  </Notice>
                  <div className="row between mt-16">
                    <span className="xs muted-2">Only available in local demo mode.</span>
                    <Button variant="danger-soft" icon={RotateCcw} onClick={() => setResetOpen(true)} disabled={auth.mode !== 'demo'}>
                      Reset demo workspace
                    </Button>
                  </div>
                </CardBody>
              </Card>
            </>
          ) : null}

          {section === 'security' ? (
            <Card>
              <CardHead title="Security" description="How your account and session are protected." />
              <CardBody>
                <div className="settings-row">
                  <span className="stat-icon green" style={{ width: 36, height: 36 }}><ShieldCheck size={17} /></span>
                  <div className="grow">
                    <div className="sr-title">Identity provider</div>
                    <div className="sr-sub">
                      {auth.user.provider === 'clerk'
                        ? 'Your sign-in is handled by Clerk. ClassTrack never sees your password.'
                        : 'Local demo authentication. No credentials are stored; this is for previewing the product only.'}
                    </div>
                  </div>
                  <Badge tone={auth.user.provider === 'clerk' ? 'success' : 'warning'}>{auth.user.provider === 'clerk' ? 'Clerk' : 'Demo'}</Badge>
                </div>
                <div className="settings-row">
                  <span className="stat-icon blue" style={{ width: 36, height: 36 }}><Users size={17} /></span>
                  <div className="grow">
                    <div className="sr-title">Role-based access</div>
                    <div className="sr-sub">You are signed in as {role === 'admin' ? 'an administrator' : role === 'student' ? 'a student' : 'a teacher'}. Database access is scoped to your role.</div>
                  </div>
                  <Badge tone="outline">{role}</Badge>
                </div>
                <div className="settings-row">
                  <span className="stat-icon amber" style={{ width: 36, height: 36 }}><Mail size={17} /></span>
                  <div className="grow">
                    <div className="sr-title">Account email</div>
                    <div className="sr-sub">{auth.profile?.email}</div>
                  </div>
                </div>
                <div className="row between mt-20">
                  <span className="xs muted-2">Sign out of this device.</span>
                  <Button
                    variant="secondary"
                    icon={LogOut}
                    onClick={async () => {
                      await auth.signOut()
                      navigate('/')
                    }}
                  >
                    Sign out
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : null}

          {section !== 'profile' && section !== 'institution' && section !== 'preferences' && section !== 'attendance' && section !== 'workspace' && section !== 'security' ? (
            <Card>
              <CardBody>
                <div className="row gap-8 small muted"><MapPin size={14} /> This section is not available.</div>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onConfirm={resetDemo}
        loading={resetting}
        title="Reset the demo workspace?"
        description="Every class, student, session and attendance record in this browser will be replaced with a fresh sample dataset. You will return to the landing page."
        confirmLabel="Reset everything"
        icon={RotateCcw}
      />
    </>
  )
}
