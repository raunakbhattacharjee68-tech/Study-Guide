import { z } from 'zod'

export const documentQuerySchema = z.object({
  query: z.object({
    courseId: z.string().optional(),
    type: z.enum(['notes', 'pyq', 'syllabus', 'reference']).optional(),
    page: z.coerce.number().min(1).default(1),
    limit: z.coerce.number().min(1).max(100).default(20),
  }),
})
