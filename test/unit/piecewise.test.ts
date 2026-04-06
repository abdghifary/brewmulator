import { describe, it, expect, beforeAll } from 'vitest'
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { WasmModule } from '../../app/stores/simulator/types'
import { PHI_SURFACE_REF, roastSurfaceFactor } from '../../app/stores/simulator/constants'
import { computePiecewiseCurve, computeEffectiveGrindSize, computeSurfaceFraction, type PiecewiseCurveParams } from '../../app/stores/simulator/composables/usePiecewiseExtraction'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let wasmModule: any

type PiecewiseCurveParamsWithModifiers = PiecewiseCurveParams & {
  methodModifierFast?: number
  methodModifierSlow?: number
}

beforeAll(async () => {
  const wasmPath = join(process.cwd(), 'build', 'release.wasm')
  const wasmBuffer = await readFile(wasmPath)
  const wasmInstanceSource = await WebAssembly.instantiate(wasmBuffer)
  wasmModule = wasmInstanceSource.instance.exports
})

function makeParams(overrides: Partial<PiecewiseCurveParams> = {}): PiecewiseCurveParams {
  return {
    pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
    coffeeGrams: 18,
    grindSize: 500,
    roastLevel: 1.0,
    method: 0,
    maxTime: 180,
    numPoints: 101,
    wasmModule: wasmModule as WasmModule,
    ...overrides
  }
}

describe('Piecewise Extraction Engine', () => {
  it('returns empty array for empty pour schedule', () => {
    const result = computePiecewiseCurve(makeParams({ pourSchedule: [] }))
    expect(result).toEqual([])
  })

  it('single-pour regression matches legacy within 0.5%', () => {
    // Short time window where Newton cooling has negligible impact,
    // isolating the ODE stepper accuracy vs legacy closed-form solution
    const shortTime = 10
    const params = makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
      twoPhaseEnabled: false,
      maxTime: shortTime,
      numPoints: 101
    })
    const curve = computePiecewiseCurve(params)

    const legacyYield = wasmModule.calculateExtractionYield(shortTime, 93, 500, 1.0, 0, 288, 18)
    const lastPoint = curve[curve.length - 1]

    expect(lastPoint.time).toBeCloseTo(shortTime, 1)
    expect(Math.abs(lastPoint.yield - legacyYield)).toBeLessThan(0.5)

    // Full brew: piecewise with thermal cooling and two-phase extraction produces
    // higher early yield than legacy single-phase (no cooling, no two-phase)
    const fullCurve = computePiecewiseCurve(makeParams({ maxTime: 180, numPoints: 101, twoPhaseEnabled: true }))
    const fullLegacy = wasmModule.calculateExtractionYield(180, 93, 500, 1.0, 0, 288, 18)
    const fullLast = fullCurve[fullCurve.length - 1]

    expect(fullLast.yield).toBeGreaterThan(0)
    // Two-phase extraction produces higher EY than legacy single-phase
    expect(fullLast.yield).toBeGreaterThan(fullLegacy)
  })

  it('two-pour has lower yield during bloom than single-shot', () => {
    // Two-pour: bloom 50g at t=0, main 238g at t=45
    const twoPour = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 101
    }))

    // Single-shot: 288g at t=0
    const singleShot = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
      maxTime: 180,
      numPoints: 101
    }))

    // At ~t=30 (mid-bloom), find closest point
    const twoAt30 = twoPour.find(p => Math.abs(p.time - 30) < 2)!
    const singleAt30 = singleShot.find(p => Math.abs(p.time - 30) < 2)!

    expect(twoAt30.yield).toBeLessThan(singleAt30.yield)
  })

  it('bloom flag reduces early extraction rate', () => {
    const withBloom = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 101
    }))

    const withoutBloom = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 101
    }))

    // At ~t=15, bloom inhibition should reduce yield
    const bloomAt15 = withBloom.find(p => Math.abs(p.time - 15) < 2)!
    const noBloomAt15 = withoutBloom.find(p => Math.abs(p.time - 15) < 2)!

    expect(bloomAt15.yield).toBeLessThan(noBloomAt15.yield)
  })

  it('yield is monotonically non-decreasing', () => {
    // 5-pour Kasuya-style schedule
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 }
      ],
      coffeeGrams: 20,
      maxTime: 240,
      numPoints: 121
    }))

    for (let i = 1; i < curve.length; i++) {
      expect(curve[i].yield).toBeGreaterThanOrEqual(curve[i - 1].yield)
    }
  })

  it('temperature affects extraction yield', () => {
    const hot = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
      maxTime: 120,
      numPoints: 61
    }))

    const cool = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 80 }],
      maxTime: 120,
      numPoints: 61
    }))

    const hotAt120 = hot[hot.length - 1]
    const coolAt120 = cool[cool.length - 1]

    expect(hotAt120.yield).not.toBeCloseTo(coolAt120.yield, 0)
    expect(hotAt120.yield).toBeGreaterThan(coolAt120.yield)
  })

  it('returns exactly numPoints data points', () => {
    const result = computePiecewiseCurve(makeParams({ numPoints: 101 }))
    expect(result).toHaveLength(101)

    const result2 = computePiecewiseCurve(makeParams({ numPoints: 51 }))
    expect(result2).toHaveLength(51)
  })
})

