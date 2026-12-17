import { BadRequestException, Injectable } from '@nestjs/common'
import { constants } from '@/common/utils/constants'
import { todayAsCalendarDay } from '@/common/utils/calendar-day.util'
import { ScholarshipService } from '@/scholarship/scholarship.service'
import type {
  CapesScholarshipRow,
  CapesValidationReport,
  IgnoredRow
} from '@/capes-validation/capes-validation-report.interface'
import {
  decodeCsv,
  normalizeHeader,
  parseCsv
} from '@/capes-validation/utils/csv.util'
import {
  CsvRow,
  parseCapesRow,
  REQUIRED_COLUMNS
} from '@/capes-validation/utils/capes-row.util'
import { compareWithSystem } from '@/capes-validation/utils/capes-comparison.util'

const messages = constants.exceptionMessages.capesValidation

export interface UploadedCsv {
  originalname: string
  buffer: Buffer
}

/** Só lê: o relatório aponta as divergências e a correção é feita nas telas. */
@Injectable()
export class CapesValidationService {
  constructor(private readonly scholarshipService: ScholarshipService) {}

  async validate(
    file: UploadedCsv | undefined
  ): Promise<CapesValidationReport> {
    if (!file) throw new BadRequestException(messages.FILE_REQUIRED)
    if (!file.originalname.toLowerCase().endsWith('.csv')) {
      throw new BadRequestException(messages.INVALID_FILE_TYPE)
    }

    const { header, records } = parseCsv(decodeCsv(file.buffer))
    const columns = header.map(normalizeHeader)

    const missing = REQUIRED_COLUMNS.filter(
      (column) => !columns.includes(column)
    )
    if (missing.length > 0) {
      throw new BadRequestException(
        `${messages.MISSING_COLUMNS} ${missing.join(', ')}.`
      )
    }
    if (records.length === 0) throw new BadRequestException(messages.EMPTY_FILE)

    const rows: CapesScholarshipRow[] = []
    const ignored: IgnoredRow[] = []

    for (const record of records) {
      const csvRow: CsvRow = Object.fromEntries(
        columns.map((column, index) => [column, record.values[index] ?? ''])
      )
      const result = parseCapesRow(csvRow, record.line)

      if (result.row) rows.push(result.row)
      else ignored.push(result.ignored)
    }

    return compareWithSystem({
      totalRows: records.length,
      rows,
      ignored,
      scholarships: await this.scholarshipService.findAll(),
      today: todayAsCalendarDay()
    })
  }
}
