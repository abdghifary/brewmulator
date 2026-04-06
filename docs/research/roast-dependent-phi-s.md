# Roast-Dependent Surface Fraction ($\varphi_s$)

## Introduction

In Brewmulator, $\varphi_s$ is the surface-accessible solubles fraction in the two-phase extraction model. It partitions the equilibrium yield into a fast surface-wash pool and a slow intraparticle-diffusion pool:

$$
Y_{fast,eq} = \varphi_s Y_{eq}, \qquad Y_{slow,eq} = (1 - \varphi_s) Y_{eq}
$$

The current simulator scales $\varphi_s$ only with grind size:

$$
\varphi_s(d) = \varphi_{s,ref}\left(\frac{d_{ref}}{d}\right)
$$

with `PHI_SURFACE_REF = 0.30` and `D_REF_SURFACE = 600`. The proposed extension multiplies that baseline by a roast-dependent friability term:

$$
\varphi_s(d, r) = \varphi_{s,ref}\left(\frac{d_{ref}}{d}\right) f_{roast,surface}(r)
$$

The scientific case for this extension is directional rather than numerically direct. The verified literature supports the idea that darker roasting increases porosity, brittleness, and the fraction of material exposed on broken cell surfaces. It does **not** directly report $\varphi_s$ as a function of roast level. That means the existence and direction of roast scaling are evidence-based, but the specific anchor values used in Brewmulator must be stated honestly as model assumptions.

This separation is important because Brewmulator already treats kinetics and equilibrium as different quantities. A larger $\varphi_s$ changes the **shape** of the extraction curve by shifting more mass into the fast phase. It does **not** change the long-time ceiling because:

$$
Y_{fast,eq} + Y_{slow,eq} = Y_{eq}
$$

That makes roast-dependent $\varphi_s$ complementary to roast-dependent $E_{max}$. Darker roasts can therefore have a **faster start** (higher $\varphi_s$) while still having a **lower ceiling** (lower $E_{max}$) if thermal degradation and volatilization reduce the total extractable inventory.

## Literature Review

The evidence base for roast-dependent $\varphi_s$ is thinner than the evidence base for roast-dependent $E_{max}$. The table below distinguishes between sources that define the two-phase framework, sources that support the roast-direction mechanism, and sources that provide only practitioner-level intuition.

