import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).default('postgresql://postgres:postgres@localhost:5432/krikbuzz_live?schema=public'),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  JWT_SECRET: z.string().min(8).default('dev-secret-change-in-production'),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  NANOGPT_API_KEY: z.string().optional().default(''),
  NANOGPT_BASE_URL: z.string().default('https://nano-gpt.com/api/v1'),
  AI_MODEL: z.string().default('openai/gpt-4o-mini'),
});

export const env = envSchema.parse(process.env);
