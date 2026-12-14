export type Severity = 'Critical' | 'High' | 'Moderate' | 'Low'
export type ReportSource = 'Call' | 'Text Message' | 'Voice Recording'
export type ReportStatus = 'New' | 'Investigating' | 'Escalated' | 'Resolved'
export type VehicleStatus = 'Available' | 'On Duty' | 'In Use'
export type HospitalStatus = 'Ready' | 'Limited' | 'Full'
export type RouteStatus = 'Clear' | 'Blocked' | 'Unknown'

export type Coordinates = {
  lat: number
  lng: number
}

export type EmergencyReport = {
  id: string
  receivedTime: string
  source: ReportSource
  text: string
  transcript: string
  extractedInfo: string[]
  location: string
  affectedPeople: number
  severity: Severity
  status: ReportStatus
}

export type DisasterIncident = {
  id: string
  name: string
  type: string
  severity: Severity
  location: string
  coordinates: Coordinates
  affectedPeople: number
  resources: string[]
  status: string
  assignedResources: string[]
}

export type RescueVehicle = {
  id: string
  type: string
  team: string
  status: VehicleStatus
  location: string
  coordinates: Coordinates
  assignedIncident: string | null
  estimatedArrival: string
  routeStatus?: RouteStatus
  destination?: string
  journeyStatus?: 'Ready' | 'In Transit' | 'Complete'
}

export type Hospital = {
  id: string
  name: string
  city: string
  location: string
  coordinates: Coordinates
  totalCapacity: number
  currentOccupancy: number
  availableCapacity: number
  injuredAllocated: number
  status: HospitalStatus
}

export type SafeLocation = {
  id: string
  name: string
  type: 'SHELTER' | 'HOSPITAL' | 'ASSEMBLY_POINT'
  address: string
  description: string
  services: string[]
  capacity: number | null
  operationalStatus: 'OPEN' | 'LIMITED' | 'FULL' | 'CLOSED' | 'UNKNOWN'
  latitude: number
  longitude: number
  isActive: boolean
  verificationStatus: 'UNVERIFIED' | 'VERIFIED'
  verifiedAt: string | null
  lastUpdatedAt: string
  isStale: boolean
  confirmedSafeDestination: boolean
}

export type ResourceAssignment = {
  incidentId: string
  label: string
  type: string
  qty: number
  status: string
}

export type RescueAssignmentStatus =
  | 'RECOMMENDED'
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'EN_ROUTE'
  | 'ARRIVED'
  | 'COMPLETED'

export type RescueAssignment = {
  id: string
  incidentId: string
  vehicleId: string
  teamName: string
  driverUserId: string | null
  status: RescueAssignmentStatus
  rationale: string[]
  recommendedBy: string
  assignedBy: string | null
  createdAt: string
  updatedAt: string
}

export type RescueDriver = {
  id: string
  name: string
  district: string | null
}

export type RecentActivity = {
  id: string
  title: string
  time: string
  detail: string
}
