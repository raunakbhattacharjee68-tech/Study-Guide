import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import dotenv from 'dotenv'
import { existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

import { connectMongoDB, disconnectMongoDB } from './config/database.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import { authMiddleware } from './middleware/auth.js'

import authRoutes from './routes/auth.js'
import courseRoutes from './routes/courses.js'
import documentRoutes from './routes/documents.js'
import quizRoutes from './routes/quizzes.js'
import masteryRoutes from './routes/mastery.js'
import sessionRoutes from './routes/sessions.js'
import ingestionRoutes from './routes/ingestion.js'
import summaryRoutes from './routes/summaries.js'

const serverDirectory = path.dirname(fileURLToPath(import.meta.url))
const serverRoot = path.resolve(serverDirectory, '..')
const projectDirectory = path.resolve(serverRoot, '..')
const envPath = [
  path.join(projectDirectory, '.env.local'),
  path.join(projectDirectory, '.env'),
  path.join(serverRoot, '.env.local'),
  path.join(serverRoot, '.env'),
].find(existsSync)

dotenv.config({ path: envPath })

const app = express()

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}))
app.use(morgan('dev'))
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true }))

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
})

// API Routes
app.use('/api/auth', authRoutes)
app.use('/api/courses', authMiddleware, courseRoutes)
app.use('/api/subjects', authMiddleware, courseRoutes)
app.use('/api/documents', authMiddleware, documentRoutes)
app.use('/api/quizzes', authMiddleware, quizRoutes)
app.use('/api/mastery', authMiddleware, masteryRoutes)
app.use('/api/sessions', authMiddleware, sessionRoutes)
app.use('/api/ingestion', authMiddleware, ingestionRoutes)
app.use('/api/summaries', authMiddleware, summaryRoutes)

// Error handling
app.use(notFound)
app.use(errorHandler)

const PORT = process.env.PORT || 4000
let serverInstance = null

export async function start() {
  try {
    await connectMongoDB()

    serverInstance = app.listen(PORT, () => {
      console.log(`API Gateway running on port ${PORT}`)
      console.log(`Frontend: ${process.env.FRONTEND_URL || 'http://localhost:3000'}`)
      console.log(`AI Service: ${process.env.AI_SERVICE_URL || 'http://localhost:8000'}`)
    })
    return serverInstance
  } catch (error) {
    console.error('Failed to start server:', error)
    process.exit(1)
  }
}

async function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`)
  if (serverInstance) {
    await new Promise((resolve) => serverInstance.close(resolve))
  }
  await disconnectMongoDB()
  process.exit(0)
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isEntrypoint) {
  process.on('SIGINT', () => shutdown('SIGINT'))
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  start()
}

export { app }