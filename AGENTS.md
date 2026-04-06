# PROJECT KNOWLEDGE BASE

**Generated:** 2026-01-25
**Frameworks:** Nuxt 4, AssemblyScript, Pinia, Nuxt UI

## OVERVIEW
Brewmulator is a physics-based coffee extraction simulator. It combines a **Nuxt 4** frontend (UI/UX) with a high-performance **AssemblyScript (WASM)** physics engine. The architecture enforces a strict separation: UI in Vue, State in Pinia, and Physics in WASM.

## STRUCTURE
```
.
├── app/                  # Nuxt 4 source (Vue/TS) - NOT in root
│   ├── components/       # UI Components
│   │   └── simulator/    # Simulator-specific widgets
│   ├── pages/            # App routes
│   ├── stores/           # Pinia stores (WASM bridge)
│   │   ├── methodConfig.ts # Method-specific config registry
│   │   └── utils.ts        # Shared formatting utilities
├── assembly/             # Physics engine (AssemblyScript)
├── build/                # Compiled WASM & JS glue (gitignored, built on install)
├── docs/                 # Physics model documentation
├── test/                 # Vitest suites (unit & nuxt)
└── nuxt.config.ts        # Framework config
```

## WHERE TO LOOK
| Task | Location | Notes |
|------|----------|-------|
| **UI Changes** | `app/components/simulator/` | Components prefixed `Simulator*` |
| **Physics Logic** | `assembly/index.ts` | Core extraction math (Spiro/Selwood) |
| **State/Bridge** | `app/stores/simulator/` | Bridge between Vue and WASM |
| **Theme/Styles** | `app/app.config.ts` | Colors & global config |
| **Build Config** | `asconfig.json` | AssemblyScript compiler settings |
| **Physics Docs** | `docs/physics-model.md` | Hub page for the modular physics model documentation set |

## CODE MAP
| Symbol | Type | Location | Role |
|--------|------|----------|------|
| `useSimulatorStore` | Store | `app/stores/simulator/index.ts` | Main state & WASM bridge |
| `calculateExtractionYield` | Function | `assembly/index.ts` | Core physics calculation |
| `calculateFastRateConstant` | Function | `assembly/index.ts` | Surface-wash rate constant for two-phase kinetics (E_A_FAST = 25 kJ/mol) |
| `getEMax` | Function | `assembly/index.ts` | Roast-dependent theoretical extraction maximum (non-monotonic; light 28.5%, medium 28.0%, dark 25.0%) |
| `ExtractionChart` | Component | `app/components/simulator/` | ApexCharts visualization |
| `computePiecewiseCurve` | Function | `app/stores/simulator/composables/usePiecewiseExtraction.ts` | Multi-pour and synthetic-schedule extraction curve (all methods) |
| `generateSyntheticSchedule` | Function | `app/stores/simulator/composables/usePiecewiseExtraction.ts` | Generates single-pour schedule for non-V60 methods |
| `PourSchedule` | Component | `app/components/simulator/PourSchedule.vue` | V60 pour schedule UI |
| `clampPourStep` | Function | `app/stores/simulator/validation.ts` | Pour step validation & clamping |
| `v60Templates` | Constant | `app/stores/simulator/constants.ts` | V60 recipe templates (Hoffmann, Rao, etc.) |
| `useBrewMath` | Composable | `app/stores/simulator/composables/useBrewMath.ts` | Brew ratio, EY, TDS calculations |
| `getMethodConfig` | Function | `app/stores/simulator/methodConfig.ts` | Method-specific config registry |
| `methodModifierFast` | Field | `app/stores/simulator/methodConfig.ts` | Per-method fast-phase rate multiplier (TS single source of truth; always pass method=0 to WASM) |
| `methodModifierSlow` | Field | `app/stores/simulator/methodConfig.ts` | Per-method slow-phase rate multiplier (TS single source of truth; always pass method=0 to WASM) |
| `useV60PourSchedule` | Composable | `app/stores/simulator/composables/useV60PourSchedule.ts` | V60 pour schedule state & actions |
| `computeWettingFraction` | Function | `app/stores/simulator/composables/useWetting.ts` | Exponential wetted fraction $f_{wet}(t) = 1 - e^{-k_{wet}t}$; gates slow-phase extraction |
| `waterViscosity` | Function | `app/stores/simulator/composables/useWetting.ts` | Water dynamic viscosity via Arrhenius fit $\mu(T)$; used to scale $k_{wet}$ |
| `formatTimeCompact` | Function | `app/stores/simulator/utils.ts` | Chart axis time formatting |
| `formatTimeFull` | Function | `app/stores/simulator/utils.ts` | Form label time formatting |
| `clampFinesFraction` | Function | `app/stores/simulator/validation.ts` | Clamps finesFraction to 0–MAX_FINES_FRACTION range |
| `FINES_GRIND_SIZE` | Constant | `app/stores/simulator/constants.ts` | Fixed fines bin size (100μm, Gagné 2023) |
| `DEFAULT_FINES_FRACTION` | Constant | `app/stores/simulator/constants.ts` | Default fines fraction (0.15, mid-range grinder) |
| `MAX_FINES_FRACTION` | Constant | `app/stores/simulator/constants.ts` | Upper bound for fines fraction slider (0.40, blade grinder territory) |

