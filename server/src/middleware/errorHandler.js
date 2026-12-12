import { ZodError } from 'zod'
import mongoose from 'mongoose'

export const errorHandler = (err, req, res, next) => {
  console.error('Error:', err)

  // Zod validation errors
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.flatten().fieldErrors,
    })
  }

  // Mongoose validation errors
  if (err instanceof mongoose.Error.ValidationError) {
    const details = {}
    for (const [field, error] of Object.entries(err.errors)) {
      details[field] = error.message
    }
    return res.status(400).json({
      error: 'Validation failed',
      details,
    })
  }

  // Mongoose duplicate key errors
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field'
    return res.status(409).json({
      error: `${field} already exists`,
      field,
    })
  }

  // Mongoose cast errors (invalid ObjectId)
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({
      error: `Invalid ${err.path}: ${err.value}`,
    })
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ error: 'Invalid token' })
  }
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token expired' })
  }

  // Multer errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large' })
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return res.status(413).json({ error: 'Too many files' })
  }

  // Default error
  const status = err.status || err.statusCode || 500
  const message = status === 500 ? 'Internal server error' : err.message

  res.status(status).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  })
}

export class AppError extends Error {
  constructor(message, status = 500) {
    super(message)
    this.status = status
    this.name = 'AppError'
  }
}

export const notFound = (req, res) => {
  res.status(404).json({ error: 'Route not found' })
}