import { VISCOSITY_A, VISCOSITY_B } from '../constants'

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
