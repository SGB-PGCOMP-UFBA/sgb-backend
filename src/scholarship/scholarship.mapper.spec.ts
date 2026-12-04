import { describe, expect, it } from 'vitest'
import { StatusEnum } from '@/common/enums/status.enum'
import {
  makeAgency,
  makeAllocation,
  makeScholarship
} from '@/common/testing/factories'
import { ScholarshipMapper } from './scholarship.mapper'

function reportRow(
  agencyName: string,
  status: string,
  mastersCount: unknown,
  phdCount: unknown,
  extendedMastersCount: unknown = 0,
  extendedPhdCount: unknown = 0
) {
  return {
    agency_name: agencyName,
    status,
    masters_count: mastersCount,
    phd_count: phdCount,
    extended_masters_count: extendedMastersCount,
    extended_phd_count: extendedPhdCount
  }
}

function findAgency(report: unknown[], agencyName: string) {
  return report.find((item: any) => item.agencyName === agencyName) as Record<
    string,
    any
  >
}

describe('ScholarshipMapper.forFilter', () => {
  it.each([
    ['ON_GOING', StatusEnum.ON_GOING],
    ['EXTENDED', StatusEnum.EXTENDED],
    ['FINISHED', StatusEnum.FINISHED],
    ['INACTIVE', StatusEnum.INACTIVE],
    ['ALL', StatusEnum.ALL]
  ])(
    'quando a bolsa tem um status conhecido, traduz o status para o rótulo exibido (%s)',
    (status, label) => {
      expect(ScholarshipMapper.forFilter({ status })).toEqual({
        key: status,
        value: label
      })
    }
  )

  it('quando a bolsa está prorrogada, distingue o rótulo do de em andamento', () => {
    const onGoing = ScholarshipMapper.forFilter({ status: 'ON_GOING' })
    const extended = ScholarshipMapper.forFilter({ status: 'EXTENDED' })

    expect(extended.value).not.toBe(onGoing.value)
    expect(extended.value).toContain(onGoing.value)
  })
})

describe('ScholarshipMapper.simplified', () => {
  it('quando a bolsa é simplificada, expõe só os vínculos e o status, sem valores nem vigência', () => {
    const simplified = ScholarshipMapper.simplified(makeScholarship())

    expect(Object.keys(simplified).sort()).toEqual([
      'agency_id',
      'allocation_id',
      'created_at',
      'custom_agency_name',
      'enrollment_id',
      'id',
      'status',
      'updated_at'
    ])
  })

  it('quando a bolsa é simplificada, não expõe o salário', () => {
    const simplified = ScholarshipMapper.simplified(
      makeScholarship()
    ) as Record<string, unknown>

    expect(simplified.salary).toBeUndefined()
  })

  it('quando a bolsa é de OUTRAS, expõe o nome livre da agência', () => {
    const simplified = ScholarshipMapper.simplified(
      makeScholarship({ custom_agency_name: 'Projeto Petrobras' })
    )

    expect(simplified.custom_agency_name).toBe('Projeto Petrobras')
  })
})

describe('ScholarshipMapper.detailed', () => {
  it('quando a bolsa é detalhada, acrescenta vigência e salário sem perder os campos do simplified', () => {
    const scholarship = makeScholarship({
      extension_ends_at: '2026-08-31'
    })

    expect(ScholarshipMapper.detailed(scholarship)).toEqual({
      id: 100,
      agency_id: 1,
      custom_agency_name: null,
      allocation_id: 2,
      enrollment_id: 42,
      status: 'ON_GOING',
      created_at: scholarship.created_at,
      updated_at: scholarship.updated_at,
      scholarship_starts_at: scholarship.scholarship_starts_at,
      scholarship_ends_at: scholarship.scholarship_ends_at,
      extension_ends_at: scholarship.extension_ends_at,
      salary: 2100
    })
  })

  it.each([
    ['string vinda do driver', '2024-03-01'],
    ['objeto Date', new Date('2024-03-01T00:00:00.000Z')]
  ])(
    'quando a data de início chega crua do banco, repassa o valor sem converter (%s)',
    (_, value) => {
      const detailed = ScholarshipMapper.detailed(
        makeScholarship({ scholarship_starts_at: value as never })
      )

      expect(detailed.scholarship_starts_at).toBe(value)
    }
  )

  it('quando a bolsa não foi prorrogada, mantém nula a data de prorrogação', () => {
    expect(
      ScholarshipMapper.detailed(makeScholarship()).extension_ends_at
    ).toBeNull()
  })
})

