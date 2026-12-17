import { describe, expect, it } from 'vitest'
import type { CapesScholarshipRow } from '@/capes-validation/capes-validation-report.interface'
import {
  makeAgency,
  makeEnrollment,
  makeScholarship,
  makeStudent
} from '@/common/testing/factories'
import { compareWithSystem } from './capes-comparison.util'

const TODAY = '2025-06-01'
const ANA_TAX_ID = '52998224725'
const BIA_TAX_ID = '11144477735'

const capes = makeAgency({ id: 1, name: 'CAPES' })
const cnpq = makeAgency({ id: 2, name: 'CNPQ' })

function scholarshipOf(
  id: number,
  taxId: string | null,
  overrides: Record<string, unknown> = {},
  program = 'MESTRADO'
) {
  return makeScholarship({
    id,
    agency: capes,
    scholarship_starts_at: '2024-03-01',
    scholarship_ends_at: '2026-02-28',
    extension_ends_at: null,
    enrollment: makeEnrollment({
      enrollment_program: program,
      student: makeStudent({ name: `Aluno ${id}`, tax_id: taxId })
    }),
    ...overrides
  })
}

function row(
  overrides: Partial<CapesScholarshipRow> = {}
): CapesScholarshipRow {
  return {
    line: 2,
    student_name: 'Ana Souza',
    tax_id: ANA_TAX_ID,
    agency: 'CAPES',
    program: 'MESTRADO',
    starts_at: { day: '2024-03-01', precision: 'day' },
    ends_at: { day: '2026-02-28', precision: 'day' },
    period: '01/03/2024 a 28/02/2026',
    ...overrides
  }
}

function compare(
  rows: CapesScholarshipRow[],
  scholarships: ReturnType<typeof scholarshipOf>[]
) {
  return compareWithSystem({
    totalRows: rows.length,
    rows,
    ignored: [],
    scholarships,
    today: TODAY
  })
}

