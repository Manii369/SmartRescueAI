import type { AuthorizationRequest, Role, UserProfile } from '../types/auth'

const STORAGE_KEYS = {
  profile: 'smartrescue-profile',
  requests: 'smartrescue-authorization-requests',
}

export const DEMO_USERS: Record<string, UserProfile> = {
  'admin@smartrescue.ai': {
    id: 'demo-admin',
    fullName: 'Asha Reddy',
    email: 'admin@smartrescue.ai',
    phone: '+91 98765 43210',
    organization: 'State Emergency Operations Center',
    department: 'Emergency Operations',
    designation: 'System Administrator',
    district: 'Nellore',
    state: 'Andhra Pradesh',
    role: 'SUPER_ADMIN',
    authorizationStatus: 'APPROVED',
    createdAt: new Date().toISOString(),
  },
  'ops@smartrescue.ai': {
    id: 'demo-disaster-authority',
    fullName: 'Ravi Kumar',
    email: 'ops@smartrescue.ai',
    phone: '+91 99876 54321',
    organization: 'District Disaster Management Authority',
    department: 'Disaster Response',
    designation: 'Emergency Response Officer',
    district: 'Nellore',
    state: 'Andhra Pradesh',
    role: 'DISASTER_AUTHORITY',
    authorizationStatus: 'APPROVED',
    createdAt: new Date().toISOString(),
  },
  'hospital@smartrescue.ai': {
    id: 'demo-hospital',
    fullName: 'Dr. Meena Iyer',
    email: 'hospital@smartrescue.ai',
    phone: '+91 99900 12345',
    organization: 'District Medical Coordination Cell',
    department: 'Hospital Coordination',
    designation: 'Medical Operations Lead',
    district: 'Nellore',
    state: 'Andhra Pradesh',
    role: 'HOSPITAL',
    authorizationStatus: 'APPROVED',
    createdAt: new Date().toISOString(),
  },
}

export const DEMO_PASSWORDS: Record<string, string> = {
  'admin@smartrescue.ai': 'admin123',
  'ops@smartrescue.ai': 'ops123',
  'hospital@smartrescue.ai': 'hospital123',
}

export const getStoredProfile = (): UserProfile | null => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.profile)
    return raw ? (JSON.parse(raw) as UserProfile) : null
  } catch {
    return null
  }
}

export const setStoredProfile = (profile: UserProfile | null) => {
  try {
    if (!profile) {
      localStorage.removeItem(STORAGE_KEYS.profile)
      return
    }
    localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile))
  } catch {
    // Ignore browser storage failure.
  }
}

export const signInDemo = (email: string, password: string): UserProfile | null => {
  const profile = DEMO_USERS[email.trim().toLowerCase()]
  if (!profile) return null
  if (DEMO_PASSWORDS[email.trim().toLowerCase()] !== password) return null

  setStoredProfile(profile)
  return profile
}

export const signOutDemo = () => {
  setStoredProfile(null)
}

export const getStoredRequests = (): AuthorizationRequest[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.requests)
    return raw ? (JSON.parse(raw) as AuthorizationRequest[]) : []
  } catch {
    return []
  }
}

export const setStoredRequests = (requests: AuthorizationRequest[]) => {
  try {
    localStorage.setItem(STORAGE_KEYS.requests, JSON.stringify(requests))
  } catch {
    // Ignore browser storage failure.
  }
}

export const requestAuthorizationDemo = (payload: Omit<AuthorizationRequest, 'id' | 'status' | 'createdAt'>) => {
  const request: AuthorizationRequest = {
    id: `REQ-${Date.now()}`,
    ...payload,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  }

  const current = getStoredRequests()
  setStoredRequests([request, ...current])
  return request
}

export const updateAuthorizationRequest = (
  requestId: string,
  status: 'APPROVED' | 'REJECTED',
  role: Role,
  reviewedBy: string,
  rejectionReason?: string,
) => {
  const current = getStoredRequests()
  const next = current.map((request) => {
    if (request.id !== requestId) return request

    return {
      ...request,
      status,
      reviewedBy,
      reviewedAt: new Date().toISOString(),
      rejectionReason,
    }
  })

  setStoredRequests(next)

  if (status === 'APPROVED') {
    const matching = next.find((item) => item.id === requestId)
    if (!matching) return

    const profile: UserProfile = {
      id: `profile-${matching.userId}`,
      fullName: matching.fullName,
      email: matching.officialEmail,
      phone: matching.phone,
      organization: matching.organization,
      department: matching.department,
      designation: matching.designation,
      district: matching.district,
      state: matching.state,
      role,
      authorizationStatus: 'APPROVED',
      createdAt: matching.createdAt,
    }

    setStoredProfile(profile)
  }
}

export const roleRouteMap: Record<Role, string> = {
  SUPER_ADMIN: '/dashboard',
  DISASTER_AUTHORITY: '/dashboard',
  POLICE: '/response',
  FIRE: '/response',
  HOSPITAL: '/hospitals',
  RESCUE_OPERATOR: '/driver',
  GOVERNMENT_OFFICIAL: '/analytics',
  ANALYST: '/analytics',
}

export const canAccessSensitiveData = (profile: UserProfile | null) => {
  return Boolean(profile && profile.authorizationStatus === 'APPROVED' && profile.role)
}