describe('ScholarshipMapper.detailedWithRelations', () => {
  it('quando a matrícula vem carregada, achata aluno e orientador a partir dela', () => {
    const withRelations = ScholarshipMapper.detailedWithRelations(
      makeScholarship({ agency: makeAgency(), allocation: makeAllocation() })
    )

    expect(withRelations.enrollment).toMatchObject({
      id: 42,
      enrollment_number: '2024123456'
    })
    expect(withRelations.student).toMatchObject({ email: 'aluno@ufba.br' })
    expect(withRelations.advisor).toMatchObject({
      email: 'orientadora@ufba.br'
    })
  })

  it('quando a agência e a alocação vêm carregadas, embute as duas sem as cotas de vagas', () => {
    const agency = makeAgency({ description: 'Agência federal' })
    const allocation = makeAllocation()

    const withRelations = ScholarshipMapper.detailedWithRelations(
      makeScholarship({ agency, allocation })
    )

    expect(withRelations.agency).toEqual({
      id: 1,
      name: 'CAPES',
      description: 'Agência federal',
      created_at: agency.created_at,
      updated_at: agency.updated_at
    })
    expect(withRelations.allocation).toEqual({
      id: 2,
      name: 'REMOTO',
      created_at: allocation.created_at,
      updated_at: allocation.updated_at
    })
  })

  it('quando nenhuma relação veio carregada, devolve null para cada uma delas', () => {
    const withRelations = ScholarshipMapper.detailedWithRelations(
      makeScholarship({
        agency: undefined,
        allocation: undefined,
        enrollment: undefined
      })
    )

    expect(withRelations.agency).toBeNull()
    expect(withRelations.allocation).toBeNull()
    expect(withRelations.enrollment).toBeNull()
    expect(withRelations.student).toBeNull()
    expect(withRelations.advisor).toBeNull()
  })

  it('quando a bolsa não tem alocação vinculada, ainda a lista com a agência preenchida', () => {
    const withRelations = ScholarshipMapper.detailedWithRelations(
      makeScholarship({
        allocation_id: null,
        allocation: null,
        agency: makeAgency()
      })
    )

    expect(withRelations.allocation).toBeNull()
    expect(withRelations.agency).not.toBeNull()
  })
})

describe('ScholarshipMapper.detailedWithRelations com bolsa de OUTRAS', () => {
  it('devolve o nome livre ao lado da agência', () => {
    const withRelations = ScholarshipMapper.detailedWithRelations(
      makeScholarship({
        agency: makeAgency({ id: 4, name: 'OUTRAS' }),
        custom_agency_name: 'Projeto Petrobras'
      })
    )

    expect(withRelations.agency?.name).toBe('OUTRAS')
    expect(withRelations.custom_agency_name).toBe('Projeto Petrobras')
  })
})

describe('ScholarshipMapper.detailedWithFullRelations', () => {
  it('quando a bolsa é detalhada dentro da matrícula, não repete matrícula, aluno nem orientador', () => {
    const withFullRelations = ScholarshipMapper.detailedWithFullRelations(
      makeScholarship({ agency: makeAgency(), allocation: makeAllocation() })
    )

    expect(Object.keys(withFullRelations).sort()).toEqual([
      'agency',
      'allocation',
      'created_at',
      'custom_agency_name',
      'extension_ends_at',
      'id',
      'salary',
      'scholarship_ends_at',
      'scholarship_starts_at',
      'status',
      'updated_at'
    ])
  })

  it('quando agência e alocação não vieram carregadas, devolve null para as duas', () => {
    const withFullRelations = ScholarshipMapper.detailedWithFullRelations(
      makeScholarship({ agency: undefined, allocation: undefined })
    )

    expect(withFullRelations.agency).toBeNull()
    expect(withFullRelations.allocation).toBeNull()
  })
})

