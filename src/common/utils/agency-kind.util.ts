export const INSTITUTIONAL_AGENCY_NAMES = ['CAPES', 'CNPQ', 'FAPESB'] as const

export const OTHER_AGENCY_NAME = 'OUTRAS'

export const CUSTOM_AGENCY_NAME_MAX_LENGTH = 30

export function isInstitutionalAgency(
  name: string | null | undefined
): boolean {
  return name?.trim().toUpperCase() !== OTHER_AGENCY_NAME
}

export function formatAgencyLabel(
  agencyName: string,
  customAgencyName?: string | null
): string {
  const custom = customAgencyName?.trim()
  if (isInstitutionalAgency(agencyName) || !custom) return agencyName

  return `${agencyName} – ${custom}`
}

export function reportAgencyName(
  agencyName: string,
  customAgencyName?: string | null
): string {
  const custom = customAgencyName?.trim()
  if (isInstitutionalAgency(agencyName) || !custom) return agencyName

  return custom
}
