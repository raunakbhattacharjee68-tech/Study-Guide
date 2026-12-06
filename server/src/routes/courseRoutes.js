import { Router } from 'express'
import { Course } from '../models/Course.js'
import { uploadPdf } from '../middleware/uploadMiddleware.js'
import { forwardPdf } from '../services/aiProxyService.js'

const router = Router()

router.get('/', async (req, res, next) => {
  try {
    const courses = await Course.find({ userId: req.user._id }).sort({ updatedAt: -1 })
    res.json({ courses })
  } catch (error) {
    next(error)
  }
})

router.post('/', async (req, res, next) => {
  try {
    const course = await Course.create({ ...req.body, userId: req.user._id })
    res.status(201).json({ course })
  } catch (error) {
    next(error)
  }
})

router.get('/:courseId', async (req, res, next) => {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, userId: req.user._id })
    if (!course) return res.status(404).json({ message: 'Course not found' })
    res.json({ course })
  } catch (error) {
    next(error)
  }
})

router.put('/:courseId', async (req, res, next) => {
  try {
    const course = await Course.findOneAndUpdate(
      { _id: req.params.courseId, userId: req.user._id },
      req.body,
      { new: true },
    )
    if (!course) return res.status(404).json({ message: 'Course not found' })
    res.json({ course })
  } catch (error) {
    next(error)
  }
})

router.delete('/:courseId', async (req, res, next) => {
  try {
    const course = await Course.findOneAndDelete({ _id: req.params.courseId, userId: req.user._id })
    if (!course) return res.status(404).json({ message: 'Course not found' })
    res.status(204).end()
  } catch (error) {
    next(error)
  }
})

function uploadHandler(kind) {
  return (req, res, next) => {
    uploadPdf(req, res, async (error) => {
      if (error) return next(error)
      try {
        const result = await forwardPdf({
          kind,
          courseId: req.params.courseId,
          userId: req.user._id.toString(),
          file: req.file,
        })
        res.status(202).json(result)
      } catch (proxyError) {
        next(proxyError)
      }
    })
  }
}

router.post('/:courseId/upload/notes', uploadHandler('notes'))
router.post('/:courseId/upload/syllabus', uploadHandler('syllabus'))
router.post('/:courseId/upload/pyq', uploadHandler('pyq'))

export default router
