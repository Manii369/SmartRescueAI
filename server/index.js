import cors from 'cors'
import Database from 'better-sqlite3'
import express from 'express'
import multer from 'multer'
import { createClient } from '@supabase/supabase-js'
import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { getSupportedAudioType } from './audioValidation.js'
import { createRequireApprovedPersonnel } from './approvedPersonnel.js'
import { createIncidentEventHub } from './incidentEventStream.js'
import { createIncidentRouter } from './incidentRoutes.js'
import { createInboundCallRouter, createOpenAITranscriber } from './inboundCallPipeline.js'
import { runMigrations } from './migrate.js'
import { createSafeLocationRouter } from './safeLocationRoutes.js'
import {
  createRescueAssignmentEventHub,
  createRescueAssignmentRouter,
} from './rescueAssignmentRoutes.js'
import { createSimulationScenarios } from './simulationScenarios.js'
import { extractEmergencyDetails } from './transcriptAnalysis.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const dataDir = path.join(__dirname, 'data')
const dbPath = path.join(dataDir, 'smartrescue.db')

const envPath = path.resolve(__dirname, '../.env')
if (fs.existsSync(envPath)) process.loadEnvFile(envPath)

fs.mkdirSync(dataDir, { recursive: true })

const db = new Database(dbPath)
db.pragma('journal_mode = WAL')

const asJson = (value) => JSON.stringify(value ?? [])

const demoEmergencyReports = [
  {
    id: 'SR-1042',
    receivedTime: '08:15',
    source: 'Call',
    text: 'Flooding reported near the east river walk. Several homes are inaccessible and people are trapped.',
    transcript:
      'Caller states riverbank has overflowed by several feet near the east river walk. Power is out, and multiple residents are sheltering in their cars.',
    extractedInfo: ['Flooding', 'Stranded residents', 'Power outage'],
    location: 'Riverside District',
    affectedPeople: 24,
    severity: 'Critical',
    status: 'Escalated',
  },
  {
    id: 'SR-1048',
    receivedTime: '08:42',
    source: 'Text Message',
    text: 'Warehouse fire spreading quickly near industrial zone. Need assistance for smoke evacuation.',
    transcript:
      'Text message from local business owner indicates smoke billowing from warehouse. Fire service is on site and evacuation underway.',
    extractedInfo: ['Warehouse fire', 'Smoke exposure', 'Industrial area'],
    location: 'North Logistics Park',
    affectedPeople: 16,
    severity: 'High',
    status: 'Investigating',
  },
  {
    id: 'SR-1053',
    receivedTime: '09:03',
    source: 'Voice Recording',
    text: 'Collapsed roof in a residential block after heavy rain. Multiple families require rescue support.',
    transcript:
      'Voice clip says an older apartment block has partially collapsed after intense rainfall and residents are trapped on the upper floor.',
    extractedInfo: ['Structural damage', 'Upper-floor trapping', 'Heavy rain'],
    location: 'Harbor Heights',
    affectedPeople: 11,
    severity: 'Moderate',
    status: 'New',
  },
  {
    id: 'SR-1058',
    receivedTime: '09:48',
    source: 'Call',
    text: 'Roadside accident with injured passengers near the coastal highway. Ambulance requested.',
    transcript:
      'Driver reports a multi-vehicle crash adjacent to the coastal road. Several occupants are injured and traffic is blocked.',
    extractedInfo: ['Road accident', 'Traffic blockage', 'Injured passengers'],
    location: 'Coastal Highway',
    affectedPeople: 8,
    severity: 'High',
    status: 'Investigating',
  },
]

const demoIncidents = [
  {
    id: 'DIS-01',
    name: 'Riverside Flooding',
    type: 'Flood',
    severity: 'Critical',
    location: 'Riverside District',
    coordinates: { lat: 40.7128, lng: -74.006 },
    affectedPeople: 24,
    resources: ['Rescue boat', 'Medical team', 'Shelter support'],
    status: 'Active',
    assignedResources: ['Rescue Boat 2', 'Medical Unit 7'],
  },
  {
    id: 'DIS-02',
    name: 'Warehouse Fire',
    type: 'Fire',
    severity: 'High',
    location: 'North Logistics Park',
    coordinates: { lat: 40.726, lng: -73.9913 },
    affectedPeople: 16,
    resources: ['Fire team', 'Thermal drone', 'Ambulance'],
    status: 'Contained',
    assignedResources: ['Engine 4', 'Drone 1'],
  },
  {
    id: 'DIS-03',
    name: 'Harbor Collapse',
    type: 'Structural',
    severity: 'Moderate',
    location: 'Harbor Heights',
    coordinates: { lat: 40.7468, lng: -73.984 },
    affectedPeople: 11,
    resources: ['Search team', 'Stabilization crew'],
    status: 'Monitoring',
    assignedResources: ['Field Team 3'],
  },
  {
    id: 'DIS-04',
    name: 'Coastal Highway Crash',
    type: 'Accident',
    severity: 'High',
    location: 'Coastal Highway',
    coordinates: { lat: 40.7336, lng: -74.0147 },
    affectedPeople: 8,
    resources: ['Traffic response', 'Ambulance'],
    status: 'Active',
    assignedResources: ['Ambulance 7'],
  },
]

const demoVehicles = [
  {
    id: 'RV-101',
    type: 'Rescue Van',
    team: 'Alpha Response',
    status: 'Available',
    location: 'Central Depot',
    coordinates: { lat: 40.715, lng: -73.998 },
    assignedIncident: null,
    estimatedArrival: '4 min',
    routeStatus: 'Clear',
    destination: 'Central Depot',
    journeyStatus: 'Ready',
  },
  {
    id: 'RV-204',
    type: 'Heavy Rescue Unit',
    team: 'Harbor Safety',
    status: 'On Duty',
    location: 'Riverside District',
    coordinates: { lat: 40.7128, lng: -74.006 },
    assignedIncident: 'DIS-01',
    estimatedArrival: '6 min',
    routeStatus: 'Clear',
    destination: 'Riverside District',
    journeyStatus: 'In Transit',
  },
  {
    id: 'RV-315',
    type: 'Ambulance',
    team: 'Medical Support',
    status: 'In Use',
    location: 'North Logistics Park',
    coordinates: { lat: 40.726, lng: -73.9913 },
    assignedIncident: 'DIS-02',
    estimatedArrival: '8 min',
    routeStatus: 'Unknown',
    destination: 'North Logistics Park',
    journeyStatus: 'In Transit',
  },
  {
    id: 'RV-419',
    type: 'Utility Truck',
    team: 'Field Operations',
    status: 'Available',
    location: 'South Yard',
    coordinates: { lat: 40.705, lng: -74.022 },
    assignedIncident: null,
    estimatedArrival: '12 min',
    routeStatus: 'Clear',
    destination: 'South Yard',
    journeyStatus: 'Ready',
  },
]

