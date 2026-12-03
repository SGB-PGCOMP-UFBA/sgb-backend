import { describe, expect, it } from 'vitest'
import {
  formatAgencyLabel,
  isInstitutionalAgency,
  reportAgencyName
} from './agency-kind.util'

describe('isInstitutionalAgency', () => {
  it.each(['CAPES', 'CNPQ', 'FAPESB'])('%s é institucional', (name) => {
    expect(isInstitutionalAgency(name)).toBe(true)
  })

  it.each(['OUTRAS', 'outras', ' Outras '])(
    '"%s" é bolsa de projeto, não institucional',
    (name) => {
      expect(isInstitutionalAgency(name)).toBe(false)
    }
  )
})

describe('formatAgencyLabel', () => {
  it('quando é OUTRAS com nome informado, junta os dois', () => {
    expect(formatAgencyLabel('OUTRAS', 'Projeto Petrobras')).toBe(
      'OUTRAS – Projeto Petrobras'
    )
  })

  it.each([null, undefined, '', '   '])(
    'quando é OUTRAS sem nome (%o), mostra só a agência',
    (custom) => {
      expect(formatAgencyLabel('OUTRAS', custom)).toBe('OUTRAS')
    }
  )

  it('quando é institucional, ignora o nome livre', () => {
    expect(formatAgencyLabel('CAPES', 'Projeto X')).toBe('CAPES')
  })
})

describe('reportAgencyName', () => {
  it('quando é OUTRAS com nome informado, usa o nome real da agência', () => {
    expect(reportAgencyName('OUTRAS', ' Projeto Petrobras ')).toBe(
      'Projeto Petrobras'
    )
  })

  it.each([null, undefined, '', '   '])(
    'quando é OUTRAS sem nome (%o), mantém OUTRAS',
    (custom) => {
      expect(reportAgencyName('OUTRAS', custom)).toBe('OUTRAS')
    }
  )

  it('quando é institucional, mantém o nome da agência', () => {
    expect(reportAgencyName('CAPES', 'Projeto X')).toBe('CAPES')
  })
})