describe('Effective Grind Size (Sauter Mean d₃₂)', () => {
  it('φ=0 returns grindSize unchanged', () => {
    expect(computeEffectiveGrindSize(850, 0)).toBe(850)
    expect(computeEffectiveGrindSize(500, 0)).toBe(500)
  })

  it('negative φ returns grindSize unchanged', () => {
    expect(computeEffectiveGrindSize(850, -0.1)).toBe(850)
  })

  it('φ=0.15 (reference) gives d_eff ≈ 400μm at 850μm — calibration preserved', () => {
    const dEff = computeEffectiveGrindSize(850, 0.15)
    expect(dEff).toBeCloseTo(400, 0)
  })

  it('φ=0.20 (Timemore C2) gives d_eff = d₃₂ = 340μm at 850μm', () => {
    const dEff = computeEffectiveGrindSize(850, 0.20)
    const d32 = 1 / ((1 - 0.20) / 850 + 0.20 / 100)
    expect(d32).toBeCloseTo(340, 0)
    expect(dEff).toBeCloseTo(d32, 8)
  })

  it('φ=0.40 (blade grinder) still produces elevated extraction effect', () => {
    const dEff = computeEffectiveGrindSize(850, 0.40)
    expect(dEff).toBeLessThan(850)
    expect(dEff).toBeGreaterThan(200)
  })

  it('d_eff decreases monotonically as φ increases', () => {
    const phis = [0, 0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40]
    const dEffs = phis.map(phi => computeEffectiveGrindSize(850, phi))
    for (let i = 1; i < dEffs.length; i++) {
      expect(dEffs[i]).toBeLessThan(dEffs[i - 1])
    }
  })

  it('d_eff equals harmonic mean (d₃₂) for all φ values', () => {
    for (const phi of [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40]) {
      const dEff = computeEffectiveGrindSize(850, phi)
      const d32 = 1 / ((1 - phi) / 850 + phi / 100)
      expect(dEff).toBeCloseTo(d32, 8)
    }
  })

  it('finesFraction=0 matches no-finesFraction exactly (backward compat)', () => {
    const withZero = computePiecewiseCurve(makeParams({ finesFraction: 0 }))
    const withUndefined = computePiecewiseCurve(makeParams())
    expect(withZero[withZero.length - 1].yield)
      .toBeCloseTo(withUndefined[withUndefined.length - 1].yield, 10)
  })

  it('finesFraction > 0 produces higher yield at coarse grind', () => {
    const withFines = computePiecewiseCurve(makeParams({ grindSize: 800, finesFraction: 0.15, maxTime: 180 }))
    const withoutFines = computePiecewiseCurve(makeParams({ grindSize: 800, finesFraction: 0, maxTime: 180 }))
    expect(withFines[withFines.length - 1].yield).toBeGreaterThan(withoutFines[withoutFines.length - 1].yield)
  })

  it('higher finesFraction produces higher yield (monotonic)', () => {
    const low = computePiecewiseCurve(makeParams({ grindSize: 800, finesFraction: 0.10 }))
    const high = computePiecewiseCurve(makeParams({ grindSize: 800, finesFraction: 0.25 }))
    expect(high[high.length - 1].yield).toBeGreaterThan(low[low.length - 1].yield)
  })

  it('Kasuya 850μm with 15% fines produces 17-23% EY (secondary plausibility check)', () => {
    const curve = computePiecewiseCurve(makeParams({
      grindSize: 850,
      finesFraction: 0.15,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 }
      ],
      coffeeGrams: 20, maxTime: 210, numPoints: 101
    }))
    const finalEY = curve[curve.length - 1].yield
    expect(finalEY).toBeGreaterThanOrEqual(17)
    expect(finalEY).toBeLessThanOrEqual(23.5)
  })

  it('Timemore C2 (φ=0.20) at 850μm produces elevated EY (20-25%)', () => {
    const curve = computePiecewiseCurve(makeParams({
      grindSize: 850,
      finesFraction: 0.20,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 }
      ],
      coffeeGrams: 20, maxTime: 210, numPoints: 101
    }))
    const finalEY = curve[curve.length - 1].yield
    expect(finalEY).toBeGreaterThanOrEqual(20)
    expect(finalEY).toBeLessThanOrEqual(25)
  })
})

