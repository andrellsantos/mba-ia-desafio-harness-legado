import { HealthRepository } from '../repositories/health-repository'

export class HealthService {
  constructor(private repo: HealthRepository) {}

  /** Rejeita se o banco não responde. */
  check() {
    return this.repo.ping()
  }
}
