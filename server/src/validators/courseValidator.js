import { z } from 'zod'

export const createCourseSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1, 'Subject name is required').max(200),
    syllabusText: z.string().trim().min(1, 'Syllabus text is required').max(50000),
    code: z.string().trim().max(20).optional(),
    description: z.string().trim().max(2000).optional(),
    syllabus: z.array(z.object({
      topic: z.string(),
      subtopics: z.array(z.string()).optional(),
      weight: z.number().min(0).max(100).optional(),
    })).optional(),
  }),
})

export const updateCourseSchema = z.object({
  body: z.object({
    name: z.string().trim().min(1).max(200).optional(),
    syllabusText: z.string().trim().min(1).max(50000).optional(),
    code: z.string().trim().max(20).optional(),
    description: z.string().trim().max(2000).optional(),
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
