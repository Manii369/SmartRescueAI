import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { Layout } from './components/Layout'
import { DevelopmentSimulation } from './components/DevelopmentSimulation'
import { LiveIncidentDashboard } from './components/LiveIncidentDashboard'
import type { IncidentEvent } from './components/LiveIncidentDashboard'
import { LiveTranscription } from './components/LiveTranscription'
import {
  demoDisasters,
  demoEmergencyReports,
  demoHospitals,
  demoVehicles,
} from './data/sampleData'
import {
  setStoredProfile,
  roleRouteMap,
  canAccessSensitiveData,
} from './lib/auth'
import { supabase, supabaseConfigured } from './lib/supabase'
import { AccessDeniedPage } from './pages/AccessDeniedPage'
import { AdminAuthorizationPage } from './pages/AdminAuthorizationPage'
import { CreateUserPage } from './pages/CreateUserPage'
import { AuthorizationRequestPage } from './pages/AuthorizationRequestPage'
import { DisasterMapPage } from './pages/DisasterMapPage'
import { DroneAnalysisPage } from './pages/DroneAnalysisPage'
import { EmergencyDevicePage } from './pages/EmergencyDevicePage'
import { EmergencyReportsPage } from './pages/EmergencyReportsPage'
import { HospitalsPage } from './pages/HospitalsPage'
import { DriverPortalPage } from './pages/DriverPortalPage'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { OverviewPage } from './pages/OverviewPage'
import { SetPasswordPage } from './pages/SetPasswordPage.tsx'
import { PersonnelPage } from './pages/PersonnelPage'
import { RescueVehiclesPage } from './pages/RescueVehiclesPage'
import { ResourceAllocationPage } from './pages/ResourceAllocationPage'
import { SafeRoutePage } from './pages/SafeRoutePage'
import { PublicSafePlacesPage } from './pages/PublicSafePlacesPage'
import { SafeLocationManagementPage } from './pages/SafeLocationManagementPage'
import { SettingsPage } from './pages/SettingsPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import {
  addReport,
  assignAllocation,
  loadStoredState,
  persistState,
  updateVehicleJourney,
} from './services/appData'
import type {
  DisasterIncident,
  EmergencyReport,
  Hospital,
  RescueVehicle,
  RouteStatus,
} from './types'
import type {
  AuthorizationRequest,
  Role,
  UserProfile,
} from './types/auth'

const isRole = (value: unknown): value is Role =>
  typeof value === 'string' && [
    'SUPER_ADMIN',
    'DISASTER_AUTHORITY',
    'POLICE',
    'FIRE',
    'HOSPITAL',
    'RESCUE_OPERATOR',
    'GOVERNMENT_OFFICIAL',
    'ANALYST',
  ].includes(value)

const STORAGE_KEYS = {
  reports: 'smart-rescue-emergency-reports',
  incidents: 'smart-rescue-incidents',
  vehicles: 'smart-rescue-vehicles',
  hospitals: 'smart-rescue-hospitals',
}

