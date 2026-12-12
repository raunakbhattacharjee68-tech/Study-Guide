import { Course } from '../models/Course.js'
import { Document } from '../models/Document.js'
import { Mastery } from '../models/Mastery.js'
import { PrerequisiteGraph } from '../models/PrerequisiteGraph.js'
import { Quiz } from '../models/Quiz.js'
import { Session } from '../models/Session.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function createCourse(req, res, next) {
  try {
    const payload = {
      name: req.body.name,
      syllabusText: req.body.syllabusText,
      userId: req.userId,
    }
    if (req.body.code) payload.code = req.body.code
    if (req.body.description) payload.description = req.body.description
    if (req.body.syllabus) payload.syllabus = req.body.syllabus

    const course = await Course.create(payload)
    const readiness = await getCourseDocumentReadiness(req.userId, course._id)
    res.status(201).json({ course, subject: course, readiness })
  } catch (error) {
    next(error)
  }
}

export async function listCourses(req, res, next) {
  try {
    const courses = await Course.find({ userId: req.userId }).sort({ createdAt: -1 })
    res.json({ courses, subjects: courses })
  } catch (error) {
    next(error)
  }
}

export async function getCourseById(req, res, next) {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Subject not found' })
    }
    const readiness = await getCourseDocumentReadiness(req.userId, course._id)
    res.json({ course, subject: course, readiness })
  } catch (error) {
    next(error)
  }
}

export async function updateCourse(req, res, next) {
  try {
    const course = await Course.findOneAndUpdate(
      { _id: req.params.courseId, userId: req.userId },
      req.body,
      { new: true, runValidators: true }
    )
    if (!course) {
      return res.status(404).json({ error: 'Subject not found' })
    }
    const readiness = await getCourseDocumentReadiness(req.userId, course._id)
    res.json({ course, subject: course, readiness })
  } catch (error) {
    next(error)
  }
}

export async function deleteCourse(req, res, next) {
  try {
    const course = await Course.findOneAndDelete({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Subject not found' })
    }
    await Promise.all([
      Document.deleteMany({ courseId: course._id, userId: req.userId }),
      Quiz.deleteMany({ courseId: course._id, userId: req.userId }),
      Session.deleteMany({ courseId: course._id, userId: req.userId }),
      Mastery.deleteMany({ courseId: course._id, userId: req.userId }),
      PrerequisiteGraph.deleteMany({ courseId: course._id }),
    ])
    res.json({ message: 'Subject deleted' })
  } catch (error) {
    next(error)
  }
}
