import { Router } from 'express'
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

router.post('/', validate(createCourseSchema), createCourse)
router.get('/', listCourses)
router.get('/:courseId', getCourseById)
router.patch('/:courseId', validate(updateCourseSchema), updateCourse)
router.put('/:courseId', validate(updateCourseSchema), updateCourse)
router.delete('/:courseId', deleteCourse)

export default router