const demoHospitals = [
  {
    id: 'H-01',
    name: 'Mercy General Hospital',
    city: 'North Harbor',
    location: 'North Harbor Avenue',
    coordinates: { lat: 40.739, lng: -74.004 },
    totalCapacity: 240,
    currentOccupancy: 138,
    availableCapacity: 102,
    injuredAllocated: 18,
    status: 'Ready',
  },
  {
    id: 'H-02',
    name: 'Summit Trauma Center',
    city: 'Downtown',
    location: 'Summit Boulevard',
    coordinates: { lat: 40.718, lng: -74.012 },
    totalCapacity: 180,
    currentOccupancy: 142,
    availableCapacity: 38,
    injuredAllocated: 29,
    status: 'Limited',
  },
  {
    id: 'H-03',
    name: 'Cedar Community Care',
    city: 'Old Town',
    location: 'Cedar Street',
    coordinates: { lat: 40.7054, lng: -73.987 },
    totalCapacity: 160,
    currentOccupancy: 104,
    availableCapacity: 56,
    injuredAllocated: 12,
    status: 'Ready',
  },
]

const createTables = () => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY,
      received_time TEXT NOT NULL,
      source TEXT NOT NULL,
      text TEXT NOT NULL,
      transcript TEXT NOT NULL,
      extracted_info TEXT NOT NULL,
      location TEXT NOT NULL,
      affected_people INTEGER NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transcripts (
      id TEXT PRIMARY KEY,
      transcript_text TEXT NOT NULL,
      source_type TEXT NOT NULL CHECK (source_type IN ('microphone', 'uploaded_audio', 'authorized_call_integration')),
      incident_timestamp TEXT NOT NULL,
      emergency_category TEXT NOT NULL,
      reported_location TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('Critical', 'High', 'Medium', 'Low')),
      processing_status TEXT NOT NULL,
      created_by TEXT NOT NULL,
      incident_reference TEXT REFERENCES incidents(id),
      extracted_details TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS transcript_audit (
      id TEXT PRIMARY KEY,
      transcript_id TEXT NOT NULL,
      edited_by TEXT NOT NULL,
      previous_text TEXT NOT NULL,
      corrected_text TEXT NOT NULL,
      edited_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS transcripts_created_at_idx ON transcripts(created_at);
    CREATE INDEX IF NOT EXISTS transcripts_severity_idx ON transcripts(severity);
    CREATE INDEX IF NOT EXISTS transcripts_category_idx ON transcripts(emergency_category);
    CREATE INDEX IF NOT EXISTS transcript_audit_transcript_id_idx ON transcript_audit(transcript_id);

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      severity TEXT NOT NULL,
      location TEXT NOT NULL,
      coordinates TEXT NOT NULL,
      affected_people INTEGER NOT NULL,
      resources TEXT NOT NULL,
      status TEXT NOT NULL,
      assigned_resources TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      team TEXT NOT NULL,
      status TEXT NOT NULL,
      location TEXT NOT NULL,
      coordinates TEXT NOT NULL,
      assigned_incident TEXT,
      estimated_arrival TEXT NOT NULL,
      route_status TEXT,
      destination TEXT,
      journey_status TEXT
    );

    CREATE TABLE IF NOT EXISTS hospitals (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      location TEXT NOT NULL,
      coordinates TEXT NOT NULL,
      total_capacity INTEGER NOT NULL,
      current_occupancy INTEGER NOT NULL,
      available_capacity INTEGER NOT NULL,
      injured_allocated INTEGER NOT NULL,
      status TEXT NOT NULL
    );
  `)
}

const seedData = () => {
  const reportCount = db.prepare('SELECT COUNT(*) as count FROM reports').get().count
  if (reportCount === 0) {
    const insertReport = db.prepare(`
      INSERT INTO reports (id, received_time, source, text, transcript, extracted_info, location, affected_people, severity, status)
      VALUES (@id, @receivedTime, @source, @text, @transcript, @extractedInfo, @location, @affectedPeople, @severity, @status)
    `)

    const insertIncident = db.prepare(`
      INSERT INTO incidents (id, name, type, severity, location, coordinates, affected_people, resources, status, assigned_resources)
      VALUES (@id, @name, @type, @severity, @location, @coordinates, @affectedPeople, @resources, @status, @assignedResources)
    `)

    const insertVehicle = db.prepare(`
      INSERT INTO vehicles (id, type, team, status, location, coordinates, assigned_incident, estimated_arrival, route_status, destination, journey_status)
      VALUES (@id, @type, @team, @status, @location, @coordinates, @assignedIncident, @estimatedArrival, @routeStatus, @destination, @journeyStatus)
    `)

    const insertHospital = db.prepare(`
      INSERT INTO hospitals (id, name, city, location, coordinates, total_capacity, current_occupancy, available_capacity, injured_allocated, status)
      VALUES (@id, @name, @city, @location, @coordinates, @totalCapacity, @currentOccupancy, @availableCapacity, @injuredAllocated, @status)
    `)

    const reportTransaction = db.transaction((items) => {
      for (const item of items) insertReport.run(item)
    })

    reportTransaction(demoEmergencyReports.map((item) => ({
      ...item,
      extractedInfo: asJson(item.extractedInfo),
    })))

    const incidentTransaction = db.transaction((items) => {
      for (const item of items) insertIncident.run({
        ...item,
        coordinates: JSON.stringify(item.coordinates),
        resources: JSON.stringify(item.resources),
        assignedResources: JSON.stringify(item.assignedResources),
      })
    })
    incidentTransaction(demoIncidents)

    const vehicleTransaction = db.transaction((items) => {
      for (const item of items) insertVehicle.run({
        ...item,
        coordinates: JSON.stringify(item.coordinates),
      })
    })
    vehicleTransaction(demoVehicles)

    const hospitalTransaction = db.transaction((items) => {
      for (const item of items) insertHospital.run({
        ...item,
        coordinates: JSON.stringify(item.coordinates),
      })
    })
    hospitalTransaction(demoHospitals)
  }
}

const normalizeReport = (item) => ({
  ...item,
  extractedInfo: JSON.parse(item.extracted_info || '[]'),
  affectedPeople: Number(item.affected_people),
  receivedTime: item.received_time,
})

const normalizeIncident = (item) => ({
  ...item,
  coordinates: JSON.parse(item.coordinates || '{}'),
  affectedPeople: Number(item.affected_people),
  resources: JSON.parse(item.resources || '[]'),
  assignedResources: JSON.parse(item.assigned_resources || '[]'),
})

const normalizeVehicle = (item) => ({
  ...item,
  coordinates: JSON.parse(item.coordinates || '{}'),
  assignedIncident: item.assigned_incident,
  estimatedArrival: item.estimated_arrival,
  routeStatus: item.route_status,
  journeyStatus: item.journey_status,
})

const normalizeHospital = (item) => ({
  ...item,
  coordinates: JSON.parse(item.coordinates || '{}'),
  totalCapacity: Number(item.total_capacity),
  currentOccupancy: Number(item.current_occupancy),
  availableCapacity: Number(item.available_capacity),
  injuredAllocated: Number(item.injured_allocated),
})

const app = express()
app.use(cors())
app.use(express.json({
  limit: '2mb',
  verify: (req, _res, buffer) => {
    if (req.originalUrl.split('?')[0] === '/api/inbound-calls/webhook') {
      req.rawBody = Buffer.from(buffer)
    }
  },
}))
const audioUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25_000_000, files: 1 },
})

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY
const supabaseAdmin = supabaseUrl && supabaseSecretKey
  ? createClient(supabaseUrl, supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    })
  : null

const validRoles = new Set([
  'SUPER_ADMIN',
  'DISASTER_AUTHORITY',
  'POLICE',
  'FIRE',
  'HOSPITAL',
  'RESCUE_OPERATOR',
  'GOVERNMENT_OFFICIAL',
  'ANALYST',
])
const incidentEventHub = createIncidentEventHub()
const rescueAssignmentEventHub = createRescueAssignmentEventHub()
const simulationEvents = createSimulationScenarios()

const authorizationRequestFields = [
  'fullName',
  'officialEmail',
  'phone',
  'organization',
  'department',
  'designation',
  'district',
  'state',
  'reason',
  'requestedRole',
]

const getInviteRedirectUrl = (req) => {
  const configuredAppUrl = process.env.APP_BASE_URL
  let appUrl

  if (process.env.NODE_ENV === 'production') {
    if (!configuredAppUrl) throw new Error('APP_BASE_URL must be configured in production.')
    appUrl = new URL(configuredAppUrl)
    if (appUrl.protocol !== 'https:') throw new Error('APP_BASE_URL must use HTTPS in production.')
  } else {
    const requestOrigin = req.get('origin')
    appUrl = new URL(requestOrigin || configuredAppUrl || '')
    if (
      appUrl.protocol !== 'http:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(appUrl.hostname)
    ) {
      throw new Error('The local invite origin must be a localhost URL.')
    }
  }

  if (!['http:', 'https:'].includes(appUrl.protocol)) {
    throw new Error('APP_BASE_URL must use HTTP or HTTPS.')
  }

  return `${appUrl.origin}/set-password`
}

const normalizeAuthorizationRequest = (request) => ({
  id: request.id,
  userId: request.user_id || '',
  requestedRole: request.requested_role,
  fullName: request.full_name,
  officialEmail: request.official_email,
  phone: request.phone || '',
  organization: request.organization,
  department: request.department,
  designation: request.designation,
  employeeId: request.employee_id || '',
  district: request.district,
  state: request.state,
  reason: request.reason,
  status: request.status,
  reviewedBy: request.reviewed_by || undefined,
  reviewedAt: request.reviewed_at || undefined,
  rejectionReason: request.rejection_reason || undefined,
  createdAt: request.created_at,
})

const requireSupabaseAdmin = (_req, res, next) => {
  if (!supabaseAdmin) {
    res.status(503).json({
      error: 'Authorization services are not configured on the server.',
    })
    return
  }
  next()
}

const requireApprovedSuperAdmin = async (req, res, next) => {
  const authorization = req.get('authorization') || ''
  const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' })
    return
  }

  const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token)
  if (authError || !user) {
    res.status(401).json({ error: 'Your session is invalid or expired.' })
    return
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role, authorization_status')
    .eq('id', user.id)
    .maybeSingle()

  if (profileError) {
    console.error('ADMIN PROFILE VERIFICATION ERROR:', profileError.message)
    res.status(500).json({ error: 'Unable to verify administrator authorization.' })
    return
  }

  if (profile?.role !== 'SUPER_ADMIN' || profile.authorization_status !== 'APPROVED') {
    res.status(403).json({ error: 'Approved SUPER_ADMIN access is required.' })
    return
  }

  req.authorizedAdmin = profile
  next()
}

const requireApprovedPersonnel = createRequireApprovedPersonnel(supabaseAdmin, validRoles)
const requireNonDriverDataAccess = (req, res, next) => {
  if (req.authorizedUser.role === 'RESCUE_OPERATOR') {
    res.status(403).json({ error: 'Use the assigned driver portal to view incident details.' })
    return
  }
  next()
}
app.use('/api/transcripts', requireApprovedPersonnel, requireNonDriverDataAccess)

const transcriptSeverityValues = new Set(['Critical', 'High', 'Medium', 'Low'])
const transcriptSourceValues = new Set(['microphone', 'uploaded_audio'])
const activeTranscriptionUsers = new Set()
const limitConcurrentTranscriptions = (req, res, next) => {
  const userId = req.authorizedUser.id
  if (activeTranscriptionUsers.has(userId)) {
    res.status(429).json({ error: 'You already have an audio transcription in progress. Wait for it to finish before submitting another file.' })
    return
  }

  activeTranscriptionUsers.add(userId)
  const releaseSlot = () => activeTranscriptionUsers.delete(userId)
  res.once('finish', releaseSlot)
  res.once('close', releaseSlot)
  next()
}

const normalizeTranscript = (row) => ({
  id: row.id,
  text: row.transcript_text,
  sourceType: row.source_type,
  incidentTimestamp: row.incident_timestamp,
  emergencyCategory: row.emergency_category,
  reportedLocation: row.reported_location,
  severity: row.severity,
  processingStatus: row.processing_status,
  createdBy: row.created_by,
  incidentReference: row.incident_reference,
  extractedDetails: JSON.parse(row.extracted_details),
  createdAt: row.created_at,
  updatedAt: row.updated_at,
})

const isExistingIncident = (incidentId) => {
  if (incidentId === null || incidentId === undefined || incidentId === '') return true
  if (typeof incidentId !== 'string') return false
  return Boolean(db.prepare('SELECT id FROM incidents WHERE id = ?').get(incidentId))
}

const storeTranscript = db.transaction((record) => {
  db.prepare(`
    INSERT INTO transcripts (
      id, transcript_text, source_type, incident_timestamp, emergency_category,
      reported_location, severity, processing_status, created_by, incident_reference,
      extracted_details, created_at, updated_at
    ) VALUES (
      @id, @text, @sourceType, @incidentTimestamp, @emergencyCategory,
      @reportedLocation, @severity, @processingStatus, @createdBy, @incidentReference,
      @extractedDetails, @createdAt, @updatedAt
    )
  `).run(record)
})

const findOrCreateOrganization = async (request) => {
  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('organizations')
    .select('id')
    .eq('name', request.organization)
    .eq('district', request.district)
    .eq('state', request.state)
    .limit(1)
    .maybeSingle()

  if (lookupError) throw lookupError
  if (existing) return existing.id

  const { data: created, error: createError } = await supabaseAdmin
    .from('organizations')
    .insert({
      name: request.organization,
      district: request.district,
      state: request.state,
      type: 'Emergency Operations',
    })
    .select('id')
    .single()

  if (createError) throw createError
  return created.id
}

const findOrCreateDepartment = async (request, organizationId) => {
  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('departments')
    .select('id')
    .eq('name', request.department)
    .eq('organization_id', organizationId)
    .limit(1)
    .maybeSingle()

  if (lookupError) throw lookupError
  if (existing) return existing.id

  const { data: created, error: createError } = await supabaseAdmin
    .from('departments')
    .insert({ name: request.department, organization_id: organizationId })
    .select('id')
    .single()

  if (createError) throw createError
  return created.id
}

app.post('/api/authorization-requests', requireSupabaseAdmin, async (req, res) => {
  const payload = req.body || {}
  const missingFields = authorizationRequestFields.filter(
    (field) => typeof payload[field] !== 'string' || !payload[field].trim(),
  )

  if (
    missingFields.length ||
    typeof payload.employeeId !== 'string' ||
    !validRoles.has(payload.requestedRole) ||
    payload.requestedRole === 'SUPER_ADMIN'
  ) {
    res.status(400).json({ error: 'Complete all required authorization request fields.' })
    return
  }

  const email = payload.officialEmail.trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid official email address.' })
    return
  }

  const { data: existing, error: lookupError } = await supabaseAdmin
    .from('authorization_requests')
    .select('id, status')
    .eq('official_email', email)
    .in('status', ['PENDING', 'APPROVED'])
    .limit(1)
    .maybeSingle()

  if (lookupError) {
    console.error('AUTHORIZATION REQUEST LOOKUP ERROR:', lookupError.message)
    res.status(500).json({ error: 'Unable to submit the authorization request.' })
    return
  }
  if (existing) {
    res.status(409).json({ error: 'An active authorization request already exists for this email.' })
    return
  }

  const { data, error } = await supabaseAdmin
    .from('authorization_requests')
    .insert({
      full_name: payload.fullName.trim(),
      official_email: email,
      phone: payload.phone.trim(),
      organization: payload.organization.trim(),
      department: payload.department.trim(),
      designation: payload.designation.trim(),
      employee_id: payload.employeeId.trim() || null,
      district: payload.district.trim(),
      state: payload.state.trim(),
      reason: payload.reason.trim(),
      requested_role: payload.requestedRole,
      status: 'PENDING',
    })
    .select('*')
    .single()

  if (error || !data) {
    console.error('AUTHORIZATION REQUEST INSERT ERROR:', error?.message)
    res.status(500).json({ error: 'Unable to submit the authorization request.' })
    return
  }

  res.status(201).json(normalizeAuthorizationRequest(data))
})

app.get('/api/admin/authorization-requests', requireSupabaseAdmin, requireApprovedSuperAdmin, async (_req, res) => {
  const { data, error } = await supabaseAdmin
    .from('authorization_requests')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    console.error('AUTHORIZATION REQUEST LIST ERROR:', error.message)
    res.status(500).json({ error: 'Unable to load authorization requests.' })
    return
  }

  res.json((data || []).map(normalizeAuthorizationRequest))
})

app.post('/api/admin/authorization/approve', requireSupabaseAdmin, requireApprovedSuperAdmin, async (req, res) => {
  const requestId = req.body?.authorizationRequestId
  if (typeof requestId !== 'string' || !requestId) {
    res.status(400).json({ error: 'An authorization request ID is required.' })
    return
  }

  const { data: request, error: requestError } = await supabaseAdmin
    .from('authorization_requests')
    .select('*')
    .eq('id', requestId)
    .maybeSingle()

  if (requestError) {
    console.error('AUTHORIZATION REQUEST READ ERROR:', requestError.message)
    res.status(500).json({ error: 'Unable to review this authorization request.' })
    return
  }
  if (!request) {
    res.status(404).json({ error: 'Authorization request not found.' })
    return
  }
  if (request.status !== 'PENDING') {
    res.status(409).json({ error: 'Only pending authorization requests can be approved.' })
    return
  }
  if (!validRoles.has(request.requested_role) || request.requested_role === 'SUPER_ADMIN') {
    res.status(400).json({ error: 'The requested role is invalid. Correct the request before approval.' })
    return
  }

  let invitedUserId
  let profileCreated = false

  try {
    const inviteRedirectUrl = getInviteRedirectUrl(req)
    const { data: invited, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      request.official_email,
      {
        data: {
          full_name: request.full_name,
          organization: request.organization,
          department: request.department,
          designation: request.designation,
          district: request.district,
          state: request.state,
          requested_role: request.requested_role,
        },
        redirectTo: inviteRedirectUrl,
      },
    )

    if (inviteError || !invited.user) {
      const alreadyRegistered = inviteError?.message?.toLowerCase().includes('already')
      res.status(409).json({
        error: alreadyRegistered
          ? 'An Auth account already exists for this email. Link it to an authorization request before approval.'
          : 'Unable to send the account setup invitation. Check Supabase email and redirect URL configuration.',
      })
      return
    }

    invitedUserId = invited.user.id
    const organizationId = await findOrCreateOrganization(request)
    const departmentId = await findOrCreateDepartment(request, organizationId)

    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: invitedUserId,
        full_name: request.full_name,
        email: request.official_email,
        phone: request.phone,
        organization_id: organizationId,
        department_id: departmentId,
        designation: request.designation,
        district: request.district,
        state: request.state,
        role: request.requested_role,
        authorization_status: 'APPROVED',
      })

    if (profileError) throw profileError
    profileCreated = true

    const { data: updatedRequest, error: updateError } = await supabaseAdmin
      .from('authorization_requests')
      .update({
        user_id: invitedUserId,
        status: 'APPROVED',
        reviewed_by: req.authorizedAdmin.id,
        reviewed_at: new Date().toISOString(),
        rejection_reason: null,
      })
      .eq('id', request.id)
      .eq('status', 'PENDING')
      .select('*')
      .maybeSingle()

    if (updateError) throw updateError
    if (!updatedRequest) throw new Error('The request was changed by another administrator.')

    res.json({
      success: true,
      request: normalizeAuthorizationRequest(updatedRequest),
      message: 'Invitation sent successfully. The applicant can now set their password.',
    })
  } catch (error) {
    console.error('AUTHORIZATION APPROVAL ERROR:', error?.message || error)
    if (profileCreated && invitedUserId) {
      await supabaseAdmin.from('profiles').delete().eq('id', invitedUserId)
    }
    if (invitedUserId) {
      await supabaseAdmin.auth.admin.deleteUser(invitedUserId)
    }
    res.status(500).json({ error: 'Approval could not be completed. The request remains pending.' })
  }
})


app.post('/api/admin/users', requireSupabaseAdmin, requireApprovedSuperAdmin, async (req, res) => {
  const fields = [
    'fullName', 'email', 'phone', 'organization',
    'department', 'designation', 'district', 'state',
  ]

  const values = {}
  for (const field of fields) {
    if (typeof req.body?.[field] !== 'string' || !req.body[field].trim()) {
      res.status(400).json({ error: `A valid ${field} is required.` })
      return
    }
    values[field] = req.body[field].trim()
  }

  const email = values.email.toLowerCase()
  const role = req.body?.role

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' })
    return
  }

  if (typeof role !== 'string' || !validRoles.has(role) || role === 'SUPER_ADMIN') {
    res.status(400).json({ error: 'Select a valid non-admin role.' })
    return
  }

  const { data: existingProfile, error: lookupError } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .ilike('email', email)
    .limit(1)
    .maybeSingle()

  if (lookupError) {
    console.error('CREATE USER DUPLICATE CHECK ERROR:', lookupError.message)
    res.status(500).json({ error: 'Unable to check whether this email is already registered.' })
    return
  }

  if (existingProfile) {
    res.status(409).json({ error: 'A profile already exists for this email address.' })
    return
  }

  let invitedUserId
  let profileCreated = false

  try {
    const redirectTo = getInviteRedirectUrl(req)
    const { data: invited, error: inviteError } =
      await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
        data: {
          full_name: values.fullName,
          organization: values.organization,
          department: values.department,
          designation: values.designation,
          district: values.district,
          state: values.state,
          requested_role: role,
        },
        redirectTo,
      })

    if (inviteError || !invited?.user) {
      const alreadyExists = inviteError?.message?.toLowerCase().includes('already')
      res.status(alreadyExists ? 409 : 400).json({
        error: alreadyExists
          ? 'An authentication account already exists for this email.'
          : 'Unable to send the invitation. Check your Supabase email and redirect URL settings.',
      })
      return
    }

    invitedUserId = invited.user.id

    const organizationRequest = {
      organization: values.organization,
      district: values.district,
      state: values.state,
    }

    const organizationId = await findOrCreateOrganization(organizationRequest)
    const departmentId = await findOrCreateDepartment(
      { department: values.department },
      organizationId,
    )

    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: invitedUserId,
        full_name: values.fullName,
        email,
        phone: values.phone,
        organization_id: organizationId,
        department_id: departmentId,
        designation: values.designation,
        district: values.district,
        state: values.state,
        role,
        authorization_status: 'APPROVED',
      })

    if (profileError) throw profileError
    profileCreated = true

    res.status(201).json({
      success: true,
      message: 'User created successfully. An invitation has been sent to their email.',
    })
  } catch (error) {
    console.error('CREATE USER ERROR:', error?.message || error)

    if (profileCreated && invitedUserId) {
      const { error: cleanupProfileError } = await supabaseAdmin
        .from('profiles')
        .delete()
        .eq('id', invitedUserId)

      if (cleanupProfileError) {
        console.error('CREATE USER PROFILE CLEANUP ERROR:', cleanupProfileError.message)
      }
    }

    if (invitedUserId) {
      const { error: cleanupAuthError } =
        await supabaseAdmin.auth.admin.deleteUser(invitedUserId)

      if (cleanupAuthError) {
        console.error('CREATE USER AUTH CLEANUP ERROR:', cleanupAuthError.message)
      }
    }

    res.status(500).json({
      error: 'User creation could not be completed. Check the server logs for details.',
    })
  }
})

app.post('/api/admin/authorization-requests/:id/reject', requireSupabaseAdmin, requireApprovedSuperAdmin, async (req, res) => {
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : ''
  if (!reason) {
    res.status(400).json({ error: 'A rejection reason is required.' })
    return
  }

  const { data: existingRequest, error: readError } = await supabaseAdmin
    .from('authorization_requests')
    .select('id, user_id')
    .eq('id', req.params.id)
    .eq('status', 'PENDING')
    .maybeSingle()

  if (readError) {
    console.error('AUTHORIZATION REJECTION READ ERROR:', readError.message)
    res.status(500).json({ error: 'Unable to reject this authorization request.' })
    return
  }
  if (!existingRequest) {
    res.status(404).json({ error: 'Pending authorization request not found.' })
    return
  }

  const { data: request, error } = await supabaseAdmin
    .from('authorization_requests')
    .update({
      status: 'REJECTED',
      reviewed_by: req.authorizedAdmin.id,
      reviewed_at: new Date().toISOString(),
      rejection_reason: reason,
    })
    .eq('id', req.params.id)
    .eq('status', 'PENDING')
    .select('*')
    .maybeSingle()

  if (error) {
    console.error('AUTHORIZATION REJECTION ERROR:', error.message)
    res.status(500).json({ error: 'Unable to reject this authorization request.' })
    return
  }
  if (!request) {
    res.status(404).json({ error: 'Pending authorization request not found.' })
    return
  }

  if (existingRequest.user_id) {
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .update({ authorization_status: 'REJECTED', updated_at: new Date().toISOString() })
      .eq('id', existingRequest.user_id)

    if (profileError) {
      console.error('REJECTED PROFILE UPDATE ERROR:', profileError.message)
      await supabaseAdmin
        .from('authorization_requests')
        .update({ status: 'PENDING', reviewed_by: null, reviewed_at: null, rejection_reason: null })
        .eq('id', request.id)
      res.status(500).json({ error: 'The request could not be fully rejected. Please retry.' })
      return
    }
  }

  res.json(normalizeAuthorizationRequest(request))
})

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', database: 'sqlite' })
})

app.use('/api', createIncidentRouter({
  db,
  requireApprovedPersonnel,
  eventHub: incidentEventHub,
  simulationEvents,
  isProduction: process.env.NODE_ENV === 'production',
}))

app.use('/api', createRescueAssignmentRouter({
  db,
  requireApprovedPersonnel,
  supabaseAdmin,
  eventHub: rescueAssignmentEventHub,
}))

app.use('/api', createSafeLocationRouter({
  db,
  requireApprovedPersonnel,
}))

app.use('/api', createInboundCallRouter({
  db,
  eventHub: incidentEventHub,
  requireApprovedPersonnel,
  webhookSecret: process.env.INBOUND_CALL_WEBHOOK_SECRET,
  providerName: process.env.INBOUND_CALL_PROVIDER || 'generic',
  transcribeAudio: createOpenAITranscriber(process.env.OPENAI_API_KEY),
  isProduction: process.env.NODE_ENV === 'production',
}))

app.get('/api/transcripts', requireApprovedPersonnel, (req, res) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 120) : ''
  const severity = typeof req.query.severity === 'string' ? req.query.severity : ''
  const category = typeof req.query.category === 'string' ? req.query.category : ''
  if (severity && severity !== 'All' && !transcriptSeverityValues.has(severity)) {
    res.status(400).json({ error: 'Unsupported severity filter.' })
    return
  }

  const conditions = []
  const values = []
  if (search) {
    conditions.push('(transcript_text LIKE ? OR reported_location LIKE ? OR emergency_category LIKE ?)')
    const term = `%${search}%`
    values.push(term, term, term)
  }
  if (severity && severity !== 'All') {
    conditions.push('severity = ?')
    values.push(severity)
  }
  if (category && category !== 'All') {
    conditions.push('emergency_category = ?')
    values.push(category)
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const rows = db.prepare(`
    SELECT * FROM transcripts ${where}
    ORDER BY created_at DESC
    LIMIT 100
  `).all(...values)

  res.json(rows.map(normalizeTranscript))
})

app.get('/api/transcripts/:id', requireApprovedPersonnel, (req, res) => {
  const row = db.prepare('SELECT * FROM transcripts WHERE id = ?').get(req.params.id)
  if (!row) {
    res.status(404).json({ error: 'Transcript not found.' })
    return
  }

  const audit = db.prepare(`
    SELECT id, edited_by AS editedBy, previous_text AS previousText,
      corrected_text AS correctedText, edited_at AS editedAt
    FROM transcript_audit
    WHERE transcript_id = ?
    ORDER BY edited_at DESC
  `).all(req.params.id)
  res.json({ ...normalizeTranscript(row), audit })
})

app.post('/api/transcripts/transcribe', requireApprovedPersonnel, limitConcurrentTranscriptions, audioUpload.single('audio'), async (req, res) => {
  if (!process.env.OPENAI_API_KEY) {
    res.status(503).json({ error: 'Audio transcription is not configured. Set OPENAI_API_KEY in the server environment.' })
    return
  }

  const file = req.file
  if (!file) {
    res.status(400).json({ error: 'Choose one supported audio file to transcribe.' })
    return
  }

  const audioType = getSupportedAudioType(file.originalname, file.buffer)
  if (!audioType) {
    res.status(415).json({ error: 'The file is not a supported or valid MP3, WAV, M4A, WebM, OGG, or FLAC audio file.' })
    return
  }

  try {
    const form = new FormData()
    form.append('file', new Blob([file.buffer], { type: audioType.mime }), path.basename(file.originalname))
    form.append('model', 'whisper-1')
    form.append('response_format', 'json')
    const providerResponse = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(120_000),
    })

    if (!providerResponse.ok) {
      console.error('AUDIO TRANSCRIPTION PROVIDER ERROR:', providerResponse.status)
      res.status(502).json({ error: 'The speech-to-text service could not transcribe this audio. Check the server logs and try again.' })
      return
    }

    const result = await providerResponse.json()
    if (typeof result.text !== 'string' || !result.text.trim()) {
      res.status(422).json({ error: 'No speech could be recognized in this audio recording.' })
      return
    }

    const text = result.text.trim()
    res.json({
      text,
      extractedDetails: extractEmergencyDetails(text),
      processingStatus: 'completed',
    })
  } catch (error) {
    console.error('AUDIO TRANSCRIPTION REQUEST ERROR:', error instanceof Error ? error.message : error)
    res.status(502).json({ error: 'Audio transcription failed. Check the audio file and server connection, then try again.' })
  }
})

app.post('/api/transcripts', requireApprovedPersonnel, (req, res) => {
  const payload = req.body || {}
  const text = typeof payload.text === 'string' ? payload.text.trim() : ''
  if (!text || text.length > 100_000) {
    res.status(400).json({ error: 'Transcript text is required and must be no longer than 100,000 characters.' })
    return
  }
  if (!transcriptSourceValues.has(payload.sourceType)) {
    res.status(400).json({ error: 'Unsupported transcript source.' })
    return
  }
  if (!isExistingIncident(payload.incidentReference)) {
    res.status(400).json({ error: 'The selected incident does not exist.' })
    return
  }

  const suppliedTimestamp = payload.incidentTimestamp
  const parsedTimestamp = typeof suppliedTimestamp === 'string' ? Date.parse(suppliedTimestamp) : Date.now()
  if (!Number.isFinite(parsedTimestamp)) {
    res.status(400).json({ error: 'Provide a valid recording or incident timestamp.' })
    return
  }
  const incidentTimestamp = new Date(parsedTimestamp).toISOString()
  const details = extractEmergencyDetails(text)
  const now = new Date().toISOString()
  const record = {
    id: randomUUID(),
    text,
    sourceType: payload.sourceType,
    incidentTimestamp,
    emergencyCategory: details.emergencyCategory,
    reportedLocation: details.reportedLocation,
    severity: details.severity,
    processingStatus: 'completed',
    createdBy: req.authorizedUser.id,
    incidentReference: payload.incidentReference || null,
    extractedDetails: JSON.stringify(details),
    createdAt: now,
    updatedAt: now,
  }

  try {
    storeTranscript(record)
    res.status(201).json(normalizeTranscript(db.prepare('SELECT * FROM transcripts WHERE id = ?').get(record.id)))
  } catch (error) {
    console.error('TRANSCRIPT SAVE ERROR:', error instanceof Error ? error.message : error)
    res.status(500).json({ error: 'The transcript could not be saved.' })
  }
})

app.patch('/api/transcripts/:id', requireApprovedPersonnel, (req, res) => {
  const existing = db.prepare('SELECT * FROM transcripts WHERE id = ?').get(req.params.id)
  if (!existing) {
    res.status(404).json({ error: 'Transcript not found.' })
    return
  }

  const payload = req.body || {}
  const text = payload.text === undefined
    ? existing.transcript_text
    : typeof payload.text === 'string' ? payload.text.trim() : ''
  const incidentReference = payload.incidentReference === undefined
    ? existing.incident_reference
    : payload.incidentReference || null
  if (!text || text.length > 100_000) {
    res.status(400).json({ error: 'Corrected transcript text is required and must be no longer than 100,000 characters.' })
    return
  }
  if (!isExistingIncident(incidentReference)) {
    res.status(400).json({ error: 'The selected incident does not exist.' })
    return
  }

  const details = extractEmergencyDetails(text)
  const now = new Date().toISOString()
  const update = db.transaction(() => {
    if (text !== existing.transcript_text) {
      db.prepare(`
        INSERT INTO transcript_audit (id, transcript_id, edited_by, previous_text, corrected_text, edited_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(randomUUID(), existing.id, req.authorizedUser.id, existing.transcript_text, text, now)
    }
    db.prepare(`
      UPDATE transcripts
      SET transcript_text = ?, incident_reference = ?, emergency_category = ?,
        reported_location = ?, severity = ?, processing_status = ?, extracted_details = ?, updated_at = ?
      WHERE id = ?
    `).run(
      text,
      incidentReference,
      details.emergencyCategory,
      details.reportedLocation,
      details.severity,
      text === existing.transcript_text ? existing.processing_status : 'corrected',
      JSON.stringify(details),
      now,
      existing.id,
    )
  })

  try {
    update()
    res.json(normalizeTranscript(db.prepare('SELECT * FROM transcripts WHERE id = ?').get(existing.id)))
  } catch (error) {
    console.error('TRANSCRIPT UPDATE ERROR:', error instanceof Error ? error.message : error)
    res.status(500).json({ error: 'The transcript correction could not be saved.' })
  }
})

