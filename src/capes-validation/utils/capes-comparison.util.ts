import type {
  CapesDate,
  CapesRowSummary,
  CapesScholarshipRow,
  CapesValidationReport,
  DivergentScholarship,
  FieldDifference,
  IgnoredRow,
  OnlyInCapesScholarship,
  OnlyInSystemScholarship,
  SystemScholarshipSummary
} from '@/capes-validation/capes-validation-report.interface'
import { Scholarship } from '@/scholarship/entities/scholarship.entity'
import { toCalendarDay } from '@/common/utils/calendar-day.util'
import {
  deriveScholarshipStatus,
  effectiveEndDay,
  ScholarshipStatusEnum
} from '@/scholarship/utils/scholarship-status.util'
import { normalizeTaxId } from '@/capes-validation/utils/capes-row.util'

/** "Só no sistema" olha as bolsas desta agência: é o que a CAPES declara. */
export const SYSTEM_SIDE_AGENCY = 'CAPES'

interface Candidate {
  scholarship: Scholarship
  summary: SystemScholarshipSummary
}

export interface ComparisonInput {
  totalRows: number
  rows: CapesScholarshipRow[]
  ignored: IgnoredRow[]
  scholarships: Scholarship[]
  today: string
}

function summarizeSystem(scholarship: Scholarship): SystemScholarshipSummary {
  const student = scholarship.enrollment?.student

  return {
    id: scholarship.id,
    student_name: student?.name ?? '',
    tax_id: student?.tax_id ?? null,
    enrollment_number: scholarship.enrollment?.enrollment_number?.trim() ?? '',
    program: scholarship.enrollment?.enrollment_program ?? '',
    agency: scholarship.agency?.name ?? '',
    starts_at: toCalendarDay(scholarship.scholarship_starts_at),
    ends_at: effectiveEndDay(scholarship)
  }
}

function summarizeCapes(row: CapesScholarshipRow): CapesRowSummary {
  return {
    line: row.line,
    student_name: row.student_name,
    tax_id: row.tax_id,
    agency: row.agency,
    program: row.program,
    starts_at: row.starts_at.day,
    ends_at: row.ends_at.day,
    period: row.period
  }
}

function sameDate(capes: CapesDate, systemDay: string): boolean {
  return capes.precision === 'month'
    ? capes.day.slice(0, 7) === systemDay.slice(0, 7)
    : capes.day === systemDay
}

function formatCapesDate(date: CapesDate): string {
  return date.precision === 'month' ? date.day.slice(0, 7) : date.day
}

function differencesBetween(
  row: CapesScholarshipRow,
  system: SystemScholarshipSummary
): FieldDifference[] {
  const differences: FieldDifference[] = []

  if (!sameDate(row.starts_at, system.starts_at)) {
    differences.push({
      field: 'starts_at',
      capes: formatCapesDate(row.starts_at),
      system: system.starts_at
    })
  }

  if (!sameDate(row.ends_at, system.ends_at)) {
    differences.push({
      field: 'ends_at',
      capes: formatCapesDate(row.ends_at),
      system: system.ends_at
    })
  }

  if (row.program !== system.program) {
    differences.push({
      field: 'program',
      capes: row.program,
      system: system.program
    })
  }

  return differences
}

function monthOf(day: string): string {
  return day.slice(0, 7)
}

/**
 * Compara por mês para não perder a correspondência quando a CAPES só traz
 * mês e ano, ou quando o sistema começa a bolsa uns dias depois.
 */
function overlapInMonths(
  row: CapesScholarshipRow,
  system: SystemScholarshipSummary
): number {
  const start = [
    monthOf(row.starts_at.day),
    monthOf(system.starts_at)
  ].sort()[1]
  const end = [monthOf(row.ends_at.day), monthOf(system.ends_at)].sort()[0]
  if (start > end) return 0

  const [startYear, startMonth] = start.split('-').map(Number)
  const [endYear, endMonth] = end.split('-').map(Number)
  return (endYear - startYear) * 12 + (endMonth - startMonth) + 1
}

/**
 * A linha só corresponde a uma bolsa do sistema se os períodos se cruzam:
 * sem isso, uma bolsa de mestrado antiga viraria "divergente" de um
 * doutorado novo que o sistema ainda não tem. Entre as que se cruzam, vence
 * a que bate em tudo, depois a do mesmo nível, depois a de maior sobreposição.
 */
