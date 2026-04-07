import type { BrewMethod, MethodPresetOption, RoastLevel, BrewPreset, V60RecipeTemplate } from './types'

export const METHOD_PRESET_OPTIONS: MethodPresetOption[] = [
  { id: 'v60', label: 'V60', icon: 'i-lucide-filter' },
  { id: 'frenchPress', label: 'French Press', icon: 'i-lucide-coffee' },
  { id: 'espresso', label: 'Espresso', icon: 'i-lucide-gauge' },
  { id: 'aeropress', label: 'AeroPress', icon: 'i-lucide-arrow-down-to-line' },
  { id: 'coldBrew', label: 'Cold Brew', icon: 'i-lucide-snowflake' }
]

export const T_AMBIENT = 22 // °C, ambient temperature
export const H_COOL = 0.001 // /s, Newton cooling coefficient (~4°C/min, realistic for V60)
export const K_DEGAS = 0.03 // /s, CO2 degassing rate
export const BLOOM_INHIBITION = 0.6 // initial rate reduction during bloom
export const VISCOSITY_A = 0.002612287233188705
export const VISCOSITY_B = 1744.1038721534696
export const K_WET_REF = 0.25 // /s, wetting rate constant at reference conditions
export const D_REF_WET = 500 // μm, reference grain diameter for kWet scaling
export const T_REF_WET = 93 // °C, reference temperature for kWet scaling
export const MAX_POUR_STEPS = 10 // max pour steps per schedule
export const MIN_POUR_WATER_GRAMS = 1 // minimum water per pour step (grams)
export const MIN_POUR_START_TIME = 0 // minimum start time (seconds)
export const MIN_TEMP_OVERRIDE = 80 // °C, matches V60 tempRange lower bound
export const MAX_TEMP_OVERRIDE = 100 // °C, matches V60 tempRange upper bound

// Bimodal PSD constants — Sauter mean diameter d₃₂ model (Moroney 2015)
// Reference: Gagné 2023 — fines defined as <100μm via laser diffraction
export const FINES_GRIND_SIZE = 100 // μm, fixed fines bin grind size
export const DEFAULT_FINES_FRACTION = 0.15 // typical mid-range grinder (Gagné 2023)
export const MAX_FINES_FRACTION = 0.40 // upper bound — blade grinder territory

// Two-phase extraction kinetics — surface wash parameters (Spiro & Selwood 1984)
export const PHI_SURFACE_REF = 0.30
export const D_REF_SURFACE = 600

// Roast-dependent surface fraction factors — piecewise linear scaling
// f_roast,surface: light(0.8)→0.92, medium(1.0)→1.00, dark(1.2)→1.10
// Values are model inferences from indirect porosity/friability evidence.
// See docs/research/roast-dependent-phi-s.md for justification.
export const F_ROAST_SURFACE_LIGHT = 0.92
export const F_ROAST_SURFACE_MEDIUM = 1.00
export const F_ROAST_SURFACE_DARK = 1.10

export const v60Templates: V60RecipeTemplate[] = [
  {
    name: 'Tetsu Kasuya 4:6',
    coffeeGrams: 20,
    totalWater: 300,
    grindSize: 850,
    pourSchedule: [
      { startTime: 0, waterGrams: 60, isBloom: true, label: 'Bloom' },
      { startTime: 45, waterGrams: 60, label: 'Pour 2' },
      { startTime: 90, waterGrams: 60, label: 'Pour 3' },
      { startTime: 135, waterGrams: 60, label: 'Pour 4' },
      { startTime: 180, waterGrams: 60, label: 'Pour 5' }
    ],
    totalBrewTime: 210,
    description: 'Tetsu Kasuya 4:6 method — 5 equal pours at 45s intervals'
  },
  {
    name: 'James Hoffmann',
    coffeeGrams: 30,
    totalWater: 500,
    grindSize: 750,
    pourSchedule: [
      { startTime: 0, waterGrams: 60, isBloom: true, label: 'Bloom' },
      { startTime: 45, waterGrams: 240, label: 'Main pour' },
      { startTime: 75, waterGrams: 200, label: 'Top-off' }
    ],
    totalBrewTime: 210,
    description: 'James Hoffmann Ultimate V60 — bloom + single large pour + top-off'
  },
  {
    name: 'Scott Rao',
    coffeeGrams: 22,
    totalWater: 360,
    grindSize: 700,
    pourSchedule: [
      { startTime: 0, waterGrams: 66, isBloom: true, label: 'Bloom' },
      { startTime: 45, waterGrams: 134, label: 'Main pour' },
      { startTime: 75, waterGrams: 160, label: 'Final pour' }
    ],
    totalBrewTime: 195,
    description: 'Scott Rao method — 3x dose bloom, then two pours with Rao spin'
  },
  {
    name: 'Lance Hedrick',
    coffeeGrams: 15,
    totalWater: 250,
    grindSize: 600,
    pourSchedule: [
      { startTime: 0, waterGrams: 45, isBloom: true, label: 'Bloom' },
      { startTime: 40, waterGrams: 205, label: 'Single pour' }
    ],
    totalBrewTime: 150,
    description: 'Lance Hedrick 1-pour method — bloom then single continuous pour'
  },
  {
    name: 'Matt Winton',
    coffeeGrams: 20,
    totalWater: 300,
    grindSize: 750,
    pourSchedule: [
      { startTime: 0, waterGrams: 60, isBloom: true, label: 'Bloom' },
      { startTime: 45, waterGrams: 60, temperature: 88, label: 'Pour 2' },
      { startTime: 90, waterGrams: 60, temperature: 88, label: 'Pour 3' },
      { startTime: 135, waterGrams: 60, temperature: 88, label: 'Pour 4' },
      { startTime: 180, waterGrams: 60, temperature: 88, label: 'Pour 5' }
    ],
    totalBrewTime: 240,
    description: 'Matt Winton method — 5 pours with temperature stepping (93°C bloom → 88°C)'
  }
]

