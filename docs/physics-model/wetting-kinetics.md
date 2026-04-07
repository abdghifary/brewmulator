# Wetting and Imbibition Kinetics

## Overview

Wetting and imbibition kinetics model the time-dependent penetration of water into porous coffee particles. In previous model versions, grounds were assumed to saturate instantly upon contact with water. In reality, the complex pore network of a coffee bean presents a physical barrier to water entry, creating a delay before internal diffusion can begin in earnest. The wetting model captures this behavior by introducing a wetted fraction $f_{wet}$ that ramps from 0 to 1 over time.

## Physical Basis

The theoretical foundation for liquid penetration into porous media is the Washburn equation, which describes capillary flow in a cylindrical tube:

$$L(t) = \sqrt{\frac{\gamma r \cos\theta \cdot t}{2\mu}}$$

While the Washburn equation provides the scaling laws for imbibition, Brewmulator uses an exponential relaxation model for the wetted fraction:

$$f_{wet}(t) = 1 - e^{-k_{wet} \cdot t}$$

The exponential model was chosen because it:
- Better represents the saturation of 3D spherical particles compared to 1D capillary flow.
- Avoids the infinite derivative at $t=0$ characteristic of the square-root Washburn model.
- Is computationally efficient and integrates naturally into the existing first-order kinetic framework.

## Mathematical Model

The wetting rate $k_{wet}$ is determined by the characteristic grind size, roast-dependent porosity, and temperature-dependent water viscosity:

$$k_{wet} = K_{WET\_REF} \times \left(\frac{D_{REF\_WET}}{grindSize}\right)^2 \times \frac{\mu(T_{REF\_WET})}{\mu(T)} \times f_{roast,wet}$$

### Water Viscosity Model

Water viscosity is modeled using an Arrhenius fit across the 0–100°C range:

$$\mu(T) = VISCOSITY\_A \times e^{VISCOSITY\_B / (T + 273.15)}$$

### Constants

The model is calibrated using the following empirical constants:

| Constant | Value | Description |
| :--- | :--- | :--- |
| $K_{WET\_REF}$ | 0.25 s⁻¹ | Reference wetting rate |
| $D_{REF\_WET}$ | 500 $\mu$m | Reference grind size |
| $T_{REF\_WET}$ | 93 °C | Reference temperature |
| $VISCOSITY\_A$ | 0.002612 | Arrhenius pre-exponential for viscosity |
| $VISCOSITY\_B$ | 1744.10 | Arrhenius activation energy for viscosity |

## Parameter Dependencies

The wetting rate $k_{wet}$ scales with physical brewing parameters as follows:

- **Grind Size**: $k_{wet} \propto 1/R^2$. Larger particles have a smaller surface-area-to-volume ratio and a longer mean path length for water penetration, causing them to wet significantly more slowly.
- **Temperature**: $k_{wet} \propto 1/\mu(T)$. Higher temperatures reduce water viscosity, facilitating faster penetration into the pore network.
- **Roast Level**: $f_{roast,wet}$ uses a piecewise linear model where light roasts (0.8) have a factor of 0.8, medium roasts (1.0) have 1.0, and dark roasts (1.2) have 1.3. Darker roasts are more porous and hydrophilic following intense pyrolysis, leading to faster wetting.

## Integration Point

The wetted fraction $f_{wet}$ gates only the slow-phase extraction ($k_{slow,obs}$), representing internal Fickian diffusion. The fast-phase surface wash ($k_{fast,obs}$) is never gated, as solubles on the exterior cell fragments dissolve immediately upon contact with water.

The gating is applied after the saturation factor:

$$k_{slow,eff} = k_{slow,obs} \times f_{wet}(t)$$

This mechanism is controlled by the `supportsWetting` flag in the MethodConfig registry. It is currently disabled by default for all methods to allow for a controlled rollout.

## Interaction with Bloom

The wetting model works independently of the CO₂ bloom model. During the bloom phase, the effective slow-phase rate constant is double-gated:

$$k_{slow,eff} = k_{slow,obs} \times f_{CO_2}(t) \times f_{wet}(t)$$

