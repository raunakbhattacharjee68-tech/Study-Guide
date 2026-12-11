import { Session } from '../models/Session.js'
import { studyRoomChat, studyRoomWrapUp } from '../services/aiProxyService.js'
import { getCourseDocumentReadiness } from './documentController.js'

export async function createSession(req, res, next) {
  try {
    const readiness = await getCourseDocumentReadiness(req.userId, req.body.courseId)
    if (req.body.mode === 'study_room' && !readiness.mode1Ready) {
      return res.status(400).json({
        error: 'Upload a syllabus and at least one note before starting Mode 1.',
        readiness,
      })
    }
    if (req.body.mode === 'quiz_arena' && !readiness.mode2Ready) {
      return res.status(400).json({
        error: 'Upload a syllabus, at least one note, and at least one PYQ before starting Mode 2.',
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

export async function chatSession(req, res, next) {
  try {
    const session = await Session.findOne({
      _id: req.params.sessionId,
      userId: req.userId,
    })
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    const readiness = await getCourseDocumentReadiness(req.userId, session.courseId)
    if (!readiness.mode1Ready) {
      return res.status(400).json({
        error: 'Upload a syllabus and at least one note before using Mode 1.',
        readiness,
      })
    }

    const aiReply = await studyRoomChat({
      userId: req.userId,
      courseId: session.courseId,
      sessionId: session._id,
      message: req.body.message,
      context: req.body.context || {},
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
                citations: aiReply.citations,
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

    const wrapUp = await studyRoomWrapUp({
      userId: req.userId,
      courseId: session.courseId,
      sessionId: session._id,
      mistakeLog: req.body?.mistakeLog,
    })

    res.json({ cheatSheet: wrapUp.response, ...wrapUp, session })
  } catch (error) {
    next(error)
  }
}

export async function endSession(req, res, next) {
  try {
    const session = await Session.findOneAndUpdate(
      { _id: req.params.sessionId, userId: req.userId },
      { status: 'completed', endedAt: new Date() },
      { new: true }
    )
    if (!session) {
      return res.status(404).json({ error: 'Session not found' })
    }

    let cheatSheet = null
    if (session.mode === 'study_room') {
      try {
        const wrapUp = await studyRoomWrapUp({
          userId: req.userId,
          courseId: session.courseId,
          sessionId: session._id,
        })
        cheatSheet = wrapUp.response
      } catch {
        // Allow session to end cleanly even if AI service is unavailable
      }
    }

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
            citations,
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