describe('ScholarshipMapper.countOnGoingScholarshipsGroupingByAgencyForCourse', () => {
  it('quando há contagens de vários cursos e agências, indexa por curso e depois por agência', () => {
    const result =
      ScholarshipMapper.countOnGoingScholarshipsGroupingByAgencyForCourse([
        { course_name: 'MESTRADO', agency_name: 'CAPES', count: '5' },
        { course_name: 'MESTRADO', agency_name: 'CNPQ', count: '2' },
        { course_name: 'DOUTORADO', agency_name: 'CAPES', count: '3' }
      ])

    expect(result).toEqual({
      MESTRADO: { CAPES: { count: 5 }, CNPQ: { count: 2 } },
      DOUTORADO: { CAPES: { count: 3 } }
    })
  })

  it('quando não há bolsa vigente, devolve objeto vazio', () => {
    expect(
      ScholarshipMapper.countOnGoingScholarshipsGroupingByAgencyForCourse([])
    ).toEqual({})
  })

  it('quando a mesma agência aparece em dois cursos, não mistura as contagens', () => {
    const result =
      ScholarshipMapper.countOnGoingScholarshipsGroupingByAgencyForCourse([
        { course_name: 'MESTRADO', agency_name: 'CAPES', count: '5' },
        { course_name: 'DOUTORADO', agency_name: 'CAPES', count: '3' }
      ])

    expect(result['MESTRADO']['CAPES'].count).toBe(5)
    expect(result['DOUTORADO']['CAPES'].count).toBe(3)
  })
})

describe('ScholarshipMapper.countScholarshipsGroupingByStatusForAgency', () => {
  it('quando há contagens de vários status, agrupa por status debaixo do nome da agência', () => {
    const result = ScholarshipMapper.countScholarshipsGroupingByStatusForAgency(
      [
        { status: 'ON_GOING', count: '8' },
        { status: 'EXTENDED', count: '2' },
        { status: 'FINISHED', count: '21' }
      ],
      'CAPES'
    )

    expect(result).toEqual({
      CAPES: {
        ON_GOING: { count: 8 },
        EXTENDED: { count: 2 },
        FINISHED: { count: 21 }
      }
    })
  })

  it('quando a agência tem bolsas em andamento e prorrogadas, mantém os dois status separados', () => {
    const result = ScholarshipMapper.countScholarshipsGroupingByStatusForAgency(
      [
        { status: 'ON_GOING', count: '8' },
        { status: 'EXTENDED', count: '2' }
      ],
      'CNPQ'
    )

    expect(Object.keys(result['CNPQ'])).toEqual(['ON_GOING', 'EXTENDED'])
  })
})

describe('ScholarshipMapper.countScholarshipsGroupingByCourseAndYear', () => {
  it('quando há bolsas em vários anos, indexa mestrado e doutorado por ano de início da bolsa', () => {
    const result = ScholarshipMapper.countScholarshipsGroupingByCourseAndYear([
      { year: '2023', masters_count: '4', phd_count: '2' },
      { year: '2024', masters_count: '6', phd_count: '3' }
    ])

    expect(result).toEqual({
      2023: { MESTRADO: 4, DOUTORADO: 2 },
      2024: { MESTRADO: 6, DOUTORADO: 3 }
    })
  })

  it.each([
    ['null', null],
    ['undefined', undefined]
  ])(
    'quando a soma de um dos programas vem vazia, zera o programa sem bolsa (%s)',
    (_, empty) => {
      const result = ScholarshipMapper.countScholarshipsGroupingByCourseAndYear(
        [{ year: '2024', masters_count: '6', phd_count: empty }]
      )

      expect(result['2024']).toEqual({ MESTRADO: 6, DOUTORADO: 0 })
    }
  )

  it('quando a soma de um programa vem como "0", devolve o número 0 e não a string', () => {
    const result = ScholarshipMapper.countScholarshipsGroupingByCourseAndYear([
      { year: '2024', masters_count: '0', phd_count: '3' }
    ])

    expect(result['2024']).toEqual({ MESTRADO: 0, DOUTORADO: 3 })
  })

  it('quando não há bolsa em nenhum ano, devolve objeto vazio', () => {
    expect(
      ScholarshipMapper.countScholarshipsGroupingByCourseAndYear([])
    ).toEqual({})
  })
})

