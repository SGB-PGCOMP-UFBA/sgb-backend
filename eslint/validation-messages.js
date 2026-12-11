/**
 * DTOs que já tinham decorator sem `message` quando a regra entrou. A lista
 * só diminui: ao escrever as mensagens de um, tire-o daqui.
 */
const DTOS_WITHOUT_MESSAGES = [
  'src/agency/dtos/create-agency.dto.ts',
  'src/allocation/dtos/create-allocation.dto.ts',
  'src/common/pagination/page.dto.ts',
  'src/email/dtos/email.dto.ts',
  'src/embed-notification/dtos/create-embed-notification.dto.ts',
  'src/enrollment/dtos/create-enrollment.dto.ts',
  'src/enrollment/dtos/update-enrollment.dto.ts',
  'src/pdf-reports/dtos/quadrennial-report.dto.ts',
  'src/scholarship/dtos/count-scholarship-courses-between-dates.dto.ts',
  'src/scholarship/dtos/create-scholarship.dto.ts',
  'src/scholarship/dtos/update-scholarship.dto.ts',
  'src/user/dtos/create-admin.dto.ts',
  'src/user/dtos/create-managed-user.dto.ts',
  'src/user/dtos/create-user.dto.ts',
  'src/user/dtos/sign-up.dto.ts',
  'src/user/dtos/update-managed-user-status.dto.ts',
  'src/user/dtos/update-managed-user.dto.ts',
  'src/user/dtos/update-password.dto.ts',
  'src/user/dtos/update-profile.dto.ts',
  'src/user/dtos/user-id-params.dto.ts'
]

/**
 * IsOptional, ValidateIf e ValidateNested não geram mensagem própria, e o
 * IsCalendarDay já responde em português pelo defaultMessage.
 */
const VALIDATION_DECORATOR =
  '/^(?!IsOptional$|IsCalendarDay$)(Is|Max|Min|Matches|Length|Array|Equals|NotEquals|Contains|NotContains)/'

const validationMessagesOverride = {
  files: ['src/**/*.dto.ts'],
  excludedFiles: DTOS_WITHOUT_MESSAGES,
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector: `Decorator > CallExpression[callee.name=${VALIDATION_DECORATOR}]:not(:has(Property[key.name='message']))`,
        message:
          '[validação] Decorator de validação sem `message` responde em inglês quando é o primeiro a falhar. Passe { message: constants.bodyValidationMessages.<CHAVE> } com o texto em português em src/common/utils/constants.ts. Veja docs/testing.md#mensagens-de-validação'
      }
    ]
  }
}

module.exports = { validationMessagesOverride }
