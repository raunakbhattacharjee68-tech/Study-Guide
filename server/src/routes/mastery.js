import { Router } from 'express'
import { authMiddleware } from '../middleware/auth.js'
import {
  getExamPriority,
  getMasteryOverview,
  getPrerequisiteGraph,
  getTopicMastery,
  getWeaknessAnalysis,
} from '../controllers/masteryController.js'

const router = Router()

router.get('/overview/:courseId', authMiddleware, getMasteryOverview)
router.get('/topic/:courseId/:topicId', authMiddleware, getTopicMastery)
router.get('/prerequisites/:courseId', authMiddleware, getPrerequisiteGraph)
router.get('/exam-priority/:courseId', authMiddleware, getExamPriority)
router.get('/weakness-analysis/:courseId', authMiddleware, getWeaknessAnalysis)

export default router
