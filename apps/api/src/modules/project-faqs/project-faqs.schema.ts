import { z } from 'zod';

export const projectIdParamSchema = z.object({
  projectId: z.coerce.number().int().positive(),
});

export const faqIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const createQuestionSchema = z.object({
  asker_name: z.string().trim().min(2, 'Please enter your name').max(120),
  asker_email: z.string().trim().email('Please enter a valid email address').max(160),
  asker_mobile: z.string().trim().max(20).nullable().optional(),
  question: z.string().trim().min(8, 'Question must be at least 8 characters').max(1000),
});

export const answerFaqSchema = z.object({
  answer: z.string().trim().min(3, 'Answer must be at least 3 characters').max(3000),
  is_public: z.boolean().optional().default(true),
});

export const updateFaqSchema = z.object({
  answer: z.string().trim().min(3).max(3000).optional(),
  status: z.enum(['pending', 'answered', 'hidden']).optional(),
  is_public: z.boolean().optional(),
});

export const listFaqsQuerySchema = z.object({
  status: z.enum(['all', 'pending', 'answered', 'hidden']).optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type AnswerFaqInput = z.infer<typeof answerFaqSchema>;
export type UpdateFaqInput = z.infer<typeof updateFaqSchema>;
export type ListFaqsQuery = z.infer<typeof listFaqsQuerySchema>;
