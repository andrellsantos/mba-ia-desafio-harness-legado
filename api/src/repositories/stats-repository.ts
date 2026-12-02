import { prisma } from './prisma'

export type GroupCount = { value: string | null; count: number }

export interface StatsRepository {
  countByStatus(): Promise<GroupCount[]>
  countByCategory(): Promise<GroupCount[]>
  countByPriority(): Promise<GroupCount[]>
}

class PrismaStatsRepository implements StatsRepository {
  async countByStatus() {
    const rows = await prisma.ticket.groupBy({ by: ['status'], _count: { _all: true } })
    return rows.map((r) => ({ value: r.status, count: r._count._all }))
  }

  async countByCategory() {
    const rows = await prisma.ticket.groupBy({ by: ['category'], _count: { _all: true } })
    return rows.map((r) => ({ value: r.category, count: r._count._all }))
  }

  async countByPriority() {
    const rows = await prisma.ticket.groupBy({ by: ['priority'], _count: { _all: true } })
    return rows.map((r) => ({ value: r.priority, count: r._count._all }))
  }
}

export const statsRepository = new PrismaStatsRepository()
