// User interface of the single-pump tab (static page). All physics is in raman_model.js.
// Raman coefficients are shown in the units of the paper, m^-1 per 100 GHz (the model works in km^-1 GHz^-1).
(function () {
  "use strict";
  var M = window.RamanModel, P = M.params, c = M.c;
  var BU = 0.1;                                            // km^-1 GHz^-1 -> m^-1 (100 GHz)^-1
  var DEF = { lpg: "custom", lpc: 35, lp: 1310, lsg: "custom", lsc: 35, ls: 1550, pw: 1, pwu: "mW", pumpAt: "input", bw: 100, bwu: "GHz",
              L: 25, T: 21, dir: "forward", eta: 1, dark: 0, dead: 0, yq: "rate", xq: "ls", scale: "log", vs: "L" };
  var STR = ["lpg", "lsg", "pwu", "pumpAt", "bwu", "dir", "yq", "xq", "scale", "vs"];
  var IDS = Object.keys(DEF);
  var COL = { forward: "#1f5fa8", backward: "#d0711b" };
  var FILL = { forward: "rgba(31,95,168,0.2)", backward: "rgba(208,113,27,0.2)" };
  var el = function (id) { return document.getElementById(id); };
  el("version").textContent = M.version;

  // ------------------------------------------------------------ channel grids (as in the network-link tab)
  function dwdmNm(n) { return c / ((190.0 + 0.1 * n) * 1e12) * 1e9; }     // ITU-T G.694.1, ch 35 = 1549.32 nm
  var CWDM = []; for (var l = 1271; l <= 1611; l += 20) CWDM.push(l);       // ITU-T G.694.2
  function chList(g) { var o = []; if (g === "cwdm") return CWDM; for (var n = 17; n <= 61 + 1e-9; n += (g === "dwdm50" ? 0.5 : 1)) o.push(Math.round(n * 10) / 10); return o; }
  function gridNm(g, ch) { return g === "cwdm" ? +ch : dwdmNm(+ch); }
  function nearestCh(g, lam) {                             // channel of grid g closest to wavelength lam
    var L = chList(g), best = L[0];
    L.forEach(function (v) { if (Math.abs(gridNm(g, v) - lam) < Math.abs(gridNm(g, best) - lam)) best = v; });
    return best;
  }
  function fillCh(w, g, cur) {
    var L = chList(g);
    el(w + "c").innerHTML = L.map(function (v) {
      return "<option value=\"" + v + "\">" + (g === "cwdm" ? (v - 1) + " nm (ITU " + v + ")" : "ch " + v + " · " + dwdmNm(v).toFixed(2) + " nm") + "</option>";
    }).join("");
    el(w + "c").value = L.map(String).indexOf(String(cur)) >= 0 ? cur : nearestCh(g, parseFloat(el(w).value));
  }
  function showGrid(w) {
    var g = el(w + "g").value;
    el(w).parentNode.hidden = g !== "custom"; el(w + "c").hidden = g === "custom";
  }
  function syncSeg() {
    [].forEach.call(document.querySelectorAll("#tab-single .seg"), function (sg) {
      var v = el(sg.getAttribute("data-for")).value;
      [].forEach.call(sg.querySelectorAll("button"), function (b) { b.classList.toggle("on", b.getAttribute("data-v") === v); });
    });
  }

  // ------------------------------------------------------------ settings
  function read() {
    var s = {};
    IDS.forEach(function (k) { var v = el(k).value; s[k] = STR.indexOf(k) >= 0 ? v : parseFloat(v); });
    if (s.lpg !== "custom") s.lp = gridNm(s.lpg, s.lpc);
    if (s.lsg !== "custom") s.ls = gridNm(s.lsg, s.lsc);
    return s;
  }
  function write(s) {
    IDS.forEach(function (k) { if (s[k] !== undefined && k !== "lpc" && k !== "lsc") el(k).value = s[k]; });
    ["lp", "ls"].forEach(function (w) { if (el(w + "g").value !== "custom") fillCh(w, el(w + "g").value, s[w + "c"]); showGrid(w); });
    syncSeg();
  }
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
    return { rate: r.photons_per_s, counts: r.counts, beta: BU * r.beta_per_km_GHz, beta1550: BU * r.beta_1550_per_km_GHz }[s.yq];
  }
  var YLAB = { rate: "Photon rate (s⁻¹)", counts: "Count rate (s⁻¹)", beta: "β (m⁻¹/100 GHz)", beta1550: "β₁₅₅₀ (m⁻¹/100 GHz)" };

  // the detection band may not contain the pump
  function overlap(s) { return Math.abs(c / (s.lp * 1e-9) - c / (s.ls * 1e-9)) <= bwGHz(s, s.ls) * 1e9 / 2; }

  function summary(s) {
    var D = dirs(s), R = {};
    D.forEach(function (d) { R[d] = calc(s, d); });
    var r0 = R[D[0]], u = r0.u_rel_k1;
    var h = "<div class=shiftline>Raman shift Δν = ν<sub>p</sub> − ν<sub>s</sub> = <b>" + fmt(r0.shift_THz, 4) + " THz</b> (" + (r0.shift_THz > 0 ? "Stokes" : "anti-Stokes")
      + ") · detection band " + fmt(bwGHz(s, s.ls), 4) + " GHz</div><div class=rcards>";
    D.forEach(function (d) {
      var r = R[d];
      h += "<div class=\"rcard " + d + "\"><div class=rtitle>" + (d === "forward" ? "Forward Raman noise, at the far end (z = L)" : "Backward Raman noise, at the pump input (z = 0)") + "</div>"
        + "<div class=big>" + fmt(r.counts, 3) + "<span> counts/s</span></div>"
        + "<div class=sub>" + fmt(r.photons_per_s, 3) + " photons/s · " + (isFinite(r.power_dBm) ? r.power_dBm.toFixed(1) : "–") + " dBm · "
        + (isFinite(u) ? "±" + (100 * u).toFixed(1) + " % (k = 1)" : "outside the model range") + "</div></div>";
    });
    h += "</div><details class=fold2><summary>Details</summary><table>";
    var rows = [["Raman coefficient β at this pump", fmt(BU * r0.beta_per_km_GHz, 4) + " m⁻¹/100 GHz"],
                ["β referenced to a 1550 nm pump", fmt(BU * r0.beta_1550_per_km_GHz, 4) + " m⁻¹/100 GHz"],
                ["Pump at fiber input / output", fmt(r0.pump_in_mW, 4) + " / " + fmt(r0.pump_out_mW, 4) + " mW"],
                ["Attenuation at pump / detection", r0.alpha_p_dB_km.toFixed(4) + " / " + r0.alpha_s_dB_km.toFixed(4) + " dB/km"]];
    D.forEach(function (d) { rows.push(["Effective length L<sub>eff</sub>, " + d, fmt(R[d].L_eff_km, 4) + " km"]); });
    rows.forEach(function (x) { h += "<tr><td>" + x[0] + "</td><td class=v>" + x[1] + "</td></tr>"; });
    el("summary").innerHTML = h + "</table></details>";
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
  function xOfLs(s, ls) { var fp = c / (s.lp * 1e-9), fs = c / (ls * 1e-9); return xval(s, { d: (fp - fs) / 1e12, ls: ls, fs: fs / 1e12 }); }
  function xOfShift(s, d) { var fs = c / (s.lp * 1e-9) - d * 1e12; return xval(s, { d: d, ls: c / fs * 1e9, fs: fs / 1e12 }); }
  var XLAB = { ls: "Detection wavelength (nm)", shift: "Raman shift Δν = ν<sub>p</sub> − ν<sub>s</sub> (THz)", fs: "Detection frequency (THz)" };
  var lastSpectrum = null;

  function layout(xt, yt, s) {
    return { margin: { l: 70, r: 20, t: 10, b: 48 }, xaxis: { title: { text: xt }, zeroline: false, showline: true, mirror: true, linecolor: "#888" },
             yaxis: { title: { text: yt, standoff: 8 }, automargin: true, type: s.scale === "log" ? "log" : "linear", exponentformat: "power", showline: true, mirror: true, linecolor: "#888" },
             legend: { orientation: "h", y: 1.02, yanchor: "bottom", x: 0 }, hovermode: "x unified", font: { size: 13 } };
  }
  function plotSpectrum(s, blocked) {
    var pts = spectrumData(s), traces = [], D = s.yq.indexOf("beta") === 0 ? ["forward"] : dirs(s);
    var unit = s.yq.indexOf("beta") === 0 ? "_m-1_per_100GHz" : "_per_s";
    var csv = ["detection_wavelength_nm,raman_shift_THz,u_rel_k1," + D.map(function (d) { return d + "_" + s.yq + unit; }).join(",")];
    var cols = {};
    D.forEach(function (d) {
      var col = COL[d], tag = D.length > 1 ? d + " " : "";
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
      if (!blocked && isFinite(r0.u_rel_k1)) traces.push({ x: [xOfLs(s, s.ls)], y: [v0], mode: "markers",
        marker: { color: col, size: 10, symbol: "circle-open", line: { width: 2 } }, name: tag + "selected detection wavelength" });
    });
    Object.keys(cols).forEach(function (k) { csv.push(cols[k].join(",")); });
    lastSpectrum = csv.join("\n");
    var lay = layout(XLAB[s.xq], YLAB[s.yq], s), cm = P.closest_measured_shift_THz, xp = xOfShift(s, 0);
    // pump, the unmeasured band around it, and the region below the single-mode cutoff
    lay.shapes = [{ type: "rect", x0: xOfShift(s, -cm), x1: xOfShift(s, cm), yref: "paper", y0: 0, y1: 1, fillcolor: "rgba(120,120,120,0.18)", line: { width: 0 } },
                  { type: "line", x0: xp, x1: xp, yref: "paper", y0: 0, y1: 1, line: { color: "#999", dash: "dot", width: 1 } }];
    lay.annotations = [{ x: xp, yref: "paper", y: 1, text: "pump (±" + cm + " THz not measured)", showarrow: false, yanchor: "bottom", font: { size: 11, color: "#777" } }];
    var lsMin = Math.min.apply(null, pts.map(function (p) { return p.ls; })), cut = P.single_mode_cutoff_nm;
    if (lsMin < cut) {
      var xa = xOfLs(s, lsMin), xb = xOfLs(s, cut);
      lay.shapes.push({ type: "rect", x0: xa, x1: xb, yref: "paper", y0: 0, y1: 1, fillcolor: "rgba(154,75,0,0.10)", line: { width: 0 } });
      lay.annotations.push({ x: (xa + xb) / 2, yref: "paper", y: 0.02, text: "below " + cut + " nm:<br>not single-mode", showarrow: false, yanchor: "bottom", font: { size: 10, color: "#9a4b00" } });
    }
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
      traces.push({ x: xs, y: y, mode: "lines", line: { color: COL[d], width: 2 }, name: D.length > 1 ? d : "model", hovertemplate: "%{y:.4g}<extra></extra>" });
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
    el("detSum").textContent = (s.eta === 1 && !s.dark && !s.dead) ? "ideal" : "η " + s.eta + " · dark " + s.dark + "/s · dead " + s.dead + " ns";
    if (!valid(s)) { el("warnings").innerHTML = "<li>Enter valid numbers (positive wavelengths, bandwidth, length).</li>"; return; }
    var blocked = overlap(s);
    if (blocked) {
      el("summary").innerHTML = "<div class=err>Not allowed: the detection band (" + fmt(s.ls, 6) + " nm, " + fmt(bwGHz(s, s.ls), 4)
        + " GHz) contains the pump wavelength. Choose a detection wavelength away from the pump.</div>";
      el("warnings").innerHTML = "";
      el("vsPlot").style.display = "none";
    } else { summary(s); el("vsPlot").style.display = ""; plotVs(s); }
    plotSpectrum(s, blocked);
    history.replaceState(null, "", location.search + "#" + IDS.map(function (k) { return k + "=" + encodeURIComponent(s[k]); }).join("&"));
  }

  // ------------------------------------------------------------ events
  var init = Object.assign({}, DEF);                     // restore settings from the link (#lp=...&ls=...)
  location.hash.slice(1).split("&").forEach(function (kv) {
    var p = kv.split("="); if (p.length === 2 && DEF.hasOwnProperty(p[0])) init[p[0]] = decodeURIComponent(p[1]);
  });
  write(init);
  var SPECIAL = ["lpg", "lsg", "pwu", "bwu"];
  IDS.forEach(function (k) { if (SPECIAL.indexOf(k) < 0) el(k).addEventListener("change", update); });
  ["lp", "ls", "pw", "bw", "L", "T", "eta", "dark", "dead"].forEach(function (k) { el(k).addEventListener("keydown", function (e) { if (e.key === "Enter") update(); }); });
  ["lp", "ls"].forEach(function (w) {                       // channel type: keep the wavelength (nearest channel)
    el(w + "g").addEventListener("change", function () {
      var g = el(w + "g").value, prev = el(w + "c").hidden ? parseFloat(el(w).value) : gridNm(el(w + "c").getAttribute("data-g") || "dwdm100", el(w + "c").value);
      if (g === "custom") el(w).value = Math.round(prev * 100) / 100;
      else { el(w).value = prev; fillCh(w, g, nearestCh(g, prev)); el(w + "c").setAttribute("data-g", g); }
      if (w === "ls" && g !== "custom") {                // typical noise-equivalent bandwidth of the grid (not the spacing)
        el("bwu").value = g === "cwdm" ? "nm" : "GHz"; el("bw").value = g === "cwdm" ? 13 : (g === "dwdm50" ? 31 : 62);
      }
      showGrid(w); update();
    });
  });
  [].forEach.call(document.querySelectorAll("#tab-single .seg button"), function (b) {
    b.addEventListener("click", function () { el(b.parentNode.getAttribute("data-for")).value = b.getAttribute("data-v"); syncSeg(); update(); });
  });
  el("pwu").addEventListener("change", function () {                  // keep the same power when switching unit
    var v = parseFloat(el("pw").value);
    el("pw").value = el("pwu").value === "dBm" ? (10 * Math.log10(v)).toFixed(3) : Math.pow(10, v / 10).toPrecision(4);
    update();
  });
  el("bwu").addEventListener("change", function () {                  // keep the same bandwidth when switching unit
    var v = parseFloat(el("bw").value), ls = read().ls;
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
  ["lp", "ls"].forEach(function (w) { el(w + "c").setAttribute("data-g", el(w + "g").value); });
  update();
})();
