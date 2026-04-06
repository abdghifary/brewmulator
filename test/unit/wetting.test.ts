import { describe, it, expect } from 'vitest'
import { VISCOSITY_A, VISCOSITY_B } from '../../app/stores/simulator/constants'
import { waterViscosity } from '../../app/stores/simulator/composables/useWetting'

function expectWithinPercent(actual: number, expected: number, percentTolerance: number): void {
  const tolerance = expected * percentTolerance
  expect(actual).toBeGreaterThanOrEqual(expected - tolerance)
  expect(actual).toBeLessThanOrEqual(expected + tolerance)
}

describe('waterViscosity', () => {
  it('exports positive Arrhenius fit constants', () => {
    expect(VISCOSITY_A).toBeGreaterThan(0)
    expect(VISCOSITY_B).toBeGreaterThan(0)
  })

  it('matches the 20°C calibration point within 5%', () => {
    expectWithinPercent(waterViscosity(20), 1.002, 0.05)
  })

  it('matches the 93°C calibration point within 5%', () => {
    expectWithinPercent(waterViscosity(93), 0.306, 0.05)
  })

  it('matches the 100°C CRC reference within 5%', () => {
    expectWithinPercent(waterViscosity(100), 0.282, 0.05)
  })

  it('matches the 0°C CRC reference within 5%', () => {
    expectWithinPercent(waterViscosity(0), 1.792, 0.05)
  })

  it('decreases monotonically as temperature rises', () => {
    expect(waterViscosity(20)).toBeGreaterThan(waterViscosity(50))
    expect(waterViscosity(50)).toBeGreaterThan(waterViscosity(80))
    expect(waterViscosity(80)).toBeGreaterThan(waterViscosity(100))
  })

  it('returns a positive finite number across the supported range', () => {
    for (const tempC of [0, 20, 40, 60, 80, 93, 100]) {
      const viscosity = waterViscosity(tempC)

      expect(Number.isFinite(viscosity)).toBe(true)
      expect(viscosity).toBeGreaterThan(0)
    }
  })

  it('clamps temperatures below 0°C to 0°C', () => {
    expect(waterViscosity(-10)).toBeCloseTo(waterViscosity(0), 12)
  })

  it('clamps temperatures above 100°C to 100°C', () => {
    expect(waterViscosity(120)).toBeCloseTo(waterViscosity(100), 12)
  })
})
