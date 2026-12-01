import { prisma } from './prisma'

export interface HealthRepository {
  ping(): Promise<void>
}

export class PrismaHealthRepository implements HealthRepository {
  async ping() {
    await prisma.$queryRaw`SELECT 1`
  }
}
