import { Quiz } from '../models/Quiz.js'
import { generateQuizDrill, gradeQuizDrill } from '../services/aiProxyService.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function createQuiz(req, res, next) {
  try {
    const readiness = await getCourseDocumentReadiness(req.userId, req.body.courseId)
    if (!readiness.mode2Ready) {
      return res.status(400).json({
        error: 'Upload a syllabus, at least one note, and at least one PYQ before starting Mode 2.',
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

    const graded = await gradeQuizDrill({
      userId: req.userId,
      courseId: quiz.courseId,
      sessionId: req.body.sessionId || 'default',
      submissions,
    })

    const drillResult = graded.result || {}
    const results = (drillResult.results || []).map((r) => ({
      questionId: r.question_id,
      userAnswer: submissions.find((s) => s.question_id === r.question_id)?.user_answer,
      isCorrect: Boolean(r.is_correct),
      explanation: r.feedback || r.correct_version || '',
      citation: r.citation
        ? {
            documentId: r.citation.document_id,
            pageNumber: r.citation.page_number,
            section: r.citation.section,
            quote: r.citation.snippet,
          }
        : undefined,
    }))

    const score = drillResult.total > 0 ? drillResult.score / drillResult.total : 0

    quiz.status = 'completed'
    quiz.results = results
    quiz.score = score
    quiz.completedAt = new Date()
    await quiz.save()

    res.json({
      quiz,
      results,
      score,
      missedTopics: drillResult.missed_topics || [],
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