app.delete('/api/transcripts/:id', requireApprovedPersonnel, (req, res) => {
  if (req.authorizedUser.role !== 'SUPER_ADMIN') {
    res.status(403).json({ error: 'Only an approved SUPER_ADMIN can delete transcript records.' })
    return
  }

  const retentionDays = Number(process.env.TRANSCRIPT_RETENTION_DAYS)
  if (!Number.isInteger(retentionDays) || retentionDays < 1) {
    res.status(403).json({ error: 'Transcript deletion is disabled until an approved TRANSCRIPT_RETENTION_DAYS policy is configured.' })
    return
  }

  const existing = db.prepare('SELECT id, created_at FROM transcripts WHERE id = ?').get(req.params.id)
  if (!existing) {
    res.status(404).json({ error: 'Transcript not found.' })
    return
  }
  const retentionExpiry = Date.now() - retentionDays * 24 * 60 * 60 * 1000
  if (Date.parse(existing.created_at) > retentionExpiry) {
    res.status(409).json({ error: `This transcript must be retained for ${retentionDays} days before deletion is permitted.` })
    return
  }

  const remove = db.transaction(() => {
    db.prepare('DELETE FROM transcript_audit WHERE transcript_id = ?').run(existing.id)
    db.prepare('DELETE FROM transcripts WHERE id = ?').run(existing.id)
  })
  remove()
  res.status(204).end()
})

