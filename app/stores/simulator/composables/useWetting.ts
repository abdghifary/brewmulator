import {
  D_REF_WET,
  K_WET_REF,
  T_REF_WET,
  VISCOSITY_A,
  VISCOSITY_B,
} from '../constants'

const MIN_WATER_TEMP_C = 0
const MAX_WATER_TEMP_C = 100
const KELVIN_OFFSET = 273.15
const WATER_VISCOSITY_AT_FREEZING = 1.792

export function waterViscosity(tempC: number): number {
  const clampedTempC = Math.max(MIN_WATER_TEMP_C, Math.min(MAX_WATER_TEMP_C, tempC))

  if (clampedTempC === MIN_WATER_TEMP_C) {
    return WATER_VISCOSITY_AT_FREEZING
  }

  return VISCOSITY_A * Math.exp(VISCOSITY_B / (clampedTempC + KELVIN_OFFSET))
}

export function roastWettingFactor(roastLevel: number): number {
  const r0 = 0.8, e0 = 0.8
  const r1 = 1.0, e1 = 1.0
  const r2 = 1.2, e2 = 1.3

  if (roastLevel <= r0) return e0
  if (roastLevel <= r1) {
    const t = (roastLevel - r0) / (r1 - r0)
    return e0 + t * (e1 - e0)
  }
  if (roastLevel <= r2) {
    const t = (roastLevel - r1) / (r2 - r1)
    return e1 + t * (e2 - e1)
  }
  return e2
}

export function computeWettingRate(
  grindSize: number,
  roastLevel: number,
  tempC: number
): number {
  const safeGrindSize = Math.max(Number.EPSILON, grindSize)
  const grindFactor = (D_REF_WET / safeGrindSize) ** 2
  const viscosityFactor = waterViscosity(T_REF_WET) / waterViscosity(tempC)

  return K_WET_REF * grindFactor * viscosityFactor * roastWettingFactor(roastLevel)
}

export function computeWettingFraction(
  t: number,
  grindSize: number,
  roastLevel: number,
  tempC: number
): number {
  const safeTime = Math.max(0, t)
  const wettingRate = computeWettingRate(grindSize, roastLevel, tempC)

  return Math.max(0, Math.min(1, 1 - Math.exp(-wettingRate * safeTime)))
}
