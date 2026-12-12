import { z } from 'zod'

export const createSessionSchema = z.object({
  body: z.object({
    courseId: z.string(),
    mode: z.enum(['study_room', 'quiz_arena']),
    initialContext: z.object({
      topicIds: z.array(z.string()).optional(),
      quizId: z.string().optional(),
      documentIds: z.array(z.string()).optional(),
    }).optional(),
  }),
})

export const updateSessionSchema = z.object({
  body: z.object({
    context: z.object({
      currentTopic: z.string().optional(),
      messages: z.array(z.any()).optional(),
      quizState: z.any().optional(),
    }).optional(),
    status: z.enum(['active', 'paused', 'completed', 'abandoned']).optional(),
  }),
  params: z.object({
    sessionId: z.string(),
  }),
})

export const chatSessionSchema = z.object({
  body: z.object({
    message: z.string().min(1),
    context: z.record(z.any()).optional(),
  }),
  params: z.object({
    sessionId: z.string(),
  }),
})
