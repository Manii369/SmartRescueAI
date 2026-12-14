export type ClusterableIncident = {
  id: string
  latitude: number | null
  longitude: number | null
  receivedAt: string
  emergencyCategory: string | null
  severity: string | null
  peopleAffected: number | null
}

export type IncidentCluster = {
  id: string
  events: ClusterableIncident[]
  eventCount: number
  peopleAffected: number | null
  severity: string | null
  categoryCounts: Record<string, number>
  located: boolean
  center: { latitude: number; longitude: number } | null
  possibleDuplicateIds: string[]
}

export function clusterIncidents(
  events: ClusterableIncident[],
  options?: {
    radiusKm?: number
    windowMinutes?: number
    duplicateRadiusKm?: number
    duplicateWindowMinutes?: number
  },
): { clusters: IncidentCluster[]; possibleDuplicateIds: string[] }

export function upsertIncidentEvent<T extends { id: string }>(current: T[], incoming: T): T[]