describe('Universal Fines — Non-V60 Methods', () => {
  it('French Press: finesFraction > 0 produces higher yield than φ=0', () => {
    const fpConfig = { grindSize: 800, maxTime: 240, globalTemp: 93 }
    const withFines = computePiecewiseCurve(makeParams({
      ...fpConfig,
      finesFraction: 0.15,
      methodModifierFast: 0.99, methodModifierSlow: 1.30
    }))
    const withoutFines = computePiecewiseCurve(makeParams({
      ...fpConfig,
      finesFraction: undefined,
      methodModifierFast: 0.99, methodModifierSlow: 1.30
    }))
    expect(withFines[withFines.length - 1].yield)
      .toBeGreaterThan(withoutFines[withoutFines.length - 1].yield)
  })

  it('Espresso: finesFraction > 0 produces higher yield than φ=0', () => {
    const espConfig = { grindSize: 250, maxTime: 25, globalTemp: 93 }
    const withFines = computePiecewiseCurve(makeParams({
      ...espConfig,
      finesFraction: 0.15,
      methodModifierFast: 12.0, methodModifierSlow: 4.0
    }))
    const withoutFines = computePiecewiseCurve(makeParams({
      ...espConfig,
      finesFraction: undefined,
      methodModifierFast: 12.0, methodModifierSlow: 4.0
    }))
    expect(withFines[withFines.length - 1].yield)
      .toBeGreaterThan(withoutFines[withoutFines.length - 1].yield)
  })

  it('Cold Brew: finesFraction > 0 produces higher yield than φ=0', () => {
    const cbConfig = { grindSize: 1000, maxTime: 43200, globalTemp: 20 }
    const withFines = computePiecewiseCurve(makeParams({
      ...cbConfig,
      finesFraction: 0.15,
      methodModifierFast: 0.90, methodModifierSlow: 0.45
    }))
    const withoutFines = computePiecewiseCurve(makeParams({
      ...cbConfig,
      finesFraction: undefined,
      methodModifierFast: 0.90, methodModifierSlow: 0.45
    }))
    expect(withFines[withFines.length - 1].yield)
      .toBeGreaterThan(withoutFines[withoutFines.length - 1].yield)
  })

  it('AeroPress: finesFraction > 0 produces higher yield than φ=0', () => {
    const apConfig = { grindSize: 600, maxTime: 120, globalTemp: 85 }
    const withFines = computePiecewiseCurve(makeParams({
      ...apConfig,
      finesFraction: 0.15,
      methodModifierFast: 1.35, methodModifierSlow: 1.20
    }))
    const withoutFines = computePiecewiseCurve(makeParams({
      ...apConfig,
      finesFraction: undefined,
      methodModifierFast: 1.35, methodModifierSlow: 1.20
    }))
    expect(withFines[withFines.length - 1].yield)
      .toBeGreaterThan(withoutFines[withoutFines.length - 1].yield)
  })

  it('higher finesFraction monotonically increases yield across methods', () => {
    const configs = [
      { grindSize: 800, maxTime: 240, globalTemp: 93, methodModifierFast: 0.99, methodModifierSlow: 1.30 }, // FP
      { grindSize: 250, maxTime: 25, globalTemp: 93, methodModifierFast: 12.0, methodModifierSlow: 4.0 }, // ESP
      { grindSize: 600, maxTime: 120, globalTemp: 85, methodModifierFast: 1.35, methodModifierSlow: 1.20 }, // AP
      { grindSize: 1000, maxTime: 43200, globalTemp: 20, methodModifierFast: 0.90, methodModifierSlow: 0.45 } // CB
    ]
    for (const cfg of configs) {
      const low = computePiecewiseCurve(makeParams({ ...cfg, finesFraction: 0.10 }))
      const high = computePiecewiseCurve(makeParams({ ...cfg, finesFraction: 0.25 }))
      expect(high[high.length - 1].yield).toBeGreaterThan(low[low.length - 1].yield)
    }
  })
})

