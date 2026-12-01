import { GroupCount, StatsRepository } from '../repositories/stats-repository'

export type Stats = {
  byStatus: Record<string, number>
  byCategory: Record<string, number>
  byPriority: Record<string, number>
}

// Parte das chaves zeradas; valor nulo (sem triagem) conta em 'untriaged'.
function fill(base: Record<string, number>, rows: GroupCount[]) {
  rows.forEach((row) => {
    base[row.value || 'untriaged'] = row.count
  })
  return base
}

export class StatsService {
  constructor(private repo: StatsRepository) {}

  async get(): Promise<Stats> {
    const [statusRows, categoryRows, priorityRows] = await Promise.all([
      this.repo.countByStatus(),
      this.repo.countByCategory(),
      this.repo.countByPriority(),
    ])
    return {
      byStatus: fill({ open: 0, in_progress: 0, resolved: 0 }, statusRows),
      byCategory: fill({ billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 }, categoryRows),
      byPriority: fill({ low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 }, priorityRows),
    }
  }
}
