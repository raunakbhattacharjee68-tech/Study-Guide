import { Mastery } from '../models/Mastery.js'
import { getExamPriority as fetchExamPriority } from '../services/aiProxyService.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function getMasteryOverview(req, res, next) {
  try {
    const mastery = await Mastery.find({ userId: req.userId, courseId: req.params.courseId })

    const overall = mastery.length > 0
      ? mastery.reduce((sum, m) => sum + m.score, 0) / mastery.length
      : 0

    const weakest = mastery
      .filter((m) => m.score < 0.6)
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
}

export async function getTopicMastery(req, res, next) {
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
}

export async function getPrerequisiteGraph(req, res, next) {
  try {
    res.json({
      nodes: [],
      edges: [],
      weights: {},
    })
  } catch (error) {
    next(error)
  }
}

export async function getExamPriority(req, res, next) {
  try {
    const readiness = await getCourseDocumentReadiness(req.userId, req.params.courseId)
    if (!readiness.mode2Ready) {
      return res.status(400).json({
        error: 'Add a text syllabus to this subject, upload at least one note, and upload at least one PYQ before using Exam & Quiz Arena.',
        readiness,
      })
    }

    const data = await fetchExamPriority({
      userId: req.userId,
      courseId: req.params.courseId,
    })
    res.json(data)
  } catch (error) {
    next(error)
  }
}

export async function getWeaknessAnalysis(req, res, next) {
  try {
    res.json({
      rootWeaknesses: [],
      blockedHighYieldTopics: [],
      recommendedStudyOrder: [],
    })
  } catch (error) {
    next(error)
  }
}
