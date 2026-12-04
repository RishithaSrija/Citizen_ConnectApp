import { z } from 'zod';

export const analyzeTextSchema = z.object({
  title: z.string().trim().max(160).optional().default(''),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters long to analyze.'),
});

export const chatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.'),
  history: z
    .array(
      z.object({
        sender: z.enum(['user', 'ai', 'assistant']).optional(),
        role: z.enum(['user', 'assistant']).optional(),
        text: z.string().optional(),
        content: z.string().optional(),
      })
    )
    .optional(),
});

export const imageAnalyzeSchema = z.object({
  image: z.string().trim().min(1, 'Image content is required.'),
});
