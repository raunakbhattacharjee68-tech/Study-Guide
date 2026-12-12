import { Router } from 'express'
import {
  getExamPriority,
  getMasteryOverview,
  getPrerequisiteGraph,
  getTopicMastery,
  getWeaknessAnalysis,
} from '../controllers/masteryController.js'

const router = Router()

router.get('/overview/:courseId', getMasteryOverview)
router.get('/topic/:courseId/:topicId', getTopicMastery)
router.get('/prerequisites/:courseId', getPrerequisiteGraph)
router.get('/exam-priority/:courseId', getExamPriority)
router.get('/weakness-analysis/:courseId', getWeaknessAnalysis)

export default router