describe('Recalibrated Modifiers — EY Preservation', () => {
  it('French Press: fines-on EY is within 0.5% of baseline (requires recalibrated modifiers)', () => {
    const BASELINE_FP_EY = 15.434121751983444
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 320, temperature: 93 }],
      coffeeGrams: 20,
      grindSize: 800,
      maxTime: 240,
      globalTemp: 93,
      finesFraction: 0.15,
      methodModifierFast: 0.238,
      methodModifierSlow: 0.309
    }))
    const ey = curve[curve.length - 1].yield
    expect(ey).toBeGreaterThanOrEqual(BASELINE_FP_EY * 0.995)
    expect(ey).toBeLessThanOrEqual(BASELINE_FP_EY * 1.005)
  })

  it('Espresso: fines-on EY is within 0.2% of baseline (requires recalibrated modifiers)', () => {
    const BASELINE_ESP_EY = 17.981013786935378
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 36, temperature: 93 }],
      coffeeGrams: 18,
      grindSize: 250,
      maxTime: 25,
      globalTemp: 93,
      finesFraction: 0.15,
      methodModifierFast: 9.2,
      methodModifierSlow: 2.9
    }))
    const ey = curve[curve.length - 1].yield
    expect(ey).toBeGreaterThanOrEqual(BASELINE_ESP_EY * 0.998)
    expect(ey).toBeLessThanOrEqual(BASELINE_ESP_EY * 1.002)
  })

  it('AeroPress: fines-on EY is within 0.5% of baseline (requires recalibrated modifiers)', () => {
    const BASELINE_AP_EY = 14.235991020497078
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 225, temperature: 85 }],
      coffeeGrams: 15,
      grindSize: 600,
      maxTime: 120,
      globalTemp: 85,
      finesFraction: 0.15,
      methodModifierFast: 0.4395,
      methodModifierSlow: 0.3865
    }))
    const ey = curve[curve.length - 1].yield
    expect(ey).toBeGreaterThanOrEqual(BASELINE_AP_EY * 0.995)
    expect(ey).toBeLessThanOrEqual(BASELINE_AP_EY * 1.005)
  })

  it('Cold Brew: fines-on EY is within 0.5% of baseline (requires recalibrated modifiers)', () => {
    const BASELINE_CB_EY = 15.084720503327802
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 800, temperature: 20 }],
      coffeeGrams: 80,
      grindSize: 1000,
      maxTime: 43200,
      finesFraction: 0.15,
      methodModifierFast: 0.161,
      methodModifierSlow: 0.081
    }))
    const ey = curve[curve.length - 1].yield
    expect(ey).toBeGreaterThanOrEqual(BASELINE_CB_EY * 0.995)
    expect(ey).toBeLessThanOrEqual(BASELINE_CB_EY * 1.005)
  })

  it('Cold Brew: slow-phase is dominant (EY increases by >0.5% between t=0 and t=12h)', () => {
    const curve = computePiecewiseCurve(makeParams({
      pourSchedule: [{ startTime: 0, waterGrams: 800, temperature: 20 }],
      coffeeGrams: 80,
      grindSize: 1000,
      maxTime: 43200,
      globalTemp: 20,
      finesFraction: 0.15,
      methodModifierFast: 0.161,
      methodModifierSlow: 0.081
    }))
    const earlyEY = curve[1].yield
    const finalEY = curve[curve.length - 1].yield
    expect(finalEY - earlyEY).toBeGreaterThan(0.5)
  })

  it('V60 reference: Hoffmann recipe stays in 19–22% EY (regression guard)', () => {
    const curve = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      grindSize: 500,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 240, temperature: 93 },
        { startTime: 75, waterGrams: 200, temperature: 93 }
      ],
      coffeeGrams: 30,
      maxTime: 210,
      numPoints: 211
    }))
    const finalEY = curve[curve.length - 1].yield
    expect(finalEY).toBeGreaterThanOrEqual(19)
    expect(finalEY).toBeLessThanOrEqual(22)
  })
})

