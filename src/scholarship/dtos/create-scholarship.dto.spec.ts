import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { describe, expect, it } from 'vitest'
import { CreateScholarshipDto } from './create-scholarship.dto'

const BASE = {
  student_email: 'aluno@ufba.br',
  enrollment_number: '2024123456',
  agency_name: 'CAPES',
  allocation_name: 'REMOTO',
  scholarship_starts_at: '2026-01-01',
  scholarship_ends_at: '2027-12-31'
}

async function parse(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateScholarshipDto, { ...BASE, ...body })
  const errors = await validate(dto)
  return { dto, errors: errors.map((error) => error.property) }
}

describe('CreateScholarshipDto', () => {
  it('quando a agência é institucional, não exige o nome livre', async () => {
    const { errors } = await parse({})

    expect(errors).toEqual([])
  })

  it('quando a agência é OUTRAS com nome, aceita e tira os espaços das pontas', async () => {
    const { dto, errors } = await parse({
      agency_name: 'OUTRAS',
      custom_agency_name: '  Projeto Petrobras  '
    })

    expect(errors).toEqual([])
    expect(dto.custom_agency_name).toBe('Projeto Petrobras')
  })

  it('quando a agência chega em minúsculas, ainda exige o nome de OUTRAS', async () => {
    const { errors } = await parse({ agency_name: 'outras' })

    expect(errors).toEqual(['custom_agency_name'])
  })

  it.each([undefined, '', '   '])(
    'quando a agência é OUTRAS sem nome (%o), recusa',
    async (custom) => {
      const { errors } = await parse({
        agency_name: 'OUTRAS',
        custom_agency_name: custom
      })

      expect(errors).toEqual(['custom_agency_name'])
    }
  )

  it.each(['FUNDECT', 'FAPITEC/SE', 'Fundação Araucária', 'a'.repeat(30)])(
    'quando a sigla tem até 30 caracteres (%s), aceita',
    async (custom) => {
      const { errors } = await parse({
        agency_name: 'OUTRAS',
        custom_agency_name: custom
      })

      expect(errors).toEqual([])
    }
  )

  it('quando a sigla passa de 30 caracteres, recusa', async () => {
    const { errors } = await parse({
      agency_name: 'OUTRAS',
      custom_agency_name: 'a'.repeat(31)
    })

    expect(errors).toEqual(['custom_agency_name'])
  })

  it.each([undefined, null, '   '])(
    'quando falta a sigla de OUTRAS (%o), a primeira mensagem pede a sigla',
    async (custom) => {
      const dto = plainToInstance(CreateScholarshipDto, {
        ...BASE,
        agency_name: 'OUTRAS',
        custom_agency_name: custom
      })
      const [error] = await validate(dto)

      expect(Object.values(error.constraints ?? {})[0]).toBe(
        'Informe a sigla da agência para bolsas de OUTRAS (ex.: FUNDECT, FAPEMA, FAPERJ).'
      )
    }
  )

  it('quando a sigla passa do limite, explica em português', async () => {
    const dto = plainToInstance(CreateScholarshipDto, {
      ...BASE,
      agency_name: 'OUTRAS',
      custom_agency_name: 'A'.repeat(31)
    })
    const [error] = await validate(dto)

    expect(Object.values(error.constraints ?? {})[0]).toBe(
      'A sigla da agência deve ter no máximo 30 caracteres.'
    )
  })
})
