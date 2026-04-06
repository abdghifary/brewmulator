import {
  D_REF_WET,
  K_WET_REF,
  T_REF_WET,
  VISCOSITY_A,
  VISCOSITY_B
} from '../constants'

const MIN_WATER_TEMP_C = 0
const MAX_WATER_TEMP_C = 100
const KELVIN_OFFSET = 273.15
const WATER_VISCOSITY_AT_FREEZING = 1.792

/** Roast level breakpoints for piecewise wetting factor interpolation */
const ROAST_WET_LIGHT_LEVEL = 0.8
const ROAST_WET_MEDIUM_LEVEL = 1.0
const ROAST_WET_DARK_LEVEL = 1.2

/** Wetting factor at each roast breakpoint: light→less porous, dark→more porous */
const ROAST_WET_FACTOR_LIGHT = 0.8
const ROAST_WET_FACTOR_MEDIUM = 1.0
const ROAST_WET_FACTOR_DARK = 1.3

export function waterViscosity(tempC: number): number {
  const clampedTempC = Math.max(MIN_WATER_TEMP_C, Math.min(MAX_WATER_TEMP_C, tempC))

  if (clampedTempC === MIN_WATER_TEMP_C) {
    return WATER_VISCOSITY_AT_FREEZING
  }

  return VISCOSITY_A * Math.exp(VISCOSITY_B / (clampedTempC + KELVIN_OFFSET))
}

export function roastWettingFactor(roastLevel: number): number {
  if (roastLevel <= ROAST_WET_LIGHT_LEVEL) return ROAST_WET_FACTOR_LIGHT
  if (roastLevel <= ROAST_WET_MEDIUM_LEVEL) {
    const t = (roastLevel - ROAST_WET_LIGHT_LEVEL) / (ROAST_WET_MEDIUM_LEVEL - ROAST_WET_LIGHT_LEVEL)
    return ROAST_WET_FACTOR_LIGHT + t * (ROAST_WET_FACTOR_MEDIUM - ROAST_WET_FACTOR_LIGHT)
  }
  if (roastLevel <= ROAST_WET_DARK_LEVEL) {
    const t = (roastLevel - ROAST_WET_MEDIUM_LEVEL) / (ROAST_WET_DARK_LEVEL - ROAST_WET_MEDIUM_LEVEL)
    return ROAST_WET_FACTOR_MEDIUM + t * (ROAST_WET_FACTOR_DARK - ROAST_WET_FACTOR_MEDIUM)
  }
  return ROAST_WET_FACTOR_DARK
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
