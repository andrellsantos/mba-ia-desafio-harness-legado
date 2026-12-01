import { describe, expect, it } from 'vitest'
import { HealthService } from './health-service'

describe('HealthService', () => {
  it('resolve quando o banco responde e propaga a falha quando não', async () => {
    await expect(new HealthService({ ping: async () => {} }).check()).resolves.toBeUndefined()
    const down = new HealthService({ ping: async () => Promise.reject(new Error('fora')) })
    await expect(down.check()).rejects.toThrow('fora')
  })
})