const fetchJson = async <T,>(path: string): Promise<T | null> => {
  try {
    const headers = new Headers()
    if (supabase) {
      const { data } = await supabase.auth.getSession()
      if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`)
    }
    const response = await fetch(path, { headers })

    if (!response.ok) {
      return null
    }

    return (await response.json()) as T
  } catch {
    return null
  }
}

function ProtectedSensitiveRoute({
  profile,
  children,
  allowDriver = false,
}: {
  profile: UserProfile | null
  children: React.ReactNode
  allowDriver?: boolean
}) {
  if (!profile) {
    return <Navigate to="/login" replace />
  }

  if (profile.authorizationStatus !== 'APPROVED') {
    return (
      <AccessDeniedPage message="Your account is awaiting approval by an authorized administrator." />
    )
  }

  if (profile.role === 'RESCUE_OPERATOR' && !allowDriver) {
    return <AccessDeniedPage message="Rescue operators can access incident details only through their assigned driver portal." />
  }

  return (
    <Layout canManageSafePlaces={['SUPER_ADMIN', 'DISASTER_AUTHORITY'].includes(profile.role)}>
      {children}
    </Layout>
  )
}

function RoleProtectedRoute({
  profile,
  allowedRoles,
  children,
}: {
  profile: UserProfile | null
  allowedRoles: Role[]
  children: React.ReactNode
}) {
  if (!profile) {
    return <Navigate to="/login" replace />
  }

  if (profile.authorizationStatus !== 'APPROVED') {
    return (
      <AccessDeniedPage message="Your account is awaiting approval by an authorized administrator." />
    )
  }

  if (!allowedRoles.includes(profile.role)) {
    return (
      <AccessDeniedPage message="This account does not have permission to access the requested authority area." />
    )
  }

  return <>{children}</>
}

function App() {
  const navigate = useNavigate()
  const [profile, setProfile] = useState<UserProfile | null>(null)

  const [requests, setRequests] = useState<AuthorizationRequest[]>([])
  const [liveIncidentEvents, setLiveIncidentEvents] = useState<IncidentEvent[]>([])
  const [visibleIncidentEventIds, setVisibleIncidentEventIds] = useState<string[]>([])

  const [ready, setReady] = useState(false)
  const canDispatch = Boolean(profile && ['SUPER_ADMIN', 'DISASTER_AUTHORITY', 'POLICE', 'FIRE'].includes(profile.role))

  const [emergencyReports, setEmergencyReports] = useState<
    EmergencyReport[]
  >(() =>
    loadStoredState(
      STORAGE_KEYS.reports,
      demoEmergencyReports,
    ),
  )

  const [incidents, setIncidents] = useState<
    DisasterIncident[]
  >(() =>
    loadStoredState(
      STORAGE_KEYS.incidents,
      demoDisasters,
    ),
  )

  const [vehicles, setVehicles] = useState<RescueVehicle[]>(
    () =>
      loadStoredState(
        STORAGE_KEYS.vehicles,
        demoVehicles,
      ),
  )

  const [hospitals, setHospitals] = useState<Hospital[]>(
    () =>
      loadStoredState(
        STORAGE_KEYS.hospitals,
        demoHospitals,
      ),
  )

  /*
   * ============================================================
   * INITIAL APPLICATION LOAD
   * ============================================================
   */

  useEffect(() => {
    const restoreSupabaseProfile = async (sessionUser: { id: string; email?: string | null } | null) => {
      if (!supabaseConfigured || !supabase) {
        setStoredProfile(null)
        setProfile(null)
        return
      }

      if (!sessionUser) {
        setStoredProfile(null)
        setProfile(null)
        return
      }

      console.log(
        'RESTORING SUPABASE USER:',
        sessionUser.id,
        sessionUser.email,
      )

      const {
        data: dbProfile,
        error: profileError,
      } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', sessionUser.id)
        .maybeSingle()

      if (profileError) {
        console.error(
          'STARTUP PROFILE QUERY ERROR:',
          profileError,
        )

        console.error(
          'Authenticated user ID:',
          sessionUser.id,
        )

        console.error(
          'Authenticated user email:',
          sessionUser.email,
        )

        await supabase.auth.signOut()

        setStoredProfile(null)
        setProfile(null)
        return
      }

      if (!dbProfile) {
        console.error(
          'NO SMARTRESCUE PROFILE FOUND FOR AUTH USER:',
          sessionUser.id,
        )

        console.error(
          'Create public.profiles row with this exact ID:',
          sessionUser.id,
        )

        await supabase.auth.signOut()

        setStoredProfile(null)
        setProfile(null)
        return
      }

      if (!isRole(dbProfile.role)) {
        console.error('INVALID ROLE IN SMARTRESCUE PROFILE:', dbProfile.role)
        await supabase.auth.signOut()
        setStoredProfile(null)
        setProfile(null)
        return
      }

      console.log(
        'SMARTRESCUE PROFILE FOUND:',
        dbProfile,
      )

      const restoredProfile: UserProfile = {
        id: dbProfile.id,
        fullName: dbProfile.full_name,
        email: dbProfile.email,
        phone: dbProfile.phone || '',
        organization: dbProfile.organization_id || '',
        department: dbProfile.department_id || '',
        designation: dbProfile.designation || '',
        district: dbProfile.district || '',
        state: dbProfile.state || '',
        role: dbProfile.role,
        authorizationStatus: dbProfile.authorization_status,
        createdAt: dbProfile.created_at,
      }

      setStoredProfile(restoredProfile)
      setProfile(restoredProfile)
    }

    const loadFromApi = async () => {
      const [
        reports,
        incidentsFromApi,
        vehiclesFromApi,
        hospitalsFromApi,
      ] = await Promise.all([
        fetchJson<EmergencyReport[]>('/api/reports'),
        fetchJson<DisasterIncident[]>('/api/incidents'),
        fetchJson<RescueVehicle[]>('/api/vehicles'),
        fetchJson<Hospital[]>('/api/hospitals'),
      ])

      if (reports?.length) {
        setEmergencyReports(reports)
      }

      if (incidentsFromApi?.length) {
        setIncidents(incidentsFromApi)
      }

      if (vehiclesFromApi?.length) {
        setVehicles(vehiclesFromApi)
      }

      if (hospitalsFromApi?.length) {
        setHospitals(hospitalsFromApi)
      }

      if (supabaseConfigured && supabase) {
        const {
          data: sessionData,
          error: sessionError,
        } = await supabase.auth.getSession()

        if (sessionError) {
          console.error(
            'SUPABASE SESSION ERROR:',
            sessionError,
          )
          setStoredProfile(null)
          setProfile(null)
          setReady(true)
          return
        }

        await restoreSupabaseProfile(sessionData.session?.user ?? null)
      }

      setReady(true)
    }

    void loadFromApi()

    if (!supabaseConfigured || !supabase) {
      setReady(true)
      return
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!session?.user) {
        setStoredProfile(null)
        setProfile(null)
        return
      }

      await restoreSupabaseProfile(session.user)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  /*
   * ============================================================
   * LOCAL OPERATIONAL DATA
   * ============================================================
   */

  useEffect(() => {
    persistState(
      STORAGE_KEYS.reports,
      emergencyReports,
    )
  }, [emergencyReports])

  useEffect(() => {
    persistState(
      STORAGE_KEYS.incidents,
      incidents,
    )
  }, [incidents])

  useEffect(() => {
    persistState(
      STORAGE_KEYS.vehicles,
      vehicles,
    )
  }, [vehicles])

  useEffect(() => {
    persistState(
      STORAGE_KEYS.hospitals,
      hospitals,
    )
  }, [hospitals])

  /*
   * Keep current profile in local storage for UI restoration.
   *
   * IMPORTANT:
   * Supabase remains the real authentication source.
   */
  useEffect(() => {
    setStoredProfile(profile)
  }, [profile])

  /* Authorization request review is served by the authenticated Node API. */
  const getAccessToken = async () => {
    if (!supabase) return null
    const { data, error } = await supabase.auth.getSession()
    if (error) return null
    return data.session?.access_token ?? null
  }

  const loadAuthorizationRequests = async () => {
    if (!supabase || profile?.role !== 'SUPER_ADMIN' || profile.authorizationStatus !== 'APPROVED') {
      setRequests([])
      return
    }

    const accessToken = await getAccessToken()
    if (!accessToken) {
      setRequests([])
      return
    }

    try {
      const response = await fetch('/api/admin/authorization-requests', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Unable to load authorization requests.')
      setRequests(body as AuthorizationRequest[])
    } catch (error) {
      console.error('AUTHORIZATION REQUESTS QUERY ERROR:', error)
      setRequests([])
    }
  }

  useEffect(() => {
    void loadAuthorizationRequests()
  }, [profile])

  /*
   * ============================================================
   * API SYNC
   * ============================================================
   */

  const syncToApi = async (
    path: string,
    payload: object,
  ) => {
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' })
      if (supabase) {
        const { data } = await supabase.auth.getSession()
        if (data.session?.access_token) {
          headers.set('Authorization', `Bearer ${data.session.access_token}`)
        }
      }
      await fetch(`/api${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      })
    } catch {
      // Optional API synchronization.
    }
  }

  /*
   * ============================================================
   * REAL SUPABASE LOGIN
   * ============================================================
   */

  const handleLogin = async (
    email: string,
    password: string,
  ) => {
    if (!supabaseConfigured || !supabase) {
      return {
        ok: false,
        message:
          'Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your .env file.',
      }
    }

    const cleanEmail = email
      .trim()
      .toLowerCase()

    /*
     * STEP 1
     * Authenticate against Supabase Auth.
     */

    const {
      data: authData,
      error: authError,
    } =
      await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      })

    if (authError || !authData.user) {
      console.error(
        'SUPABASE AUTH ERROR:',
        authError,
      )

      return {
        ok: false,
        message: authError?.code === 'email_not_confirmed' || authError?.message.toLowerCase().includes('email not confirmed')
          ? 'Your account setup is incomplete. Open the invitation email and set your password before signing in.'
          : 'Invalid email or password.',
      }
    }

    const authUser = authData.user

    console.log(
      'SUPABASE AUTH SUCCESS',
    )

    console.log(
      'Auth user ID:',
      authUser.id,
    )

    console.log(
      'Auth email:',
      authUser.email,
    )

    /*
     * STEP 2
     * Find SmartRescue profile using the EXACT
     * Supabase Auth user ID.
     */

    const {
      data: dbProfile,
      error: profileError,
    } =
      await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle()

    /*
     * IMPORTANT:
     * Show the REAL database error.
     */

    if (profileError) {
      console.error(
        'SMARTRESCUE PROFILE QUERY ERROR:',
        profileError,
      )

      console.error(
        'Auth user ID:',
        authUser.id,
      )

      console.error(
        'Auth email:',
        authUser.email,
      )

      await supabase.auth.signOut()

      return {
        ok: false,
        message:
          `SmartRescue profile database error: ${profileError.message}`,
      }
    }

    /*
     * Auth user exists but there is no matching profile.
     */

    if (!dbProfile) {
      console.error(
        'NO SMARTRESCUE PROFILE FOUND FOR AUTH USER:',
        authUser.id,
      )

      console.error(
        'Create a public.profiles row with this exact ID:',
        authUser.id,
      )

      await supabase.auth.signOut()

      return {
        ok: false,
        message:
          'Your account setup is incomplete. Contact an authorized administrator for help.',
      }
    }

    if (!isRole(dbProfile.role)) {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: 'Your account has an invalid authorization role. Contact an administrator.',
      }
    }

    console.log(
      'SMARTRESCUE PROFILE FOUND:',
      dbProfile,
    )

    /*
     * STEP 3
     * Check authorization status.
     */

    if (dbProfile.authorization_status === 'PENDING') {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: 'Your authorization request is still pending.',
      }
    }

    if (dbProfile.authorization_status === 'REJECTED') {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: 'Your authorization request was rejected.',
      }
    }

    if (dbProfile.authorization_status !== 'APPROVED') {
      await supabase.auth.signOut()
      return {
        ok: false,
        message: 'Your account is currently suspended. Contact an administrator.',
      }
    }

    /*
     * STEP 4
     * Convert database profile into application profile.
     */

    const approvedProfile: UserProfile = {
      id: dbProfile.id,
      fullName: dbProfile.full_name,
      email: dbProfile.email,
      phone: dbProfile.phone || '',
      organization:
        dbProfile.organization_id || '',
      department:
        dbProfile.department_id || '',
      designation:
        dbProfile.designation || '',
      district: dbProfile.district || '',
      state: dbProfile.state || '',
      role: dbProfile.role,
      authorizationStatus:
        dbProfile.authorization_status,
      createdAt: dbProfile.created_at,
    }

    setStoredProfile(
      approvedProfile,
    )

    setProfile(
      approvedProfile,
    )

    return {
      ok: true,
      profile: approvedProfile,
    }
  }

  /* ============================================================
   * AUTHORIZATION REQUEST
   * ============================================================ */

  const handleRequestAuthorization = async (payload: {
    fullName: string
    officialEmail: string
    phone: string
    organization: string
    department: string
    designation: string
    requestedRole: Exclude<Role, 'SUPER_ADMIN'>
    employeeId: string
    district: string
    state: string
    reason: string
  }) => {
    try {
      const response = await fetch('/api/authorization-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const result = await response.json()
      if (!response.ok) return { ok: false, message: result.error || 'Unable to submit authorization request.' }

      return {
        ok: true,
        message: 'Your authorization request is pending review by an authorized administrator.',
      }
    } catch {
      return { ok: false, message: 'Authorization service is unavailable. Please try again later.' }
    }
  }

  /* ============================================================
   * ADMIN APPROVAL
   * ============================================================ */

  const handleApproval = async (requestId: string) => {
    const accessToken = await getAccessToken()
    if (!accessToken) return { ok: false, message: 'Your session has expired. Please sign in again.' }

    try {
      const response = await fetch('/api/admin/authorization/approve', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ authorizationRequestId: requestId }),
      })
      const result = await response.json()
      if (!response.ok) return { ok: false, message: result.error || 'Approval failed.' }
      await loadAuthorizationRequests()
      return { ok: true, message: result.message }
    } catch {
      return { ok: false, message: 'Authorization service is unavailable. Approval was not completed.' }
    }
  }

  const handleRejection = async (requestId: string, reason: string) => {
    const accessToken = await getAccessToken()
    if (!accessToken) return { ok: false, message: 'Your session has expired. Please sign in again.' }

    try {
      const response = await fetch(`/api/admin/authorization-requests/${encodeURIComponent(requestId)}/reject`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ reason }),
      })
      const result = await response.json()
      if (!response.ok) return { ok: false, message: result.error || 'Rejection failed.' }
      await loadAuthorizationRequests()
      return { ok: true, message: 'Authorization request rejected.' }
    } catch {
      return { ok: false, message: 'Authorization service is unavailable. Rejection was not completed.' }
    }
  }

  /*
   * ============================================================
   * OPERATIONAL DATA HANDLERS
   * ============================================================
   */

  const handleAddReport = async (
    report: EmergencyReport,
  ) => {
    setEmergencyReports(
      (current) =>
        addReport(
          current,
          report,
        ),
    )

    const incidentName =
      report.location ||
      'New incident'

    const nextIncident:
      DisasterIncident = {
      id: `DIS-${String(
        Math.floor(
          10 +
            Math.random() *
              90,
        ),
      )}`,
      name: incidentName,
      type:
        report.source ===
        'Call'
          ? 'Emergency'
          : 'Incident',
      severity:
        report.severity,
      location:
        report.location,

      /*
       * Existing demo coordinates.
       *
       * NOTE:
       * These are still demo operational data.
       * They are separate from authentication.
       *
       * We will replace these with real geocoded
       * coordinates in the map integration step.
       */

      coordinates: {
        lat:
          40.71 +
          Math.random() *
            0.06,
        lng:
          -40.02 +
          Math.random() *
            0.06,
      },

      affectedPeople:
        report.affectedPeople ||
        5,
      resources: [
        'Dispatch team',
      ],
      status: 'Active',
      assignedResources: [
        'Dispatch team',
      ],
    }

    setIncidents(
      (current) => [
        nextIncident,
        ...current,
      ],
    )

    await Promise.all([
      syncToApi(
        '/reports',
        report,
      ),
      syncToApi(
        '/incidents',
        nextIncident,
      ),
    ])
  }

  const handleAllocateToHospital = (
    hospitalId: string,
    count: number,
  ) => {
    setHospitals(
      (current) =>
        assignAllocation(
          current,
          hospitalId,
          count,
        ),
    )
  }

  const handleStartJourney = (
    vehicleId: string,
    destination: string,
    routeStatus: RouteStatus,
  ) => {
    setVehicles(
      (current) =>
        updateVehicleJourney(
          current,
          vehicleId,
          destination,
          routeStatus,
        ),
    )
  }

  /*
   * ============================================================
   * LOADING SCREEN
   * ============================================================
   */

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-100">
        <div className="text-center">
          <div className="text-xs uppercase tracking-[0.25em] text-cyan-200/80">
            SmartRescue AI
          </div>

          <div className="mt-4 text-xl font-semibold">
            Loading secure operations session...
          </div>
        </div>
      </div>
    )
  }

  /*
   * ============================================================
   * ROUTES
   * ============================================================
   */

  return (
    <Routes>
      <Route
        path="/"
        element={
          profile ? (
            <Navigate
              to={
                canAccessSensitiveData(
                  profile,
                )
                  ? roleRouteMap[
                      profile.role
                    ]
                  : '/access-denied'
              }
              replace
            />
          ) : (
            <LandingPage />
          )
        }
      />

      <Route
        path="/login"
        element={
          profile ? (
            <Navigate
              to={
                canAccessSensitiveData(
                  profile,
                )
                  ? roleRouteMap[
                      profile.role
                    ]
                  : '/access-denied'
              }
              replace
            />
          ) : (
            <LoginPage
              onLogin={handleLogin}
            />
          )
        }
      />

      <Route
        path="/request-authorization"
        element={
          <AuthorizationRequestPage
            onSubmit={
              handleRequestAuthorization
            }
          />
        }
      />

      <Route
        path="/set-password"
        element={<SetPasswordPage />}
      />

      <Route
        path="/safe-places"
        element={<PublicSafePlacesPage canManage={profile?.authorizationStatus === 'APPROVED' && ['SUPER_ADMIN', 'DISASTER_AUTHORITY'].includes(profile.role)} />}
      />

      <Route
        path="/admin/safe-locations"
        element={
          <RoleProtectedRoute
            profile={profile}
            allowedRoles={['SUPER_ADMIN', 'DISASTER_AUTHORITY']}
          >
            <Layout canManageSafePlaces>
              <SafeLocationManagementPage />
            </Layout>
          </RoleProtectedRoute>
        }
      />

      <Route
        path="/access-denied"
        element={
          <AccessDeniedPage />
        }
      />

      <Route
        path="/admin/authorization"
        element={
          <RoleProtectedRoute
            profile={profile}
            allowedRoles={[
              'SUPER_ADMIN',
            ]}
          >
            <AdminAuthorizationPage
              requests={requests}
              onApprove={
                handleApproval
              }
              onReject={
                handleRejection
              }
            />
          </RoleProtectedRoute>
        }
      />

      <Route
        path="/admin/create-user"
        element={
          <RoleProtectedRoute
            profile={profile}
            allowedRoles={['SUPER_ADMIN']}
          >
            <CreateUserPage />
          </RoleProtectedRoute>
        }
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <>
              <OverviewPage
                reports={
                  emergencyReports
                }
                incidents={incidents}
                incidentEvents={liveIncidentEvents}
                visibleIncidentEventIds={visibleIncidentEventIds}
                vehicles={vehicles}
                hospitals={hospitals}
                requests={requests}
                isSuperAdmin={profile?.role === 'SUPER_ADMIN'}
                onOpenAuthorizationReview={() => navigate('/admin/authorization')}
                onApprove={handleApproval}
                onReject={handleRejection}
              />
              <LiveIncidentDashboard
                events={liveIncidentEvents}
                setEvents={setLiveIncidentEvents}
                onVisibleEventIdsChange={setVisibleIncidentEventIds}
              />
              <ResourceAllocationPage
                incidents={incidents}
                vehicles={vehicles}
                canDispatch={canDispatch}
                onVehiclesChange={setVehicles}
              />
              <DevelopmentSimulation />
            </>
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/reports"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <EmergencyReportsPage
              reports={
                emergencyReports
              }
              onAddReport={
                handleAddReport
              }
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/incidents"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <EmergencyReportsPage
              reports={
                emergencyReports
              }
              onAddReport={
                handleAddReport
              }
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/transcriptions"
        element={
          <ProtectedSensitiveRoute profile={profile}>
            <LiveTranscription
              incidents={incidents}
              role={profile?.role ?? 'ANALYST'}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/disaster-monitoring"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <DisasterMapPage
              incidents={incidents}
              hospitals={hospitals}
              vehicles={vehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/map"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <DisasterMapPage
              incidents={incidents}
              hospitals={hospitals}
              vehicles={vehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/response"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <ResourceAllocationPage
              incidents={incidents}
              vehicles={vehicles}
              canDispatch={canDispatch}
              onVehiclesChange={setVehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/rescue-teams"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <ResourceAllocationPage
              incidents={incidents}
              vehicles={vehicles}
              canDispatch={canDispatch}
              onVehiclesChange={setVehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/hospitals"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <HospitalsPage
              hospitals={hospitals}
              incidents={incidents}
              vehicles={vehicles}
              onAllocate={
                handleAllocateToHospital
              }
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/alerts"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <EmergencyDevicePage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/relief"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <ResourceAllocationPage
              incidents={incidents}
              vehicles={vehicles}
              canDispatch={canDispatch}
              onVehiclesChange={setVehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/vehicles"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <RescueVehiclesPage
              vehicles={vehicles}
              onStartJourney={
                handleStartJourney
              }
            />

            <Route
              path="/driver"
              element={
                <ProtectedSensitiveRoute
                  profile={profile}
                  allowDriver
                >
                  <RoleProtectedRoute profile={profile} allowedRoles={['RESCUE_OPERATOR']}>
                    <DriverPortalPage />
                  </RoleProtectedRoute>
                </ProtectedSensitiveRoute>
              }
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/sensors"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <DroneAnalysisPage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/safe-routes"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <SafeRoutePage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/evacuation"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <SafeRoutePage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/personnel"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <PersonnelPage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/analytics"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <AnalyticsPage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/recovery"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <ResourceAllocationPage
              incidents={incidents}
              vehicles={vehicles}
              canDispatch={canDispatch}
              onVehiclesChange={setVehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/settings"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <SettingsPage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/resources"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <ResourceAllocationPage
              incidents={incidents}
              vehicles={vehicles}
              canDispatch={canDispatch}
              onVehiclesChange={setVehicles}
            />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/drones"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <DroneAnalysisPage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="/device"
        element={
          <ProtectedSensitiveRoute
            profile={profile}
          >
            <EmergencyDevicePage />
          </ProtectedSensitiveRoute>
        }
      />

      <Route
        path="*"
        element={
          <Navigate
            to={
              profile
                ? canAccessSensitiveData(
                    profile,
                  )
                  ? roleRouteMap[
                      profile.role
                    ]
                  : '/access-denied'
                : '/login'
            }
            replace
          />
        }
      />
    </Routes>
  )
}

export default App