## CONVENTIONS
- **Nuxt 4**: Source files live in `app/`, not root.
- **WASM Bridge**: NEVER call WASM directly from components. Use `app/stores/simulator` actions.
- **Component Naming**: Domain components use prefix (e.g., `SimulatorExtractionChart`).
- **Reactivity**: Recipe changes automatically trigger `computeCurve()` via a deep watcher — no manual calls needed from components.
- **Testing**: Unit tests in `test/unit/` run in Node. Physics tests must validate against published data or known physical constraints with explicit numeric tolerances. (UI tests in `test/nuxt/` are configured but directory is currently missing).
- **MethodConfig**: All method-specific parameters (limits, thresholds, time steps) live in the MethodConfig registry. Never hardcode method-specific values in components or composables.
- **Method Isolation**: Method-specific logic lives in dedicated composables (e.g., useV60PourSchedule). The main store composes them. New brew method features should follow this pattern.
- **Unified Piecewise Dispatch**: All 5 brew methods route through `computePiecewiseCurve()`. V60 uses the real pour schedule; all other methods use `generateSyntheticSchedule()` (single pour at t=0, no per-step temperature).
- **WASM Modifier Neutralization**: Always pass `method=0` (V60/neutral) to WASM rate constant calls inside `computePiecewiseCurve()`. TS `MethodConfig.methodModifierFast`/`methodModifierSlow` are the sole per-method multipliers.

## COMMANDS
```bash
pnpm install         # Install dependencies & build WASM
pnpm dev             # Start dev server (watches assembly/ for changes)
pnpm run asbuild     # Manual WASM compilation
pnpm build           # Production build (WASM + Nuxt)
pnpm test            # Run all tests
pnpm lint            # Lint code
```

## NOTES
- **WASM Artifacts**: WASM artifacts are built automatically on `pnpm install` (via `prepare` script) and during production builds.
- **Reactivity**: The WASM module is loaded async. Ensure `store.initialize()` is called before accessing physics functions.
- **CI Gaps**: CI currently lacks `pnpm build` and `pnpm test` steps. WASM artifacts are not verified against source in CI.
- **Bimodal PSD**: All 5 brew methods use a Sauter mean diameter (d₃₂) effective grind size to model fines. Controlled by `finesFraction` on `BrewRecipe`. Start at `docs/physics-model.md` and see the detailed pages under `docs/physics-model/` for physics details.
- **Two-Phase Kinetics**: All 5 brew methods use a two-phase piecewise extraction model (fast surface-wash k_fast + slow Fickian diffusion k_slow). Per-method behavior is controlled by `methodModifierFast`/`methodModifierSlow` in MethodConfig. Key constants: `A = 65000`, `A_FAST = 500`, `E_A_FAST = 25000 J/mol`. Calibrated at T_ref=93°C; ε = k_slow/k_fast ≈ 0.035. Do NOT alter these constants without re-running the full calibration suite (`pnpm test:unit`).
- **Wetting Kinetics**: Slow-phase extraction ($k_{slow,obs}$) is gated by $f_{wet}(t) = 1 - e^{-k_{wet}t}$. $k_{wet}$ scales as $1/R^2$, inversely with viscosity, and with roast porosity factor. All 5 methods have `supportsWetting: false` by default — enabling requires per-method calibration. Fast phase ($k_{fast,obs}$) is never gated. See `docs/physics-model/wetting-kinetics.md`.
