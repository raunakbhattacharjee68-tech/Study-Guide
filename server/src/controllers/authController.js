import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { OAuth2Client } from 'google-auth-library'
import { User } from '../models/User.js'

const googleOAuthClient = new OAuth2Client()

const createToken = (user) =>
  jwt.sign(
    { userId: user._id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  )

const serializeUser = (user) => ({
  id: user._id,
  email: user.email,
  name: user.name,
  avatar: user.avatar,
})

export async function register(req, res, next) {
  try {
    const { email, password, name } = req.body
    const normalizedEmail = email.trim().toLowerCase()

    const existingUser = await User.findOne({ email: normalizedEmail })
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' })
    }

    const hashedPassword = await bcrypt.hash(password, 12)
    const user = await User.create({ email: normalizedEmail, password: hashedPassword, name })

    res.status(201).json({
      user: serializeUser(user),
      token: createToken(user),
    })
  } catch (error) {
    next(error)
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body
    const normalizedEmail = email.trim().toLowerCase()

    const user = await User.findOne({ email: normalizedEmail }).select('+password')
    if (!user?.password) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const isValid = await bcrypt.compare(password, user.password)
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    res.json({
      user: serializeUser(user),
      token: createToken(user),
    })
  } catch (error) {
    next(error)
  }
}

export async function googleLogin(req, res, next) {
  const clientId = process.env.GOOGLE_CLIENT_ID
  if (!clientId) {
    return res.status(503).json({ error: 'Google sign-in is not configured on the server' })
  }

  let payload
  try {
    const ticket = await googleOAuthClient.verifyIdToken({
      idToken: req.body.credential,
      audience: clientId,
    })
    payload = ticket.getPayload()
  } catch {
    return res.status(401).json({ error: 'Invalid Google credential' })
  }

  if (!payload?.sub || !payload.email || payload.email_verified !== true) {
    return res.status(401).json({ error: 'Google account email must be verified' })
  }

  try {
    let user = await User.findOne({ googleId: payload.sub })
    if (!user) {
      const existingEmail = await User.findOne({ email: payload.email.toLowerCase() })
      if (existingEmail) {
        return res.status(409).json({
          error: 'This email already has an account. Sign in with email and password instead.',
        })
      }

      try {
        user = await User.create({
          googleId: payload.sub,
          email: payload.email,
          name: payload.name || payload.email.split('@')[0],
          avatar: payload.picture || null,
        })
      } catch (error) {
        if (error?.code !== 11000) throw error
        user = await User.findOne({ googleId: payload.sub })
        if (!user) {
          return res.status(409).json({ error: 'An account already exists for this email' })
        }
      }
    }

    res.json({
      user: serializeUser(user),
      token: createToken(user),
    })
  } catch (error) {
    next(error)
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.userId).select('-password')
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    res.json({ user })
  } catch (error) {
    next(error)
  }
}

export async function refreshToken(req, res, next) {
  try {
    const token = jwt.sign(
      { userId: req.userId, email: req.userEmail },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    )
    res.json({ token })
  } catch (error) {
    next(error)
  }
}
