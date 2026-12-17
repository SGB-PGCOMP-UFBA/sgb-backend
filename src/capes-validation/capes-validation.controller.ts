import {
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Roles } from '@/auth/role.decorator'
import { RolesGuard } from '@/auth/guards/roles.guard'
import { JwtAuthGuard } from '@/auth/guards/jwt-auth.guard'
import { CapesValidationService, UploadedCsv } from './capes-validation.service'

export const MAX_CSV_SIZE_IN_BYTES = 5 * 1024 * 1024

@Controller('v1/capes-validation')
export class CapesValidationController {
  constructor(
    private readonly capesValidationService: CapesValidationService
  ) {}

  /** POST porque recebe o arquivo; não grava nada, por isso responde 200. */
  @Post()
  @HttpCode(HttpStatus.OK)
  @Roles('ADMIN', 'ADVISOR_WITH_ADMIN_PRIVILEGES')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_CSV_SIZE_IN_BYTES } })
  )
  async validate(@UploadedFile() file?: UploadedCsv) {
    return await this.capesValidationService.validate(file)
  }
}
