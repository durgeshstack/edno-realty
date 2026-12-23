import { z } from 'zod';
import {
  COMMUNICATION_CHANNELS,
  COMMUNICATION_DIRECTIONS,
  COMMUNICATION_ENTITY_TYPES,
  COMMUNICATION_STATUSES,
} from '@real-estate/shared';

export const cityCommunicationsListQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  channel: z.enum([...COMMUNICATION_CHANNELS, 'all']).optional().default('all'),
  direction: z.enum([...COMMUNICATION_DIRECTIONS, 'all']).optional().default('all'),
  entity_type: z.enum([...COMMUNICATION_ENTITY_TYPES, 'all']).optional().default('all'),
  entity_id: z.coerce.number().int().positive().optional(),
  user_id: z.coerce.number().int().positive().optional(),
  status: z.enum([...COMMUNICATION_STATUSES, 'all']).optional().default('all'),
  date_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  date_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  has_recording: z.enum(['true', 'false', 'all']).optional().default('all'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
  sort_by: z.enum(['created_at', 'duration', 'channel']).optional().default('created_at'),
  sort_order: z.enum(['asc', 'desc']).optional().default('desc'),
});

export type CityCommunicationsListQueryInput = z.infer<typeof cityCommunicationsListQuerySchema>;
