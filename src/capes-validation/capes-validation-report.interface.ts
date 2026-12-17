import type { CalendarDay } from '@/common/utils/calendar-day.util'

export type CapesProgram = 'MESTRADO' | 'DOUTORADO'

/**
 * `month` quando o arquivo da CAPES traz só mês e ano (`03/2024`): aí a
 * comparação com o sistema é feita pelo mês, porque o dia não está no arquivo.
 */
export type DatePrecision = 'day' | 'month'

export interface CapesDate {
  day: CalendarDay
  precision: DatePrecision
}

/** Linha do CSV já lida e validada, pronta para comparar com o sistema. */
export interface CapesScholarshipRow {
  line: number
  student_name: string
  tax_id: string
  /** `null` quando o arquivo não traz as colunas que dizem a agência. */
  agency: string | null
  program: CapesProgram
  starts_at: CapesDate
  ends_at: CapesDate
  period: string
}

export interface CapesRowSummary {
  line: number
  student_name: string
  tax_id: string
  agency: string | null
  program: CapesProgram
  starts_at: CalendarDay
  ends_at: CalendarDay
  period: string
}

export interface SystemScholarshipSummary {
  id: number
  student_name: string
  tax_id: string | null
  enrollment_number: string
  program: string
  agency: string
  starts_at: CalendarDay
  /** Fim com a prorrogação, que é o que a CAPES registra. */
  ends_at: CalendarDay
}

export type DivergentField = 'starts_at' | 'ends_at' | 'program'

export interface FieldDifference {
  field: DivergentField
  capes: string
  system: string
}

export interface DivergentScholarship {
  capes: CapesRowSummary
  system: SystemScholarshipSummary
  differences: FieldDifference[]
}

export interface OnlyInCapesScholarship {
  capes: CapesRowSummary
  reason: string
}

export interface OnlyInSystemScholarship {
  system: SystemScholarshipSummary
  note: string | null
}

export interface IgnoredRow {
  line: number
  student_name: string
  reason: string
}

export interface CapesValidationSummary {
  total_rows: number
  matched: number
  divergent: number
  only_in_capes: number
  only_in_system: number
  ignored: number
}

export interface CapesValidationReport {
  summary: CapesValidationSummary
  divergent: DivergentScholarship[]
  only_in_capes: OnlyInCapesScholarship[]
  only_in_system: OnlyInSystemScholarship[]
  ignored: IgnoredRow[]
}