export const methodToNumber = (method: BrewMethod): number => {
  const map: Record<BrewMethod, number> = {
    v60: 0,
    frenchPress: 1,
    espresso: 2,
    aeropress: 3,
    coldBrew: 4
  }
  return map[method]
}

export const roastToNumber = (roast: RoastLevel): number => {
  const map: Record<RoastLevel, number> = {
    light: 0.8,
    medium: 1.0,
    dark: 1.2
  }
  return map[roast]
}

/**
 * Piecewise linear interpolation of roast-dependent surface fraction factor.
 * Maps roast modifier (0.8=light, 1.0=medium, 1.2=dark) to φ_s scaling factor.
 * Clamped to [F_ROAST_SURFACE_LIGHT, F_ROAST_SURFACE_DARK] for out-of-range inputs.
 * @param roastLevel - Roast modifier (0.8=light, 1.0=medium, 1.2=dark)
 * @returns Roast surface factor for φ_s scaling
 */
export const roastSurfaceFactor = (roastLevel: number): number => {
  const r0 = 0.8, e0 = F_ROAST_SURFACE_LIGHT
  const r1 = 1.0, e1 = F_ROAST_SURFACE_MEDIUM
  const r2 = 1.2, e2 = F_ROAST_SURFACE_DARK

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

export const presetDefaults: Record<BrewMethod, BrewPreset> = {
  v60: {
    temperature: 93,
    grindSize: 500,
    roastLevel: 'medium',
    brewTime: 180,
    coffeeGrams: 18,
    waterGrams: 288,
    maxTime: 300,
    tempRange: [80, 100]
  },
  frenchPress: {
    temperature: 93,
    grindSize: 800,
    roastLevel: 'medium',
    brewTime: 240,
    coffeeGrams: 30,
    waterGrams: 450,
    maxTime: 600,
    tempRange: [80, 100]
  },
  espresso: {
    temperature: 93,
    grindSize: 250,
    roastLevel: 'medium',
    brewTime: 25,
    coffeeGrams: 18,
    waterGrams: 54, // Adjusted for ~36g yield (1:2 ratio)
    maxTime: 60,
    tempRange: [80, 100]
  },
  aeropress: {
    temperature: 85,
    grindSize: 600,
    roastLevel: 'medium',
    brewTime: 120,
    coffeeGrams: 15,
    waterGrams: 240,
    maxTime: 300,
    tempRange: [80, 100]
  },
  coldBrew: {
    temperature: 20,
    grindSize: 1000,
    roastLevel: 'medium',
    brewTime: 43200,
    coffeeGrams: 60,
    waterGrams: 900,
    maxTime: 86400,
    tempRange: [4, 25]
  }
}

export const grindBounds: Record<BrewMethod, { min: number, max: number, step: number }> = {
  v60: { min: 300, max: 1000, step: 25 },
  frenchPress: { min: 600, max: 1200, step: 50 },
  espresso: { min: 100, max: 400, step: 10 },
  aeropress: { min: 300, max: 900, step: 25 },
  coldBrew: { min: 800, max: 1500, step: 50 }
}
