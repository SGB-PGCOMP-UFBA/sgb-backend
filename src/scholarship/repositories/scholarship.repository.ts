import type { CalendarDay } from '@/common/utils/calendar-day.util'
import { IPaginationOptions, Pagination } from 'nestjs-typeorm-paginate'
import { Scholarship } from '@/scholarship/entities/scholarship.entity'
import { ScholarshipFilters } from '@/scholarship/scholarship-filters.interface'
import { CountScholarshipsAsReportBetweenDatesDto } from '@/scholarship/dtos/count-scholarship-courses-between-dates.dto'
import { ScholarshipStatus } from '@/scholarship/utils/scholarship-status.util'

export type YearProgramCountRow = {
  year: string
  masters_count: string
  phd_count: string
}

export type AgencyProgramCountRow = {
  agency_name: string
  course_name: string
  count: string
}

export type StatusCountRow = { status: string; count: string }

export type AgencyStatusCountRow = {
  agency_name: string
  status: string
  masters_count: string
  phd_count: string
  extended_masters_count: string
  extended_phd_count: string
}

export type ScholarshipReportCriteria = {
  startDay?: string
  endDay?: string
  enrollmentNumber?: string
}

export type ScholarshipReportRow = {
  student_name: string
  enrollment_number: string
  agency_name: string
  enrollment_program: string
  scholarship_starts_at: Date | string | null
  scholarship_ends_at: Date | string | null
  extension_ends_at: Date | string | null
}

export type SlotCountParams = {
  program: string
  agencyId?: number
  excludingScholarshipId?: number
}

export type DuplicateCreateCriteria = {
  enrollment_id: number
  agency_id: number
  custom_agency_name: string | null
  allocation_id: number
  salary: number
  scholarship_starts_at: CalendarDay
  scholarship_ends_at: CalendarDay
}

export type DuplicateUpdateCriteria = {
  exclude_id: number
  enrollment_id: number
  agency_id: number
  custom_agency_name?: string | null
  allocation_id: number
  salary: number
  scholarship_starts_at: CalendarDay
  scholarship_ends_at: CalendarDay
  extension_ends_at?: CalendarDay | null
}

/** Dono da bolsa pela matrícula: o estudante ou o orientador dela. */
export type ScholarshipOwner = { student_id: number } | { advisor_id: number }

export abstract class ScholarshipRepository {
  abstract findAllWithRelations(): Promise<Scholarship[]>
  abstract findPaginated(
    filters: ScholarshipFilters,
    options: IPaginationOptions
  ): Promise<Pagination<Scholarship>>
  abstract findAllOccupyingSlot(): Promise<Scholarship[]>
  abstract findAllEndingOn(referenceDay: string): Promise<Scholarship[]>
  abstract findAllEndingBetween(
    startDay: string,
    endDay: string
  ): Promise<Scholarship[]>
  abstract findByIdWithRelations(id: number): Promise<Scholarship | null>
  abstract findAllByOwner(owner: ScholarshipOwner): Promise<Scholarship[]>
  abstract findByIdAndEnrollmentId(
    id: number,
    enrollmentId: number
  ): Promise<Scholarship | null>
  abstract findDuplicateForCreate(
    criteria: DuplicateCreateCriteria
  ): Promise<Scholarship | null>
  abstract findDuplicateForUpdate(
    criteria: DuplicateUpdateCriteria
  ): Promise<Scholarship | null>
  abstract findAllForReport(
    criteria: ScholarshipReportCriteria
  ): Promise<ScholarshipReportRow[]>
  abstract findDistinctStudentEmails(
    filters: ScholarshipFilters
  ): Promise<string[]>

  abstract countInstitutionalOccupyingSlotByEnrollment(
    enrollmentId: number,
    excludingScholarshipId?: number
  ): Promise<number>
  abstract countAllocatedSlots(params: SlotCountParams): Promise<number>
  abstract countByProgramAndYear(
    agencyName?: string
  ): Promise<YearProgramCountRow[]>
  abstract countByAgencyForProgramAndStatus(
    program: string,
    status: ScholarshipStatus
  ): Promise<AgencyProgramCountRow[]>
  abstract countByStatusForAgency(agencyName: string): Promise<StatusCountRow[]>
  abstract countAsReportBetweenDates(
    dto: CountScholarshipsAsReportBetweenDatesDto
  ): Promise<AgencyStatusCountRow[]>

  abstract create(data: Partial<Scholarship>): Promise<Scholarship>
  abstract update(id: number, data: Partial<Scholarship>): Promise<Scholarship>

  abstract updateFields(
    id: number,
    changes: Partial<Scholarship>
  ): Promise<void>

  abstract deleteById(id: number): Promise<number>
}
