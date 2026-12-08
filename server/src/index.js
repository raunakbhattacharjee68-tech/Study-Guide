import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import dotenv from 'dotenv'
import { existsSync } from 'fs'
import { createServer } from 'http'
import { Server } from 'socket.io'
import path from 'path'
import { fileURLToPath } from 'url'

import { connectMongoDB } from './config/database.js'
import { connectRedis } from './config/redis.js'
import { errorHandler } from './middleware/errorHandler.js'
import { authMiddleware } from './middleware/auth.js'
import { rateLimiter } from './middleware/rateLimiter.js'

import authRoutes from './routes/auth.js'
import courseRoutes from './routes/courses.js'
import documentRoutes from './routes/documents.js'
import quizRoutes from './routes/quizzes.js'
import masteryRoutes from './routes/mastery.js'
import sessionRoutes from './routes/sessions.js'
import ingestionRoutes from './routes/ingestion.js'
import realtimeRoutes from './routes/realtime.js'

const serverDirectory = path.dirname(fileURLToPath(import.meta.url))
const projectDirectory = path.resolve(serverDirectory, '../..')
const envPath = [
  path.join(projectDirectory, '.env.local'),
  path.join(projectDirectory, '.env'),
  path.join(serverDirectory, '.env.local'),
  path.join(serverDirectory, '.env'),
].find(existsSync)

dotenv.config({ path: envPath })

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true,
  },
})

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}))
app.use(morgan('dev'))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(rateLimiter)

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/courses', authMiddleware, courseRoutes)
app.use('/api/documents', authMiddleware, documentRoutes)
app.use('/api/quizzes', authMiddleware, quizRoutes)
app.use('/api/mastery', authMiddleware, masteryRoutes)
app.use('/api/sessions', authMiddleware, sessionRoutes)
app.use('/api/ingestion', authMiddleware, ingestionRoutes)
app.use('/api/realtime', authMiddleware, realtimeRoutes)

// Error handling
app.use(errorHandler)

// Socket.io connection handling
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`)

  socket.on('join-session', (sessionId) => {
    socket.join(`session:${sessionId}`)
  })

  socket.on('leave-session', (sessionId) => {
    socket.leave(`session:${sessionId}`)
  })

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`)
  })
})

// Make io accessible in routes
app.set('io', io)

const PORT = process.env.PORT || 4000

async function start() {
  try {
    await connectMongoDB()
    await connectRedis() // Optional - won't crash if not configured

    httpServer.listen(PORT, () => {
      console.log(`🚀 API Gateway running on port ${PORT}`)
      console.log(`📡 WebSocket server ready`)
      console.log(`🔗 Frontend: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`)
      console.log(`🤖 AI Service: ${process.env.AI_SERVICE_URL || 'http://localhost:8000'}`)
    })
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

start()

export { app, io }