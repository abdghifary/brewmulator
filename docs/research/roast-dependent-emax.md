# Roast-Dependent Extraction Maximum ($E_{max}$)

## Introduction

In Brewmulator, $E_{max}$ is the thermodynamic ceiling in the saturation-aware extraction model:

$$Y_{eq} = \frac{E_{max}}{1 + \frac{\alpha}{ratio}}$$

It controls the asymptote that any brew can approach when contact time is long enough. The current physics engine uses a fixed baseline `E_MAX = 28.0` in `assembly/index.ts`, and the roadmap proposed a roast-dependent extension of the form `E_max = 26 + 5 × roastLevel`. That roadmap assumption is directionally wrong. It encodes a monotonic increase with roast, which would imply that darker roasting always raises the extraction ceiling.

The literature does not support that claim. Instead, the best available evidence indicates a non-monotonic pattern: extractable mass rises from green to light-medium roast, peaks near a light-medium optimum, and then declines as roasting becomes darker. The mechanistic reason is straightforward. Moderate roasting creates new soluble material and improves accessibility, but darker roasting also destroys and volatilizes soluble compounds. Darker roasts therefore often extract faster while still possessing a lower long-time ceiling.

This distinction matters because Brewmulator already separates kinetics from equilibrium. The roast modifier on the rate constant $k$ captures the faster extraction of darker coffee. A roast-dependent $E_{max}$ should therefore model only the ceiling, not re-encode kinetic effects that already live elsewhere in the simulator.

## Literature Review

The table below organizes the available evidence across five roast states: green, light, light-medium, medium, and dark. Many sources do not report all five levels directly; those gaps are shown explicitly rather than interpolated.

| Source | Green | Light | Light-medium | Medium | Dark | Main takeaway |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Carvalho (1988) / Moraes (1973), cited via Illy & Viani (2005, ISBN 0-12-370371-9) | 23.8% to 30.5% soluble matter | Not reported | Not reported | Not reported | Not reported | Green coffee already contains a large soluble inventory; roasting does not create unlimited additional extractable mass. |
| Schenker (2000), ETH Dissertation 13620, stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf | ~35% for the green-bean LTLT reference measurement | Rising from the green baseline during early roasting | Peak near ~30% under HTST roasting | ~23% for the reported LTLT medium-roast case | Falls after the peak; exact dark value not reported in the synthesis | Strongest direct evidence that extraction maximum is hump-shaped rather than monotonic. |
| Lindsey et al. (2024), DOI: 10.1038/s41598-024-80385-3 | Not reported | High extraction yield before the optimum | Extraction yield optimum at about 12% to 14% mass loss | Decline begins beyond the optimum | Further decline despite much higher porosity | Dark roast increases porosity and rate, but not the total extractable ceiling. |
| Cameron et al. (2020), DOI: 10.1016/j.matt.2019.12.019 | Not reported | Not resolved by roast | Not resolved by roast | Experimental upper limit ~30% by mass for espresso data on medium-roast coffee | Not resolved by roast | Confirms that a medium-roast ceiling near 28% to 30% is physically credible. |
| Dippong et al. (2022), DOI: 10.3390/foods11193146 | Starting inventory prior to major roast decomposition | Limited thermal degradation | Moderate thermal degradation | Increasing decomposition of roast-reactive compounds | Stronger thermal loss and volatilization at darker conditions | Supports the mechanism for why dark roasts can lose extractable mass even while becoming more porous. |
| Rao (2021), stable URL: https://www.scottrao.com/blog/2021/3/8/solubility-matching-and-blending-coffee | Not reported | “Most soluble roasts are light-to-medium” | Included in the light-to-medium optimum | Below the optimum only when pushed darker | “Dark roasting decreases solubility” | Practitioner evidence agrees with the peer-reviewed direction of the curve. |
| Petracco in Illy & Viani (2005), ISBN 0-12-370371-9 | Not reported | Lower short-time yield than darker roasts in espresso framing | Not isolated | Intermediate roast class in Table 6.3 | Higher short-time espresso yield claimed for darker roast | This source describes kinetic extraction behavior in espresso, not the thermodynamic ceiling. |

Taken together, the literature supports three operational conclusions for Brewmulator:

1. Green coffee begins with substantial soluble mass, so roasting is a redistribution problem rather than a one-way gain in extractability.
2. The peak ceiling sits near light-medium to medium roast, not dark roast.
3. Dark roast should keep its kinetic advantage at short times while losing some of its long-time ceiling.

## Source Analysis

### Lindsey et al. (2024)

Lindsey, Z. R., Williams, J. R., Burgess, J. S., Moore, N. T., & Splichal, P. M. (2024). Caffeine content in filter coffee brews as a function of degree of roast and extraction yield. *Scientific Reports*, 14, 29126. DOI: 10.1038/s41598-024-80385-3

This is the clearest modern evidence for the non-monotonic pattern. The paper reports that extraction yield decreases beyond roughly 12% to 14% mass loss even as porosity rises sharply from light to dark roast. That combination is exactly what Brewmulator needs to model: darker roast accelerates extraction rate, but the total dissolvable inventory does not keep increasing.

