import jwt from 'jsonwebtoken'
import { User } from '../models/User.js'

export const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' })
    }

    if (!process.env.JWT_SECRET) {
      return res.status(503).json({ error: 'Authentication service is not configured' })
    }

    const token = authHeader.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)

    const user = await User.findById(decoded.userId).select('-password')
    if (!user) {
      return res.status(401).json({ error: 'User not found' })
    }

    req.userId = user._id.toString()
    req.userEmail = user.email
    req.user = user
    next()
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Token expired' })
    }
    if (error.name === 'JsonWebTokenError') {
      return res.status(401).json({ error: 'Invalid token' })
    }
    next(error)
  }
}

export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      return next()
    }

    if (!process.env.JWT_SECRET) {
      return res.status(503).json({ error: 'Authentication service is not configured' })
    }

    const token = authHeader.split(' ')[1]
    const decoded = jwt.verify(token, process.env.JWT_SECRET)
    const user = await User.findById(decoded.userId).select('-password')

    if (user) {
      req.userId = user._id.toString()
      req.userEmail = user.email
      req.user = user
    }
    next()
  } catch (error) {
    // Silently ignore auth errors for optional auth
    next()
  }
}