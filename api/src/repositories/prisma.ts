import { PrismaClient } from '@prisma/client'
import { env } from '../config/env'

if (!env.DATABASE_URL) throw new Error('DATABASE_URL é obrigatória')

export const prisma = new PrismaClient({
  datasources: { db: { url: env.DATABASE_URL } },
  log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
})
