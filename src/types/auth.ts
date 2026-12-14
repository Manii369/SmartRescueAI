export type Role =
  | 'SUPER_ADMIN'
  | 'DISASTER_AUTHORITY'
  | 'POLICE'
  | 'FIRE'
  | 'HOSPITAL'
  | 'RESCUE_OPERATOR'
  | 'GOVERNMENT_OFFICIAL'
  | 'ANALYST'

export type RequestableRole = Exclude<Role, 'SUPER_ADMIN'>

export type AuthorizationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'

export type UserProfile = {
  id: string
  fullName: string
  email: string
  phone: string
  organization: string
  department: string
  designation: string
  district: string
  state: string
  role: Role
  authorizationStatus: AuthorizationStatus
  createdAt: string
}

export type AuthorizationRequest = {
  id: string
  userId: string
  fullName: string
  officialEmail: string
  phone: string
  organization: string
  department: string
  designation: string
  requestedRole: RequestableRole
  employeeId?: string
  district: string
  state: string
  reason: string
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  reviewedBy?: string
  reviewedAt?: string
  rejectionReason?: string
  createdAt: string
}
