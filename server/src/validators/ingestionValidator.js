import { z } from 'zod'

export const triggerIngestionSchema = z.object({
  body: z.object({
    documentIds: z.array(z.string()).min(1),
  }),
})