app.post('/api/transcripts/telephony', requireApprovedPersonnel, (_req, res) => {
  res.status(501).json({
    error: 'No authorized telephony provider is configured. This system does not access phone calls, call logs, or emergency-service recordings.',
  })
})

app.get('/api/reports', requireApprovedPersonnel, requireNonDriverDataAccess, (_req, res) => {
  const rows = db.prepare('SELECT * FROM reports ORDER BY id DESC').all()
  res.json(rows.map(normalizeReport))
})

app.post('/api/reports', requireApprovedPersonnel, requireNonDriverDataAccess, (req, res) => {
  const payload = req.body
  const report = {
    id: payload.id || `SR-${Date.now()}`,
    receivedTime: payload.receivedTime || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    source: payload.source || 'Call',
    text: payload.text || '',
    transcript: payload.transcript || '',
    extractedInfo: payload.extractedInfo || [],
    location: payload.location || 'Unknown',
    affectedPeople: Number(payload.affectedPeople || 0),
    severity: payload.severity || 'Moderate',
    status: payload.status || 'New',
  }

  db.prepare(`
    INSERT INTO reports (id, received_time, source, text, transcript, extracted_info, location, affected_people, severity, status)
    VALUES (@id, @receivedTime, @source, @text, @transcript, @extractedInfo, @location, @affectedPeople, @severity, @status)
  `).run({
    ...report,
    extractedInfo: asJson(report.extractedInfo),
  })

  res.status(201).json(report)
})

