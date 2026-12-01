import { createApp } from './http/app'
import { env } from './config/env'
import { PrismaHealthRepository } from './repositories/health-repository'
import { PrismaStatsRepository } from './repositories/stats-repository'
import { HealthService } from './services/health-service'
import { StatsService } from './services/stats-service'

const app = createApp({
  healthService: new HealthService(new PrismaHealthRepository()),
  statsService: new StatsService(new PrismaStatsRepository()),
})

const port = env.PORT

app.listen(port, () => {
  console.log(`API rodando em http://localhost:${port}`)
})