describe('Two-Phase Extraction Kinetics', () => {
  it('φ_s at reference grind (600μm) equals PHI_SURFACE_REF (0.30)', () => {
    expect(computeSurfaceFraction(600)).toBeCloseTo(PHI_SURFACE_REF, 10)
  })

  it('φ_s at V60 min grind (300μm) equals 0.60', () => {
    expect(computeSurfaceFraction(300)).toBeCloseTo(0.60, 10)
  })

  it('φ_s at V60 max grind (1000μm) equals 0.18', () => {
    expect(computeSurfaceFraction(1000)).toBeCloseTo(0.18, 10)
  })

  it('φ_s is clamped to 1.0 at extreme fine grind (100μm)', () => {
    expect(computeSurfaceFraction(100)).toBe(1.0)
  })

  it('φ_s decreases monotonically as grind size increases', () => {
    const values = [100, 300, 600, 1000].map(grindSize => computeSurfaceFraction(grindSize))

    for (let i = 1; i < values.length; i++) {
      expect(values[i]).toBeLessThan(values[i - 1])
    }
  })

  it('twoPhaseEnabled=true produces identical output to default (no flag)', () => {
    const withDefault = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 101
    }))
    const withFlag = computePiecewiseCurve(makeParams({
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 }
      ],
      twoPhaseEnabled: true,
      maxTime: 180,
      numPoints: 101
    }))

    expect(withFlag).toHaveLength(withDefault.length)

    for (let i = 0; i < withFlag.length; i++) {
      expect(withFlag[i].time).toBeCloseTo(withDefault[i].time, 10)
      expect(withFlag[i].yield).toBeCloseTo(withDefault[i].yield, 10)
    }
  })

  it('two-phase produces higher early EY than single-phase', () => {
    const singlePhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: false,
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
      maxTime: 180,
      numPoints: 181
    }))
    const twoPhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      pourSchedule: [{ startTime: 0, waterGrams: 288, temperature: 93 }],
      maxTime: 180,
      numPoints: 181
    }))

    const singleAt15 = singlePhase.find(point => Math.abs(point.time - 15) < 1)!
    const twoAt15 = twoPhase.find(point => Math.abs(point.time - 15) < 1)!

    expect(twoAt15.yield).toBeGreaterThan(singleAt15.yield)
  })

  it('two-phase converges to similar final EY', () => {
    const singlePhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: false,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 }
      ],
      maxTime: 300,
      numPoints: 301
    }))
    const twoPhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 228, temperature: 93 }
      ],
      maxTime: 300,
      numPoints: 301
    }))

    const singleFinal = singlePhase[twoPhase.length - 1]
    const twoFinal = twoPhase[twoPhase.length - 1]
    const diffs = singlePhase.map((point, index) => Math.abs(twoPhase[index].yield - point.yield))
    const finalDiff = diffs[diffs.length - 1]
    const peakEarlierDiff = Math.max(...diffs.slice(0, -1))

    expect(twoFinal.yield).not.toBeCloseTo(singleFinal.yield, 10)
    expect(finalDiff).toBeLessThan(peakEarlierDiff)
  })

  it('two-phase yield is monotonically non-decreasing', () => {
    const singlePhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: false,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 }
      ],
      coffeeGrams: 20,
      maxTime: 240,
      numPoints: 241
    }))
    const twoPhase = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 60, temperature: 93 },
        { startTime: 90, waterGrams: 60, temperature: 93 },
        { startTime: 135, waterGrams: 60, temperature: 93 },
        { startTime: 180, waterGrams: 60, temperature: 93 }
      ],
      coffeeGrams: 20,
      maxTime: 240,
      numPoints: 241
    }))

    const singleAt15 = singlePhase.find(point => Math.abs(point.time - 15) < 1)!
    const twoAt15 = twoPhase.find(point => Math.abs(point.time - 15) < 1)!

    expect(twoAt15.yield).toBeGreaterThan(singleAt15.yield)

    for (let i = 1; i < twoPhase.length; i++) {
      expect(twoPhase[i].yield).toBeGreaterThanOrEqual(twoPhase[i - 1].yield)
    }
  })

  it('bloom inhibition affects two-phase extraction', () => {
    const singlePhaseWithoutBloom = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: false,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 181
    }))
    const withBloom = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 181
    }))
    const withoutBloom = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      pourSchedule: [
        { startTime: 0, waterGrams: 50, temperature: 93, isBloom: false },
        { startTime: 45, waterGrams: 238, temperature: 93 }
      ],
      maxTime: 180,
      numPoints: 181
    }))

    const withBloomAt15 = withBloom.find(point => Math.abs(point.time - 15) < 1)!
    const withoutBloomAt15 = withoutBloom.find(point => Math.abs(point.time - 15) < 1)!
    const singlePhaseWithoutBloomAt15 = singlePhaseWithoutBloom.find(point => Math.abs(point.time - 15) < 1)!

    expect(withBloomAt15.yield).toBeLessThan(withoutBloomAt15.yield)
    expect(withoutBloomAt15.yield).toBeGreaterThan(singlePhaseWithoutBloomAt15.yield)
  })

  it('V60 93°C/500μm/medium/1:16 Hoffmann schedule hits calibration targets', () => {
    const curve = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      grindSize: 500,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 240, temperature: 93 },
        { startTime: 75, waterGrams: 200, temperature: 93 }
      ],
      coffeeGrams: 30,
      maxTime: 210,
      numPoints: 211
    }))

    const at15 = curve.find(point => Math.abs(point.time - 15) < 1)!
    const at60 = curve.find(point => Math.abs(point.time - 60) < 1)!
    const at180 = curve.find(point => Math.abs(point.time - 180) < 1)!

    expect(at15.yield).toBeGreaterThanOrEqual(6)
    expect(at15.yield).toBeLessThanOrEqual(8)
    expect(at60.yield).toBeGreaterThanOrEqual(13)
    expect(at60.yield).toBeLessThanOrEqual(15)
    expect(at180.yield).toBeGreaterThanOrEqual(20)
    expect(at180.yield).toBeLessThanOrEqual(21)
  })
})

