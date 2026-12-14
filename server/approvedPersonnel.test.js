import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequireApprovedPersonnel } from './approvedPersonnel.js'

const response = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code
    return this
  },
  json(body) {
    this.body = body
    return this
  },
})

const makeSupabase = (profile, authError = null) => ({
  auth: {
    getUser: async () => ({
      data: { user: authError ? null : { id: 'authorized-user' } },
      error: authError,
    }),
  },
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: profile, error: null }),
      }),
    }),
  }),
})

test('approved personnel middleware rejects missing and invalid sessions', async () => {
  const roles = new Set(['ANALYST'])
  const middleware = createRequireApprovedPersonnel(makeSupabase(null, new Error('expired')), roles)
  const missing = response()
  await middleware({ get: () => undefined }, missing, () => assert.fail('must reject missing token'))
  assert.equal(missing.statusCode, 401)

  const invalid = response()
  await middleware({ get: () => 'Bearer expired-token' }, invalid, () => assert.fail('must reject invalid token'))
  assert.equal(invalid.statusCode, 401)
})

test('approved personnel middleware rejects unapproved profiles and passes authorized users', async () => {
  const roles = new Set(['ANALYST'])
  const unapproved = response()
  await createRequireApprovedPersonnel(
    makeSupabase({ id: 'authorized-user', role: 'ANALYST', authorization_status: 'PENDING' }),
    roles,
  )({ get: () => 'Bearer valid-token' }, unapproved, () => assert.fail('must reject unapproved profile'))
  assert.equal(unapproved.statusCode, 403)

  const req = { get: () => 'Bearer valid-token' }
  const authorized = response()
  let calledNext = false
  await createRequireApprovedPersonnel(
    makeSupabase({ id: 'authorized-user', role: 'ANALYST', authorization_status: 'APPROVED' }),
    roles,
  )(req, authorized, () => { calledNext = true })
  assert.equal(calledNext, true)
  assert.deepEqual(req.authorizedUser, { id: 'authorized-user', role: 'ANALYST' })
})
