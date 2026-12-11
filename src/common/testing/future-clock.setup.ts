import { beforeEach, vi } from 'vitest'

const DEFAULT_YEARS_AHEAD = 5

const yearsAhead = Number(
  process.env.SGB_TEST_YEARS_AHEAD ?? DEFAULT_YEARS_AHEAD
)

const futureNow = new Date()
futureNow.setFullYear(futureNow.getFullYear() + yearsAhead)

const useFutureClock = () =>
  vi.useFakeTimers({
    toFake: ['Date'],
    now: futureNow,
    shouldAdvanceTime: true
  })

/**
 * Adianta o relógio antes de o spec ser importado, porque há specs que montam
 * datas relativas no topo do arquivo. Repete antes de cada teste porque um
 * teste que congela o relógio devolve o real com vi.useRealTimers().
 */
useFutureClock()
beforeEach(useFutureClock)