function bestCandidate(
  row: CapesScholarshipRow,
  candidates: Candidate[]
): Candidate | null {
  const ranked = candidates
    .map((candidate) => ({
      candidate,
      overlap: overlapInMonths(row, candidate.summary),
      differences: differencesBetween(row, candidate.summary).length,
      sameProgram: row.program === candidate.summary.program
    }))
    .filter(({ overlap }) => overlap > 0)
    .sort(
      (a, b) =>
        a.differences - b.differences ||
        Number(b.sameProgram) - Number(a.sameProgram) ||
        b.overlap - a.overlap
    )

  return ranked[0]?.candidate ?? null
}

function duplicateKey(row: CapesScholarshipRow): string {
  return [
    row.tax_id,
    row.agency,
    row.program,
    row.starts_at.day,
    row.ends_at.day
  ].join('|')
}

function isCurrent(scholarship: Scholarship, today: string): boolean {
  const status = deriveScholarshipStatus(scholarship, today)
  return (
    status === ScholarshipStatusEnum.ON_GOING ||
    status === ScholarshipStatusEnum.EXTENDED
  )
}

export function compareWithSystem(
  input: ComparisonInput
): CapesValidationReport {
  const byTaxId = new Map<string, Candidate[]>()
  for (const scholarship of input.scholarships) {
    const taxId = normalizeTaxId(scholarship.enrollment?.student?.tax_id)
    if (!taxId) continue

    const list = byTaxId.get(taxId) ?? []
    list.push({ scholarship, summary: summarizeSystem(scholarship) })
    byTaxId.set(taxId, list)
  }

  const used = new Set<number>()
  const firstLineByKey = new Map<string, number>()
  const ignored: IgnoredRow[] = [...input.ignored]
  const divergent: DivergentScholarship[] = []
  const onlyInCapes: OnlyInCapesScholarship[] = []
  let matched = 0

  for (const row of input.rows) {
    const key = duplicateKey(row)
    const firstLine = firstLineByKey.get(key)
    if (firstLine !== undefined) {
      ignored.push({
        line: row.line,
        student_name: row.student_name,
        reason: `A linha repete a linha ${firstLine}.`
      })
      continue
    }
    firstLineByKey.set(key, row.line)

    const ofStudent = byTaxId.get(row.tax_id) ?? []
    if (ofStudent.length === 0) {
      onlyInCapes.push({
        capes: summarizeCapes(row),
        reason: 'Nenhum estudante com este CPF tem bolsa no sistema.'
      })
      continue
    }

    const sameAgency = ofStudent.filter(
      ({ summary }) => row.agency === null || summary.agency === row.agency
    )
    const available = sameAgency.filter(
      ({ scholarship }) => !used.has(scholarship.id)
    )
    const candidate = bestCandidate(row, available)

    if (!candidate) {
      onlyInCapes.push({
        capes: summarizeCapes(row),
        reason:
          sameAgency.length === 0
            ? `O estudante não tem bolsa ${row.agency} no sistema.`
            : 'Nenhuma bolsa do estudante no sistema cobre este período.'
      })
      continue
    }

    used.add(candidate.scholarship.id)
    const differences = differencesBetween(row, candidate.summary)

    if (differences.length === 0) {
      matched += 1
    } else {
      divergent.push({
        capes: summarizeCapes(row),
        system: candidate.summary,
        differences
      })
    }
  }

  const onlyInSystem: OnlyInSystemScholarship[] = input.scholarships
    .filter(
      (scholarship) =>
        scholarship.agency?.name === SYSTEM_SIDE_AGENCY &&
        !used.has(scholarship.id) &&
        isCurrent(scholarship, input.today)
    )
    .map((scholarship) => ({
      system: summarizeSystem(scholarship),
      note: normalizeTaxId(scholarship.enrollment?.student?.tax_id)
        ? null
        : 'O estudante não tem CPF cadastrado, então nenhuma linha do arquivo pode corresponder a esta bolsa.'
    }))

  ignored.sort((a, b) => a.line - b.line)

  return {
    summary: {
      total_rows: input.totalRows,
      matched,
      divergent: divergent.length,
      only_in_capes: onlyInCapes.length,
      only_in_system: onlyInSystem.length,
      ignored: ignored.length
    },
    divergent,
    only_in_capes: onlyInCapes,
    only_in_system: onlyInSystem,
    ignored
  }
}
