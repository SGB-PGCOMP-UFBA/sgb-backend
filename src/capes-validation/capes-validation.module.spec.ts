import { describe, expect, it } from 'vitest'
import { compileFeatureModule } from '@/common/testing/wiring'
import { CapesValidationModule } from '@/capes-validation/capes-validation.module'
import { CapesValidationService } from '@/capes-validation/capes-validation.service'
import { Scholarship } from '@/scholarship/entities/scholarship.entity'
import { ScholarshipRepository } from '@/scholarship/repositories/scholarship.repository'
import { TypeOrmScholarshipRepository } from '@/scholarship/repositories/typeorm-scholarship.repository'
import { Agency } from '@/agency/entities/agency.entity'
import { AgencyRepository } from '@/agency/repositories/agency.repository'
import { TypeOrmAgencyRepository } from '@/agency/repositories/typeorm-agency.repository'
import { Allocation } from '@/allocation/entities/allocation.entity'
import { AllocationRepository } from '@/allocation/repositories/allocation.repository'
import { TypeOrmAllocationRepository } from '@/allocation/repositories/typeorm-allocation.repository'
import { Enrollment } from '@/enrollment/entities/enrollment.entity'
import { EnrollmentRepository } from '@/enrollment/repositories/enrollment.repository'
import { TypeOrmEnrollmentRepository } from '@/enrollment/repositories/typeorm-enrollment.repository'
import { EmbedNotification } from '@/embed-notification/entities/embed-notification.entity'
import { EmbedNotificationRepository } from '@/embed-notification/repositories/embed-notification.repository'
import { TypeOrmEmbedNotificationRepository } from '@/embed-notification/repositories/typeorm-embed-notification.repository'
import { User } from '@/user/entities/user.entity'
import { UserRepository } from '@/user/repositories/user.repository'
import { TypeOrmUserRepository } from '@/user/repositories/typeorm-user.repository'

describe('CapesValidationModule', () => {
  it('monta o CapesValidationService com o ScholarshipService exportado pelo módulo de bolsas', async () => {
    const moduleRef = await compileFeatureModule(
      CapesValidationModule,
      [Scholarship, Agency, Allocation, Enrollment, User, EmbedNotification],
      [
        {
          provide: ScholarshipRepository,
          useClass: TypeOrmScholarshipRepository
        },
        { provide: AgencyRepository, useClass: TypeOrmAgencyRepository },
        {
          provide: AllocationRepository,
          useClass: TypeOrmAllocationRepository
        },
        {
          provide: EnrollmentRepository,
          useClass: TypeOrmEnrollmentRepository
        },
        {
          provide: EmbedNotificationRepository,
          useClass: TypeOrmEmbedNotificationRepository
        },
        { provide: UserRepository, useClass: TypeOrmUserRepository }
      ]
    )

    expect(moduleRef.get(CapesValidationService)).toBeInstanceOf(
      CapesValidationService
    )
  })
})
