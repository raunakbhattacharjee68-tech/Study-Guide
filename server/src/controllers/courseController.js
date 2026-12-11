import { Course } from '../models/Course.js'

export async function createCourse(req, res, next) {
  try {
    const course = await Course.create({
      ...req.body,
      userId: req.userId,
    })
    res.status(201).json({ course })
  } catch (error) {
    next(error)
  }
}

export async function listCourses(req, res, next) {
  try {
    const courses = await Course.find({ userId: req.userId }).sort({ createdAt: -1 })
    res.json({ courses })
  } catch (error) {
    next(error)
  }
}

export async function getCourseById(req, res, next) {
  try {
    const course = await Course.findOne({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    res.json({ course })
  } catch (error) {
    next(error)
  }
}

export async function updateCourse(req, res, next) {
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
}

export async function deleteCourse(req, res, next) {
  try {
    const course = await Course.findOneAndDelete({ _id: req.params.courseId, userId: req.userId })
    if (!course) {
      return res.status(404).json({ error: 'Course not found' })
    }
    res.json({ message: 'Course deleted' })
  } catch (error) {
    next(error)
  }
}
