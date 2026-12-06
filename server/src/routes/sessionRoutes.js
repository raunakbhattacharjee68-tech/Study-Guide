import { Router } from 'express'
import { Session } from '../models/Session.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const filter = { userId: req.user._id }
    if (req.query.courseId) filter.courseId = req.query.courseId
    if (req.query.mode) filter.mode = req.query.mode
    const sessions = await Session.find(filter).sort({ updatedAt: -1 }).limit(50)
    res.json({ sessions })
  } catch (error) {
    next(error)
  }
})

router.post('/', async (req, res, next) => {
  try {
    const session = await Session.create({ ...req.body, userId: req.user._id })
    res.status(201).json({ session })
  } catch (error) {
    next(error)
  }
})

router.get('/:sessionId', async (req, res, next) => {
  try {
    const session = await Session.findOne({ _id: req.params.sessionId, userId: req.user._id })
    if (!session) return res.status(404).json({ message: 'Session not found' })
    res.json({ session })
  } catch (error) {
    next(error)
  }
})

export default router
