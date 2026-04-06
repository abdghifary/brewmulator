import { describe, it, expect } from 'vitest'
import { VISCOSITY_A, VISCOSITY_B } from '../../app/stores/simulator/constants'
import {
  computeWettingFraction,
  computeWettingRate,
  waterViscosity,
  roastWettingFactor,
} from '../../app/stores/simulator/composables/useWetting'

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

describe('roastWettingFactor', () => {
  it('returns the exact wetting factors at the roast anchor points', () => {
    expect(roastWettingFactor(0.8)).toBeCloseTo(0.8, 12)
    expect(roastWettingFactor(1.0)).toBeCloseTo(1.0, 12)
    expect(roastWettingFactor(1.2)).toBeCloseTo(1.3, 12)
  })

  it('increases from light to medium to dark roasts', () => {
    expect(roastWettingFactor(1.2)).toBeGreaterThan(roastWettingFactor(1.0))
    expect(roastWettingFactor(1.0)).toBeGreaterThan(roastWettingFactor(0.8))
  })

  it('interpolates linearly between the roast anchor points', () => {
    expect(roastWettingFactor(0.9)).toBeCloseTo(0.9, 12)
    expect(roastWettingFactor(1.1)).toBeCloseTo(1.15, 12)
  })

  it('clamps roast levels outside the supported range to the nearest boundary', () => {
    expect(roastWettingFactor(0.7)).toBeCloseTo(0.8, 12)
    expect(roastWettingFactor(1.3)).toBeCloseTo(1.3, 12)
  })
})

describe('computeWettingFraction', () => {
  it('returns exactly zero at t=0', () => {
    expect(computeWettingFraction(0, 500, 1.0, 93)).toBe(0)
  })

  it('is asymptotically complete by 600s at 500 μm, medium roast, 93°C', () => {
    expect(computeWettingFraction(600, 500, 1.0, 93)).toBeGreaterThan(0.999)
  })

  it('hits the target wetting timescale at 500 μm, medium roast, 93°C', () => {
    const tauWet = 1 / computeWettingRate(500, 1.0, 93)

    expect(tauWet).toBeGreaterThanOrEqual(2)
    expect(tauWet).toBeLessThanOrEqual(5)
  })

  it('hits the target wetting timescale at 1000 μm, medium roast, 93°C', () => {
    const tauWet = 1 / computeWettingRate(1000, 1.0, 93)

    expect(tauWet).toBeGreaterThanOrEqual(15)
    expect(tauWet).toBeLessThanOrEqual(30)
  })

  it('follows exact 1/R² grind scaling', () => {
    const fineRate = computeWettingRate(250, 1.0, 93)
    const referenceRate = computeWettingRate(500, 1.0, 93)

    expect(fineRate / referenceRate).toBeCloseTo(4, 12)
  })

  it('slows at colder water according to the viscosity ratio', () => {
    const coldRate = computeWettingRate(500, 1.0, 20)
    const hotRate = computeWettingRate(500, 1.0, 93)
    const ratio = coldRate / hotRate

    expect(ratio).toBeGreaterThanOrEqual(0.25)
    expect(ratio).toBeLessThanOrEqual(0.4)
  })

  it('preserves roast ordering from dark to medium to light', () => {
    const lightRate = computeWettingRate(500, 0.8, 93)
    const mediumRate = computeWettingRate(500, 1.0, 93)
    const darkRate = computeWettingRate(500, 1.2, 93)

    expect(darkRate).toBeGreaterThan(mediumRate)
    expect(mediumRate).toBeGreaterThan(lightRate)
  })

  it('is non-decreasing over time across 100 samples', () => {
    let previous = computeWettingFraction(0, 500, 1.0, 93)

    for (let step = 1; step <= 100; step++) {
      const current = computeWettingFraction(step, 500, 1.0, 93)

      expect(current).toBeGreaterThanOrEqual(previous)
      previous = current
    }
  })

  it('stays bounded in [0, 1] across representative inputs', () => {
    const times = [0, 0.1, 1, 10, 60, 300, 600]
    const grindSizes = [100, 500, 1000]
    const roastLevels = [0.8, 1.0, 1.2]
    const temperatures = [20, 93]

    for (const time of times) {
      for (const grindSize of grindSizes) {
        for (const roastLevel of roastLevels) {
          for (const tempC of temperatures) {
            const fraction = computeWettingFraction(time, grindSize, roastLevel, tempC)

            expect(fraction).toBeGreaterThanOrEqual(0)
            expect(fraction).toBeLessThanOrEqual(1)
          }
        }
      }
    }
  })

  it('makes fines-sized particles effectively instant to wet at 100 μm and 93°C', () => {
    const tauWet = 1 / computeWettingRate(100, 1.0, 93)

    expect(tauWet).toBeLessThan(0.2)
  })

  it('still reaches >0.99 wetting within 300s for 1000 μm at 20°C', () => {
    expect(computeWettingFraction(300, 1000, 1.0, 20)).toBeGreaterThan(0.99)
  })

  it('stays finite and bounded for large time and extreme positive inputs', () => {
    const fraction = computeWettingFraction(100000, 50, 1.2, 100)
    const rate = computeWettingRate(50, 1.2, 100)

    expect(Number.isFinite(rate)).toBe(true)
    expect(Number.isFinite(fraction)).toBe(true)
    expect(fraction).toBeGreaterThanOrEqual(0)
    expect(fraction).toBeLessThanOrEqual(1)
  })
})
