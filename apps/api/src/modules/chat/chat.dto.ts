import { z } from 'zod';

export const StartSessionDto = z.object({
  profileId: z.string().uuid(),
  widgetId: z.string().uuid().optional(),
});

export const PostMessageDto = z.object({
  sessionId: z.string().uuid(),
  message: z.string().min(1).max(4000),
  stream: z.boolean().default(false),
});