app.get('/api/incidents', requireApprovedPersonnel, requireNonDriverDataAccess, (_req, res) => {
  const rows = db.prepare('SELECT * FROM incidents ORDER BY id DESC').all()
  res.json(rows.map(normalizeIncident))
})

app.post('/api/incidents', requireApprovedPersonnel, requireNonDriverDataAccess, (req, res) => {
  const payload = req.body
  const incident = {
    id: payload.id || `DIS-${Date.now()}`,
    name: payload.name || 'New incident',
    type: payload.type || 'Incident',
    severity: payload.severity || 'Moderate',
    location: payload.location || 'Unknown',
    coordinates: payload.coordinates || { lat: 0, lng: 0 },
    affectedPeople: Number(payload.affectedPeople || 0),
    resources: payload.resources || [],
    status: payload.status || 'Active',
    assignedResources: payload.assignedResources || [],
  }

  db.prepare(`
    INSERT INTO incidents (id, name, type, severity, location, coordinates, affected_people, resources, status, assigned_resources)
    VALUES (@id, @name, @type, @severity, @location, @coordinates, @affectedPeople, @resources, @status, @assignedResources)
  `).run({
    ...incident,
    coordinates: JSON.stringify(incident.coordinates),
    resources: JSON.stringify(incident.resources),
    assignedResources: JSON.stringify(incident.assignedResources),
  })

  res.status(201).json(incident)
})

