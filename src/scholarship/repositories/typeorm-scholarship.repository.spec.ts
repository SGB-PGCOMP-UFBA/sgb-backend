import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { IsNull, Not } from 'typeorm'
import {
  createQueryBuilderMock,
  createRepositoryMock
} from '@/common/testing/repository.mock'
import { ScholarshipStatusEnum } from '@/scholarship/utils/scholarship-status.util'
import { ScholarshipFilters } from '@/scholarship/scholarship-filters.interface'
import { TypeOrmScholarshipRepository } from './typeorm-scholarship.repository'

describe('TypeOrmScholarshipRepository', () => {
  let typeorm: ReturnType<typeof createRepositoryMock>
  let queryBuilder: ReturnType<typeof createQueryBuilderMock>
  let repository: TypeOrmScholarshipRepository

  beforeEach(() => {
    typeorm = createRepositoryMock()
    queryBuilder = createQueryBuilderMock([])
    typeorm.createQueryBuilder.mockReturnValue(queryBuilder)
    repository = new TypeOrmScholarshipRepository(typeorm)
  })

  it('findAllWithRelations carrega agência, matrícula, aluno e orientador', async () => {
    await repository.findAllWithRelations()

    expect(typeorm.find).toHaveBeenCalledWith({
      relations: [
        'agency',
        'enrollment',
        'enrollment.student',
        'enrollment.advisor'
      ]
    })
  })

  it('findByIdWithRelations busca a bolsa pelo id com agência, alocação, matrícula e pessoas', async () => {
    await repository.findByIdWithRelations(5)

    expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
      'scholarship.allocation',
      'allocation'
    )
    expect(queryBuilder.leftJoinAndSelect).toHaveBeenCalledWith(
      'enrollment.student',
      'student'
    )
    expect(queryBuilder.where).toHaveBeenCalledWith('scholarship.id = :id', {
      id: 5
    })
    expect(queryBuilder.getOne).toHaveBeenCalled()
  })

  it.each([
    [{ student_id: 7 }, 'enrollment.student_id = :value', 7],
    [{ advisor_id: 10 }, 'enrollment.advisor_id = :value', 10]
  ] as const)(
    'findAllByOwner filtra pela pessoa da matrícula (%o), da bolsa mais recente para a mais antiga',
    async (owner, where, value) => {
      await repository.findAllByOwner(owner)

      expect(queryBuilder.where).toHaveBeenCalledWith(where, { value })
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'scholarship.scholarship_starts_at',
        'DESC'
      )
    }
  )

  it('findByIdAndEnrollmentId filtra pelo par bolsa + matrícula', async () => {
    await repository.findByIdAndEnrollmentId(900, 42)

    expect(typeorm.findOneBy).toHaveBeenCalledWith({
      id: 900,
      enrollment_id: 42
    })
  })

  it('findDuplicateForUpdate ignora a própria bolsa, para salvar sem mudar os dados dela', async () => {
    const criteria = {
      exclude_id: 900,
      enrollment_id: 42,
      agency_id: 1,
      allocation_id: 2,
      salary: 2100,
      scholarship_starts_at: '2026-03-01',
      scholarship_ends_at: '2027-02-28'
    }

    await repository.findDuplicateForUpdate(criteria)

    expect(typeorm.findOneBy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: Not(900),
        enrollment_id: 42,
        extension_ends_at: IsNull()
      })
    )
  })

  it('findAllEndingOn compara a data efetiva de término com o dia informado', async () => {
    await repository.findAllEndingOn('2026-09-20')

    expect(queryBuilder.where).toHaveBeenCalledWith(
      expect.stringContaining('GREATEST')
    )
    expect(queryBuilder.setParameter).toHaveBeenCalledWith(
      'today',
      '2026-09-20'
    )
  })

  it('findDuplicateForCreate trata o nome livre nulo como IS NULL', async () => {
    await repository.findDuplicateForCreate({
      enrollment_id: 42,
      agency_id: 1,
      custom_agency_name: null,
      allocation_id: 2,
      salary: 2100,
      scholarship_starts_at: '2026-03-01',
      scholarship_ends_at: '2027-02-28'
    })

    expect(typeorm.findOneBy).toHaveBeenCalledWith(
      expect.objectContaining({ custom_agency_name: IsNull() })
    )
  })

  describe('countInstitutionalOccupyingSlotByEnrollment', () => {
    it('conta só as bolsas vigentes da matrícula que não são de OUTRAS', async () => {
      await repository.countInstitutionalOccupyingSlotByEnrollment(42)

      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        'scholarship.agency',
        'agency'
      )
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'scholarship.enrollment_id = :enrollmentId',
        { enrollmentId: 42 }
      )
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining('GREATEST')
      )
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'UPPER(agency.name) != :otherAgencyName',
        { otherAgencyName: 'OUTRAS' }
      )
      expect(queryBuilder.getCount).toHaveBeenCalled()
    })

    it('quando pedido, exclui a própria bolsa da contagem', async () => {
      await repository.countInstitutionalOccupyingSlotByEnrollment(42, 900)

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'scholarship.id != :excludingScholarshipId',
        { excludingScholarshipId: 900 }
      )
    })
  })

  describe('countAllocatedSlots', () => {
    it('filtra por programa e só conta bolsas que ocupam vaga', async () => {
      await repository.countAllocatedSlots({ program: 'MESTRADO' })

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'enrollment.enrollment_program = :program',
        { program: 'MESTRADO' }
      )
      expect(queryBuilder.where).toHaveBeenCalledWith(
        expect.stringContaining('GREATEST')
      )
    })

    it('quando pedido, exclui a própria bolsa da contagem', async () => {
      await repository.countAllocatedSlots({
        program: 'MESTRADO',
        excludingScholarshipId: 900
      })

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'scholarship.id != :excludingScholarshipId',
        { excludingScholarshipId: 900 }
      )
    })

    it('sem agência, não filtra por agência', async () => {
      await repository.countAllocatedSlots({ program: 'MESTRADO' })

      const criterios = queryBuilder.andWhere.mock.calls.map(
        (call: unknown[]) => call[0]
      )
      expect(criterios).not.toContain('scholarship.agency_id = :agencyId')
    })
  })

  describe('countByProgramAndYear', () => {
    it('sem agência, não junta a tabela de agência', async () => {
      await repository.countByProgramAndYear()

      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        'scholarship.enrollment',
        'enrollment'
      )
      expect(queryBuilder.innerJoin).not.toHaveBeenCalledWith(
        'scholarship.agency',
        'agency'
      )
    })

    it('com agência, junta e filtra por ela', async () => {
      await repository.countByProgramAndYear('CAPES')

      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        'scholarship.agency',
        'agency'
      )
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'agency.name= :agencyName',
        { agencyName: 'CAPES' }
      )
    })
  })

  it.each([[ScholarshipStatusEnum.ON_GOING], [ScholarshipStatusEnum.FINISHED]])(
    'countByAgencyForProgramAndStatus aplica o predicado do status pedido (%s)',
    async (status) => {
      await repository.countByAgencyForProgramAndStatus('MESTRADO', status)

      expect(queryBuilder.where).toHaveBeenCalledWith(expect.any(String))
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'enrollment.enrollment_program = :course',
        { course: 'MESTRADO' }
      )
    }
  )

  describe('countAsReportBetweenDates', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 9, 3, 12))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('quando o período já terminou, deriva o status no último dia do período', async () => {
      await repository.countAsReportBetweenDates({
        start_period: '2021-01-01',
        end_period: '2024-12-31'
      })

      expect(queryBuilder.setParameter).toHaveBeenCalledWith(
        'today',
        '2024-12-31'
      )
    })

    it('quando o período ainda não terminou, deriva o status em hoje', async () => {
      await repository.countAsReportBetweenDates({
        start_period: '2023-01-01',
        end_period: '2026-12-31'
      })

      expect(queryBuilder.setParameter).toHaveBeenCalledWith(
        'today',
        '2026-10-03'
      )
    })

    it('traz só bolsas já iniciadas no dia de referência e que terminam, com prorrogação, depois do início do período', async () => {
      await repository.countAsReportBetweenDates({
        start_period: '2023-01-01',
        end_period: '2026-12-31'
      })

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'scholarship.scholarship_starts_at <= CAST(:today AS date)'
      )
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringMatching(/GREATEST.*>= CAST\(:searchStart AS date\)/),
        { searchStart: '2023-01-01' }
      )
    })

    it('conta como prorrogada, por modalidade, a bolsa cuja prorrogação começou até o dia de referência, mesmo que já tenha terminado', async () => {
      await repository.countAsReportBetweenDates({
        start_period: '2021-01-01',
        end_period: '2024-12-31'
      })

      const [columns]: [string[]] = queryBuilder.select.mock.calls[0]

      for (const [program, alias] of [
        ['MESTRADO', 'extended_masters_count'],
        ['DOUTORADO', 'extended_phd_count']
      ]) {
        const column = columns.find((c) => c.endsWith(`AS ${alias}`))
        expect(column).toBeDefined()
        expect(column).toContain(`enrollment.enrollment_program = '${program}'`)
        expect(column).toContain(
          'scholarship.extension_ends_at > scholarship.scholarship_ends_at'
        )
        expect(column).toContain(
          'scholarship.scholarship_ends_at < CAST(:today AS date)'
        )
      }
    })
  })

  describe('countAsReportBetweenDates sem datas', () => {
    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date(2026, 9, 3, 12))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('sem datas, considera o período completo: deriva o status em hoje e não limita o início', async () => {
      await repository.countAsReportBetweenDates({})

      expect(queryBuilder.setParameter).toHaveBeenCalledWith(
        'today',
        '2026-10-03'
      )
      expect(queryBuilder.andWhere).not.toHaveBeenCalled()
    })

    it('só com o fim, deriva o status no fim e não limita o início', async () => {
      await repository.countAsReportBetweenDates({
        end_period: '2024-12-31'
      })

      expect(queryBuilder.setParameter).toHaveBeenCalledWith(
        'today',
        '2024-12-31'
      )
      expect(queryBuilder.andWhere).not.toHaveBeenCalled()
    })
  })

  describe('findAllForReport', () => {
    it('com o período completo, traz toda bolsa que esteve nele: começa até o fim e termina, com prorrogação, depois do início', async () => {
      await repository.findAllForReport({
        startDay: '2024-01-01',
        endDay: '2024-12-31'
      })

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'scholarship.scholarship_starts_at <= CAST(:endDay AS date)',
        { endDay: '2024-12-31' }
      )
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringMatching(/GREATEST.*>= CAST\(:startDay AS date\)/),
        { startDay: '2024-01-01' }
      )
    })

    it('sem nenhum filtro, traz todas as bolsas, desde a primeira até a mais recente', async () => {
      await repository.findAllForReport({})

      expect(queryBuilder.andWhere).not.toHaveBeenCalled()
      expect(queryBuilder.where).not.toHaveBeenCalled()
    })

    it('sem start_period, não limita o início: traz as bolsas desde a primeira até o fim informado', async () => {
      await repository.findAllForReport({ endDay: '2024-12-31' })

      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1)
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(':endDay'),
        { endDay: '2024-12-31' }
      )
    })

    it('sem end_period, não limita o fim: traz as bolsas do início informado até a mais recente', async () => {
      await repository.findAllForReport({ startDay: '2024-01-01' })

      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1)
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(':startDay'),
        { startDay: '2024-01-01' }
      )
    })

    it('com a matrícula, filtra as bolsas dela', async () => {
      await repository.findAllForReport({ enrollmentNumber: '2023102480' })

      expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1)
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'enrollment.enrollment_number = :enrollmentNumber',
        { enrollmentNumber: '2023102480' }
      )
    })

    it('não filtra pelo status de hoje, então inclui as bolsas já finalizadas ou ainda não iniciadas', async () => {
      await repository.findAllForReport({
        startDay: '2020-01-01',
        endDay: '2020-12-31',
        enrollmentNumber: '2023102480'
      })

      expect(queryBuilder.setParameter).not.toHaveBeenCalledWith(
        'today',
        expect.anything()
      )
    })

    it('seleciona só os campos do JSON da integração externa (nome, matrícula, agência, programa e datas da bolsa), ordenados pelo nome do aluno', async () => {
      await repository.findAllForReport({})

      expect(queryBuilder.select).toHaveBeenCalledWith([
        'student.name AS student_name',
        'enrollment.enrollment_number AS enrollment_number',
        'agency.name AS agency_name',
        'enrollment.enrollment_program AS enrollment_program',
        'scholarship.scholarship_starts_at AS scholarship_starts_at',
        'scholarship.scholarship_ends_at AS scholarship_ends_at',
        'scholarship.extension_ends_at AS extension_ends_at'
      ])
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('student.name', 'ASC')
    })
  })

  describe('findDistinctStudentEmails', () => {
    it('devolve só a coluna de e-mail, sem repetir', async () => {
      typeorm.createQueryBuilder.mockReturnValue(
        createQueryBuilderMock([{ email: 'a@ufba.br' }, { email: 'b@ufba.br' }])
      )

      await expect(
        repository.findDistinctStudentEmails({} as ScholarshipFilters)
      ).resolves.toEqual(['a@ufba.br', 'b@ufba.br'])
    })

    it('ignora os filtros com valor ALL', async () => {
      await repository.findDistinctStudentEmails({
        agencyName: 'ALL',
        allocationName: 'ALL',
        programName: 'ALL',
        advisorName: 'ALL'
      } as ScholarshipFilters)

      expect(queryBuilder.andWhere).not.toHaveBeenCalled()
    })

    it('aplica os filtros informados', async () => {
      await repository.findDistinctStudentEmails({
        agencyName: 'CAPES'
      } as ScholarshipFilters)

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'agency.name LIKE :agencyName',
        { agencyName: '%CAPES%' }
      )
    })
  })

  it('update persiste as mudanças junto do id', async () => {
    await repository.update(900, { salary: 2100 })

    expect(typeorm.save).toHaveBeenCalledWith({ id: 900, salary: 2100 })
  })

  it('updateFields faz UPDATE direto, sem carregar a entidade', async () => {
    await repository.updateFields(900, { salary: 2100 })

    expect(typeorm.update).toHaveBeenCalledWith({ id: 900 }, { salary: 2100 })
    expect(typeorm.save).not.toHaveBeenCalled()
  })

  it('deleteById faz soft delete e devolve a quantidade de linhas marcadas', async () => {
    typeorm.softDelete.mockResolvedValue({ affected: 1 })

    await expect(repository.deleteById(900)).resolves.toBe(1)
    expect(typeorm.softDelete).toHaveBeenCalledWith(900)
    expect(typeorm.delete).not.toHaveBeenCalled()
  })
})
