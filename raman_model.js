// Absolute spontaneous Raman scattering in standard single-mode fiber (SMF-28): model of the paper.
// Parameters in model_parameters.js.
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) {
    module.exports = factory(require("./model_parameters.js"));
  } else {
    root.RamanModel = factory(root.RAMAN_PARAMS);
  }
})(typeof self !== "undefined" ? self : this, function (P) {
  "use strict";
  var c = 299792458.0, h = 6.62607015e-34, kB = 1.380649e-23;
  var LREF = P.reference_wavelength_nm, T_REF_K = P.reference_temperature_K;
  var A = P.lines.map(function (l) { return l.A; });
  var W = P.lines.map(function (l) { return l.center_THz; });
  var S = P.lines.map(function (l) { return l.sigma_THz; });
  var AT = P.attenuation;
  var UX = P.uncertainty.shift_THz, UY = P.uncertainty.u_rel_k1;
  var N_INT = 201;

  function shiftTHz(lp, ls) { return (c / (lp * 1e-9) - c / (ls * 1e-9)) / 1e12; }
  function gainLines(d) {
    var g = 0;
    for (var i = 0; i < A.length; i++) {
      g += A[i] * (Math.exp(-(d - W[i]) * (d - W[i]) / (2 * S[i] * S[i])) - Math.exp(-(d + W[i]) * (d + W[i]) / (2 * S[i] * S[i])));
    }
    return g;
  }
  function fix(d) { return Math.abs(d) < 1e-9 ? 1e-9 : d; }
  function thermalFactor(d, TK) { d = fix(d); return 1 / (-Math.expm1(-h * d * 1e12 / (kB * (TK === undefined ? T_REF_K : TK)))); }
  function beta1550(d, TK) { d = fix(d); return gainLines(d) * thermalFactor(d, TK); }
  function mfd(l) { return 9.2 + (10.4 - 9.2) * (l - 1310) / 240; }
  function aeff(lp, ls) { return Math.PI * (Math.pow(mfd(lp) / 2, 2) + Math.pow(mfd(ls) / 2, 2)) / 2; }
  function beta(lp, ls, TK) { return beta1550(shiftTHz(lp, ls), TK) * aeff(LREF, LREF) / aeff(lp, ls) * LREF * LREF / (lp * ls); }
  function alphadB(lamNm) {
    var l = lamNm / 1000;
    return AT.A_R / Math.pow(l, 4) + AT.B + AT.C_IR * Math.exp(-AT.D_IR / l)
      + AT.H_OH * Math.exp(-(l - AT.lambda_OH) * (l - AT.lambda_OH) / (2 * AT.sigma_OH * AT.sigma_OH));
  }
  function uncertainty(d) {
    if (d < P.shift_range_THz[0] || d > P.shift_range_THz[1]) return NaN;
    if (d <= UX[0]) return UY[0];
    if (d >= UX[UX.length - 1]) return UY[UY.length - 1];
    var lo = 0, hi = UX.length - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (UX[m] <= d) lo = m; else hi = m; }
    return UY[lo] + (UY[hi] - UY[lo]) * (d - UX[lo]) / (UX[hi] - UX[lo]);
  }
  function lengthFactor(ap, as, L, direction) {
    if (direction === "backward") { var s = ap + as; return (1 - Math.exp(-s * L)) / s; }
    var dd = as - ap;
    if (Math.abs(dd) < 1e-12) return L * Math.exp(-ap * L);
    return (Math.exp(-ap * L) - Math.exp(-as * L)) / dd;
  }
  function bwNmToGHz(bwNm, ls) { return c * bwNm * 1e-9 / Math.pow(ls * 1e-9, 2) / 1e9; }

  function check(lp, ls, bwGHz, TC, gainDB) {
    var w = [], fp = c / (lp * 1e-9), fs = c / (ls * 1e-9);
    var lo = (fp - fs - bwGHz * 1e9 / 2) / 1e12, hi = (fp - fs + bwGHz * 1e9 / 2) / 1e12;
    if (lo < P.shift_range_THz[0] || hi > P.shift_range_THz[1]) w.push("Raman shift outside the model range of −50 to +50 THz");
    if (Math.min(Math.abs(lo), Math.abs(hi)) < P.closest_measured_shift_THz || lo * hi <= 0)
      w.push("detection band within 0.25 THz of the pump, closer than any measurement");
    [["pump", lp], ["detection", ls]].forEach(function (x) {
      if (x[1] < AT.range_nm[0] || x[1] > AT.range_nm[1]) w.push(x[0] + " wavelength outside the attenuation model range of 1220–1700 nm");
      else if (x[1] < P.single_mode_cutoff_nm) w.push(x[0] + " wavelength below the 1260 nm single-mode cutoff");
    });
    var tv = P.thermal_factor_validated_C;
    if (TC < tv[0] || TC > tv[1]) w.push("temperature outside the tested range of 20–50 °C (thermal factor extrapolated)");
    if (gainDB > 0.1) w.push("stimulated Raman gain of " + gainDB.toFixed(2) + " dB at this shift: the spontaneous model underestimates the noise");
    return w;
  }

  // Raman photon rate leaving the fiber in a rectangular detection band.
  function ramanNoise(PmW, lp, ls, bwGHz, LKm, TC, direction, pumpAt) {
    if (TC === undefined) TC = T_REF_K - 273.15;
    direction = direction || "forward"; pumpAt = pumpAt || "input";
    var TK = TC + 273.15, fp = c / (lp * 1e-9), fs = c / (ls * 1e-9);
    var n = N_INT - 1, f0 = fs - bwGHz * 1e9 / 2, step = bwGHz / n, sum = 0;
    for (var i = 0; i <= n; i++) {
      var f = f0 + bwGHz * 1e9 * i / n;
      var b = beta(lp, c / f * 1e9, TK);
      sum += (i === 0 || i === n) ? b : (i % 2 ? 4 * b : 2 * b);
    }
    var integral = step / 3 * sum;
    var ap = alphadB(lp) * Math.LN10 / 10, as = alphadB(ls) * Math.LN10 / 10;
    var Pin = PmW * (pumpAt === "output" ? Math.exp(ap * LKm) : 1);
    var phi = Pin * 1e-3 * lp * 1e-9 / (h * c);
    var Leff = lengthFactor(ap, as, LKm, direction);
    var N = phi * integral * Leff, Pw = N * h * fs, d = (fp - fs) / 1e12;
    var LeffP = (1 - Math.exp(-ap * LKm)) / ap, gainDB = 0;
    if (d > 0) {
      var gEff = beta(lp, ls, TK) * 1e-9 / (2 * h * fp * thermalFactor(d, TK));
      gainDB = 10 / Math.LN10 * gEff * Pin * 1e-3 * LeffP;
    }
    return {
      shift_THz: d, photons_per_s: N, power_W: Pw, power_dBm: Pw > 0 ? 10 * Math.log10(Pw / 1e-3) : -Infinity,
      u_rel_k1: uncertainty(d), beta_per_km_GHz: beta(lp, ls, TK), beta_1550_per_km_GHz: beta1550(d, TK),
      band_integral_per_km: integral, pump_in_mW: Pin, pump_out_mW: Pin * Math.exp(-ap * LKm),
      alpha_p_dB_km: alphadB(lp), alpha_s_dB_km: alphadB(ls), L_eff_km: Leff, stimulated_gain_dB: gainDB,
      warnings: check(lp, ls, bwGHz, TC, gainDB)
    };
  }
  function countRate(N, eta, dark, deadNs) { var r = eta * N + dark; return r / (1 + r * deadNs * 1e-9); }

  return {
    version: P.version, params: P, c: c, h: h, kB: kB, T_REF_K: T_REF_K,
    shiftTHz: shiftTHz, thermalFactor: thermalFactor, beta1550: beta1550, beta: beta, alphadB: alphadB,
    aeff: aeff, uncertainty: uncertainty, lengthFactor: lengthFactor, bwNmToGHz: bwNmToGHz,
    ramanNoise: ramanNoise, countRate: countRate, check: check
  };
});