app.get('/api/vehicles', requireApprovedPersonnel, requireNonDriverDataAccess, (_req, res) => {
  const rows = db.prepare('SELECT * FROM vehicles ORDER BY id ASC').all()
  res.json(rows.map(normalizeVehicle))
})

app.post('/api/vehicles', requireApprovedPersonnel, requireNonDriverDataAccess, (req, res) => {
  const payload = req.body
  const vehicle = {
    id: payload.id || `RV-${Date.now()}`,
    type: payload.type || 'Utility',
    team: payload.team || 'Field Ops',
    status: payload.status || 'Available',
    location: payload.location || 'Base',
    coordinates: payload.coordinates || { lat: 0, lng: 0 },
    assignedIncident: payload.assignedIncident || null,
    estimatedArrival: payload.estimatedArrival || '5 min',
    routeStatus: payload.routeStatus || 'Clear',
    destination: payload.destination || 'Base',
    journeyStatus: payload.journeyStatus || 'Ready',
  }

  db.prepare(`
    INSERT INTO vehicles (id, type, team, status, location, coordinates, assigned_incident, estimated_arrival, route_status, destination, journey_status)
    VALUES (@id, @type, @team, @status, @location, @coordinates, @assignedIncident, @estimatedArrival, @routeStatus, @destination, @journeyStatus)
  `).run({
    ...vehicle,
    coordinates: JSON.stringify(vehicle.coordinates),
  })

  res.status(201).json(vehicle)
})

