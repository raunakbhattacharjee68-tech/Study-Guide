import { Course } from '../models/Course.js'
import { Mastery } from '../models/Mastery.js'
import { Quiz } from '../models/Quiz.js'
import { generateQuizDrill, gradeQuizDrill } from '../services/aiProxyService.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function createQuiz(req, res, next) {
  try {
    const subject = await Course.findOne({ _id: req.body.courseId, userId: req.userId })
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' })
    }

    const readiness = await getCourseDocumentReadiness(req.userId, req.body.courseId)
    if (!readiness.mode2Ready) {
      return res.status(400).json({
        error: 'Add a text syllabus to this subject, upload at least one note, and upload at least one PYQ before starting Exam & Quiz Arena.',
        readiness,
      })
    }

    const topic = Array.isArray(req.body.topicIds) ? req.body.topicIds.join(', ') : ''
    const numQuestions = req.body.questionCount || 5

    const drill = await generateQuizDrill({
      userId: req.userId,
      courseId: req.body.courseId,
      topic,
      numQuestions,
      syllabusText: subject.syllabusText || '',
      subjectName: subject.name || '',
    })

    const mappedQuestions = (drill.questions || []).map((q, idx) => ({
      questionId: q.question_id || `q${idx + 1}`,
      type: 'short_answer',
      question: q.question,
      correctAnswer: q.expected_answer,
      citation: q.source_citation ? { quote: q.source_citation } : undefined,
      topicIds: q.topic ? [q.topic] : [],
      source: req.body.source === 'pyq' ? 'pyq' : 'generated',
    }))

    const quiz = await Quiz.create({
      userId: req.userId,
      ...req.body,
      questions: mappedQuestions,
      questionCount: mappedQuestions.length,
      status: mappedQuestions.length > 0 ? 'ready' : 'generating',
    })

    res.status(201).json({ quiz })
  } catch (error) {
    next(error)
  }
}

export async function getQuizById(req, res, next) {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }
    res.json({ quiz })
  } catch (error) {
    next(error)
  }
}

export async function listQuizzes(req, res, next) {
  try {
    const { courseId, status, page = 1, limit = 20 } = req.query
    const query = { userId: req.userId }
    if (courseId) query.courseId = courseId
    if (status) query.status = status

    const [quizzes, total] = await Promise.all([
      Quiz.find(query)
        .sort({ createdAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      Quiz.countDocuments(query),
    ])

    res.json({
      quizzes,
      pagination: { page: Number(page), limit: Number(limit), total },
    })
  } catch (error) {
    next(error)
  }
}

export async function submitQuiz(req, res, next) {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }
    if (quiz.status === 'completed') {
      return res.json({
        quiz,
        results: quiz.results || [],
        score: quiz.score ?? 0,
        alreadySubmitted: true,
      })
    }

    const questionById = new Map(
      (quiz.questions || []).map((q) => [q.questionId, q])
    )
    const submissions = req.body.answers.map((a) => {
      const q = questionById.get(a.questionId)
      return {
        question_id: a.questionId,
        topic: q?.topicIds?.[0] || 'General',
        question: q?.question || a.questionId,
        user_answer: Array.isArray(a.answer) ? a.answer.join(', ') : String(a.answer),
        expected_answer: q?.correctAnswer ? String(q.correctAnswer) : '',
      }
    })

    const subject = await Course.findOne({ _id: quiz.courseId, userId: req.userId })
    const graded = await gradeQuizDrill({
      userId: req.userId,
      courseId: quiz.courseId,
      sessionId: req.body.sessionId || 'default',
      submissions,
      syllabusText: subject?.syllabusText || '',
      subjectName: subject?.name || '',
    })

    const drillResult = graded.result || {}
    const results = (drillResult.results || []).map((r) => {
      const q = questionById.get(r.question_id)
      const expected = q?.correctAnswer != null ? String(q.correctAnswer) : ''
      return {
        questionId: r.question_id,
        userAnswer: submissions.find((s) => s.question_id === r.question_id)?.user_answer,
        isCorrect: Boolean(r.is_correct),
        correctAnswer: r.correct_version || expected,
        explanation: r.feedback || r.correct_version || expected || '',
        citation: r.citation
          ? {
              documentId: r.citation.document_id || r.citation.title || r.citation.url,
              pageNumber: r.citation.page_number,
              section: r.citation.section,
              quote: r.citation.snippet,
            }
          : q?.citation,
      }
    })

    const score = drillResult.total > 0 ? drillResult.score / drillResult.total : 0

    // Update topic-level Mastery records
    const topicStats = new Map()
    for (const r of drillResult.results || []) {
      const topicId = r.topic || 'General'
      const cur = topicStats.get(topicId) || { attempts: 0, correct: 0 }
      cur.attempts += 1
      if (r.is_correct) cur.correct += 1
      topicStats.set(topicId, cur)
    }

    const masteryUpdates = []
    for (const [topicId, stat] of topicStats.entries()) {
      const existing = await Mastery.findOne({
        userId: req.userId,
        courseId: quiz.courseId,
        topicId,
      })
      const prevScore = existing?.score ?? 0.5
      const deltaRate = stat.correct / stat.attempts
      const nextScore = Math.max(0, Math.min(1, Number((prevScore * 0.7 + deltaRate * 0.3).toFixed(3))))
      await Mastery.findOneAndUpdate(
        { userId: req.userId, courseId: quiz.courseId, topicId },
        {
          $set: {
            topicName: existing?.topicName || topicId,
            score: nextScore,
            lastPracticedAt: new Date(),
          },
          $inc: {
            totalAttempts: stat.attempts,
            correctAttempts: stat.correct,
          },
          $push: {
            history: {
              score: nextScore,
              timestamp: new Date(),
              source: 'quiz',
              quizId: quiz._id,
            },
          },
          $setOnInsert: {
            userId: req.userId,
            courseId: quiz.courseId,
            topicId,
          },
        },
        { upsert: true, new: true }
      )
      masteryUpdates.push({ topicId, previousScore: prevScore, newScore: nextScore })
    }

    quiz.status = 'completed'
    quiz.results = results
    quiz.score = score
    quiz.masteryUpdates = masteryUpdates
    quiz.completedAt = new Date()
    await quiz.save()

    res.json({
      quiz,
      results,
      score,
      missedTopics: drillResult.missed_topics || [],
      masteryUpdates,
    })
  } catch (error) {
    next(error)
  }
}

export async function getQuizResults(req, res, next) {
  try {
    const quiz = await Quiz.findOne({ _id: req.params.quizId, userId: req.userId })
    if (!quiz) {
      return res.status(404).json({ error: 'Quiz not found' })
    }
    if (quiz.status !== 'completed') {
      return res.status(400).json({ error: 'Quiz not completed yet' })
    }
    res.json({ quiz })
  } catch (error) {
    next(error)
  }
}
