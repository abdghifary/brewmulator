# Wetting and Imbibition Kinetics

## Overview

Water penetration into porous coffee particles takes time. The wetting/imbibition kinetics model captures this delay via a wetted fraction $f_{wet}(t)$ that ramps from 0 to 1. This gates the slow Fickian diffusion phase of extraction, reducing early-brew slow-phase extraction and converging to the unwetted baseline at long times.

## Physical Basis

The Washburn equation describes 1D capillary penetration:

$$L(t) = \sqrt{\frac{\gamma r \cos\theta \cdot t}{2\mu}}$$

The exponential model $f_{wet} = 1 - \exp(-k_{wet} \cdot t)$ was chosen over direct Washburn because:
1. It better models 3D spherical particle saturation.
2. It avoids the infinite derivative at $t=0$.
3. It is computationally efficient.

## Mathematical Model

The wetted fraction is modeled as:

$$f_{wet}(t) = 1 - e^{-k_{wet} \cdot t}$$

The wetting rate $k_{wet}$ is determined by:

$$k_{wet} = K_{WET\_REF} \times \left(\frac{D_{REF\_WET}}{grindSize}\right)^2 \times \frac{\mu(T_{REF\_WET})}{\mu(T)} \times f_{roast,wet}$$

Water dynamic viscosity $\mu(T)$ follows an Arrhenius fit:

$$\mu(T) = VISCOSITY\_A \times e^{VISCOSITY\_B / (T + 273.15)}$$

### Constants

- $K_{WET\_REF} = 0.25 \text{ s}^{-1}$ (calibrated $\tau_{wet} \approx 4\text{s}$ at $500\mu\text{m}/93^\circ\text{C}$)
- $D_{REF\_WET} = 500 \mu\text{m}$
- $T_{REF\_WET} = 93^\circ\text{C}$
- $VISCOSITY\_A \approx 0.002612$
- $VISCOSITY\_B \approx 1744.10$

## Parameter Dependencies

- **Grind size**: $k_{wet} \propto 1/R^2$ — larger particles wet more slowly.
- **Temperature**: $k_{wet} \propto 1/\mu(T)$ — hotter water (lower viscosity) wets faster.
- **Roast level**: $f_{roast,wet}$ is piecewise — light $\to$ 0.8, medium $\to$ 1.0, dark $\to$ 1.3. Darker roasts are more porous and hydrophilic post-pyrolysis.

## Integration Point

$f_{wet}$ gates ONLY the slow phase ($k_{slow,obs}$). The fast surface-wash phase ($k_{fast,obs}$) is never gated — surface solubles dissolve immediately on exterior water contact. $f_{wet}$ is applied after the saturation factor. A `supportsWetting` boolean in MethodConfig controls enablement (default `false` for all 5 methods — enabling requires per-method calibration).

## Interaction with Bloom

During bloom, both $f_{CO_2}$ ($CO_2$ inhibition) and $f_{wet}$ independently multiply $k_{slow,obs}$. The combined effect:

$$k_{slow,obs} = k_{slow} \times \text{saturationFactor} \times f_{CO_2} \times f_{wet}$$

This is physically correct: $CO_2$ blocks pores AND water needs imbibition time. Phase 1.7 (Bean Freshness) will later modulate $k_{wet}$ via $CO_2$/freshness coupling.

## Assumptions and Limitations

- **Raw grind size**: The coarse fraction `grindSize` is used for $k_{wet}$ — fines ($<100 \mu\text{m}$) are treated as instantaneously wetted and handled by the ungated fast phase.
- **Exponential relaxation vs shrinking-core**: shrinking-core is more physically rigorous but computationally expensive; the exponential model is validated against wetting timescale targets.
- **Single characteristic particle size**: No per-bin wetting rates are calculated.
- **Gating**: `supportsWetting` defaults to `false` for all 5 methods; enabling requires per-method calibration.

## Validation Targets

- $500 \mu\text{m} @ 93^\circ\text{C}$: $\tau_{wet} \in [2\text{s}, 5\text{s}]$
- $1000 \mu\text{m} @ 20^\circ\text{C}$ (cold brew): $\tau_{wet} \in [15\text{s}, 30\text{s}]$
- $150 \mu\text{m}$ (espresso fines): $f_{wet} > 0.99$ at $t = 5\text{s}$
- **Viscosity model**: $<1\%$ error across $0\text{--}100^\circ\text{C}$

## Future Work

Phase 1.7 (Bean Freshness) will modulate $k_{wet}$ via $CO_2$ outgassing and bean freshness, potentially unifying with the existing bloom model.