app.get('/api/hospitals', requireApprovedPersonnel, requireNonDriverDataAccess, (_req, res) => {
  const rows = db.prepare('SELECT * FROM hospitals ORDER BY id ASC').all()
  res.json(rows.map(normalizeHospital))
})

app.post('/api/hospitals', requireApprovedPersonnel, requireNonDriverDataAccess, (req, res) => {
  const payload = req.body
  const hospital = {
    id: payload.id || `H-${Date.now()}`,
    name: payload.name || 'New hospital',
    city: payload.city || 'Regional',
    location: payload.location || 'Central',
    coordinates: payload.coordinates || { lat: 0, lng: 0 },
    totalCapacity: Number(payload.totalCapacity || 0),
    currentOccupancy: Number(payload.currentOccupancy || 0),
    availableCapacity: Number(payload.availableCapacity || 0),
    injuredAllocated: Number(payload.injuredAllocated || 0),
    status: payload.status || 'Ready',
  }

  db.prepare(`
    INSERT INTO hospitals (id, name, city, location, coordinates, total_capacity, current_occupancy, available_capacity, injured_allocated, status)
    VALUES (@id, @name, @city, @location, @coordinates, @totalCapacity, @currentOccupancy, @availableCapacity, @injuredAllocated, @status)
  `).run({
    ...hospital,
    coordinates: JSON.stringify(hospital.coordinates),
  })

  res.status(201).json(hospital)
})

app.use((error, _req, res, _next) => {
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    res.status(status).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'Audio files must be 25 MB or smaller.'
        : 'The upload must contain exactly one audio file.',
    })
    return
  }
  console.error('UNHANDLED API ERROR:', error instanceof Error ? error.message : error)
  res.status(500).json({ error: 'The request could not be completed.' })
})

createTables()
runMigrations(db)
seedData()

const PORT = Number(process.env.PORT || 4000)
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Smart Rescue AI API running on http://localhost:${PORT}`)
})
