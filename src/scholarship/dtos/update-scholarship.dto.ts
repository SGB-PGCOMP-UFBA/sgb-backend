import {
  IsString,
  IsEmail,
  IsOptional,
  IsNumber,
  MaxLength
} from 'class-validator'
import { Transform } from 'class-transformer'
import { constants } from '@/common/utils/constants'
import { CUSTOM_AGENCY_NAME_MAX_LENGTH } from '@/common/utils/agency-kind.util'
import { IsCalendarDay } from '@/common/constraints/is-calendar-day.constraint'
import {
  normalizeCalendarDayInput,
  type CalendarDay
} from '@/common/utils/calendar-day.util'

export class UpdateScholarshipDto {
  @IsNumber()
  readonly enrollment_id: number

  @IsString()
  @IsEmail({}, { message: constants.bodyValidationMessages.EMAIL_FORMAT_ERROR })
  readonly student_email: string

  @IsOptional()
  @IsString()
  readonly agency_id: number

  @IsOptional()
  @IsString()
  readonly allocation_id: number

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(CUSTOM_AGENCY_NAME_MAX_LENGTH, {
    message: constants.exceptionMessages.scholarship.CUSTOM_AGENCY_NAME_TOO_LONG
  })
  @IsString()
  readonly custom_agency_name?: string | null

  @IsOptional()
  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly scholarship_starts_at: CalendarDay

  @IsOptional()
  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly scholarship_ends_at: CalendarDay

  @IsOptional()
  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly extension_ends_at: CalendarDay | null

  @IsOptional()
  @IsNumber()
  readonly salary: number
}
