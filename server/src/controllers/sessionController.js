import { Course } from '../models/Course.js'
import { Session } from '../models/Session.js'
import { studyRoomChat, studyRoomWrapUp } from '../services/aiProxyService.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function createSession(req, res, next) {
  try {
    const subject = await Course.findOne({ _id: req.body.courseId, userId: req.userId })
    if (!subject) {
      return res.status(404).json({ error: 'Subject not found' })
    }

    const readiness = await getCourseDocumentReadiness(req.userId, req.body.courseId)
    if (req.body.mode === 'study_room' && !readiness.mode1Ready) {
      return res.status(400).json({
        error: 'Add a text syllabus to this subject and upload at least one note before starting Study Room.',
        readiness,
      })
    }
    if (req.body.mode === 'quiz_arena' && !readiness.mode2Ready) {
      return res.status(400).json({
        error: 'Add a text syllabus to this subject, upload at least one note, and upload at least one PYQ before starting Exam & Quiz Arena.',
        readiness,
      })
    }

    const session = await Session.create({
      userId: req.userId,
      ...req.body,
      status: 'active',
      startedAt: new Date(),
    })
    res.status(201).json({ session })
  } catch (error) {
    next(error)
  }
}

export async function getSessionById(req, res, next) {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ session })
  } catch (error) {
    next(error)
  }
}

export async function listSessions(req, res, next) {
  try {
    const { courseId, mode, status, page = 1, limit = 20 } = req.query
    const query = { userId: req.userId }
    if (courseId) query.courseId = courseId
    if (mode) query.mode = mode
    if (status) query.status = status

    const [sessions, total] = await Promise.all([
      Session.find(query)
        .sort({ startedAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit)),
      Session.countDocuments(query),
    ])

    res.json({
      sessions,
      pagination: { page: Number(page), limit: Number(limit), total },
    })
  } catch (error) {
    next(error)
  }
}

export async function updateSession(req, res, next) {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      req.body,
      { new: true }
    )
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ session })
  } catch (error) {
    next(error)
  }
}

const normalizeCitations = (citations) =>
  (Array.isArray(citations) ? citations : [])
    .map((c) => ({
      documentId: c?.documentId || c?.document_id || undefined,
      pageNumber: c?.pageNumber ?? c?.page_number ?? undefined,
      section: c?.section || 'General',
      quote: c?.quote || c?.snippet || '',
      score: c?.score,
    }))
    .filter((c) => c.documentId || c.pageNumber != null || c.quote)

export async function chatSession(req, res, next) {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    const subject = await Course.findOne({ _id: session.courseId, userId: req.userId })
    const readiness = await getCourseDocumentReadiness(req.userId, session.courseId)
    if (!readiness.mode1Ready) {
      return res.status(400).json({
        error: 'Add a text syllabus to this subject and upload at least one note before using Study Room.',
        readiness,
      })
    }

    const aiReply = await studyRoomChat({
      userId: req.userId,
      courseId: session.courseId,
      sessionId: session._id,
      message: req.body.message,
      context: req.body.context || {},
      syllabusText: subject?.syllabusText || '',
      subjectName: subject?.name || '',
    })

    const now = new Date()
    const updated = await Session.findOneAndUpdate(
      { _id: session._id, userId: req.userId },
      {
        $push: {
          'context.messages': {
            $each: [
              { role: 'user', content: req.body.message, timestamp: now },
              {
                role: 'assistant',
                content: aiReply.response,
                agent: aiReply.agent,
                citations: normalizeCitations(aiReply.citations),
                metadata: {
                  mode: aiReply.mode,
                  statusIndicator: aiReply.status_indicator,
                  socraticAttempts: aiReply.socratic_attempts,
                  mistakeLog: aiReply.mistake_log,
                },
                timestamp: new Date(),
              },
            ],
          },
        },
      },
      { new: true }
    )

    res.json({ reply: aiReply, session: updated })
  } catch (error) {
    next(error)
  }
}

export async function wrapUpSession(req, res, next) {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    const subject = await Course.findOne({ _id: session.courseId, userId: req.userId })
    const wrapUp = await studyRoomWrapUp({
      userId: req.userId,
      courseId: session.courseId,
      sessionId: session._id,
      mistakeLog: req.body?.mistakeLog,
      syllabusText: subject?.syllabusText || '',
      subjectName: subject?.name || '',
    })

    session.summary = {
      ...(session.summary?.toObject ? session.summary.toObject() : session.summary || {}),
      cheatSheet: wrapUp.response,
      generatedAt: new Date(),
    }
    await session.save()

    res.json({ cheatSheet: wrapUp.response, ...wrapUp, session })
  } catch (error) {
    next(error)
  }
}

export async function endSession(req, res, next) {
  try {
    const existing = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!existing) {
      return res.status(404).json({ error: 'Session not found' })
    }

    const endedAt = new Date()
    const duration = existing.startedAt
      ? Math.max(0, Math.round((endedAt.getTime() - new Date(existing.startedAt).getTime()) / 1000))
      : undefined

    let cheatSheet = existing.summary?.cheatSheet || null
    if (existing.mode === 'study_room' && !cheatSheet) {
      try {
        const subject = await Course.findOne({ _id: existing.courseId, userId: req.userId })
        const wrapUp = await studyRoomWrapUp({
          userId: req.userId,
          courseId: existing.courseId,
          sessionId: existing._id,
          syllabusText: subject?.syllabusText || '',
          subjectName: subject?.name || '',
        })
        cheatSheet = wrapUp.response
      } catch {
        // Allow session to end cleanly even if AI service is unavailable
      }
    }

    const update = {
      status: 'completed',
      endedAt,
      ...(duration !== undefined && { duration }),
      ...(cheatSheet && {
        summary: {
          ...(existing.summary?.toObject ? existing.summary.toObject() : existing.summary || {}),
          cheatSheet,
          generatedAt: new Date(),
        },
      }),
    }

    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      update,
      { new: true }
    )

    res.json({ session, cheatSheet })
  } catch (error) {
    next(error)
  }
}

export async function getSessionMessages(req, res, next) {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }
    res.json({ messages: session.context?.messages || [] })
  } catch (error) {
    next(error)
  }
}

export async function addSessionMessage(req, res, next) {
  try {
    const { role, content, agent, citations, metadata } = req.body

    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      {
        $push: {
          'context.messages': {
            role,
            content,
            agent,
            citations: normalizeCitations(citations),
            metadata,
            timestamp: new Date(),
          },
        },
      },
      { new: true }
    )

    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    res.json({ message: session.context?.messages?.slice(-1)[0] })
  } catch (error) {
    next(error)
  }
}