### Schenker (2000)

Schenker, S. (2000). *Investigations on the Hot Air Roasting of Coffee Beans*. ETH Zürich Doctoral Dissertation No. 13620. Stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf

Schenker provides the strongest direct roast-curve evidence in the draft inventory. The key result is that extraction yield increased up to about 30% and then fell again. The same synthesis also reports a green-bean LTLT reference near 35% and a medium-roast LTLT value near 23%. Even allowing for method-specific differences between HTST and LTLT roasting, the direction is unambiguous: the ceiling is not monotonic in roast.

### Cameron et al. (2020)

Cameron, M. A., Morisco, D., Hofstetter, R., Uman, E., Ristenpart, W., & Frostad, J. (2020). Systematically improving espresso: Insights from mathematical modeling and experiment. *Matter*. DOI: 10.1016/j.matt.2019.12.019

Cameron et al. report an experimental upper extraction limit of approximately 30% by mass. The paper is not a roast sweep, but it is valuable as a ceiling sanity check. It supports keeping the existing Brewmulator medium-roast baseline at exactly 28.0%, which remains conservative relative to the published upper limit.

### Dippong et al. (2022)

Dippong, T., Mihali, C., Păcurar, I., Kormányos, A., & Cadar, O. (2022). Analysis of volatile compounds, composition, and thermal behavior of coffee beans according to variety and roasting intensity. *Foods*. DOI: 10.3390/foods11193146

Dippong et al. do not provide a direct five-point extraction-yield curve, but they do support the physical mechanism behind the falling dark-roast ceiling. Thermogravimetric decomposition data show that continued thermal loading removes or transforms compounds that would otherwise contribute to extractable mass. This mechanism is consistent with Lindsey et al. and Schenker and argues against any model that lets $E_{max}$ increase indefinitely with darker roasting.

### Scott Rao (2021)

Rao, S. (2021). Solubility matching and blending coffee. Stable URL: https://www.scottrao.com/blog/2021/3/8/solubility-matching-and-blending-coffee

Rao is not a peer-reviewed source, so it should not carry the same evidentiary weight as the papers above. It is still useful as practitioner confirmation because it independently states the same directional claim: the most soluble roasts are light-to-medium, and dark roasting decreases solubility. That makes it a good secondary corroboration, not a calibration anchor by itself.

### Illy & Viani / Petracco (2005)

Illy, A., & Viani, R., eds. (2005). *Espresso Coffee: The Science of Quality*. ISBN: 0-12-370371-9

The Petracco chapter is important because it appears to disagree with the light-medium optimum. The synthesis draft records three relevant passages: p.265 reports brewing yield in the 20% to 30% range and says darker roasting procures higher yields; p.297 states that darker roasting produces more solubles; p.190 reports about 20% higher extraction yield for HTST roasting. Table 6.3 also reports roast mass losses of 14.5% for light, 16.2% for medium, and 18.9% for dark. These observations are valuable, but they do not force a higher thermodynamic $E_{max}$ for dark roast because Petracco is discussing espresso behavior dominated by short-time kinetics.

### Carvalho (1988) / Moraes (1973)

Carvalho (1988) and Moraes (1973) are available in this task only as secondary citations relayed through Illy & Viani (2005, ISBN 0-12-370371-9).

Their importance is conceptual. The draft synthesis reports green-bean soluble matter of 23.8% and 30.5%, respectively. Those values set the scale for the soluble inventory before roast-driven volatilization and chemical rearrangement. They support the idea that roast progression should redistribute and sometimes reduce extractable matter rather than guarantee a larger ceiling at darker levels.

## Critical Analysis: The Petracco Disagreement

The apparent conflict in the literature disappears once kinetics and thermodynamics are separated.

Petracco's claims about darker roasts yielding more are grounded in espresso conditions: roughly 25 to 30 seconds of contact time at about 9 bar. Under those conditions, pore accessibility, friability, and fast dissolution dominate. A darker roast can therefore produce a higher measured beverage yield in a short extraction simply because it approaches its asymptote faster.

That is not the same quantity as Brewmulator's $E_{max}$. In the simulator, $E_{max}$ is the ceiling that appears inside the equilibrium term $Y_{eq}$. It answers the question “how much can dissolve if time and ratio allow the system to approach equilibrium?” Petracco's espresso observations instead answer “how much dissolves within a short, high-pressure extraction window?” Those are different observables.

This distinction is exactly why the current Brewmulator architecture is sound. Roast already modifies the rate constant $k$, so darker coffee extracts faster at short times. A roast-dependent $E_{max}$ should therefore encode only the changing soluble inventory. Once that separation is respected, Petracco no longer contradicts Lindsey et al. or Schenker. He describes why dark roast can win on short-time kinetics; they describe why dark roast can still lose on long-time ceiling.

## Proposed Model

### Anchor Values

The most defensible three-point model for the current simulator is:

