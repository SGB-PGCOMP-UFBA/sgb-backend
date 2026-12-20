import { Logger } from '@nestjs/common'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  makeAdmin,
  makeAgency,
  makeEnrollment,
  makeScholarship,
  makeStudent
} from '@/common/testing/factories'
import { ScholarshipMonthlyReportService } from './scholarship-monthly-report.service'

const PRIMEIRO_DIA_DO_MES = new Date(2026, 8, 1, 7, 0, 0)

function buildScholarship(
  id: number,
  studentName: string,
  endsAt: string,
  overrides: Record<string, unknown> = {}
) {
  return makeScholarship({
    id,
    scholarship_ends_at: endsAt,
    extension_ends_at: null,
    agency: makeAgency({ name: 'CAPES' }),
    enrollment: makeEnrollment({
      enrollment_program: 'MESTRADO',
      student: makeStudent({ id, name: studentName })
    }),
    ...overrides
  })
}

describe('ScholarshipMonthlyReportService', () => {
  let scholarshipRepository: {
    findAllEndingBetween: ReturnType<typeof vi.fn>
  }
  let userRepository: { findAllByType: ReturnType<typeof vi.fn> }
  let emailService: { sendEmail: ReturnType<typeof vi.fn> }
  let service: ScholarshipMonthlyReportService
  let loggerLog: ReturnType<typeof vi.spyOn>
  let loggerError: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    loggerLog = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
    loggerError = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => {})

    vi.useFakeTimers()
    vi.setSystemTime(PRIMEIRO_DIA_DO_MES)

    scholarshipRepository = {
      findAllEndingBetween: vi.fn().mockResolvedValue([])
    }
    userRepository = {
      findAllByType: vi.fn().mockResolvedValue([makeAdmin()])
    }
    emailService = { sendEmail: vi.fn().mockResolvedValue(undefined) }

    service = new ScholarshipMonthlyReportService(
      userRepository as never,
      emailService as never,
      scholarshipRepository as never
    )
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('consulta o intervalo do mês corrente', async () => {
    await service.notifyAdminsAboutScholarshipsEndingThisMonth()

    expect(scholarshipRepository.findAllEndingBetween).toHaveBeenCalledWith(
      '2026-09-01',
      '2026-09-30'
    )
  })

  it('não envia nada quando nenhuma bolsa encerra no mês', async () => {
    await service.notifyAdminsAboutScholarshipsEndingThisMonth()

    expect(userRepository.findAllByType).not.toHaveBeenCalled()
    expect(emailService.sendEmail).not.toHaveBeenCalled()
  })

  it('envia um e-mail por admin com a tabela das bolsas do mês', async () => {
    scholarshipRepository.findAllEndingBetween.mockResolvedValue([
      buildScholarship(1, 'Maria Souza', '2026-09-10'),
      buildScholarship(2, 'João Lima', '2026-09-25')
    ])
    userRepository.findAllByType.mockResolvedValue([
      makeAdmin({ id: 3, name: 'Carlos Lima', email: 'carlos@ufba.br' }),
      makeAdmin({ id: 4, name: 'Ana Dias', email: 'ana@ufba.br' })
    ])

    await service.notifyAdminsAboutScholarshipsEndingThisMonth()

    expect(userRepository.findAllByType).toHaveBeenCalledWith('ADMIN')
    expect(emailService.sendEmail).toHaveBeenCalledTimes(2)

    const [primeiro] = emailService.sendEmail.mock.calls[0]

    expect(primeiro.to).toBe('carlos@ufba.br')
    expect(primeiro.template).toBe('notify-admin-scholarships-ending')
    expect(primeiro.subject).toBe('Bolsas encerrando em setembro de 2026')
    expect(primeiro.context).toMatchObject({
      name: 'Carlos Lima',
      monthLabel: 'setembro de 2026',
      total: 2,
      scholarships: [
        {
          studentName: 'Maria Souza',
          agencyName: 'CAPES',
          program: 'MESTRADO',
          endsAt: '10/09/2026'
        },
        {
          studentName: 'João Lima',
          agencyName: 'CAPES',
          program: 'MESTRADO',
          endsAt: '25/09/2026'
        }
      ]
    })
  })

  it('usa a data de prorrogação quando a bolsa foi estendida', async () => {
    scholarshipRepository.findAllEndingBetween.mockResolvedValue([
      buildScholarship(1, 'Maria Souza', '2026-08-10', {
        extension_ends_at: new Date(2026, 8, 20)
      })
    ])

    await service.notifyAdminsAboutScholarshipsEndingThisMonth()

    const [enviado] = emailService.sendEmail.mock.calls[0]

    expect(enviado.context.scholarships[0].endsAt).toBe('20/09/2026')
  })

  it('quando a bolsa é de OUTRAS, mostra a agência junto com o nome livre', async () => {
    scholarshipRepository.findAllEndingBetween.mockResolvedValue([
      buildScholarship(1, 'Maria Souza', '2026-09-10', {
        agency: makeAgency({ name: 'OUTRAS' }),
        custom_agency_name: 'Projeto Petrobras'
      })
    ])

    await service.notifyAdminsAboutScholarshipsEndingThisMonth()

    const [enviado] = emailService.sendEmail.mock.calls[0]
    expect(enviado.context.scholarships[0].agencyName).toBe(
      'OUTRAS – Projeto Petrobras'
    )
  })

  describe('resultado do envio', () => {
    beforeEach(() => {
      scholarshipRepository.findAllEndingBetween.mockResolvedValue([
        buildScholarship(1, 'Maria Souza', '2026-09-10'),
        buildScholarship(2, 'João Lima', '2026-09-25')
      ])
      userRepository.findAllByType.mockResolvedValue([
        makeAdmin({ id: 3, name: 'Carlos Lima', email: 'carlos@ufba.br' }),
        makeAdmin({ id: 4, name: 'Ana Dias', email: 'ana@ufba.br' }),
        makeAdmin({ id: 5, name: 'Rita Melo', email: 'rita@ufba.br' })
      ])
    })

    it('pede ao EmailService que propague a falha de envio', async () => {
      await service.notifyAdminsAboutScholarshipsEndingThisMonth()

      for (const [, options] of emailService.sendEmail.mock.calls) {
        expect(options).toEqual({ throwOnError: true })
      }
    })

    it('quando todos os envios dão certo, registra os enviados sem erro', async () => {
      await service.notifyAdminsAboutScholarshipsEndingThisMonth()

      expect(loggerLog).toHaveBeenCalledWith(
        'Monthly report with [2] scholarships: [3] admins sent, [0] failed.'
      )
      expect(loggerError).not.toHaveBeenCalled()
    })

    it('quando um envio falha, os demais admins ainda recebem e o resumo sai como erro', async () => {
      emailService.sendEmail
        .mockResolvedValueOnce(undefined)
        .mockRejectedValueOnce(new Error('SMTP indisponível'))
        .mockResolvedValueOnce(undefined)

      await service.notifyAdminsAboutScholarshipsEndingThisMonth()

      expect(emailService.sendEmail).toHaveBeenCalledTimes(3)
      expect(loggerError).toHaveBeenCalledWith(
        'Monthly report with [2] scholarships: [2] admins sent, [1] failed.'
      )
    })

    it('quando todos os envios falham, o resumo sai como erro com zero enviados', async () => {
      emailService.sendEmail.mockRejectedValue(new Error('SMTP indisponível'))

      await expect(
        service.notifyAdminsAboutScholarshipsEndingThisMonth()
      ).resolves.toBeUndefined()

      expect(loggerError).toHaveBeenCalledWith(
        'Monthly report with [2] scholarships: [0] admins sent, [3] failed.'
      )
      expect(loggerLog).not.toHaveBeenCalledWith(
        expect.stringContaining('sent,')
      )
    })
  })
})
