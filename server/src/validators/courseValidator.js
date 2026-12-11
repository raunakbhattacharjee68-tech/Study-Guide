import { z } from 'zod'

export const createCourseSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(20),
    description: z.string().optional(),
    syllabus: z.array(z.object({
      topic: z.string(),
      subtopics: z.array(z.string()).optional(),
      weight: z.number().min(0).max(100).optional(),
    })).optional(),
  }),
})

export const updateCourseSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200).optional(),
    description: z.string().optional(),
    syllabus: z.array(z.object({
      topic: z.string(),
      subtopics: z.array(z.string()).optional(),
      weight: z.number().min(0).max(100).optional(),
    })).optional(),
    isActive: z.boolean().optional(),
  }),
  params: z.object({
    courseId: z.string(),
  }),
})
