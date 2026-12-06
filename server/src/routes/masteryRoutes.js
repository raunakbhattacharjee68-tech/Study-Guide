import { Router } from 'express'
import { Mastery } from '../models/Mastery.js'

const router = Router()

router.get('/:courseId/graph', async (req, res, next) => {
  try {
    const topics = await Mastery.find({ courseId: req.params.courseId, userId: req.user._id })
    const nodes = topics.map((topic) => ({
      id: topic.topicId,
      label: topic.topicName,
      mastery: topic.score,
    }))
    const edges = topics.flatMap((topic) =>
      (topic.prerequisiteTopics || []).map((from) => ({ from, to: topic.topicId })),
    )
    const weakSpots = topics
      .filter((topic) => topic.score < 0.6)
      .map((topic) => ({ id: topic.topicId, label: topic.topicName }))
    res.json({ graph: { nodes, edges }, weakSpots })
  } catch (error) {
    next(error)
  }
})

router.get('/:courseId/pyq-priority', async (req, res, next) => {
  try {
    const topics = await Mastery.find({ courseId: req.params.courseId, userId: req.user._id })
    const items = topics
      .map((topic) => ({
        topicId: topic.topicId,
        topic: topic.topicName,
        score: Number((1 - topic.score).toFixed(3)),
      }))
      .sort((a, b) => b.score - a.score)
    res.json({ items })
  } catch (error) {
    next(error)
  }
})

router.put('/:courseId', async (req, res, next) => {
  try {
    const mastery = await Mastery.findOneAndUpdate(
      { courseId: req.params.courseId, userId: req.user._id },
      { $set: req.body },
      { new: true, upsert: true },
    )
    res.json({ mastery })
  } catch (error) {
    next(error)
  }
})

export default router