describe('compareWithSystem', () => {
  it('quando a linha bate em tudo com a bolsa do CPF, conta como conferida', () => {
    const report = compare([row()], [scholarshipOf(1, ANA_TAX_ID)])

    expect(report.summary).toMatchObject({
      matched: 1,
      divergent: 0,
      only_in_capes: 0,
      only_in_system: 0
    })
  })

  it('quando o CPF do sistema tem máscara, ainda casa pelo CPF normalizado', () => {
    const report = compare([row()], [scholarshipOf(1, '529.982.247-25')])

    expect(report.summary.matched).toBe(1)
  })

  it('quando o fim do sistema inclui a prorrogação, compara a CAPES com o fim prorrogado', () => {
    const report = compare(
      [row({ ends_at: { day: '2026-08-31', precision: 'day' } })],
      [scholarshipOf(1, ANA_TAX_ID, { extension_ends_at: '2026-08-31' })]
    )

    expect(report.summary.matched).toBe(1)
  })

  it('quando a CAPES traz só mês e ano, compara as datas pelo mês', () => {
    const report = compare(
      [
        row({
          starts_at: { day: '2024-03-01', precision: 'month' },
          ends_at: { day: '2026-02-28', precision: 'month' }
        })
      ],
      [
        scholarshipOf(1, ANA_TAX_ID, {
          scholarship_starts_at: '2024-03-15',
          scholarship_ends_at: '2026-02-10'
        })
      ]
    )

    expect(report.summary.matched).toBe(1)
  })

  it('quando as datas ou o nível diferem, aponta a divergência com o valor de cada lado', () => {
    const report = compare(
      [
        row({
          ends_at: { day: '2026-03-31', precision: 'day' },
          program: 'DOUTORADO'
        })
      ],
      [scholarshipOf(1, ANA_TAX_ID)]
    )

    expect(report.divergent).toEqual([
      expect.objectContaining({
        system: expect.objectContaining({ id: 1 }),
        differences: [
          { field: 'ends_at', capes: '2026-03-31', system: '2026-02-28' },
          { field: 'program', capes: 'DOUTORADO', system: 'MESTRADO' }
        ]
      })
    ])
  })

  it('quando ninguém no sistema tem o CPF, a linha fica só na CAPES', () => {
    const report = compare(
      [row({ tax_id: BIA_TAX_ID })],
      [scholarshipOf(1, ANA_TAX_ID)]
    )

    expect(report.only_in_capes).toEqual([
      expect.objectContaining({
        reason: 'Nenhum estudante com este CPF tem bolsa no sistema.'
      })
    ])
  })

  it('quando o estudante só tem bolsa de outra agência, a linha fica só na CAPES', () => {
    const report = compare(
      [row()],
      [scholarshipOf(1, ANA_TAX_ID, { agency: cnpq })]
    )

    expect(report.only_in_capes[0].reason).toBe(
      'O estudante não tem bolsa CAPES no sistema.'
    )
  })

  it('quando a bolsa do sistema é de outro período, não vira divergência: a linha fica só na CAPES', () => {
    const report = compare(
      [
        row({
          program: 'DOUTORADO',
          starts_at: { day: '2026-03-01', precision: 'day' },
          ends_at: { day: '2030-02-28', precision: 'day' }
        })
      ],
      [scholarshipOf(1, ANA_TAX_ID, { scholarship_ends_at: '2026-02-28' })]
    )

    expect(report.summary.divergent).toBe(0)
    expect(report.only_in_capes[0].reason).toBe(
      'Nenhuma bolsa do estudante no sistema cobre este período.'
    )
  })

  it('quando o estudante tem duas bolsas, cada linha casa com a bolsa certa', () => {
    const report = compare(
      [
        row({ line: 2 }),
        row({
          line: 3,
          program: 'DOUTORADO',
          starts_at: { day: '2026-03-01', precision: 'day' },
          ends_at: { day: '2030-02-28', precision: 'day' }
        })
      ],
      [
        scholarshipOf(
          2,
          ANA_TAX_ID,
          {
            scholarship_starts_at: '2026-03-01',
            scholarship_ends_at: '2030-02-28'
          },
          'DOUTORADO'
        ),
        scholarshipOf(1, ANA_TAX_ID)
      ]
    )

    expect(report.summary.matched).toBe(2)
  })

  it('quando a mesma bolsa aparece duas vezes no arquivo, ignora a repetição apontando a primeira linha', () => {
    const report = compare(
      [row({ line: 2 }), row({ line: 7 })],
      [scholarshipOf(1, ANA_TAX_ID)]
    )

    expect(report.summary.matched).toBe(1)
    expect(report.ignored).toEqual([
      {
        line: 7,
        student_name: 'Ana Souza',
        reason: 'A linha repete a linha 2.'
      }
    ])
  })

  it('quando o arquivo não diz a agência, casa com qualquer bolsa do estudante', () => {
    const report = compare(
      [row({ agency: null })],
      [scholarshipOf(1, ANA_TAX_ID, { agency: cnpq })]
    )

    expect(report.summary.matched).toBe(1)
  })

  it('quando uma bolsa CAPES vigente não aparece no arquivo, lista só no sistema', () => {
    const report = compare(
      [row()],
      [
        scholarshipOf(1, ANA_TAX_ID),
        scholarshipOf(2, BIA_TAX_ID),
        scholarshipOf(3, null),
        scholarshipOf(4, BIA_TAX_ID, { agency: cnpq }),
        scholarshipOf(5, BIA_TAX_ID, {
          scholarship_starts_at: '2020-03-01',
          scholarship_ends_at: '2022-02-28'
        })
      ]
    )

    expect(report.only_in_system).toEqual([
      { system: expect.objectContaining({ id: 2 }), note: null },
      {
        system: expect.objectContaining({ id: 3 }),
        note: 'O estudante não tem CPF cadastrado, então nenhuma linha do arquivo pode corresponder a esta bolsa.'
      }
    ])
  })

  it('quando junta tudo, conferidas, divergentes, só na CAPES e ignoradas somam o total de linhas', () => {
    const report = compareWithSystem({
      totalRows: 4,
      rows: [
        row({ line: 2 }),
        row({ line: 3, tax_id: BIA_TAX_ID, program: 'DOUTORADO' }),
        row({ line: 4, tax_id: '39053344705' })
      ],
      ignored: [{ line: 5, student_name: 'Caio', reason: 'O CPF está vazio.' }],
      scholarships: [
        scholarshipOf(1, ANA_TAX_ID),
        scholarshipOf(2, BIA_TAX_ID)
      ],
      today: TODAY
    })

    const { total_rows, matched, divergent, only_in_capes, ignored } =
      report.summary
    expect(matched + divergent + only_in_capes + ignored).toBe(total_rows)
    expect(report.summary).toMatchObject({
      matched: 1,
      divergent: 1,
      only_in_capes: 1,
      ignored: 1
    })
  })
})
