import { Router } from 'express'
import { attachIncidentEventStream } from './incidentEventStream.js'
import {
  autoVerifySimulatedEvents,
  ingestIncidentEvent,
  listIngestedEvents,
  setIncidentVerification,
} from './incidentIngestion.js'

export const createIncidentRouter = ({
  db,
  requireApprovedPersonnel,
  eventHub,
  simulationEvents,
  isProduction,
}) => {
  const router = Router()
  const requireIncidentDataAccess = (req, res, next) => {
    if (req.authorizedUser.role === 'RESCUE_OPERATOR') {
      res.status(403).json({ error: 'Use the assigned driver portal to view incident details.' })
      return
    }
    next()
  }

  router.get('/incident-events', requireApprovedPersonnel, requireIncidentDataAccess, (req, res) => {
    const parsedLimit = Number.parseInt(String(req.query.limit ?? '100'), 10)
    const limit = Number.isInteger(parsedLimit) ? Math.min(Math.max(parsedLimit, 1), 200) : 100
    res.json(listIngestedEvents(db, limit))
  })

  router.get('/incident-events/stream', requireApprovedPersonnel, requireIncidentDataAccess, (req, res) => {
    attachIncidentEventStream({
      response: res,
      hub: eventHub,
      loadSnapshot: () => listIngestedEvents(db, 200),
    })
  })

  router.post(
    '/development/simulation/event',
    (_req, res, next) => {
      if (isProduction) {
        res.status(404).json({ error: 'Not found.' })
        return
      }
      next()
    },
    requireApprovedPersonnel,
    (req, res) => {
      const { runId, eventIndex } = req.body || {}
      if (typeof runId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(runId)) {
        res.status(400).json({ error: 'A valid simulation run ID is required.' })
        return
      }
      if (!Number.isInteger(eventIndex) || eventIndex < 0 || eventIndex >= simulationEvents.length) {
        res.status(400).json({ error: `The simulation event index must be between 0 and ${simulationEvents.length - 1}.` })
        return
      }

      try {
        const result = ingestIncidentEvent(db, {
          ...simulationEvents[eventIndex],
          idempotencyKey: `development-simulation:${runId}:${eventIndex}`,
          receivedAt: new Date().toISOString(),
          simulated: true,
          createdBy: req.authorizedUser.id,
        })
        if (!result.duplicate) eventHub.publish(result.event)
        res.status(result.duplicate ? 200 : 201).json(result)
      } catch (error) {
        const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
        if (statusCode >= 500) {
          const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
            ? error.code
            : 'UNCLASSIFIED'
          console.error('DEVELOPMENT SIMULATION INGESTION ERROR:', code)
        }
        const diagnostic = !isProduction && statusCode >= 500
          ? typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
            ? `Server error (${error.code}); check the development server logs for details.`
            : 'Server error; check the development server logs for details.'
          : undefined
        res.status(statusCode).json({
          error: statusCode === 400 ? error.message : 'The simulated emergency event could not be processed.',
          ...(diagnostic ? { diagnostic } : {}),
        })
      }
    },
  )

  router.post(
    '/development/simulation/verify',
    (_req, res, next) => {
      if (isProduction) {
        res.status(404).json({ error: 'Not found.' })
        return
      }
      next()
    },
    requireApprovedPersonnel,
    (req, res) => {
      try {
        const events = autoVerifySimulatedEvents(db, req.authorizedUser.id)
        events.forEach((event) => eventHub.publish(event))
        res.json({ events })
      } catch (error) {
        const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
        if (statusCode >= 500) {
          const code = typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
            ? error.code
            : 'UNCLASSIFIED'
          console.error('DEVELOPMENT SIMULATION VERIFICATION ERROR:', code)
        }
        const diagnostic = !isProduction && statusCode >= 500
          ? typeof error?.code === 'string' && /^[A-Z0-9_]+$/.test(error.code)
            ? `Server error (${error.code}); check the development server logs for details.`
            : 'Server error; check the development server logs for details.'
          : undefined
        res.status(statusCode).json({
          error: statusCode === 400 ? error.message : 'Simulated events could not be automatically verified.',
          ...(diagnostic ? { diagnostic } : {}),
        })
      }
    },
  )

  router.patch('/incident-events/:id/verification', requireApprovedPersonnel, requireIncidentDataAccess, (req, res) => {
    try {
      const event = setIncidentVerification(
        db,
        req.params.id,
        req.body?.verificationStatus,
        req.authorizedUser.id,
      )
      if (!event) {
        res.status(404).json({ error: 'Incident event not found.' })
        return
      }
      eventHub.publish(event)
      res.json(event)
    } catch (error) {
      const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500
      if (statusCode >= 500) {
        console.error('INCIDENT VERIFICATION UPDATE ERROR:', error instanceof Error ? error.message : error)
      }
      res.status(statusCode).json({
        error: statusCode === 400 ? error.message : 'The incident verification status could not be updated.',
      })
    }
  })

  return router
}
