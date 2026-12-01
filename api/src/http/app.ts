import express from 'express'
import cors from 'cors'
import { healthRoutes } from './routes/health'
import authRoutes from './routes/auth'
import ticketRoutes from './routes/tickets'
import attachmentRoutes from './routes/attachments'
import { statsRoutes } from './routes/stats'
import { HealthService } from '../services/health-service'
import { StatsService } from '../services/stats-service'
import { env } from '../config/env'
import { errorHandler, notFoundHandler } from './errors'

export type AppDeps = {
  healthService: HealthService
  statsService: StatsService
}

export function createApp(deps: AppDeps) {
  const app = express()

  app.use(cors({ origin: env.CORS_ORIGIN }))
  app.use(express.json())

  app.use('/api/health', healthRoutes(deps.healthService))
  app.use('/api/auth', authRoutes)
  app.use('/api/tickets', ticketRoutes)
  app.use('/api/attachments', attachmentRoutes)
  app.use('/api/stats', statsRoutes(deps.statsService))

  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