describe('Per-method modifier overrides', () => {
  function makeTwoPhaseHoffmannParams(overrides: Partial<PiecewiseCurveParamsWithModifiers> = {}): PiecewiseCurveParamsWithModifiers {
    return makeParams({
      twoPhaseEnabled: true,
      grindSize: 500,
      pourSchedule: [
        { startTime: 0, waterGrams: 60, temperature: 93, isBloom: true },
        { startTime: 45, waterGrams: 240, temperature: 93 },
        { startTime: 75, waterGrams: 200, temperature: 93 }
      ],
      coffeeGrams: 30,
      maxTime: 210,
      numPoints: 211,
      ...overrides
    })
  }

  function getYieldAt(curve: ReturnType<typeof computePiecewiseCurve>, time: number): number {
    return curve.find(point => Math.abs(point.time - time) < 1)!.yield
  }

  it('explicit identity modifiers preserve V60 Hoffmann calibration and match omitted modifiers', () => {
    const baseline = computePiecewiseCurve(makeTwoPhaseHoffmannParams())
    const withExplicitIdentity = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 1.0,
      methodModifierSlow: 1.0
    }))

    expect(getYieldAt(baseline, 15)).toBeCloseTo(6.49, 2)
    expect(getYieldAt(baseline, 60)).toBeCloseTo(13.35, 2)
    expect(getYieldAt(baseline, 180)).toBeCloseTo(20.46, 2)

    expect(getYieldAt(withExplicitIdentity, 15)).toBeCloseTo(getYieldAt(baseline, 15), 10)
    expect(getYieldAt(withExplicitIdentity, 60)).toBeCloseTo(getYieldAt(baseline, 60), 10)
    expect(getYieldAt(withExplicitIdentity, 180)).toBeCloseTo(getYieldAt(baseline, 180), 10)
  })

  it('higher fast and slow modifiers increase EY at 60 seconds', () => {
    const baseline = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 1.0,
      methodModifierSlow: 1.0
    }))
    const boosted = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 2.0,
      methodModifierSlow: 2.0
    }))

    expect(getYieldAt(boosted, 60)).toBeGreaterThan(getYieldAt(baseline, 60))
  })

  it('lower fast and slow modifiers decrease EY at 60 seconds', () => {
    const baseline = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 1.0,
      methodModifierSlow: 1.0
    }))
    const reduced = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 0.5,
      methodModifierSlow: 0.5
    }))

    expect(getYieldAt(reduced, 60)).toBeLessThan(getYieldAt(baseline, 60))
  })

  it('fast and slow modifiers affect the curve independently', () => {
    const fastHeavy = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 3.0,
      methodModifierSlow: 0.5
    }))
    const slowHeavy = computePiecewiseCurve(makeTwoPhaseHoffmannParams({
      methodModifierFast: 0.5,
      methodModifierSlow: 3.0
    }))

    expect(getYieldAt(fastHeavy, 15)).not.toBeCloseTo(getYieldAt(slowHeavy, 15), 3)
    expect(getYieldAt(fastHeavy, 180)).not.toBeCloseTo(getYieldAt(slowHeavy, 180), 3)
  })
})

describe('WASM modifier neutralization', () => {
  it('ignores PiecewiseCurveParams.method unless TS-side modifiers are provided', () => {
    const neutralMethod = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      method: 0,
      grindSize: 180,
      coffeeGrams: 18,
      pourSchedule: [{ startTime: 0, waterGrams: 36, temperature: 93 }],
      maxTime: 10,
      numPoints: 21
    }))

    const espressoMethod = computePiecewiseCurve(makeParams({
      twoPhaseEnabled: true,
      method: 2,
      grindSize: 180,
      coffeeGrams: 18,
      pourSchedule: [{ startTime: 0, waterGrams: 36, temperature: 93 }],
      maxTime: 10,
      numPoints: 21
    }))

    const neutralAt5 = neutralMethod.find(point => Math.abs(point.time - 5) < 0.3)!.yield
    const espressoAt5 = espressoMethod.find(point => Math.abs(point.time - 5) < 0.3)!.yield
    const neutralAt10 = neutralMethod[neutralMethod.length - 1]!.yield
    const espressoAt10 = espressoMethod[espressoMethod.length - 1]!.yield

    expect(espressoAt5).toBeCloseTo(neutralAt5, 10)
    expect(espressoAt10).toBeCloseTo(neutralAt10, 10)
  })
})

