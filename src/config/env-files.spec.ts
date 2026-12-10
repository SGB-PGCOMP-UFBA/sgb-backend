import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { getMetadataStorage } from 'class-validator'
import { parse } from 'dotenv'
import { describe, expect, it } from 'vitest'
import { assertE2eServer } from '@/common/database/seeds/e2e-environment.util'
import { EnvironmentVariables, validate } from './env.validation'

function readEnvFile(name: string): Record<string, string> {
  return parse(readFileSync(resolve(process.cwd(), name), 'utf8'))
}

function sortedKeys(values: Record<string, unknown>): string[] {
  return Object.keys(values).sort()
}

const contractKeys = [
  ...new Set(
    getMetadataStorage()
      .getTargetValidationMetadatas(EnvironmentVariables, '', true, false)
      .map((metadata) => metadata.propertyName)
  )
].sort()

const example = readEnvFile('.env.example')
const e2eExample = readEnvFile('.env.e2e.example')

// Uma variável do `.env.example` que falta no `.env.e2e.example` derruba a API do e2e.
describe('modelos de env versionados', () => {
  it('quando o .env.example ganha ou perde uma variável, o .env.e2e.example acompanha', () => {
    expect(sortedKeys(e2eExample)).toEqual(sortedKeys(example))
  })

  it('quando o contrato do env.validation muda, o .env.example acompanha', () => {
    expect(sortedKeys(example)).toEqual(contractKeys)
  })

  it('quando lido como está, o .env.e2e.example passa na validação do env', () => {
    expect(() => validate(e2eExample)).not.toThrow()
  })

  it('quando lido como está, o .env.e2e.example passa nas travas do e2e (banco e SMTP locais, banco _e2e)', () => {
    expect(() => assertE2eServer(e2eExample)).not.toThrow()
  })
})
