// User interface of the Raman noise simulator (static page). All physics is in raman_model.js.
(function () {
  "use strict";
  var M = window.RamanModel, P = M.params, c = M.c;
  var DEF = { lp: 1310, ls: 1550, pw: 1, pwu: "mW", pumpAt: "input", bw: 100, bwu: "GHz", L: 25, T: 21,
              dir: "forward", eta: 1, dark: 0, dead: 0, yq: "rate", xq: "ls", scale: "log", vs: "L" };
  var IDS = Object.keys(DEF);
  var COL = { forward: "#1f5fa8", backward: "#d0711b" };
  var FILL = { forward: "rgba(31,95,168,0.2)", backward: "rgba(208,113,27,0.2)" };
  var NAME = { forward: "forward", backward: "backward" };
  var el = function (id) { return document.getElementById(id); };
  document.getElementById("version").textContent = M.version;

  function read() {
    var s = {};
    IDS.forEach(function (k) { var v = el(k).value; s[k] = (typeof DEF[k] === "number") ? parseFloat(v) : v; });
    return s;
  }
  function write(s) { IDS.forEach(function (k) { if (s[k] !== undefined) el(k).value = s[k]; }); }
  function pumpmW(s) { return s.pwu === "dBm" ? Math.pow(10, s.pw / 10) : s.pw; }
  function bwGHz(s, ls) { return s.bwu === "nm" ? M.bwNmToGHz(s.bw, ls) : s.bw; }
  function dirs(s) { return s.dir === "both" ? ["forward", "backward"] : [s.dir]; }
  function valid(s) {
    return [s.lp, s.ls, s.pw, s.bw, s.L, s.T, s.eta, s.dark, s.dead].every(isFinite) && s.lp > 0 && s.ls > 0
      && s.bw > 0 && s.L > 0 && s.T > -273.15 && (s.pwu === "dBm" || s.pw >= 0);
  }
  function fmt(x, n) {
    if (!isFinite(x)) return "–";
    if (x === 0) return "0";
    var a = Math.abs(x);
    if (a >= 1e-3 && a < 1e5) return String(Number(x.toPrecision(n || 4)));
    var e = Math.floor(Math.log10(a)), m = x / Math.pow(10, e);
    return m.toFixed((n || 4) - 1) + "×10<sup>" + e + "</sup>";
  }

  // one configuration (pump, detection wavelength, ...) -> result incl. count rate
  function calc(s, d, over) {
    var o = Object.assign({}, s, over || {});
    var r = M.ramanNoise(pumpmW(o), o.lp, o.ls, bwGHz(o, o.ls), o.L, o.T, d, o.pumpAt);
    r.counts = M.countRate(r.photons_per_s, o.eta, o.dark, o.dead);
    return r;
  }
  function yval(s, r) {
    return { rate: r.photons_per_s, counts: r.counts, beta: r.beta_per_km_GHz, beta1550: r.beta_1550_per_km_GHz }[s.yq];
  }
  var YLAB = { rate: "Photon rate (s⁻¹)", counts: "Count rate (s⁻¹)",
               beta: "β (km⁻¹ GHz⁻¹)", beta1550: "β₁₅₅₀ (km⁻¹ GHz⁻¹)" };

  function summary(s) {
    var D = dirs(s), R = {};
    D.forEach(function (d) { R[d] = calc(s, d); });
    var r0 = R[D[0]], u = r0.u_rel_k1;
    var rows = [["Raman shift Δν = ν<sub>p</sub> − ν<sub>s</sub>", fmt(r0.shift_THz, 4) + " THz (" + (r0.shift_THz > 0 ? "Stokes" : "anti-Stokes") + ")"],
                ["Detection bandwidth", fmt(bwGHz(s, s.ls), 4) + " GHz"]];
    var h = "<table>";
    rows.forEach(function (x) { h += "<tr><td>" + x[0] + "</td><td class=v>" + x[1] + "</td></tr>"; });
    D.forEach(function (d) {
      var r = R[d], end = d === "forward" ? "far end, z = L" : "pump input, z = 0";
      h += "<tr><th colspan=2>" + (D.length > 1 ? NAME[d] + " " : "") + "Raman noise leaving the fiber (" + end + ")</th></tr>";
      h += "<tr class=big><td>Photon rate</td><td class=v>" + fmt(r.photons_per_s) + " s⁻¹</td></tr>";
      h += "<tr><td>Power</td><td class=v>" + fmt(r.power_W) + " W (" + (isFinite(r.power_dBm) ? r.power_dBm.toFixed(2) : "–") + " dBm)</td></tr>";
      h += "<tr><td>Detected count rate</td><td class=v>" + fmt(r.counts) + " s⁻¹</td></tr>";
      h += "<tr><td>Effective length L<sub>eff</sub></td><td class=v>" + fmt(r.L_eff_km, 4) + " km</td></tr>";
    });
    h += "<tr><th colspan=2>Model</th></tr>";
    h += "<tr><td>Relative standard uncertainty (k = 1)</td><td class=v>" + (isFinite(u) ? (100 * u).toFixed(1) + " %" : "outside the model range") + "</td></tr>";
    h += "<tr><td>β at this pump / referenced to 1550 nm</td><td class=v>" + fmt(r0.beta_per_km_GHz, 4) + " / " + fmt(r0.beta_1550_per_km_GHz, 4) + " km⁻¹ GHz⁻¹</td></tr>";
    h += "<tr><td>Pump at fiber input / output</td><td class=v>" + fmt(r0.pump_in_mW, 4) + " / " + fmt(r0.pump_out_mW, 4) + " mW</td></tr>";
    h += "<tr><td>Attenuation at pump / detection</td><td class=v>" + r0.alpha_p_dB_km.toFixed(4) + " / " + r0.alpha_s_dB_km.toFixed(4) + " dB/km</td></tr>";
    h += "</table>";
    el("summary").innerHTML = h;
    el("warnings").innerHTML = r0.warnings.map(function (w) { return "<li>" + w + "</li>"; }).join("");
  }

  // spectrum: detection wavelengths across the model range around the pump, inside 1220-1700 nm
  function spectrumData(s) {
    var fp = c / (s.lp * 1e-9), out = [], n = 801;
    var dmin = P.shift_range_THz[0], dmax = P.shift_range_THz[1];
    for (var i = 0; i < n; i++) {
      var d = dmin + (dmax - dmin) * i / (n - 1);
      if (Math.abs(d) < P.closest_measured_shift_THz) continue;
      var ls = c / (fp - d * 1e12) * 1e9;
      if (ls < P.attenuation.range_nm[0] || ls > P.attenuation.range_nm[1]) continue;
      out.push({ d: d, ls: ls, fs: (fp - d * 1e12) / 1e12 });
    }
    return out;
  }
  function xval(s, p) { return s.xq === "shift" ? p.d : (s.xq === "fs" ? p.fs : p.ls); }
  var XLAB = { ls: "Detection wavelength (nm)", shift: "Raman shift Δν = ν<sub>p</sub> − ν<sub>s</sub> (THz)", fs: "Detection frequency (THz)" };
  var lastSpectrum = null;

  function layout(xt, yt, s) {
    return { margin: { l: 70, r: 20, t: 10, b: 48 }, xaxis: { title: { text: xt }, zeroline: false, showline: true, mirror: true, linecolor: "#888" },
             yaxis: { title: { text: yt, standoff: 8 }, automargin: true, type: s.scale === "log" ? "log" : "linear", exponentformat: "power", showline: true, mirror: true, linecolor: "#888" },
             legend: { orientation: "h", y: 1.02, yanchor: "bottom", x: 0 }, hovermode: "x unified", font: { size: 13 } };
  }
  function plotSpectrum(s) {
    var pts = spectrumData(s), traces = [], D = s.yq.indexOf("beta") === 0 ? ["forward"] : dirs(s);
    var csv = ["detection_wavelength_nm,raman_shift_THz,u_rel_k1," + D.map(function (d) { return d + "_" + s.yq; }).join(",")];
    var cols = {};
    D.forEach(function (d) {
      var col = COL[d], tag = D.length > 1 ? NAME[d] + " " : "";
      [-1, 1].forEach(function (side) {                       // anti-Stokes and Stokes as separate segments
        var x = [], y = [], lo = [], hi = [];
        pts.forEach(function (p) {
          if (p.d * side < 0) return;
          var r = calc(s, d, { ls: p.ls }), v = yval(s, r), u = r.u_rel_k1;
          x.push(xval(s, p)); y.push(v); lo.push(v * (1 - u)); hi.push(v * (1 + u));
          (cols[p.ls] = cols[p.ls] || [p.ls, p.d, u]).push(v);
        });
        if (!x.length) return;
        var first = side === 1 || !pts.some(function (p) { return p.d > 0; });
        traces.push({ x: x, y: hi, mode: "lines", line: { width: 0 }, hoverinfo: "skip", showlegend: false });
        traces.push({ x: x, y: lo, mode: "lines", line: { width: 0 }, fill: "tonexty", fillcolor: FILL[d], hoverinfo: "skip",
                      name: tag + "model uncertainty (k = 1)", legendgroup: d + "u", showlegend: first });
        traces.push({ x: x, y: y, mode: "lines", line: { color: col, width: 2 }, name: tag + "model", legendgroup: d,
                      showlegend: first, hovertemplate: "%{y:.4g}<extra>" + tag + "model</extra>" });
      });
      var r0 = calc(s, d), v0 = yval(s, r0);
      if (isFinite(r0.u_rel_k1)) traces.push({ x: [xval(s, { d: r0.shift_THz, ls: s.ls, fs: c / (s.ls * 1e-9) / 1e12 })], y: [v0], mode: "markers",
        marker: { color: col, size: 10, symbol: "circle-open", line: { width: 2 } }, name: tag + "selected detection wavelength" });
    });
    Object.keys(cols).forEach(function (k) { csv.push(cols[k].join(",")); });
    lastSpectrum = csv.join("\n");
    var lay = layout(XLAB[s.xq], YLAB[s.yq], s);
    var xp = s.xq === "shift" ? 0 : (s.xq === "fs" ? c / (s.lp * 1e-9) / 1e12 : s.lp);
    lay.shapes = [{ type: "line", x0: xp, x1: xp, yref: "paper", y0: 0, y1: 1, line: { color: "#999", dash: "dot", width: 1 } }];
    lay.annotations = [{ x: xp, yref: "paper", y: 1, text: "pump", showarrow: false, yanchor: "bottom", font: { size: 11, color: "#777" } }];
    Plotly.react("specPlot", traces, lay, { responsive: true, displaylogo: false });
  }

  function plotVs(s) {
    var traces = [], D = dirs(s), xs = [], xt, over, n = 121;
    if (s.vs === "L") { xt = "Fiber length (km)"; for (var i = 0; i < n; i++) xs.push(Math.pow(10, -1 + 3 * i / (n - 1))); over = function (x) { return { L: x }; }; }
    else if (s.vs === "P") { xt = "Pump power at fiber " + s.pumpAt + " (mW)"; for (i = 0; i < n; i++) xs.push(Math.pow(10, -3 + 6 * i / (n - 1))); over = function (x) { return { pw: x, pwu: "mW" }; }; }
    else { xt = "Fiber temperature (°C)"; for (i = 0; i < n; i++) xs.push(-40 + 125 * i / (n - 1)); over = function (x) { return { T: x }; }; }
    var yq = s.yq.indexOf("beta") === 0 ? "rate" : s.yq;
    D.forEach(function (d) {
      var y = xs.map(function (x) { return yval({ yq: yq }, calc(s, d, over(x))); });
      traces.push({ x: xs, y: y, mode: "lines", line: { color: COL[d], width: 2 }, name: D.length > 1 ? NAME[d] : "model", hovertemplate: "%{y:.4g}<extra></extra>" });
      var x0 = s.vs === "L" ? s.L : (s.vs === "P" ? pumpmW(s) : s.T);
      traces.push({ x: [x0], y: [yval({ yq: yq }, calc(s, d))], mode: "markers", marker: { color: COL[d], size: 10, symbol: "circle-open", line: { width: 2 } }, showlegend: false });
    });
    var lay = layout(xt, YLAB[yq], s);
    lay.xaxis.type = s.vs === "T" ? "linear" : "log";
    if (s.vs === "T") {
      var tv = P.thermal_factor_validated_C;
      lay.shapes = [{ type: "rect", x0: tv[0], x1: tv[1], yref: "paper", y0: 0, y1: 1, fillcolor: "#2e7d3222", line: { width: 0 } }];
      lay.annotations = [{ x: (tv[0] + tv[1]) / 2, yref: "paper", y: 1, text: "tested", showarrow: false, yanchor: "bottom", font: { size: 11, color: "#2e7d32" } }];
    }
    Plotly.react("vsPlot", traces, lay, { responsive: true, displaylogo: false });
  }

  function update() {
    var s = read();
    if (!valid(s)) { el("warnings").innerHTML = "<li>Enter valid numbers (positive wavelengths, bandwidth, length).</li>"; return; }
    summary(s); plotSpectrum(s); plotVs(s);
    history.replaceState(null, "", "#" + IDS.map(function (k) { return k + "=" + encodeURIComponent(s[k]); }).join("&"));
  }

  // restore settings from the link (#lp=...&ls=...)
  var init = Object.assign({}, DEF);
  location.hash.slice(1).split("&").forEach(function (kv) {
    var p = kv.split("="); if (p.length === 2 && DEF.hasOwnProperty(p[0])) init[p[0]] = decodeURIComponent(p[1]);
  });
  write(init);
  IDS.forEach(function (k) { el(k).addEventListener("change", update); });
  ["lp", "ls", "pw", "bw", "L", "T", "eta", "dark", "dead"].forEach(function (k) { el(k).addEventListener("keydown", function (e) { if (e.key === "Enter") update(); }); });
  el("pwu").addEventListener("change", function () {                  // keep the same power when switching unit
    var v = parseFloat(el("pw").value);
    el("pw").value = el("pwu").value === "dBm" ? (10 * Math.log10(v)).toFixed(3) : Math.pow(10, v / 10).toPrecision(4);
    update();
  });
  el("bwu").addEventListener("change", function () {                  // keep the same bandwidth when switching unit
    var v = parseFloat(el("bw").value), ls = parseFloat(el("ls").value);
    el("bw").value = el("bwu").value === "nm" ? (v / M.bwNmToGHz(1, ls)).toPrecision(4) : M.bwNmToGHz(v, ls).toPrecision(4);
    update();
  });
  el("reset").addEventListener("click", function () { write(DEF); update(); });
  el("csv").addEventListener("click", function () {
    if (!lastSpectrum) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["# Raman noise simulator " + M.version + ", " + location.href + "\n" + lastSpectrum + "\n"], { type: "text/csv" }));
    a.download = "raman_spectrum.csv"; a.click();
  });
  el("link").addEventListener("click", function () {
    if (navigator.clipboard) navigator.clipboard.writeText(location.href);
    el("link").textContent = "Link copied"; setTimeout(function () { el("link").textContent = "Copy link to these settings"; }, 1500);
  });
  update();
})();
