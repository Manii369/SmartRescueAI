const severityRank = { Critical: 4, High: 3, Medium: 2, Moderate: 2, Low: 1 }

const distanceKm = (left, right) => {
  const radians = (degrees) => (degrees * Math.PI) / 180
  const latitudeDelta = radians(right.latitude - left.latitude)
  const longitudeDelta = radians(right.longitude - left.longitude)
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(left.latitude))
    * Math.cos(radians(right.latitude))
    * Math.sin(longitudeDelta / 2) ** 2
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))
}

const hasCoordinates = (event) => Number.isFinite(event.latitude) && Number.isFinite(event.longitude)

const timestamp = (event) => Date.parse(event.receivedAt)

const union = (parent, left, right) => {
  const find = (index) => {
    while (parent[index] !== index) {
      parent[index] = parent[parent[index]]
      index = parent[index]
    }
    return index
  }
  const leftRoot = find(left)
  const rightRoot = find(right)
  if (leftRoot !== rightRoot) parent[rightRoot] = leftRoot
}

/**
 * Groups nearby located reports for situational awareness without merging their records.
 * @param {Array<{id:string, latitude:number|null, longitude:number|null, receivedAt:string, emergencyCategory:string|null, severity:string|null, peopleAffected:number|null}>} events
 * @param {{radiusKm?:number, windowMinutes?:number, duplicateRadiusKm?:number, duplicateWindowMinutes?:number}} options
 */
export const clusterIncidents = (events, options = {}) => {
  const radiusKm = Number.isFinite(options.radiusKm) ? Math.max(0, options.radiusKm) : 5
  const windowMinutes = Number.isFinite(options.windowMinutes) ? Math.max(0, options.windowMinutes) : 30
  const duplicateRadiusKm = Number.isFinite(options.duplicateRadiusKm)
    ? Math.max(0, options.duplicateRadiusKm)
    : Math.min(radiusKm, 1)
  const duplicateWindowMinutes = Number.isFinite(options.duplicateWindowMinutes)
    ? Math.max(0, options.duplicateWindowMinutes)
    : Math.min(windowMinutes, 10)
  const parent = events.map((_, index) => index)
  const possibleDuplicateIds = new Set()
  const located = events.map((event, index) => ({ event, index })).filter(({ event }) => hasCoordinates(event))

  for (let left = 0; left < located.length; left += 1) {
    for (let right = left + 1; right < located.length; right += 1) {
      const first = located[left].event
      const second = located[right].event
      const gapMinutes = Math.abs(timestamp(first) - timestamp(second)) / 60_000
      const distance = distanceKm(first, second)
      if (gapMinutes <= windowMinutes && distance <= radiusKm) {
        union(parent, located[left].index, located[right].index)
      }
      const sameCategory = (first.emergencyCategory || 'Unknown') === (second.emergencyCategory || 'Unknown')
      if (
        sameCategory
        && gapMinutes <= duplicateWindowMinutes
        && distance <= duplicateRadiusKm
        && first.id !== second.id
      ) {
        possibleDuplicateIds.add(first.id)
        possibleDuplicateIds.add(second.id)
      }
    }
  }

  const groups = new Map()
  events.forEach((event, index) => {
    const key = hasCoordinates(event) ? parent[index] : `unlocated-${index}`
    const group = groups.get(key) ?? []
    group.push(event)
    groups.set(key, group)
  })

  const clusters = [...groups.values()].map((group) => {
    const coordinates = group.filter(hasCoordinates)
    const categoryCounts = {}
    for (const event of group) {
      const category = event.emergencyCategory || 'Unknown'
      categoryCounts[category] = (categoryCounts[category] || 0) + 1
    }
    const highestSeverity = group.reduce((highest, event) => (
      (severityRank[event.severity] || 0) > (severityRank[highest] || 0) ? event.severity : highest
    ), null)
    const counts = group.map((event) => event.peopleAffected).filter(Number.isFinite)
    return {
      id: group.map((event) => event.id).sort().join(':'),
      events: group,
      eventCount: group.length,
      peopleAffected: counts.length ? counts.reduce((total, count) => total + count, 0) : null,
      severity: highestSeverity,
      categoryCounts,
      located: coordinates.length > 0,
      center: coordinates.length
        ? {
            latitude: coordinates.reduce((sum, event) => sum + event.latitude, 0) / coordinates.length,
            longitude: coordinates.reduce((sum, event) => sum + event.longitude, 0) / coordinates.length,
          }
        : null,
      possibleDuplicateIds: group
        .map((event) => event.id)
        .filter((id) => possibleDuplicateIds.has(id)),
    }
  })

  return { clusters, possibleDuplicateIds: [...possibleDuplicateIds] }
}

/**
 * Replaces an event by stable database id, so snapshot/reconnect deliveries do not duplicate incidents.
 * @param {Array<{id:string}>} current
 * @param {{id:string}} incoming
 */
export const upsertIncidentEvent = (current, incoming) => {
  const next = new Map(current.map((event) => [event.id, event]))
  next.set(incoming.id, { ...next.get(incoming.id), ...incoming })
  return [...next.values()].sort((left, right) => Date.parse(right.receivedAt) - Date.parse(left.receivedAt))
}
