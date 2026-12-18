# Raman Noise Simulator for Standard Single-Mode Fiber

Absolute spontaneous Raman scattering in standard single-mode fiber (SMF-28) for any pump and detection
wavelength, from −50 to +50 THz of Raman shift: photon rates, powers, detected count rates and Raman
coefficients, with the relative standard uncertainty of the model.

**Web version:** <https://pages.nist.gov/raman-noise-simulator/>. It runs in the browser; there is nothing to install.

Two tabs: **Single pump** (one pump, one detection band, with the spectrum and the length dependence) and
**Network link** (Raman noise at both ends of a fiber link carrying several classical channels and quantum
receivers, DWDM, CWDM or free wavelengths).

The simulator implements the model of

> A. Rahmouni *et al.*, absolute spontaneous Raman scattering in standard single-mode fiber
> (manuscript in preparation; the reference will be added on publication).

## The model

The Raman coefficient β is the number of spontaneous Raman photons generated per pump photon, per kilometer of
fiber and per gigahertz of detection bandwidth. Fourteen vibrational lines of silica, fitted to absolutely
calibrated measurements on the Stokes side only (pump wavelengths 1270–1610 nm, 594 points up to +49.5 THz,
relative root-mean-square deviation 3.0 %), describe its dependence on the Raman shift Δν = ν<sub>p</sub> − ν<sub>s</sub>:

    β_1550(Δν, T) = Σ_i A_i [exp(−(Δν − ν_i)²/2σ_i²) − exp(−(Δν + ν_i)²/2σ_i²)] / (1 − exp(−hΔν/k_B T))

The anti-Stokes side (Δν < 0) follows from detailed balance without any free parameter; the paper compares it
with anti-Stokes measurements down to the detection limit at −36 THz. For a pump at λ<sub>p</sub> and detection at λ<sub>s</sub>,

    β(λ_p, λ_s) = β_1550(Δν) · A_eff(1550, 1550)/A_eff(λ_p, λ_s) · 1550²/(λ_p λ_s)

The photon rate leaving the fiber in a detection band B is

    N = Φ_p · ∫_B β dν · L_eff
    forward  (exits at the far end):    L_eff = (exp(−α_p L) − exp(−α_s L)) / (α_s − α_p)
    backward (exits at the pump input): L_eff = (1 − exp(−(α_p + α_s) L)) / (α_p + α_s)

Here Φ<sub>p</sub> is the pump photon rate launched into the fiber and α(λ) is the fitted attenuation model of
the measured fiber (1220–1700 nm). The detected count rate is (ηN + dark counts)/(1 + (ηN + dark counts)τ) for a
detection efficiency η and a non-paralyzable dead time τ. The relative standard uncertainty of the model is
2.3–3.6 % (k = 1) over −50 to +50 THz; the simulator interpolates the full curve of the paper.

### Validity

- Standard single-mode fiber of the SMF-28 (ITU-T G.652.D) type. Other fibers of the same type may differ in
  attenuation and effective area.
- Raman shifts from −50 to +50 THz. The band within 0.25 THz of the pump was not measured.
- Wavelengths from 1220 to 1700 nm (attenuation model); single-mode operation above 1260 nm.
- Temperature through the thermal factor, tested from 20 to 50 °C.
- Spontaneous regime. A warning appears when the stimulated Raman gain at the detection wavelength exceeds 0.1 dB.

The simulator shows a warning for every input outside these ranges.

## Contact

Anouar Rahmouni, Quantum Communications and Networks, National Institute of Standards and Technology (NIST),
<anouar.rahmouni@nist.gov>.

## License and disclaimer

See [LICENSE.md](LICENSE.md). Certain commercial products are identified only to specify the measurement; such
identification does not imply recommendation or endorsement by NIST, nor that the products are necessarily the
best available for the purpose.
