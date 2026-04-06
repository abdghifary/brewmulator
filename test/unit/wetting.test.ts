import { describe, it, expect, beforeAll } from 'vitest'
import { readFile } from 'fs/promises'
import { join } from 'path'
import { VISCOSITY_A, VISCOSITY_B } from '../../app/stores/simulator/constants'
import type { WasmModule } from '../../app/stores/simulator/types'
import {
  computePiecewiseCurve,
  type PiecewiseCurveParams,
} from '../../app/stores/simulator/composables/usePiecewiseExtraction'
import {
  computeWettingFraction,
  computeWettingRate,
  waterViscosity,
  roastWettingFactor,
} from '../../app/stores/simulator/composables/useWetting'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let wasmModule: any

type WettingPiecewiseParams = PiecewiseCurveParams & {
  supportsWetting?: boolean
}

beforeAll(async () => {
  const wasmPath = join(process.cwd(), 'build', 'release.wasm')
  const wasmBuffer = await readFile(wasmPath)
  const wasmInstanceSource = await WebAssembly.instantiate(wasmBuffer)
  wasmModule = wasmInstanceSource.instance.exports
})

function makePiecewiseParams(overrides: Partial<WettingPiecewiseParams> = {}): WettingPiecewiseParams {
  return {
    pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
    coffeeGrams: 18,
    grindSize: 500,
    roastLevel: 1.0,
    method: 0,
    maxTime: 240,
    numPoints: 241,
    wasmModule: wasmModule as WasmModule,
    twoPhaseEnabled: true,
    ...overrides,
  }
}

function expectWithinPercent(actual: number, expected: number, percentTolerance: number): void {
  const tolerance = expected * percentTolerance
  expect(actual).toBeGreaterThanOrEqual(expected - tolerance)
  expect(actual).toBeLessThanOrEqual(expected + tolerance)
}

function getYieldAt(curve: ReturnType<typeof computePiecewiseCurve>, time: number, tolerance = 0.6): number {
  const point = curve.find(entry => Math.abs(entry.time - time) < tolerance)

  expect(point).toBeDefined()
  return point!.yield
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

describe('computePiecewiseCurve with wetting', () => {
  it('keeps backward compatibility when supportsWetting is omitted vs explicitly false', () => {
    const omitted = computePiecewiseCurve(makePiecewiseParams() as PiecewiseCurveParams)
    const disabled = computePiecewiseCurve(makePiecewiseParams({ supportsWetting: false }) as PiecewiseCurveParams)

    expect(disabled).toHaveLength(omitted.length)
    for (let i = 0; i < omitted.length; i++) {
      expect(disabled[i]!.time).toBeCloseTo(omitted[i]!.time, 12)
      expect(disabled[i]!.yield).toBeCloseTo(omitted[i]!.yield, 12)
    }
  })

  it('suppresses early extraction at t≈5s when supportsWetting=true', () => {
    const withoutWetting = computePiecewiseCurve(makePiecewiseParams({ supportsWetting: false }) as PiecewiseCurveParams)
    const withWetting = computePiecewiseCurve(makePiecewiseParams({ supportsWetting: true }) as PiecewiseCurveParams)

    const noWetAt5 = withoutWetting.find(point => Math.abs(point.time - 5) < 0.6)!
    const wetAt5 = withWetting.find(point => Math.abs(point.time - 5) < 0.6)!

    expect(wetAt5.yield).toBeLessThan(noWetAt5.yield)
  })

  it('converges by t=120s to within 0.5% absolute EY difference', () => {
    const withoutWetting = computePiecewiseCurve(makePiecewiseParams({ supportsWetting: false, maxTime: 120, numPoints: 121 }) as PiecewiseCurveParams)
    const withWetting = computePiecewiseCurve(makePiecewiseParams({ supportsWetting: true, maxTime: 120, numPoints: 121 }) as PiecewiseCurveParams)

    const noWetAt120 = withoutWetting[withoutWetting.length - 1]!
    const wetAt120 = withWetting[withWetting.length - 1]!

    expect(Math.abs(wetAt120.yield / 100 - noWetAt120.yield / 100)).toBeLessThan(0.005)
  })

  it('keeps fast-phase dominated extraction at t≈1s effectively unchanged', () => {
    const withoutWetting = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: false,
      grindSize: 100,
      maxTime: 20,
      numPoints: 201,
    }) as PiecewiseCurveParams)
    const withWetting = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      grindSize: 100,
      maxTime: 20,
      numPoints: 201,
    }) as PiecewiseCurveParams)

    const noWetAt1 = withoutWetting.find(point => Math.abs(point.time - 1) < 0.06)!
    const wetAt1 = withWetting.find(point => Math.abs(point.time - 1) < 0.06)!

    expect(wetAt1.yield).toBeCloseTo(noWetAt1.yield, 2)
  })

  it('keeps final EY in plausible V60 range at t=240s with wetting enabled', () => {
    const withWetting = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 },
      ],
      maxTime: 240,
      numPoints: 241,
    }) as PiecewiseCurveParams)

    const finalEY = withWetting[withWetting.length - 1]!.yield
    expect(finalEY).toBeGreaterThanOrEqual(15)
    expect(finalEY).toBeLessThanOrEqual(24)
  })

  it('applies stronger suppression when bloom and wetting gates are combined', () => {
    const baseline = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: false,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
        { startTime: 45, waterGrams: 238, temperature: 93 },
      ],
      maxTime: 180,
      numPoints: 181,
    }) as PiecewiseCurveParams)

    const bloomOnly = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: false,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 238, temperature: 93 },
      ],
      maxTime: 180,
      numPoints: 181,
    }) as PiecewiseCurveParams)

    const wettingOnly = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
        { startTime: 45, waterGrams: 238, temperature: 93 },
      ],
      maxTime: 180,
      numPoints: 181,
    }) as PiecewiseCurveParams)

    const combined = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 238, temperature: 93 },
      ],
      maxTime: 180,
      numPoints: 181,
    }) as PiecewiseCurveParams)

    const baselineAt15 = baseline.find(point => Math.abs(point.time - 15) < 1)!
    const bloomOnlyAt15 = bloomOnly.find(point => Math.abs(point.time - 15) < 1)!
    const wettingOnlyAt15 = wettingOnly.find(point => Math.abs(point.time - 15) < 1)!
    const combinedAt15 = combined.find(point => Math.abs(point.time - 15) < 1)!

    expect(combinedAt15.yield).toBeLessThan(bloomOnlyAt15.yield)
    expect(combinedAt15.yield).toBeLessThan(wettingOnlyAt15.yield)
    expect(combinedAt15.yield).toBeLessThan(baselineAt15.yield)
  })

  it('maintains monotonic non-decreasing yield with wetting enabled', () => {
    const curve = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 },
      ],
      coffeeGrams: 20,
      maxTime: 240,
      numPoints: 241,
    }) as PiecewiseCurveParams)

    for (let i = 1; i < curve.length; i++) {
      expect(curve[i]!.yield).toBeGreaterThanOrEqual(curve[i - 1]!.yield)
    }
  })
})

