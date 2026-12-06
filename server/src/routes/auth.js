import { Router } from 'express'
import { z } from 'zod'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { User } from '@models/User'
import { authMiddleware } from '@middleware/auth'
import { validate } from '@middleware/validate'

const router = Router()

const registerSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string().min(8),
    name: z.string().min(2).max(100),
  }),
})

const loginSchema = z.object({
  body: z.object({
    email: z.string().email(),
    password: z.string(),
  }),
})

// Register
router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { email, password, name } = req.body

    const existingUser = await User.findOne({ email })
    if (existingUser) {
      return res.status(409).json({ error: 'Email already registered' })
    }

    const hashedPassword = await bcrypt.hash(password, 12)
    const user = await User.create({ email, password: hashedPassword, name })

    const token = jwt.sign(
      { userId: user._id, email: user.email },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    )

    res.status(201).json({
      user: { id: user._id, email: user.email, name: user.name },
      token,
    })
  } catch (error) {
    next(error)
  }
})

// Login
router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body

    const user = await User.findOne({ email })
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const isValid = await bcrypt.compare(password, user.password)
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid credentials' })
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    )

    res.json({
      user: { id: user._id, email: user.email, name: user.name },
      token,
    })
  } catch (error) {
    next(error)
  }
})

// Get current user
router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-password')
    if (!user) {
      return res.status(404).json({ error: 'User not found' })
    }
    res.json({ user })
  } catch (error) {
    next(error)
  }
})

// Refresh token
router.post('/refresh', authMiddleware, async (req, res, next) => {
  try {
    const token = jwt.sign(
      { userId: req.userId, email: req.userEmail },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    )
    res.json({ token })
  } catch (error) {
    next(error)
  }
})

export default router