| Roast modifier | Roast class | Proposed $E_{max}$ | Justification |
| :--- | :--- | :--- | :--- |
| 0.8 | Light | **28.5%** | Near the light-medium optimum reported by Lindsey et al., while remaining close to the conservative 28.0% medium baseline. |
| 1.0 | Medium | **28.0%** | Existing calibrated baseline; supported by Cameron's ~30% upper limit and should not change. |
| 1.2 | Dark | **25.0%** | Midpoint of the 24% to 26% dark range from the synthesis; consistent with Schenker's post-peak decline and Lindsey et al.'s dark-roast yield decrease. |

These anchors deliberately preserve medium roast as the reference case while introducing a modest hump shape. Light is slightly above medium because the literature peak sits near light-medium roast. Dark is materially lower because degradation and volatilization outweigh any additional accessibility gains in long-time extraction.

### Functional Form

Use a discrete lookup with linear interpolation between anchors.

$$
E_{max}(r) = \mathrm{clamp}\left(\mathrm{interp}\big((0.8, 28.5), (1.0, 28.0), (1.2, 25.0); r\big),\ 20.0,\ 35.0\right)
$$

This is preferable to fitting a smooth nonlinear function for three reasons:

1. The verified literature does not provide dense roast-resolution data.
2. The simulator currently uses three operational roast settings already: 0.8, 1.0, and 1.2.
3. Linear interpolation is transparent, stable, and easy to revise if better roast-sweep data appear later.

### Safety Bounds

The interpolated output should be clamped to $[20.0, 35.0]$. The lower bound prevents pathological ceilings for very dark extrapolations, and the upper bound stays consistent with the observed medium-roast upper-limit literature and the green-bean soluble inventory discussed above.

## Uncertainty Bounds

The proposed anchors are specific implementation values, but the confidence is not uniform across roast classes.

| Roast class | Anchor | Confidence | Honest uncertainty statement |
| :--- | :--- | :--- | :--- |
| Light (0.8) | 28.5% | Medium-high | The direction is well supported, but the exact height of the light-side shoulder is less constrained than the dark-side decline. |
| Medium (1.0) | 28.0% | High | This is the existing calibrated baseline and is comfortably below Cameron's reported ~30% experimental upper limit. |
| Dark (1.2) | 25.0% | Medium | The decline is strongly supported, but the exact dark-roast ceiling depends on roast protocol, brew method, and how far into dark roasting the sample sits. |

The largest uncertainty in the whole proposal is roast classification itself. “Light,” “medium,” and “dark” are commercial categories, whereas the strongest papers report mass loss, roast protocol, or thermal history. The interpolation model should therefore be understood as an engineering approximation tied to Brewmulator's coarse roast control, not as a universal law for all coffees.

## Implications for Brewmulator

The practical behavior change is time-scale dependent.

At short extraction times, especially espresso-style windows below about 60 seconds, dark roast can still produce equal or higher yield because the roast modifier on $k$ already makes it extract faster. In that regime, the brew rarely reaches the asymptote, so a lower dark-roast $E_{max}$ does not dominate the result.

At medium and long extraction times, the new ceiling matters more. Immersion methods, long percolation tails, and cold brew will increasingly show light and medium roasts overtaking dark roast because they have more soluble inventory left to extract. That is the physically important correction to the current monotonic-roadmap assumption.

Medium roast behavior remains intentionally stable. Keeping 28.0% unchanged preserves existing calibration while allowing roast dependence to improve long-time realism around that baseline.

## References

- Cameron, M. A., Morisco, D., Hofstetter, R., Uman, E., Ristenpart, W., & Frostad, J. (2020). Systematically improving espresso: Insights from mathematical modeling and experiment. *Matter*. DOI: 10.1016/j.matt.2019.12.019
- Dippong, T., Mihali, C., Păcurar, I., Kormányos, A., & Cadar, O. (2022). Analysis of volatile compounds, composition, and thermal behavior of coffee beans according to variety and roasting intensity. *Foods*. DOI: 10.3390/foods11193146
- Illy, A., & Viani, R., eds. (2005). *Espresso Coffee: The Science of Quality*. ISBN: 0-12-370371-9
- Rao, S. (2021). Solubility matching and blending coffee. Stable URL: https://www.scottrao.com/blog/2021/3/8/solubility-matching-and-blending-coffee
- Schenker, S. (2000). *Investigations on the Hot Air Roasting of Coffee Beans*. ETH Zürich Doctoral Dissertation No. 13620. Stable URL: https://library.sweetmarias.com/wp-content/uploads/2020/08/roasting_hot_air_doctorate.pdf
- Lindsey, Z. R., Williams, J. R., Burgess, J. S., Moore, N. T., & Splichal, P. M. (2024). Caffeine content in filter coffee brews as a function of degree of roast and extraction yield. *Scientific Reports*, 14, 29126. DOI: 10.1038/s41598-024-80385-3
- Secondary source note: Carvalho (1988) and Moraes (1973) are used only as reported in Illy & Viani (2005, ISBN: 0-12-370371-9).
