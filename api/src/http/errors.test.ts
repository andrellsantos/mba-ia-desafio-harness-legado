import { NextFunction, Request, Response } from 'express'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DomainError, DomainErrorCode } from '../domain/errors'
import { errorHandler, HttpError } from './errors'

function run(err: unknown) {
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis() }
  errorHandler(err, {} as Request, res as unknown as Response, (() => {}) as NextFunction)
  return res
}

describe('errorHandler', () => {
  afterEach(() => vi.restoreAllMocks())

  const casos: [DomainErrorCode, number][] = [
    ['validation_error', 422],
    ['forbidden', 403],
    ['not_found', 404],
    ['invalid_transition', 409],
    ['file_too_large', 413],
    ['unsupported_type', 415],
  ]

  it.each(casos)('traduz DomainError %s para %i', (code, status) => {
    const res = run(new DomainError(code, 'mensagem'))
    expect(res.status).toHaveBeenCalledWith(status)
    expect(res.json).toHaveBeenCalledWith({ error: code, message: 'mensagem' })
  })

  it('mantém o status do HttpError', () => {
    const res = run(new HttpError(401, 'unauthorized', 'Token inválido'))
    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'unauthorized', message: 'Token inválido' })
  })

  it('responde 500 internal_error para erro genérico', () => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const res = run(new Error('boom'))
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({ error: 'internal_error', message: 'Erro interno' })
  })
})