describe('ScholarshipMapper.countAllScholarshipsGroupingBetweenDates', () => {
  const AGENCIES = ['CAPES', 'CNPQ', 'FAPESB', 'OUTRAS']

  const report = (rows: ReturnType<typeof reportRow>[], agencies = AGENCIES) =>
    ScholarshipMapper.countAllScholarshipsGroupingBetweenDates(
      rows as any,
      agencies
    )

  it('quando não há dados no período, devolve todas as agências do banco zeradas, na ordem recebida', () => {
    const result = report([])

    expect(result.map((item) => item.agencyName)).toEqual(AGENCIES)
    expect(result[0]).toEqual({
      agencyName: 'CAPES',
      scholarshipsTotal: 0,
      totalMasters: 0,
      totalPhd: 0,
      onGoingCount: { masters: 0, phd: 0 },
      extendedCount: { masters: 0, phd: 0 },
      finishedCount: { masters: 0, phd: 0 }
    })
  })

  it('não usa lista fixa de agências: só aparecem as que vieram do banco', () => {
    const result = report([], ['FAPESB'])

    expect(result.map((item) => item.agencyName)).toEqual(['FAPESB'])
  })

  it('não devolve mais o balde de ativas, que só repetia o total', () => {
    const [capes] = report([reportRow('CAPES', 'ON_GOING', 1, 1)])

    expect(capes).not.toHaveProperty('activeCount')
  })

  it('quando uma linha traz agência que não veio do banco, cria a agência no fim com os demais baldes zerados', () => {
    const result = report([reportRow('FUNDAÇÃO X', 'FINISHED', 2, 1)])
    const fundacao = findAgency(result, 'FUNDAÇÃO X')

    expect(result.map((item) => item.agencyName)).toEqual([
      ...AGENCIES,
      'FUNDAÇÃO X'
    ])
    expect(fundacao.finishedCount).toEqual({ masters: 2, phd: 1 })
    expect(fundacao.onGoingCount).toEqual({ masters: 0, phd: 0 })
    expect(fundacao.scholarshipsTotal).toBe(3)
  })

  it.each([
    ['FINISHED', 'finishedCount'],
    ['ON_GOING', 'onGoingCount'],
    ['EXTENDED', 'onGoingCount']
  ])(
    'quando a linha do relatório tem um status real, joga as contagens no balde daquele status (%s, %s)',
    (status, bucket) => {
      const capes = findAgency(
        report([reportRow('CAPES', status, 3, 2)]),
        'CAPES'
      )

      expect(capes[bucket]).toEqual({ masters: 3, phd: 2 })
      expect(capes.totalMasters).toBe(3)
      expect(capes.totalPhd).toBe(2)
    }
  )

  it('quando as somas chegam como string do driver, converte para número antes de totalizar', () => {
    const capes = findAgency(
      report([
        reportRow('CAPES', 'ON_GOING', '3', '2'),
        reportRow('CAPES', 'FINISHED', '1', '4')
      ]),
      'CAPES'
    )

    expect(capes.totalMasters).toBe(4)
    expect(capes.totalPhd).toBe(6)
    expect(capes.scholarshipsTotal).toBe(10)
  })

  it('quando a mesma agência tem várias linhas de status, acumula as contagens em cada balde', () => {
    const cnpq = findAgency(
      report([
        reportRow('CNPQ', 'ON_GOING', 2, 1),
        reportRow('CNPQ', 'EXTENDED', 1, 0, 1, 0),
        reportRow('CNPQ', 'FINISHED', 5, 3, 2, 1)
      ]),
      'CNPQ'
    )

    expect(cnpq.onGoingCount).toEqual({ masters: 3, phd: 1 })
    expect(cnpq.extendedCount).toEqual({ masters: 3, phd: 1 })
    expect(cnpq.finishedCount).toEqual({ masters: 5, phd: 3 })
    expect(cnpq.totalMasters).toBe(8)
    expect(cnpq.totalPhd).toBe(4)
  })

  it('o total geral fecha com em andamento + finalizadas, sem somar as prorrogadas de novo', () => {
    const capes = findAgency(
      report([
        reportRow('CAPES', 'ON_GOING', 7, 5),
        reportRow('CAPES', 'EXTENDED', 1, 2, 1, 2),
        reportRow('CAPES', 'FINISHED', 2, 1, 1, 0)
      ]),
      'CAPES'
    )
    const buckets = [capes.onGoingCount, capes.finishedCount]
    const sum = (key: 'masters' | 'phd') =>
      buckets.reduce((acc, bucket) => acc + bucket[key], 0)

    expect(capes.totalMasters).toBe(sum('masters'))
    expect(capes.totalPhd).toBe(sum('phd'))
    expect(capes.scholarshipsTotal).toBe(18)
  })

  it('quando a bolsa foi prorrogada e terminou no período, conta como finalizada e como prorrogada', () => {
    const fapesb = findAgency(
      report([reportRow('FAPESB', 'FINISHED', 1, 0, 1, 0)]),
      'FAPESB'
    )

    expect(fapesb.finishedCount).toEqual({ masters: 1, phd: 0 })
    expect(fapesb.extendedCount).toEqual({ masters: 1, phd: 0 })
    expect(fapesb.onGoingCount).toEqual({ masters: 0, phd: 0 })
    expect(fapesb.scholarshipsTotal).toBe(1)
  })

  it('quando a prorrogação segue em curso no dia de referência, conta como em andamento e como prorrogada', () => {
    const capes = findAgency(
      report([reportRow('CAPES', 'EXTENDED', 0, 1, 0, 1)]),
      'CAPES'
    )

    expect(capes.onGoingCount).toEqual({ masters: 0, phd: 1 })
    expect(capes.extendedCount).toEqual({ masters: 0, phd: 1 })
    expect(capes.scholarshipsTotal).toBe(1)
  })

  it('quando as prorrogadas chegam como string do driver, converte para número', () => {
    const capes = findAgency(
      report([reportRow('CAPES', 'FINISHED', '2', '1', '1', '1')]),
      'CAPES'
    )

    expect(capes.extendedCount).toEqual({ masters: 1, phd: 1 })
  })

  it.each(['INACTIVE', 'ACTIVE', 'QUALQUER'])(
    'quando chega uma linha com status fora dos baldes (%s), não conta em total nenhum para não abrir diferença',
    (status) => {
      const cnpq = findAgency(
        report([
          reportRow('CNPQ', status, 1, 1),
          reportRow('CNPQ', 'ON_GOING', 2, 0)
        ]),
        'CNPQ'
      )

      expect(cnpq.scholarshipsTotal).toBe(2)
      expect(cnpq.totalMasters).toBe(2)
      expect(cnpq.totalPhd).toBe(0)
    }
  )

  it('quando há linhas de agências diferentes, não deixa uma contaminar os números da outra', () => {
    const result = report([
      reportRow('CAPES', 'ON_GOING', 3, 0),
      reportRow('CNPQ', 'ON_GOING', 1, 1)
    ])

    expect(findAgency(result, 'CAPES').scholarshipsTotal).toBe(3)
    expect(findAgency(result, 'CNPQ').scholarshipsTotal).toBe(2)
    expect(findAgency(result, 'FAPESB').scholarshipsTotal).toBe(0)
  })

  it('quando o relatório é gerado uma segunda vez, não acumula os dados da chamada anterior', () => {
    report([reportRow('CAPES', 'ON_GOING', 9, 9)])

    expect(findAgency(report([]), 'CAPES').scholarshipsTotal).toBe(0)
  })
})

