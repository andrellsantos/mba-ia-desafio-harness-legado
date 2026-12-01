import { z } from 'zod'

// DATABASE_URL é opcional aqui para que quem só importa a config (serviços, testes unitários) não exija
// banco; repositories/prisma.ts, onde o PrismaClient nasce, é quem a exige.
const schema = z.object({
  DATABASE_URL: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().default('4000'),
  JWT_SECRET: z.string().default('dev-secret'),
  AI_MODE: z.string().default('fake'),
  OPENAI_API_KEY: z.string().optional(),
  UPLOAD_DIR: z.string().default('/tmp/balcao/uploads'),
  TRIAGE_INTERVAL_MS: z.coerce.number().default(2000),
})

// Variável vazia vale como ausente (era o efeito do `||` nos fallbacks de antes).
const naoVazias = Object.entries(process.env).filter(([, valor]) => valor !== '')

export const env = schema.parse(Object.fromEntries(naoVazias))
