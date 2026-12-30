import { z } from 'zod';

export const projectIdParamSchema = z.object({
  projectId: z.coerce.number().int().positive(),
});

export const builderIdParamSchema = z.object({
  builderId: z.coerce.number().int().positive(),
});

export const tokenParamSchema = z.object({
  token: z.string().trim().min(10).max(120),
});

export const reviewIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const starRating = z.coerce
  .number()
  .int()
  .min(1, 'Rating must be between 1 and 5')
  .max(5, 'Rating must be between 1 and 5');

export const submitReviewSchema = z.object({
  project_rating: starRating,
  amenities_rating: starRating,
  builder_rating: starRating,
  service_rating: starRating,
  comment: z.string().trim().max(2000).nullable().optional(),
});

export const moderateReviewSchema = z.object({
  status: z.enum(['published', 'hidden']),
});

export const listAdminReviewsQuerySchema = z.object({
  status: z.enum(['all', 'published', 'hidden']).optional().default('all'),
  reviewer_type: z.enum(['all', 'customer', 'partner']).optional().default('all'),
  project_id: z.coerce.number().int().positive().optional(),
});

export type SubmitReviewInput = z.infer<typeof submitReviewSchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuerySchema>;