describe('ScholarshipMapper.copyFilteredScholarshipsStudentsEmails', () => {
  it('quando há vários e-mails, junta todos separados por vírgula e espaço', () => {
    expect(
      ScholarshipMapper.copyFilteredScholarshipsStudentsEmails([
        'a@ufba.br',
        'b@ufba.br'
      ])
    ).toBe('a@ufba.br, b@ufba.br')
  })

  it.each([[[], '']])(
    'quando a lista de e-mails está vazia, devolve string vazia (%j)',
    (emails, esperado) => {
      expect(
        ScholarshipMapper.copyFilteredScholarshipsStudentsEmails(
          emails as string[]
        )
      ).toBe(esperado)
    }
  )

  it.each([[['a@ufba.br'], 'a@ufba.br']])(
    'quando a lista tem um único e-mail, devolve o e-mail sem separador (%j)',
    (emails, esperado) => {
      expect(
        ScholarshipMapper.copyFilteredScholarshipsStudentsEmails(
          emails as string[]
        )
      ).toBe(esperado)
    }
  )
})

describe('ScholarshipMapper.scholarshipsForReport', () => {
  it('devolve o JSON da integração externa sem o preenchimento de espaços do char(15) e com o programa legível', () => {
    const [result] = ScholarshipMapper.scholarshipsForReport([
      {
        student_name: 'Adriano Barbosa de Jesus',
        enrollment_number: '2023102480     ',
        agency_name: 'CAPES',
        enrollment_program: 'MESTRADO',
        scholarship_starts_at: null,
        scholarship_ends_at: null,
        extension_ends_at: null
      }
    ])

    expect(result).toEqual({
      student_name: 'Adriano Barbosa de Jesus',
      enrollment_number: '2023102480',
      agency_name: 'CAPES',
      program: 'Mestrado',
      scholarship_starts_at: null,
      scholarship_ends_at: null,
      extension_ends_at: null
    })
  })

  it('devolve as datas da bolsa como YYYY-MM-DD, venham do banco como Date ou como texto', () => {
    const [result] = ScholarshipMapper.scholarshipsForReport([
      {
        student_name: 'Fred',
        enrollment_number: '111',
        agency_name: 'CAPES',
        enrollment_program: 'DOUTORADO',
        scholarship_starts_at: new Date(2024, 2, 1),
        scholarship_ends_at: '2026-02-28',
        extension_ends_at: null
      }
    ])

    expect(result).toMatchObject({
      program: 'Doutorado',
      scholarship_starts_at: '2024-03-01',
      scholarship_ends_at: '2026-02-28',
      extension_ends_at: null
    })
  })
})

