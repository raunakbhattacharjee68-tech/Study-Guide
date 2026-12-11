import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import { validate } from '../middleware/validate.js'
import { createCourseSchema, updateCourseSchema } from '../validators/courseValidator.js'
import {
  createCourse,
  deleteCourse,
  getCourseById,
  listCourses,
  updateCourse,
} from '../controllers/courseController.js'

const router = Router()

router.post('/', authMiddleware, validate(createCourseSchema), createCourse)
router.get('/', authMiddleware, listCourses)
router.get('/:courseId', authMiddleware, getCourseById)
router.patch('/:courseId', authMiddleware, validate(updateCourseSchema), updateCourse)
router.delete('/:courseId', authMiddleware, deleteCourse)

export default router
