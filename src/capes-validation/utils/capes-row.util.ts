import type {
  CapesDate,
  CapesProgram,
  CapesScholarshipRow,
  IgnoredRow
} from '@/capes-validation/capes-validation-report.interface'

export const REQUIRED_COLUMNS = [
  'ies',
  'nome',
  'numero_do_documento',
  'nivel_da_bolsa',
  'periodo_da_bolsa'
] as const

/**
 * Só as linhas destas IES entram na comparação. A exportação da CAPES traz
 * bolsas de outras instituições do mesmo programa de fomento.
 */
export const ACCEPTED_IES = ['UNIVERSIDADE FEDERAL DA BAHIA', 'UFBA']

export type CsvRow = Record<string, string>

export type RowParseResult =
  | { row: CapesScholarshipRow; ignored?: never }
  | { row?: never; ignored: IgnoredRow }

export function normalizeText(value: string | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

export function normalizeTaxId(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '')
}

export function isValidTaxId(taxId: string): boolean {
  if (!/^\d{11}$/.test(taxId) || /^(\d)\1{10}$/.test(taxId)) return false

  const checkDigit = (length: number) => {
    const sum = taxId
      .slice(0, length)
      .split('')
      .reduce(
        (total, digit, index) => total + Number(digit) * (length + 1 - index),
        0
      )
    const rest = (sum * 10) % 11
    return rest === 10 ? 0 : rest
  }

  return (
    checkDigit(9) === Number(taxId[9]) && checkDigit(10) === Number(taxId[10])
  )
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function toDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  const isReal =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day

  return isReal ? `${year}-${pad(month)}-${pad(day)}` : null
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/**
 * `dd/mm/aaaa` ou `mm/aaaa`. Sem o dia, o início vira o dia 1 e o fim vira
 * o último dia do mês, como fazia a importação antiga.
 */
export function parseCapesDate(
  value: string,
  position: 'start' | 'end'
): CapesDate | null {
  const full = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim())
  if (full) {
    const day = toDay(Number(full[3]), Number(full[2]), Number(full[1]))
    return day ? { day, precision: 'day' } : null
  }

  const monthOnly = /^(\d{1,2})\/(\d{4})$/.exec(value.trim())
  if (!monthOnly) return null

  const month = Number(monthOnly[1])
  const year = Number(monthOnly[2])
  if (month < 1 || month > 12) return null

  const day = position === 'start' ? 1 : lastDayOfMonth(year, month)
  return { day: toDay(year, month, day) as string, precision: 'month' }
}

export function parseCapesPeriod(
  period: string
): { starts_at: CapesDate; ends_at: CapesDate } | null {
  const parts = period.split(/\s+a\s+/i)
  if (parts.length !== 2) return null

  const starts_at = parseCapesDate(parts[0], 'start')
  const ends_at = parseCapesDate(parts[1], 'end')
  if (!starts_at || !ends_at || starts_at.day > ends_at.day) return null

  return { starts_at, ends_at }
}

export function parseCapesProgram(level: string): CapesProgram | null {
  const normalized = normalizeText(level)
  if (/POS[- ]?DOUTORADO/.test(normalized)) return null
  if (normalized.includes('MESTRADO')) return 'MESTRADO'
  if (normalized.includes('DOUTORADO')) return 'DOUTORADO'
  return null
}

/**
 * O financiador diz a agência de fato. O "Tipo da Bolsa" cobre a exportação
 * que traz a bolsa CAPES sem o nome do financiador por extenso.
 */
export function identifyAgency(row: CsvRow): string | null {
  if (!('financiador' in row) && !('tipo_da_bolsa' in row)) return null

  const funder = normalizeText(row.financiador)
  const type = normalizeText(row.tipo_da_bolsa)

  if (funder.includes('APERFEICOAMENTO DE PESSOAL') || type === 'BOLSA CAPES')
    return 'CAPES'
  if (
    funder.includes('DESENVOLVIMENTO CIENTIFICO E TECNOLOGICO') ||
    funder === 'CNPQ'
  )
    return 'CNPQ'
  if (
    funder.includes('FAPESB') ||
    funder.includes('AMPARO A PESQUISA DO ESTADO DA BAHIA')
  )
    return 'FAPESB'

  return 'OUTRAS'
}

function isCpfDocument(row: CsvRow): boolean {
  if (!('tipo_de_documento' in row)) return true

  const type = normalizeText(row.tipo_de_documento)
  return type === '' || type === 'CPF'
}

export function parseCapesRow(row: CsvRow, line: number): RowParseResult {
  const student_name = (row.nome ?? '').trim()
  const ignore = (reason: string): RowParseResult => ({
    ignored: { line, student_name, reason }
  })

  const ies = normalizeText(row.ies)
  if (!ACCEPTED_IES.includes(ies)) {
    return ignore(
      ies
        ? `A bolsa é de outra instituição (${row.ies.trim()}).`
        : 'A coluna IES está vazia.'
    )
  }

  if (!isCpfDocument(row)) {
    return ignore(
      `O documento não é um CPF (${row.tipo_de_documento.trim()}), então não dá para identificar o estudante.`
    )
  }

  const tax_id = normalizeTaxId(row.numero_do_documento)
  if (!tax_id) return ignore('O CPF está vazio.')
  if (!isValidTaxId(tax_id))
    return ignore(`O CPF ${row.numero_do_documento.trim()} é inválido.`)

  const program = parseCapesProgram(row.nivel_da_bolsa)
  if (!program) {
    return ignore(
      row.nivel_da_bolsa?.trim()
        ? `O nível da bolsa "${row.nivel_da_bolsa.trim()}" não é mestrado nem doutorado.`
        : 'O nível da bolsa está vazio.'
    )
  }

  const period = (row.periodo_da_bolsa ?? '').trim()
  const dates = parseCapesPeriod(period)
  if (!dates) {
    return ignore(
      period
        ? `O período da bolsa "${period}" não está no formato "dd/mm/aaaa a dd/mm/aaaa".`
        : 'O período da bolsa está vazio.'
    )
  }

  return {
    row: {
      line,
      student_name,
      tax_id,
      agency: identifyAgency(row),
      program,
      period,
      ...dates
    }
  }
}