| Source | What it contributes | Direct roast-dependent $\varphi_s$ measurement? | Main limitation | Main takeaway |
| :--- | :--- | :--- | :--- | :--- |
| Spiro & Selwood (1984), DOI: 10.1002/jsfa.2740350817 | Gives the baseline surface-fraction idea used for the current reference calibration (`\varphi_s \approx 0.30` at ~600 μm in Brewmulator's code comments). | No | Not a roast sweep; does not isolate roast-dependent surface accessibility. | Useful as the grind-size reference point, not as evidence for roast scaling. |
| Moroney et al. (2015), DOI: 10.1016/j.ces.2015.06.003 | Defines the two-phase framework in which a surface-accessible fraction controls fast extraction and the remainder extracts by slower diffusion. | No | Uses a single roast/calibration context; no roast-level parameterization of $\varphi_s$. | Supports *what* $\varphi_s$ means physically, but not *how much* it should change with roast. |
| Moroney et al. (2016), DOI: 10.1186/s13362-016-0024-6 | Reinforces the fast/slow kinetic separation in a well-mixed setting. | No | Again, no roast-dependent $\varphi_s$ dataset. | Supports the kinetic interpretation of $\varphi_s$ rather than specific roast anchors. |
| Schenker (2000), stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf | Reports roast-driven changes in bean structure, including increasing porosity and structural breakdown with roast progression. | No | Does not measure the soluble fraction sitting on broken surfaces after grinding. | Strongest structural evidence that darker roasts should expose more readily accessible material. |
| Lindsey et al. (2024), DOI: 10.1038/s41598-024-80385-3 | Shows that darker roasting increases porosity/rate-related accessibility while not increasing the long-time extraction ceiling. | No | Does not report $\varphi_s$ directly. | Strong evidence for separating roast effects into a kinetic parameter ($\varphi_s$) and a ceiling parameter ($E_{max}$). |
| Gagné (2021), ISBN: 978-0578246086 | Practitioner synthesis linking roast-driven brittleness, grinding behavior, fines, and exposed surface area. | No | Not peer-reviewed; should not be used as a calibration anchor by itself. | Useful qualitative support for the engineering direction of the model. |

Taken together, the verified sources support three bounded conclusions for Brewmulator:

1. $\varphi_s$ is a physically meaningful kinetic partition parameter in the Moroney-style two-phase model.
2. Darker roasting plausibly raises $\varphi_s$ by making the ground bed more structurally broken and surface-accessible.
3. No verified source directly reports the numeric roast multipliers needed for implementation, so those values must be labeled as engineering inferences rather than literature measurements.

## Source Analysis

### Spiro & Selwood (1984)

Spiro, M., & Selwood, R. M. (1984). The kinetics and mechanism of caffeine infusion from coffee: The effect of particle size. *Journal of the Science of Food and Agriculture*, 35(8), 915–924. DOI: 10.1002/jsfa.2740350817

Spiro & Selwood are important here because they anchor the existing Brewmulator reference scaling for the surface-accessible fraction. They help justify the current grind-size dependence of $\varphi_s$, but they do not provide roast-resolved values. This makes them a baseline source for the **existence** of a surface-accessible pool, not for roast-dependent multipliers.

### Moroney et al. (2015)

Moroney, K. M., Lee, W. T., O'Brien, S. B. G., Suijver, F., & Marra, J. (2015). Modelling of coffee extraction during brewing using multiscale methods. *Chemical Engineering Science*, 137, 216–234. DOI: 10.1016/j.ces.2015.06.003

This is the core source for Brewmulator's two-phase interpretation. It is the reason $\varphi_s$ belongs in the model at all: one fraction of extractable material is treated as surface-accessible and therefore fast, while the remainder is diffusion-limited and therefore slow. The paper does **not** provide a roast sweep or a roast-dependent formula for $\varphi_s$. Any roast scaling is therefore a model extension beyond Moroney's published parameterization.

### Moroney et al. (2016)

Moroney, K. M., Lee, W. T., O'Brien, S. B. G., Suijver, F., & Marra, J. (2016). Coffee extraction kinetics in a well mixed system. *Journal of Mathematics in Industry*, 7, Article 2. DOI: 10.1186/s13362-016-0024-6

Moroney et al. (2016) reinforce the same fast/slow interpretation in a simpler well-mixed context. For the present task, the key point is again negative rather than positive: the paper does not report roast-dependent $\varphi_s$ measurements. It supports the kinetic role of the parameter, but not any particular light/medium/dark scaling.

### Schenker (2000)

Schenker, S. (2000). *Investigations on the Hot Air Roasting of Coffee Beans*. ETH Zürich Doctoral Dissertation No. 13620. Stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf

Schenker provides the strongest structural argument for increasing $\varphi_s$ with roast level. The dissertation documents roast-dependent changes in porosity, density, and cellular structure that are consistent with progressively more fragile roasted material. That does not directly measure the soluble mass sitting on fracture surfaces after grinding, but it does support the directional inference that darker roasts should create a larger fast-accessibility fraction at the same grinder setting.

### Lindsey et al. (2024)

Lindsey, Z. R., Williams, J. R., Burgess, J. S., Moore, N. T., & Splichal, P. M. (2024). Caffeine content in filter coffee brews as a function of degree of roast and extraction yield. *Scientific Reports*, 14, 29126. DOI: 10.1038/s41598-024-80385-3

Lindsey et al. are especially valuable because they separate accessibility from ceiling. The project's verified research inventory already uses this paper to support the claim that darker roasts become more porous while not gaining a higher extraction maximum. That makes the paper directly relevant to parameter separation inside Brewmulator: roast can increase the **speed-distribution parameter** $\varphi_s$ even while lowering the **ceiling parameter** $E_{max}$.

### Gagné (2021)

Gagné, J. (2021). *The Physics of Filter Coffee*. Scott's Digital Alchemy. ISBN: 978-0578246086

Gagné is not a peer-reviewed calibration source, but it is still useful as practitioner synthesis. The book links roast progression to more brittle bean structure, different grinding behavior, and changes in exposed surface area. That makes it a helpful qualitative bridge between the structural literature and an engineering implementation, but it should remain secondary to Moroney, Schenker, and Lindsey.

## Critical Analysis

### Direction Is Measured, Magnitude Is Inferred

The central challenge is that no verified source in Brewmulator's citation inventory directly measures roast-dependent $\varphi_s$. The evidence therefore has two different strengths:

- **Peer-reviewed / primary-source support for direction:** darker roasting increases porosity, fragility, and accessibility-related structure (Schenker; Lindsey).
- **Model-framework support for interpretation:** $\varphi_s$ is the correct parameter to represent the fast surface-accessible pool (Moroney 2015, 2016).
- **Only indirect support for magnitude:** no paper in the verified source set reports light/medium/dark multipliers such as 0.92, 1.00, and 1.10.

That means the implementation values must be described as **Model Assumptions**, not as reported experimental constants.

This is also where the distinction from $E_{max}$ matters most. Roast changes produce two competing effects:

1. **Cell-wall breakdown / friability effect:** darker roasting creates more broken or exposed structure, which should increase $\varphi_s$ and accelerate early extraction.
2. **Volatilization / degradation effect:** darker roasting removes or transforms part of the soluble inventory, which should reduce $E_{max}$ and lower the long-time ceiling.

These are different physical effects and therefore belong in different parameters. A higher dark-roast $\varphi_s$ with a lower dark-roast $E_{max}$ is not contradictory. It is the self-consistent combination “fast start, lower ceiling.”

The earlier exploratory code comment in `usePiecewiseExtraction.ts` suggested approximate roast factors of 0.85 / 1.00 / 1.15. Those values were useful as a first-pass hypothesis, but they are somewhat aggressive once Brewmulator's existing dark-roast multiplier on $k_{fast}$ is taken seriously. The revised 0.92 / 1.00 / 1.10 anchors are more conservative and reduce the risk of double-counting roast effects across both the fast rate constant and the surface-accessible fraction.

## Model Specification

### Anchor Values

The most defensible implementation model is:

| Roast modifier | Roast class | Proposed $f_{roast,surface}$ | Status | Justification |
| :--- | :--- | :--- | :--- | :--- |
| 0.8 | Light | **0.92** | **Model Assumption** — engineering inference, not directly reported in peer-reviewed literature | Light roasts retain more intact structure and should expose slightly less surface-accessible material at a fixed grinder setting. |
| 1.0 | Medium | **1.00** | **Model Assumption** — reference calibration point | Medium roast remains the existing calibrated baseline and keeps backward compatibility with current piecewise behavior. |
| 1.2 | Dark | **1.10** | **Model Assumption** — engineering inference, not directly reported in peer-reviewed literature | Dark roasts are structurally more friable and likely expose more readily soluble material, but the uplift is kept conservative to avoid over-compounding the existing $k_{fast}$ roast multiplier. |

These values are **not directly reported** by Moroney, Schenker, Lindsey, or Gagné. They are inferred engineering anchors chosen to match the verified direction of the literature while keeping the implementation modest.

### Functional Form

Use discrete roast anchors with linear interpolation between them:

$$
f_{roast,surface}(r) = \mathrm{clamp}\left(\mathrm{interp}\big((0.8, 0.92), (1.0, 1.00), (1.2, 1.10); r\big),\ 0.92,\ 1.10\right)
$$

and then:

$$
\varphi_s(d, r) = \mathrm{clamp}\left(\varphi_{s,ref}\left(\frac{d_{ref}}{d}\right) f_{roast,surface}(r),\ 0,\ 1\right)
$$

This matches Brewmulator's existing three-point roast abstraction and keeps the implementation transparent. A continuous nonlinear fit would imply a level of roast-resolution that the verified evidence does not provide.

### Safety Bounds

Clamp $f_{roast,surface}$ to $[0.92, 1.10]$ and clamp the final $\varphi_s$ value to $[0, 1]$. The first clamp prevents aggressive extrapolation beyond the simulator's light/medium/dark operating range. The second preserves physical validity for very fine grind settings.

## Uncertainty Bounds

The proposed roast multipliers are intentionally conservative because the evidence directly supports the **sign** of the roast effect more strongly than its **size**.

| Roast class | Anchor | Confidence | Honest uncertainty statement |
| :--- | :--- | :--- | :--- |
| Light (0.8) | 0.92 | Medium | The literature supports lower surface accessibility than darker roasts, but no verified source quantifies how far below medium the light anchor should sit. |
| Medium (1.0) | 1.00 | High | This is the reference calibration case; keeping it fixed preserves current simulator behavior at the existing roast baseline. |
| Dark (1.2) | 1.10 | Medium | The direction is well supported by porosity/friability evidence, but the exact uplift is inferred rather than measured, so a conservative value is preferable. |

The largest uncertainty is not whether roast should matter, but how much of the roast effect belongs in $\varphi_s$ rather than in other already-modeled terms. Brewmulator already applies a dark-roast advantage through $k_{fast}$, so the roast multiplier on $\varphi_s$ should remain a secondary shaping effect rather than a dominant driver.

That is why the revised 0.92 / 1.00 / 1.10 anchors are preferable to the earlier 0.85 / 1.00 / 1.15 exploratory comment. The newer values acknowledge the same physical direction while reducing the risk that the simulator counts the same roast-driven accessibility gain twice.

## References

- Gagné, J. (2021). *The Physics of Filter Coffee*. Scott's Digital Alchemy. ISBN: 978-0578246086
- Lindsey, Z. R., Williams, J. R., Burgess, J. S., Moore, N. T., & Splichal, P. M. (2024). Caffeine content in filter coffee brews as a function of degree of roast and extraction yield. *Scientific Reports*, 14, 29126. DOI: 10.1038/s41598-024-80385-3
- Moroney, K. M., Lee, W. T., O'Brien, S. B. G., Suijver, F., & Marra, J. (2015). Modelling of coffee extraction during brewing using multiscale methods. *Chemical Engineering Science*, 137, 216–234. DOI: 10.1016/j.ces.2015.06.003
- Moroney, K. M., Lee, W. T., O'Brien, S. B. G., Suijver, F., & Marra, J. (2016). Coffee extraction kinetics in a well mixed system. *Journal of Mathematics in Industry*, 7, Article 2. DOI: 10.1186/s13362-016-0024-6
- Schenker, S. (2000). *Investigations on the Hot Air Roasting of Coffee Beans*. ETH Zürich Doctoral Dissertation No. 13620. Stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf
- Spiro, M., & Selwood, R. M. (1984). The kinetics and mechanism of caffeine infusion from coffee: The effect of particle size. *Journal of the Science of Food and Agriculture*, 35(8), 915–924. DOI: 10.1002/jsfa.2740350817