describe('wetting integration edge cases', () => {
  it('keeps all four bloom and wetting gate variants strictly ordered at t≈2s', () => {
    const nonBloomSchedule = [
      { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
      { startTime: 45, waterGrams: 238, temperature: 93 },
    ]
    const bloomSchedule = [
      { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
      { startTime: 45, waterGrams: 238, temperature: 93 },
    ]

    const neither = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: false,
      pourSchedule: nonBloomSchedule,
      maxTime: 180,
      numPoints: 721,
    }) as PiecewiseCurveParams)

    const bloomOnly = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: false,
      pourSchedule: bloomSchedule,
      maxTime: 180,
      numPoints: 721,
    }) as PiecewiseCurveParams)

    const wettingOnly = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: nonBloomSchedule,
      maxTime: 180,
      numPoints: 721,
    }) as PiecewiseCurveParams)

    const both = computePiecewiseCurve(makePiecewiseParams({
      supportsWetting: true,
      pourSchedule: bloomSchedule,
      maxTime: 180,
      numPoints: 721,
    }) as PiecewiseCurveParams)

    const neitherAt2 = getYieldAt(neither, 2, 0.2)
    const bloomOnlyAt2 = getYieldAt(bloomOnly, 2, 0.2)
    const wettingOnlyAt2 = getYieldAt(wettingOnly, 2, 0.2)
    const bothAt2 = getYieldAt(both, 2, 0.2)

    expect(bothAt2).toBeLessThan(bloomOnlyAt2)
    expect(bothAt2).toBeLessThan(wettingOnlyAt2)
    expect(bothAt2).toBeLessThan(neitherAt2)
    expect(bloomOnlyAt2).toBeLessThan(neitherAt2)
    expect(wettingOnlyAt2).toBeLessThan(neitherAt2)
    expect(new Set([
      neitherAt2.toFixed(12),
      bloomOnlyAt2.toFixed(12),
      wettingOnlyAt2.toFixed(12),
      bothAt2.toFixed(12),
    ]).size).toBe(4)
  })

  it('cold brew wetting converges to baseline by 12h while still suppressing EY at 60s', () => {
    const coldBrewBase = {
      pourSchedule: [{ startTime: 0, waterGrams: 800, temperature: 20 }],
      coffeeGrams: 80,
      grindSize: 1000,
      globalTemp: 20,
      maxTime: 43200,
      numPoints: 50,
      methodModifierFast: 0.161,
      methodModifierSlow: 0.081,
    }

    const noWetLong = computePiecewiseCurve(makePiecewiseParams({
      ...coldBrewBase,
      supportsWetting: false,
    }) as PiecewiseCurveParams)
    const wetLong = computePiecewiseCurve(makePiecewiseParams({
      ...coldBrewBase,
      supportsWetting: true,
    }) as PiecewiseCurveParams)

    const noWetFinalEY = noWetLong[noWetLong.length - 1]!.yield / 100
    const wetFinalEY = wetLong[wetLong.length - 1]!.yield / 100

    expect(Math.abs(wetFinalEY - noWetFinalEY)).toBeLessThan(0.005)

    const noWetEarly = computePiecewiseCurve(makePiecewiseParams({
      ...coldBrewBase,
      supportsWetting: false,
      maxTime: 600,
      numPoints: 601,
    }) as PiecewiseCurveParams)
    const wetEarly = computePiecewiseCurve(makePiecewiseParams({
      ...coldBrewBase,
      supportsWetting: true,
      maxTime: 600,
      numPoints: 601,
    }) as PiecewiseCurveParams)

    const noWetAt60 = getYieldAt(noWetEarly, 60)
    const wetAt60 = getYieldAt(wetEarly, 60)

    expect(wetAt60).toBeLessThan(noWetAt60)
  })

  it('treats espresso-range grinds as effectively instant to wet', () => {
    const noWetCurve = computePiecewiseCurve(makePiecewiseParams({
      pourSchedule: [{ startTime: 0, waterGrams: 36, temperature: 93 }],
      coffeeGrams: 18,
      grindSize: 150,
      globalTemp: 93,
      maxTime: 5,
      numPoints: 101,
      supportsWetting: false,
    }) as PiecewiseCurveParams)
    const wetCurve = computePiecewiseCurve(makePiecewiseParams({
      pourSchedule: [{ startTime: 0, waterGrams: 36, temperature: 93 }],
      coffeeGrams: 18,
      grindSize: 150,
      globalTemp: 93,
      maxTime: 5,
      numPoints: 101,
      supportsWetting: true,
    }) as PiecewiseCurveParams)

    const noWetAt5 = noWetCurve[noWetCurve.length - 1]!.yield / 100
    const wetAt5 = wetCurve[wetCurve.length - 1]!.yield / 100

    expect(Math.abs(wetAt5 - noWetAt5)).toBeLessThan(0.001)
    expect(computeWettingFraction(2, 150, 1.0, 93)).toBeGreaterThan(0.99)
  })

  it('very coarse grinds delay early extraction but mostly converge by 180s', () => {
    const noWetCurve = computePiecewiseCurve(makePiecewiseParams({
      grindSize: 1200,
      globalTemp: 93,
      maxTime: 180,
      numPoints: 721,
      supportsWetting: false,
    }) as PiecewiseCurveParams)
    const wetCurve = computePiecewiseCurve(makePiecewiseParams({
      grindSize: 1200,
      globalTemp: 93,
      maxTime: 180,
      numPoints: 721,
      supportsWetting: true,
    }) as PiecewiseCurveParams)

    const noWetAt15 = getYieldAt(noWetCurve, 15, 0.2)
    const wetAt15 = getYieldAt(wetCurve, 15, 0.2)
    const noWetAt180 = noWetCurve[noWetCurve.length - 1]!.yield / 100
    const wetAt180 = wetCurve[wetCurve.length - 1]!.yield / 100

    expect(wetAt15).toBeLessThan(noWetAt15 * 0.9)
    expect(Math.abs(wetAt180 - noWetAt180)).toBeLessThan(0.01)
  })

  it('keeps method outputs isolated when another call enables wetting', () => {
    const v60LikeBase = {
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 },
      ],
      coffeeGrams: 18,
      grindSize: 500,
      maxTime: 180,
      numPoints: 181,
      methodModifierFast: 1.0,
      methodModifierSlow: 1.0,
    }
    const frenchPressLikeParams = makePiecewiseParams({
      pourSchedule: [{ startTime: 0, waterGrams: 320, temperature: 93 }],
      coffeeGrams: 20,
      grindSize: 800,
      method: 1,
      globalTemp: 93,
      maxTime: 240,
      numPoints: 121,
      methodModifierFast: 0.25,
      methodModifierSlow: 0.5,
      supportsWetting: false,
    }) as PiecewiseCurveParams

    computePiecewiseCurve(makePiecewiseParams({
      ...v60LikeBase,
      supportsWetting: false,
    }) as PiecewiseCurveParams)
    const frenchAfterDryV60 = computePiecewiseCurve(frenchPressLikeParams)

    computePiecewiseCurve(makePiecewiseParams({
      ...v60LikeBase,
      supportsWetting: true,
    }) as PiecewiseCurveParams)
    const frenchAfterWetV60 = computePiecewiseCurve(frenchPressLikeParams)

    expect(frenchAfterWetV60).toHaveLength(frenchAfterDryV60.length)
    for (let i = 0; i < frenchAfterDryV60.length; i++) {
      expect(frenchAfterWetV60[i]!.time).toBeCloseTo(frenchAfterDryV60[i]!.time, 12)
      expect(frenchAfterWetV60[i]!.yield).toBeCloseTo(frenchAfterDryV60[i]!.yield, 12)
    }
  })
})
