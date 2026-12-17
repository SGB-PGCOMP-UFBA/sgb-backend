import { describe, expect, it } from 'vitest'
import {
  CsvRow,
  identifyAgency,
  isValidTaxId,
  parseCapesPeriod,
  parseCapesRow
} from './capes-row.util'

const VALID_ROW: CsvRow = {
  nome: 'Ana Souza',
  tipo_de_documento: 'CPF',
  numero_do_documento: '529.982.247-25',
  ies: 'UNIVERSIDADE FEDERAL DA BAHIA',
  nivel_da_bolsa: 'Mestrado',
  periodo_da_bolsa: '01/03/2024 a 28/02/2026',
  tipo_da_bolsa: 'Bolsa CAPES',
  financiador: 'FUND COORD DE APERFEICOAMENTO DE PESSOAL DE NIVEL SUP'
}

function reasonFor(overrides: CsvRow): string | undefined {
  return parseCapesRow({ ...VALID_ROW, ...overrides }, 5).ignored?.reason
}

describe('isValidTaxId', () => {
  it('quando os dígitos verificadores batem, aceita o CPF', () => {
    expect(isValidTaxId('52998224725')).toBe(true)
  })

  it('quando o dígito verificador não bate ou todos os dígitos são iguais, recusa o CPF', () => {
    expect(isValidTaxId('52998224724')).toBe(false)
    expect(isValidTaxId('11111111111')).toBe(false)
    expect(isValidTaxId('5299822472')).toBe(false)
  })
})

describe('parseCapesPeriod', () => {
  it('quando o período tem dia, mês e ano, guarda os dias com precisão de dia', () => {
    expect(parseCapesPeriod('01/03/2024 a 28/02/2026')).toEqual({
      starts_at: { day: '2024-03-01', precision: 'day' },
      ends_at: { day: '2026-02-28', precision: 'day' }
    })
  })

  it('quando o período tem só mês e ano, começa no dia 1 e termina no último dia do mês', () => {
    expect(parseCapesPeriod('03/2024 a 02/2028')).toEqual({
      starts_at: { day: '2024-03-01', precision: 'month' },
      ends_at: { day: '2028-02-29', precision: 'month' }
    })
  })

  it('quando a data não existe, o fim vem antes do início ou falta uma das datas, recusa o período', () => {
    expect(parseCapesPeriod('31/02/2024 a 28/02/2026')).toBeNull()
    expect(parseCapesPeriod('01/03/2026 a 28/02/2024')).toBeNull()
    expect(parseCapesPeriod('01/03/2024')).toBeNull()
  })
})

describe('identifyAgency', () => {
  it('quando o financiador é a CAPES, o CNPq ou a FAPESB, reconhece a agência', () => {
    expect(identifyAgency(VALID_ROW)).toBe('CAPES')
    expect(
      identifyAgency({
        tipo_da_bolsa: 'Bolsa de Outra Agência de Fomento',
        financiador: 'CONS NAC DE DESENVOLVIMENTO CIENTIFICO E TECNOLOGICO'
      })
    ).toBe('CNPQ')
    expect(
      identifyAgency({
        tipo_da_bolsa: 'Bolsa Declaratória',
        financiador: 'FAPESB'
      })
    ).toBe('FAPESB')
  })

  it('quando o financiador não é uma agência institucional, devolve OUTRAS', () => {
    expect(
      identifyAgency({
        tipo_da_bolsa: 'Bolsa Declaratória',
        financiador: 'FAPERJ'
      })
    ).toBe('OUTRAS')
  })

  it('quando o arquivo não traz as colunas de agência, devolve null', () => {
    expect(identifyAgency({ nome: 'Ana' })).toBeNull()
  })
})

describe('parseCapesRow', () => {
  it('quando a linha está completa, devolve a bolsa com o CPF só com dígitos', () => {
    expect(parseCapesRow(VALID_ROW, 5).row).toEqual({
      line: 5,
      student_name: 'Ana Souza',
      tax_id: '52998224725',
      agency: 'CAPES',
      program: 'MESTRADO',
      period: '01/03/2024 a 28/02/2026',
      starts_at: { day: '2024-03-01', precision: 'day' },
      ends_at: { day: '2026-02-28', precision: 'day' }
    })
  })

  it('quando a bolsa é de outra IES, ignora a linha dizendo qual é a IES', () => {
    expect(
      reasonFor({ ies: 'UNIVERSIDADE FEDERAL DO RECONCAVO DA BAHIA' })
    ).toBe(
      'A bolsa é de outra instituição (UNIVERSIDADE FEDERAL DO RECONCAVO DA BAHIA).'
    )
    expect(reasonFor({ ies: '' })).toBe('A coluna IES está vazia.')
  })

  it('quando o documento é passaporte, ignora a linha', () => {
    expect(reasonFor({ tipo_de_documento: 'Passaporte' })).toBe(
      'O documento não é um CPF (Passaporte), então não dá para identificar o estudante.'
    )
  })

  it('quando o CPF está vazio ou é inválido, ignora a linha', () => {
    expect(reasonFor({ numero_do_documento: '' })).toBe('O CPF está vazio.')
    expect(reasonFor({ numero_do_documento: '529.982.247-24' })).toBe(
      'O CPF 529.982.247-24 é inválido.'
    )
  })

  it('quando o nível não é mestrado nem doutorado, ignora a linha', () => {
    expect(reasonFor({ nivel_da_bolsa: 'Doutorado Pleno' })).toBeUndefined()
    expect(reasonFor({ nivel_da_bolsa: 'Pós-Doutorado' })).toBe(
      'O nível da bolsa "Pós-Doutorado" não é mestrado nem doutorado.'
    )
    expect(reasonFor({ nivel_da_bolsa: 'Graduação' })).toBe(
      'O nível da bolsa "Graduação" não é mestrado nem doutorado.'
    )
    expect(reasonFor({ nivel_da_bolsa: '' })).toBe(
      'O nível da bolsa está vazio.'
    )
  })

  it('quando o período é ilegível, ignora a linha mostrando o período', () => {
    expect(reasonFor({ periodo_da_bolsa: 'março de 2024' })).toBe(
      'O período da bolsa "março de 2024" não está no formato "dd/mm/aaaa a dd/mm/aaaa".'
    )
  })
})
