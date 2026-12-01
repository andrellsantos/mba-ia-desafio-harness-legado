import { describe, expect, it } from 'vitest'
import { StatsService } from './stats-service'
import { GroupCount } from '../repositories/stats-repository'

const repo = (status: GroupCount[] = [], category: GroupCount[] = [], priority: GroupCount[] = []) => ({
  countByStatus: async () => status,
  countByCategory: async () => category,
  countByPriority: async () => priority,
})

describe('StatsService', () => {
  it('devolve todas as chaves zeradas sem chamados', async () => {
    expect(await new StatsService(repo()).get()).toEqual({
      byStatus: { open: 0, in_progress: 0, resolved: 0 },
      byCategory: { billing: 0, technical: 0, account: 0, other: 0, untriaged: 0 },
      byPriority: { low: 0, medium: 0, high: 0, urgent: 0, untriaged: 0 },
    })
  })

  it('conta categoria e prioridade nulas como untriaged', async () => {
    const stats = await new StatsService(
      repo([{ value: 'open', count: 2 }], [{ value: null, count: 1 }, { value: 'billing', count: 3 }], [{ value: null, count: 4 }]),
    ).get()
    expect(stats.byStatus.open).toBe(2)
    expect(stats.byCategory).toMatchObject({ billing: 3, untriaged: 1 })
    expect(stats.byPriority.untriaged).toBe(4)
  })
})
