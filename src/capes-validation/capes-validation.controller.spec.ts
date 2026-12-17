import { ExecutionContext, INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { JwtAuthGuard } from '@/auth/guards/jwt-auth.guard'
import { AllExceptionsFilter } from '@/common/filters/all-exceptions.filter'
import {
  makeEnrollment,
  makeScholarship,
  makeStudent
} from '@/common/testing/factories'
import { dayFromToday } from '@/common/testing/factories'
import { ScholarshipService } from '@/scholarship/scholarship.service'
import { CapesValidationController } from './capes-validation.controller'
import { CapesValidationService } from './capes-validation.service'

const ADMIN = { userId: '3-ADMIN', role: 'ADMIN' }
const ADVISOR = { userId: '10-ADVISOR', role: 'ADVISOR' }

const HEADER =
  'Nome;Tipo de Documento;Número do Documento;IES;Nível da Bolsa;Período da Bolsa;Tipo da Bolsa;Financiador'

function brDate(day: string): string {
  const [year, month, date] = day.split('-')
  return `${date}/${month}/${year}`
}

const START = dayFromToday(-365)
const END = dayFromToday(365)

const SCHOLARSHIP = makeScholarship({
  id: 100,
  scholarship_starts_at: START,
  scholarship_ends_at: END,
  extension_ends_at: null,
  enrollment: makeEnrollment({
    student: makeStudent({ name: 'Ana Souza', tax_id: '52998224725' })
  })
})

function csvWith(...lines: string[]): Buffer {
  return Buffer.from([HEADER, ...lines].join('\n'), 'utf-8')
}

describe('CapesValidationController', () => {
  let app: INestApplication
  let loggedUser: { userId: string; role: string }
  const scholarshipService = {
    findAll: vi.fn(async () => [SCHOLARSHIP]),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn()
  }

  beforeEach(async () => {
    loggedUser = ADMIN
    vi.clearAllMocks()

    const moduleRef = await Test.createTestingModule({
      controllers: [CapesValidationController],
      providers: [
        CapesValidationService,
        { provide: ScholarshipService, useValue: scholarshipService }
      ]
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest().user = loggedUser
          return true
        }
      })
      .compile()

    app = moduleRef.createNestApplication()
    app.useGlobalFilters(new AllExceptionsFilter())
    await app.init()
  })

  afterEach(async () => {
    await app.close()
  })

  function upload(content: Buffer, fileName = 'capes.csv') {
    return request(app.getHttpServer())
      .post('/v1/capes-validation')
      .attach('file', content, fileName)
  }

  it('quando o admin envia o CSV, devolve o relatório sem gravar nada', async () => {
    const response = await upload(
      csvWith(
        `Ana Souza;CPF;529.982.247-25;UNIVERSIDADE FEDERAL DA BAHIA;Mestrado;${brDate(
          START
        )} a ${brDate(
          END
        )};Bolsa CAPES;FUND COORD DE APERFEICOAMENTO DE PESSOAL DE NIVEL SUP`,
        'Bia Lima;CPF;111.444.777-35;UNIVERSIDADE FEDERAL DO RECONCAVO DA BAHIA;Mestrado;01/03/2024 a 28/02/2026;Bolsa CAPES;FUND COORD DE APERFEICOAMENTO DE PESSOAL DE NIVEL SUP'
      )
    )

    expect(response.status).toBe(200)
    expect(response.body.summary).toEqual({
      total_rows: 2,
      matched: 1,
      divergent: 0,
      only_in_capes: 0,
      only_in_system: 0,
      ignored: 1
    })
    expect(response.body.ignored[0]).toMatchObject({
      line: 3,
      student_name: 'Bia Lima'
    })
    expect(scholarshipService.create).not.toHaveBeenCalled()
    expect(scholarshipService.update).not.toHaveBeenCalled()
    expect(scholarshipService.delete).not.toHaveBeenCalled()
  })

  it('quando o usuário é orientador sem privilégio, recusa com 403', async () => {
    loggedUser = ADVISOR

    const response = await upload(csvWith())

    expect(response.status).toBe(403)
  })

  it('quando não vem arquivo, responde 400 pedindo o CSV', async () => {
    const response = await request(app.getHttpServer()).post(
      '/v1/capes-validation'
    )

    expect(response.status).toBe(400)
    expect(response.body.message).toBe(
      'Envie o arquivo CSV exportado da CAPES.'
    )
  })

  it('quando o arquivo não é CSV, responde 400', async () => {
    const response = await upload(Buffer.from('%PDF'), 'capes.pdf')

    expect(response.status).toBe(400)
    expect(response.body.message).toBe('O arquivo precisa ser um CSV (.csv).')
  })

  it('quando faltam colunas obrigatórias, responde 400 listando as colunas', async () => {
    const response = await upload(Buffer.from('Nome;IES\nAna;UFBA'))

    expect(response.status).toBe(400)
    expect(response.body.message).toBe(
      'O arquivo não tem as colunas obrigatórias: numero_do_documento, nivel_da_bolsa, periodo_da_bolsa.'
    )
  })

  it('quando o arquivo só tem o cabeçalho, responde 400', async () => {
    const response = await upload(csvWith())

    expect(response.status).toBe(400)
    expect(response.body.message).toBe(
      'O arquivo não tem nenhuma linha de bolsa.'
    )
  })
})
