import { Router } from 'express'
import { z } from 'zod'
import { Mastery } from '../models/Mastery.js'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

// Get mastery overview
router.get('/overview/:courseId', authMiddleware, async (req, res, next) => {
  try {
    const mastery = await Mastery.find({ userId: req.userId, courseId: req.params.courseId })

    const overall = mastery.length > 0
      ? mastery.reduce((sum, m) => sum + m.score, 0) / mastery.length
      : 0

    const weakest = mastery
      .filter(m => m.score < 0.6)
      .sort((a, b) => a.score - b.score)
      .slice(0, 5)

    res.json({
      overallMastery: overall,
      topics: mastery,
      weakestTopics: weakest,
      topicCount: mastery.length,
    })
  } catch (error) {
    next(error)
  }
})

// Get topic mastery
router.get('/topic/:courseId/:topicId', authMiddleware, async (req, res, next) => {
  try {
    const mastery = await Mastery.findOne({
      userId: req.userId,
      courseId: req.params.courseId,
      topicId: req.params.topicId,
    })

    if (!mastery) {
      return res.status(404).json({ error: 'Mastery record not found' })
    }

    res.json({ mastery })
  } catch (error) {
    next(error)
  }
})

// Get prerequisite graph
router.get('/prerequisites/:courseId', authMiddleware, async (req, res, next) => {
  try {
    // TODO: Fetch from python-service or MongoDB
    res.json({
      nodes: [],
      edges: [],
      weights: {},
    })
  } catch (error) {
    next(error)
  }
})

// Get exam priority rankings
router.get('/exam-priority/:courseId', authMiddleware, async (req, res, next) => {
  try {
    // TODO: Call python-service /api/v1/mastery/exam-priority
    res.json({
      rankings: [],
      formula: 'Weakness × PYQ Frequency + Prerequisite Boost',
    })
  } catch (error) {
    next(error)
  }
})

// Get weakness analysis
router.get('/weakness-analysis/:courseId', authMiddleware, async (req, res, next) => {
  try {
    // TODO: Call python-service /api/v1/mastery/weakness-analysis
    res.json({
      rootWeaknesses: [],
      blockedHighYieldTopics: [],
      recommendedStudyOrder: [],
    })
  } catch (error) {
    next(error)
  }
})

export default router