import { Router } from 'express'
import { z } from 'zod'
import { Course } from '../models/Course.js'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'

const router = Router()

const createCourseSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(20),
    description: z.string().optional(),
    syllabus: z.array(z.object({
      topic: z.string(),
      subtopics: z.array(z.string()).optional(),
      weight: z.number().min(0).max(100).optional(),
    })).optional(),
  }),
})

const updateCourseSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().optional(),
    syllabus: z.array(z.object({
      topic: z.string(),
      subtopics: z.array(z.string()).optional(),
      weight: z.number().min(0).max(100).optional(),
    })).optional(),
    isActive: z.boolean().optional(),
  }),
  params: z.object({
    courseId: z.string(),
  }),
})

// Create course
router.post('/', authMiddleware, validate(createCourseSchema), async (req, res, next) => {
  try {
    const course = await Course.create({
      ...req.body,
      userId: req.userId,
    })
    res.status(201).json({ course })
  } catch (error) {
    next(error)
  }
})

// Get all courses for user
router.get('/', authMiddleware, async (req, res, next) => {
  try {
    const courses = await Course.find({ userId: req.userId }).sort({ createdAt: -1 })
    res.json({ courses })
  } catch (error) {
    next(error)
  }
})

// Get course by ID
router.get('/:courseId', authMiddleware, async (req, res, next) => {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    res.json({ course })
  } catch (error) {
    next(error)
  }
})

// Update course
router.patch('/:courseId', authMiddleware, validate(updateCourseSchema), async (req, res, next) => {
  try {
    const course = await Course.findOneAndUpdate(
      { _id: req.params.courseId, userId: req.userId },
      req.body,
      { new: true }
    )
    if (!course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    res.json({ course })
  } catch (error) {
    next(error)
  }
})

// Delete course
router.delete('/:courseId', authMiddleware, async (req, res, next) => {
  try {
    const course = await Course.findOneAndDelete({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    res.json({ message: 'Course deleted' })
  } catch (error) {
    next(error)
  }
})

export default router