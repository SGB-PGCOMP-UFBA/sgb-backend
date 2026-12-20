import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { UserRepository } from '@/user/repositories/user.repository'
import { EmailService } from '@/email/email.service'
import { Scholarship } from '@/scholarship/entities/scholarship.entity'
import { ScholarshipRepository } from '@/scholarship/repositories/scholarship.repository'
import { effectiveEndDay } from '@/scholarship/utils/scholarship-status.util'
import { formatAgencyLabel } from '@/common/utils/agency-kind.util'
import {
  currentMonthRange,
  formatMonthLabel,
  formatDate
} from '@/common/utils/date.util'
import {
  CRON_TIME_ZONE,
  FIRST_DAY_OF_MONTH_AT_7AM
} from './cron-tasks.constant'

@Injectable()
export class ScholarshipMonthlyReportService {
  constructor(
    private userRepository: UserRepository,
    private emailService: EmailService,
    private scholarshipRepository: ScholarshipRepository
  ) {}

  private readonly logger = new Logger(ScholarshipMonthlyReportService.name)

  @Cron(FIRST_DAY_OF_MONTH_AT_7AM, { timeZone: CRON_TIME_ZONE })
  async notifyAdminsAboutScholarshipsEndingThisMonth() {
    this.logger.log('Starting monthly report of scholarships ending.')

    const { startDay, endDay } = currentMonthRange()
    const scholarships = await this.scholarshipRepository.findAllEndingBetween(
      startDay,
      endDay
    )

    if (scholarships.length === 0) {
      this.logger.log('No scholarship ends this month, skipping the report.')
      return
    }

    const admins = await this.userRepository.findAllByType('ADMIN')

    if (admins.length === 0) {
      this.logger.warn('No admin registered to receive the monthly report.')
      return
    }

    const context = {
      monthLabel: formatMonthLabel(),
      total: scholarships.length,
      scholarships: scholarships.map(toReportRow)
    }

    const results = await Promise.allSettled(
      admins.map((admin) =>
        this.emailService.sendEmail(
          {
            to: admin.email,
            subject: `Bolsas encerrando em ${context.monthLabel}`,
            template: 'notify-admin-scholarships-ending',
            context: { ...context, name: admin.name }
          },
          { throwOnError: true }
        )
      )
    )

    const failed = results.filter(({ status }) => status === 'rejected').length
    const sent = admins.length - failed
    const summary = `Monthly report with [${scholarships.length}] scholarships: [${sent}] admins sent, [${failed}] failed.`

    if (failed > 0) {
      this.logger.error(summary)
      return
    }

    this.logger.log(summary)
  }
}

function toReportRow(scholarship: Scholarship) {
  return {
    studentName: scholarship.enrollment.student.name,
    agencyName: formatAgencyLabel(
      scholarship.agency.name,
      scholarship.custom_agency_name
    ),
    program: scholarship.enrollment.enrollment_program,
    endsAt: formatDate(effectiveEndDay(scholarship))
  }
}
