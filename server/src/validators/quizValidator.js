import { z } from 'zod'

export const createQuizSchema = z.object({
  body: z.object({
    courseId: z.string(),
    topicIds: z.array(z.string()).optional(),
    questionCount: z.number().min(1).max(50).default(10),
    difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']).default('mixed'),
    source: z.enum(['pyq', 'generated', 'mixed']).default('mixed'),
    timeLimit: z.number().min(1).max(180).optional(),
  }),
})

export const submitQuizSchema = z.object({
  body: z.object({
    sessionId: z.string().optional(),
    answers: z.array(z.object({
      questionId: z.string(),
      answer: z.union([z.string(), z.array(z.string()), z.number()]),
    })),
  }),
  params: z.object({
    quizId: z.string(),
  }),
})