describe('ScholarshipMapper.summary', () => {
  it('resume a bolsa com agência, alocação, matrícula e só id e nome das pessoas', () => {
    const scholarship = makeScholarship({
      agency: makeAgency({ name: 'CAPES' }),
      allocation: makeAllocation({ name: 'REMOTO' })
    })

    const summary = ScholarshipMapper.summary(scholarship)

    expect(summary).toEqual({
      id: 100,
      status: 'ON_GOING',
      scholarship_starts_at: scholarship.scholarship_starts_at,
      scholarship_ends_at: scholarship.scholarship_ends_at,
      extension_ends_at: null,
      agency_name: 'CAPES',
      custom_agency_name: null,
      allocation_name: 'REMOTO',
      enrollment_number: '2024123456',
      enrollment_program: 'MESTRADO',
      student: { id: 7, name: 'Aluno Teste' },
      advisor: { id: 10, name: 'Orientadora Teste' }
    })
    expect(JSON.stringify(summary)).not.toContain('$2a$10$hash')
  })

  it('quando as relações não vieram carregadas, devolve null nesses campos', () => {
    const summary = ScholarshipMapper.summary(
      makeScholarship({
        agency: undefined,
        allocation: undefined,
        enrollment: undefined
      })
    )

    expect(summary).toMatchObject({
      agency_name: null,
      allocation_name: null,
      enrollment_number: null,
      student: null,
      advisor: null
    })
  })
})
