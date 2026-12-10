import * as dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';

// Load backend/.env if present (and not in isolated test mode) without overriding platform env vars
if (process.env.NODE_ENV !== 'test') {
  const candidateEnvPaths = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'backend/.env'),
    path.resolve(__dirname, '../../.env'),
    path.resolve(__dirname, '../../../.env'),
  ];
  const existingEnvPath = candidateEnvPaths.find((candidate) => fs.existsSync(candidate));
  if (existingEnvPath) {
    dotenv.config({ path: existingEnvPath });
  }
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().max(65535).default(5000),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
  TRUST_PROXY: z
    .string()
    .optional()
    .transform((val) => val === 'true' || val === '1'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required.'),
  DIRECT_URL: z.string().min(1, 'DIRECT_URL is required for Prisma schema operations.'),

  CLIENT_URL: z.string().min(1).default('http://localhost:3000'),
  CORS_ORIGIN_REGEX: z.string().optional().default(''),
  API_URL: z.string().optional().default(''),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters.'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters.'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),

  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_EMBEDDING_MODEL: z.string().trim().min(1).default('gemini-embedding-001'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(12000),

  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().email().optional().or(z.literal('')).default(''),

  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  SLA_CRITICAL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  SLA_HIGH_HOURS: z.coerce.number().int().min(1).max(720).default(72),
  SLA_MEDIUM_HOURS: z.coerce.number().int().min(1).max(2160).default(168),
  SLA_LOW_HOURS: z.coerce.number().int().min(1).max(4320).default(336),
  SLA_WARNING_FRACTION: z.coerce.number().min(0.1).max(0.95).default(0.75),
  SLA_ESCALATION_INTERVAL_HOURS: z.coerce.number().int().min(1).max(720).default(24),
  NOTIFICATION_WORKER_INTERVAL_MS: z.coerce.number().int().min(10000).max(3600000).default(60000),
}).superRefine((values, ctx) => {
  if (values.NODE_ENV !== 'production') return;
  if (!values.RESEND_API_KEY) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['RESEND_API_KEY'], message: 'RESEND_API_KEY is required in production.' });
  }
  if (!values.EMAIL_FROM) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['EMAIL_FROM'], message: 'EMAIL_FROM is required in production.' });
  }
  if (values.CLIENT_URL.split(',').some((origin) => /localhost|127\.0\.0\.1/i.test(origin))) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['CLIENT_URL'], message: 'Production CLIENT_URL cannot include localhost.' });
  }
});

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  isTest: boolean;
  port: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  trustProxy: boolean;
  databaseUrl: string;
  directUrl: string;
  clientUrls: string[];
  corsOriginRegex: RegExp | null;
  apiUrl: string;
  jwt: {
    secret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
  };
  geminiApiKey: string;
  ai: { model: string; embeddingModel: string; timeoutMs: number };
  resendApiKey: string;
  emailFrom: string;
  cloudinary: {
    cloudName: string;
    apiKey: string;
    apiSecret: string;
    isConfigured: boolean;
  };
  sla: { lowHours: number; mediumHours: number; highHours: number; criticalHours: number; warningFraction: number; escalationIntervalHours: number; workerIntervalMs: number };
}

function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

export function loadConfig(rawEnv: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid backend environment configuration: ${issues}`);
  }

  const data = parsed.data;
  const clientUrls = data.CLIENT_URL.split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  let corsOriginRegex: RegExp | null = null;
  if (data.CORS_ORIGIN_REGEX && data.CORS_ORIGIN_REGEX.trim().length > 0) {
    try {
      corsOriginRegex = new RegExp(data.CORS_ORIGIN_REGEX.trim());
    } catch {
      throw new Error('Invalid CORS_ORIGIN_REGEX pattern in environment configuration.');
    }
  }

  const isCloudinaryConfigured =
    Boolean(data.CLOUDINARY_CLOUD_NAME) &&
    data.CLOUDINARY_CLOUD_NAME !== 'your-cloudinary-cloud-name' &&
    Boolean(data.CLOUDINARY_API_KEY) &&
    data.CLOUDINARY_API_KEY !== 'your-cloudinary-api-key' &&
    Boolean(data.CLOUDINARY_API_SECRET) &&
    data.CLOUDINARY_API_SECRET !== 'your-cloudinary-api-secret';

  const isProduction = data.NODE_ENV === 'production';

  return {
    nodeEnv: data.NODE_ENV,
    isProduction,
    isTest: data.NODE_ENV === 'test',
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    trustProxy: data.TRUST_PROXY || isProduction,
    databaseUrl: data.DATABASE_URL,
    directUrl: data.DIRECT_URL,
    clientUrls,
    corsOriginRegex,
    apiUrl: data.API_URL ? normalizeOrigin(data.API_URL) : `http://localhost:${data.PORT}`,
    jwt: {
      secret: data.JWT_SECRET,
      refreshSecret: data.JWT_REFRESH_SECRET,
      accessExpiresIn: data.JWT_ACCESS_EXPIRES_IN,
      refreshExpiresIn: data.JWT_REFRESH_EXPIRES_IN,
    },
    geminiApiKey: data.GEMINI_API_KEY,
    ai: {
      model: data.GEMINI_MODEL,
      embeddingModel: data.GEMINI_EMBEDDING_MODEL,
      timeoutMs: data.AI_REQUEST_TIMEOUT_MS,
    },
    resendApiKey: data.RESEND_API_KEY,
    emailFrom: data.EMAIL_FROM,
    cloudinary: {
      cloudName: data.CLOUDINARY_CLOUD_NAME,
      apiKey: data.CLOUDINARY_API_KEY,
      apiSecret: data.CLOUDINARY_API_SECRET,
      isConfigured: isCloudinaryConfigured,
    },
    sla: {
      lowHours: data.SLA_LOW_HOURS,
      mediumHours: data.SLA_MEDIUM_HOURS,
      highHours: data.SLA_HIGH_HOURS,
      criticalHours: data.SLA_CRITICAL_HOURS,
      warningFraction: data.SLA_WARNING_FRACTION,
      escalationIntervalHours: data.SLA_ESCALATION_INTERVAL_HOURS,
      workerIntervalMs: data.NOTIFICATION_WORKER_INTERVAL_MS,
    },
  };
}

export const env: AppConfig = loadConfig();
