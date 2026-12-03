import { Transform } from 'class-transformer'
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf
} from 'class-validator'
import { constants } from '@/common/utils/constants'
import {
  CUSTOM_AGENCY_NAME_MAX_LENGTH,
  INSTITUTIONAL_AGENCY_NAMES,
  isInstitutionalAgency,
  OTHER_AGENCY_NAME
} from '@/common/utils/agency-kind.util'
import { IsCalendarDay } from '@/common/constraints/is-calendar-day.constraint'
import {
  normalizeCalendarDayInput,
  type CalendarDay
} from '@/common/utils/calendar-day.util'

export class CreateScholarshipDto {
  @IsString()
  @IsEmail({}, { message: constants.bodyValidationMessages.EMAIL_FORMAT_ERROR })
  readonly student_email: string

  @IsString()
  @MaxLength(15)
  readonly enrollment_number: string

  @IsString()
  @Transform(({ value }) => value?.toUpperCase())
  @IsIn([...INSTITUTIONAL_AGENCY_NAMES, OTHER_AGENCY_NAME])
  readonly agency_name: string

  @ValidateIf((dto) => !isInstitutionalAgency(dto.agency_name))
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(CUSTOM_AGENCY_NAME_MAX_LENGTH, {
    message: constants.exceptionMessages.scholarship.CUSTOM_AGENCY_NAME_TOO_LONG
  })
  @IsString({
    message: constants.exceptionMessages.scholarship.CUSTOM_AGENCY_NAME_REQUIRED
  })
  @IsNotEmpty({
    message: constants.exceptionMessages.scholarship.CUSTOM_AGENCY_NAME_REQUIRED
  })
  readonly custom_agency_name?: string

  @IsString()
  @Transform(({ value }) => value?.toUpperCase())
  readonly allocation_name: string

  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly scholarship_starts_at: CalendarDay

  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly scholarship_ends_at: CalendarDay

  @IsOptional()
  @Transform(normalizeCalendarDayInput)
  @IsCalendarDay()
  readonly extension_ends_at?: CalendarDay

  @IsOptional()
  @IsNumber()
  readonly salary?: number
}
