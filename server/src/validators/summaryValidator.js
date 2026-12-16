import { z } from 'zod'

export const createSummarySchema = z.object({
  body: z.object({
    courseId: z.string().min(1, 'Subject (courseId) is required'),
    mode: z.enum(['summary', 'formulas']).default('summary'),
    documentIds: z.array(z.string().min(1)).min(1, 'Select at least one PDF'),
    title: z.string().trim().max(160).optional(),
  }),
})