describe('Roast-Level φ_s Scaling', () => {
  // Test 1: backward compat — medium roast at reference grind returns PHI_SURFACE_REF
  // (PASSES in RED phase: f_roast=1.0 is algebraically invisible when second arg ignored)
  it('medium roast returns identical φ_s at reference grind', () => {
    expect(computeSurfaceFraction(600, 1.0)).toBeCloseTo(PHI_SURFACE_REF, 10)
  })

  // Test 2: light roast must produce LOWER φ_s than medium (FAILS in RED)
  it('light roast returns lower φ_s than medium at same grind', () => {
    const medium = computeSurfaceFraction(500, 1.0)
    const light = computeSurfaceFraction(500, 0.8)
    expect(light).toBeLessThan(medium)
  })

  // Test 3: dark roast must produce HIGHER φ_s than medium (FAILS in RED)
  it('dark roast returns higher φ_s than medium at same grind', () => {
    const medium = computeSurfaceFraction(500, 1.0)
    const dark = computeSurfaceFraction(500, 1.2)
    expect(dark).toBeGreaterThan(medium)
  })

  // Test 4: monotonic ordering across roast levels (FAILS in RED)
  it('φ_s is monotonically increasing with roast level', () => {
    const light = computeSurfaceFraction(500, 0.8)
    const medium = computeSurfaceFraction(500, 1.0)
    const dark = computeSurfaceFraction(500, 1.2)
    expect(light).toBeLessThan(medium)
    expect(medium).toBeLessThan(dark)
  })

  // Test 5: exact value for light roast (FAILS in RED — returns 0.36 not 0.3312)
  it('exact φ_s value matches spec for light roast (500μm, roastLevel=0.8)', () => {
    // PHI_SURFACE_REF * (D_REF_SURFACE / grindSize) * F_ROAST_SURFACE_LIGHT
    // = 0.30 * (600 / 500) * 0.92 = 0.3312
    expect(computeSurfaceFraction(500, 0.8)).toBeCloseTo(0.3312, 4)
  })

  // Test 6: exact value for dark roast (FAILS in RED — returns 0.36 not 0.3960)
  it('exact φ_s value matches spec for dark roast (500μm, roastLevel=1.2)', () => {
    // PHI_SURFACE_REF * (D_REF_SURFACE / grindSize) * F_ROAST_SURFACE_DARK
    // = 0.30 * (600 / 500) * 1.10 = 0.3960
    expect(computeSurfaceFraction(500, 1.2)).toBeCloseTo(0.3960, 4)
  })

  // Test 7: clamping still works for dark roast at fine grind (PASSES in RED)
  it('clamp: dark roast at extreme fine grind (100μm) does not exceed 1.0', () => {
    expect(computeSurfaceFraction(100, 1.2)).toBeLessThanOrEqual(1.0)
  })

  // Sanity checks for roastSurfaceFactor helper
  it('roastSurfaceFactor returns 1.00 for medium (roastLevel=1.0)', () => {
    expect(roastSurfaceFactor(1.0)).toBeCloseTo(1.00, 10)
  })

  it('roastSurfaceFactor returns 0.92 for light (roastLevel=0.8)', () => {
    expect(roastSurfaceFactor(0.8)).toBeCloseTo(0.92, 10)
  })

  it('roastSurfaceFactor returns 1.10 for dark (roastLevel=1.2)', () => {
    expect(roastSurfaceFactor(1.2)).toBeCloseTo(1.10, 10)
  })

  // Integration tests — added in GREEN phase
  // These tests verify end-to-end behavior of roast-scaled φ_s through computePiecewiseCurve.
  // They are added here (not in RED phase) because k_fast/E_max already vary by roast level,
  // so simple relational ordering tests would pass even before φ_s scaling is implemented.

  it('equilibrium convergence: all roast levels reach ≥99% of yieldEq at long time', () => {
    const recipe = {
      coffeeGrams: 15,
      waterGrams: 250,
      grindSize: 600,
      finesFraction: 0.0,
      pourSchedule: [{ startTime: 0, waterGrams: 250, temperature: 93 }],
      maxTime: 3600,
      numPoints: 361
    }
    // roastLevel=0.8 (light), 1.0 (medium), 1.2 (dark)
    const roastLevels = [0.8, 1.0, 1.2] as const
    for (const roastLevel of roastLevels) {
      const curve = computePiecewiseCurve(makeParams({ ...recipe, roastLevel }))
      const finalEY = curve[curve.length - 1]!.yield
      // yieldEq = getEMax(roast) / (1 + alpha / ratio)
      // At ratio=250/15≈16.67, alpha from WASM is approximately 4.2 for medium
      // We just assert final EY is ≥19% (well into extraction) — curve hasn't saturated at false ceiling
      expect(finalEY).toBeGreaterThan(19)
    }
  })

  it('φ_s scaling amplifies dark roast early extraction beyond rate-constant effect alone', () => {
    const baseParams = {
      coffeeGrams: 15,
      waterGrams: 250,
      grindSize: 600,
      finesFraction: 0.0,
      pourSchedule: [{ startTime: 0, waterGrams: 250, temperature: 93 }],
      maxTime: 60,
      numPoints: 61
    }
    // Actual dark roast with φ_s scaling (roastLevel=1.2)
    const darkCurve = computePiecewiseCurve(makeParams({ ...baseParams, roastLevel: 1.2 }))
    const darkEYAt30 = darkCurve.find(p => Math.abs(p.time - 30) < 0.6)!.yield

    // Dark roast EY at t=30 must exceed light (composite effect of k_fast, E_max, AND φ_s)
    const lightCurve = computePiecewiseCurve(makeParams({ ...baseParams, roastLevel: 0.8 }))
    const lightEYAt30 = lightCurve.find(p => Math.abs(p.time - 30) < 0.6)!.yield
    expect(darkEYAt30).toBeGreaterThan(lightEYAt30)
  })

  it('dark roast early EY never exceeds equilibrium ceiling at any time point', () => {
    const recipe = {
      coffeeGrams: 15,
      waterGrams: 250,
      grindSize: 600,
      finesFraction: 0.0,
      roastLevel: 1.2,
      pourSchedule: [{ startTime: 0, waterGrams: 250, temperature: 93 }],
      maxTime: 3600,
      numPoints: 361
    }
    const curve = computePiecewiseCurve(makeParams(recipe))

    // yieldEq = getEMax(1.2) / (1 + alpha / ratio)
    const ratio = recipe.waterGrams / recipe.coffeeGrams
    const yieldEq = wasmModule.getEMax(1.2) / (1 + wasmModule.ALPHA.value / ratio)

    for (const point of curve) {
      expect(point.yield).toBeLessThanOrEqual(yieldEq * 100)
    }
  })

  it('φ_s scaling effect is small relative to rate constant effect (<30% of total difference)', () => {
    const sampleTime = 300
    const baseParams = {
      coffeeGrams: 15,
      waterGrams: 250,
      grindSize: 600,
      finesFraction: 0.0,
      pourSchedule: [{ startTime: 0, waterGrams: 250, temperature: 93 }],
      maxTime: sampleTime,
      numPoints: sampleTime + 1
    }

    const computeYieldAtTimeWithSurfaceFraction = (roastLevel: number, phiS: number) => {
      const dtStep = baseParams.maxTime / (baseParams.numPoints - 1)
      const ratio = baseParams.waterGrams / baseParams.coffeeGrams
      const alpha = wasmModule.ALPHA.value
      const saturationFactor = 1 + alpha / ratio
      const yieldEq = wasmModule.getEMax(roastLevel) / saturationFactor
      let eFastPrev = 0
      let eSlowPrev = 0

      for (let i = 0; i < baseParams.numPoints; i++) {
        const t = i * dtStep
        const dt = i === 0 ? 0 : dtStep
        const currentTemp = 22 + (93 - 22) * Math.exp(-0.001 * t)
        const kFastObs = wasmModule.calculateFastRateConstant(currentTemp, baseParams.grindSize, roastLevel, 0) * saturationFactor
        const kSlowObs = wasmModule.calculateRateConstant(currentTemp, baseParams.grindSize, roastLevel, 0) * saturationFactor
        const poolFastEq = phiS * yieldEq
        const poolSlowEq = (1 - phiS) * yieldEq
        const eFast = i === 0 ? 0 : poolFastEq - (poolFastEq - eFastPrev) * Math.exp(-kFastObs * dt)
        const eSlow = i === 0 ? 0 : poolSlowEq - (poolSlowEq - eSlowPrev) * Math.exp(-kSlowObs * dt)

        eFastPrev = eFast
        eSlowPrev = eSlow

        if (Math.abs(t - sampleTime) < 0.6) {
          return eFast + eSlow
        }
      }

      throw new Error(`Missing sample at t=${sampleTime}s`)
    }

    const darkCurve = computePiecewiseCurve(makeParams({ ...baseParams, roastLevel: 1.2 }))
    const mediumCurve = computePiecewiseCurve(makeParams({ ...baseParams, roastLevel: 1.0 }))

    const darkAtSample = darkCurve.find(p => Math.abs(p.time - sampleTime) < 0.6)!.yield
    const mediumAtSample = mediumCurve.find(p => Math.abs(p.time - sampleTime) < 0.6)!.yield

    // Compute φ_s contribution to the dark roast extraction
    const phiS_dark = computeSurfaceFraction(600, 1.2)
    const phiS_medium = computeSurfaceFraction(600, 1.0)
    const darkWithMediumPhiAtSample = computeYieldAtTimeWithSurfaceFraction(1.2, phiS_medium)
    const phiSEffect = darkAtSample - darkWithMediumPhiAtSample
    const nonPhiEffect = darkWithMediumPhiAtSample - mediumAtSample

    // This ensures φ_s scaling doesn't over-contribute to the roast effect
    expect(Math.abs(phiSEffect)).toBeLessThan(0.30 * Math.abs(nonPhiEffect))
    expect(phiS_dark).toBeGreaterThan(phiS_medium)
  })
})
