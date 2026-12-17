import { Module } from '@nestjs/common'
import { ScholarshipModule } from '@/scholarship/scholarship.module'
import { CapesValidationController } from './capes-validation.controller'
import { CapesValidationService } from './capes-validation.service'

@Module({
  imports: [ScholarshipModule],
  controllers: [CapesValidationController],
  providers: [CapesValidationService]
})
export class CapesValidationModule {}