This captures the dual physical barriers present during early brewing: CO₂ gas blocking pore access and the inherent time required for liquid imbibition.

## Assumptions and Limitations

- **Grind Size**: The model uses the raw coarse-fraction `grindSize` rather than the effective Sauter mean $d_{32}$. This is because fines are treated as instantaneously wetted.
- **Instant Fines**: Particles in the fines bin (<100$\mu$m) are assumed to have $f_{wet} \approx 1$ nearly instantly.
- **Exponential Model**: While the exponential model matches observed timescales, it is a simplification of the complex shrinking-core dynamics of true spherical imbibition.
- **Single Characteristic Size**: The model does not compute per-bin wetting rates for the entire particle size distribution.
- **Calibration**: `supportsWetting` is disabled for all methods by default, as enabling it requires per-method recalibration of the base rate constants.

## Validation Targets

The model has been validated against the following targets:
- **Standard Drip**: 500$\mu$m @ 93°C should have a characteristic wetting time $\tau_{wet} \in [2s, 5s]$.
- **Cold Brew**: 1000$\mu$m @ 20°C should have $\tau_{wet} \in [15s, 30s]$, accounting for both size and viscosity effects.
- **Espresso Fines**: 150$\mu$m particles should reach $f_{wet} > 0.99$ within 5 seconds.
- **Viscosity**: The Arrhenius fit for $\mu(T)$ maintains <1% error across the liquid water range.

## Activation Status and Calibration Guide

The wetting and imbibition model is fully implemented and passes all 217 integration tests, but the `supportsWetting` flag is currently set to `false` for all five brew methods in `app/stores/simulator/methodConfig.ts`.

Enabling wetting introduces a time-dependent delay in slow-phase extraction. Since the existing `methodModifierFast` and `methodModifierSlow` values for each method were calibrated assuming instant saturation, enabling the model will shift the early extraction curve and may require recalibrating these modifiers to maintain accuracy against final yield targets.

### Calibration Data Requirements

To activate and calibrate wetting for a specific brew method, you need extraction yield (EY%) measurements from a refractometer at multiple time points:
- **Early**: t = 30s
- **Mid**: t = 60s
- **Late**: t = 120s
- **Terminal**: Final brew time

### Activation Process

Follow these steps per method:
1. **Gather Data**: Brew several batches using the target method and measure EY% at the time points listed above.
2. **Compare Curves**: Run the simulator with `supportsWetting: false` and `true`. Compare both simulated curves against your measured data.
3. **Recalibrate**: If the wetting-enabled curve matches the observed *shape* better but is offset in magnitude, adjust `methodModifierSlow` in `app/stores/simulator/methodConfig.ts`. Do not adjust the physical wetting constants ($K_{WET\_REF}$, $D_{REF\_WET}$) unless the timescale of the wetting delay is fundamentally incorrect.
4. **Enable**: Set `supportsWetting: true` for the method in `methodConfig.ts`.
5. **Update Tests**: Update the corresponding method regression tests (e.g., `test/unit/v60-regression.test.ts`) with the new calibrated EY% targets.

### Method Priority

1. **V60**: Highest priority. It has the most detailed physics model, and the pour schedule provides natural measurement checkpoints. At typical V60 grind sizes (400–700$\mu$m), the wetting timescale $\tau_{wet} \approx 2$–$8s$ is significant.
2. **Cold Brew**: Second priority. The combination of coarse grind sizes and low temperatures makes the wetting delay most pronounced ($\tau_{wet} > 15s$).
3. **Espresso**: Lowest priority. Fine grind sizes ($\approx 200\mu$m) result in $\tau_{wet} < 1s$. Wetting is effectively instant, and enabling the model will have negligible impact on the curve.

## Future Work

Phase 1.7 (Bean Freshness) will introduce a more direct coupling between CO₂ outgassing and wetting kinetics. Freshly roasted beans with high internal gas pressure will further resist water entry, potentially unifying the bloom and wetting models into a single gas-liquid displacement framework.
