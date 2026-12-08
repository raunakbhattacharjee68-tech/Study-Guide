import express from 'express'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
}))

vi.mock('google-auth-library', () => ({
  OAuth2Client: class {
    verifyIdToken(...args) {
      return mocks.verifyIdToken(...args)
    }
  },
}))

vi.mock('../src/models/User.js', () => ({
  User: {
    findOne: mocks.findOne,
    create: mocks.create,
  },
}))

import authRoutes from '../src/routes/auth.js'
import { User } from '../src/models/User.js'

describe('Google authentication', () => {
  let server
  let baseUrl
  let previousClientId
  let previousJwtSecret

  beforeAll(async () => {
    previousClientId = process.env.GOOGLE_CLIENT_ID
    previousJwtSecret = process.env.JWT_SECRET
    const app = express()
    app.use(express.json())
    app.use('/auth', authRoutes)

    server = await new Promise((resolve) => {
      const instance = app.listen(0, '127.0.0.1', () => resolve(instance))
    })
    baseUrl = `http://127.0.0.1:${server.address().port}/auth/google`
  })

  beforeEach(() => {
    process.env.JWT_SECRET = 'test-secret-with-more-than-32-characters'
    vi.clearAllMocks()
  })

  afterAll(async () => {
    if (previousClientId === undefined) {
      delete process.env.GOOGLE_CLIENT_ID
    } else {
      process.env.GOOGLE_CLIENT_ID = previousClientId
    }
    if (previousJwtSecret === undefined) {
      delete process.env.JWT_SECRET
    } else {
      process.env.JWT_SECRET = previousJwtSecret
    }

    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve())
    })
  })

  it('requires an ID token credential', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })

    expect(response.status).toBe(400)
  })

  it('returns a configuration error when the server client ID is missing', async () => {
    delete process.env.GOOGLE_CLIENT_ID
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'not-a-token' }),
    })

    expect(response.status).toBe(503)
    await expect(response.json()).resolves.toMatchObject({
      error: 'Google sign-in is not configured on the server',
    })
  })

  it('rejects invalid Google ID tokens', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    mocks.verifyIdToken.mockRejectedValue(new Error('Invalid token'))
    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'not-a-token' }),
    })

    expect(response.status).toBe(401)
  })

  it('rejects Google accounts with an unverified email', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ sub: 'google-sub', email: 'student@example.com', email_verified: false }),
    })

    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'signed-token' }),
    })

    expect(response.status).toBe(401)
    expect(User.findOne).not.toHaveBeenCalled()
  })

  it('creates a passwordless account for a verified Google identity', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-sub',
        email: 'student@example.com',
        email_verified: true,
        name: 'Student',
        picture: 'https://example.com/avatar.png',
      }),
    })
    mocks.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(null)
    mocks.create.mockResolvedValue({
      _id: 'user-id',
      email: 'student@example.com',
      name: 'Student',
      avatar: 'https://example.com/avatar.png',
    })

    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'signed-token' }),
    })

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toMatchObject({
      user: {
        id: 'user-id',
        email: 'student@example.com',
        name: 'Student',
        avatar: 'https://example.com/avatar.png',
      },
      token: expect.any(String),
    })
    expect(User.create).toHaveBeenCalledWith({
      googleId: 'google-sub',
      email: 'student@example.com',
      name: 'Student',
      avatar: 'https://example.com/avatar.png',
    })
  })

  it('does not silently link a Google identity to an existing email account', async () => {
    process.env.GOOGLE_CLIENT_ID = 'test-client-id'
    mocks.verifyIdToken.mockResolvedValue({
      getPayload: () => ({ sub: 'google-sub', email: 'student@example.com', email_verified: true }),
    })
    mocks.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: 'existing-user' })

    const response = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential: 'signed-token' }),
    })

    expect(response.status).toBe(409)
    expect(User.create).not.toHaveBeenCalled()
  })
})
