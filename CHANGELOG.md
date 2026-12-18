# Changelog

## 1.2.0 (2026-12-18)

- Filter bandwidth is now the noise-equivalent bandwidth of the detection filter (integral of the transmission
  divided by its peak), not the channel spacing. Choosing a grid sets typical commercial values: DWDM 100 GHz
  grid 62 GHz (0.5 nm), DWDM 50 GHz grid 31 GHz, CWDM 13 nm (was 100 GHz, 50 GHz and 13 nm). A wide flat-top
  100 GHz DWDM filter measured at NIST passes 83 GHz. The value can be edited.
- Single-pump tab: choosing a DWDM or CWDM detection channel now also sets this bandwidth.
- Model and uncertainty unchanged.

## 1.1.0 (2026-12-18)

- Model refitted with the measured wavelength scale (detection and pump wavelengths referenced to an ITU DWDM
  channel) and the measured passband of the detection filters. The line parameters change by less than 0.03 THz.
- Relative standard uncertainty of the model (k = 1) now 2.3–3.6 % (was 3.5–4.4 %), from the measured detection
  bandwidth (was the filter specification).
- New tab "Network link": Raman noise at both ends of a fiber link with several classical and quantum channels
  (DWDM, CWDM or free wavelengths), from the same model.
- Single-pump tab redesigned; results in the units of the paper.

## 1.0.0 (2026-12-15), first public release

- Model of the paper: 14 vibrational lines fitted on the Stokes side only, anti-Stokes side by detailed balance,
  Raman shifts from −50 to +50 THz, reference temperature 21 °C (294.15 K), normalization A_eff · λ<sub>p</sub>λ<sub>s</sub>.
- Relative standard uncertainty of the model (k = 1) shown in the results and as a band in the spectrum.
- Forward and backward scattering (backward measured and validated in the paper).
- Web version (static page, GitHub Pages); nothing to install.

Earlier internal drafts (not released) were based on preliminary fits of the same measurements.
