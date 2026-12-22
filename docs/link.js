// "Network link" tab: spontaneous Raman noise at both ends of a fiber that carries classical channels.
// Layout as a link diagram: End A [classical Tx, quantum Rx] - MUX - fiber - MUX - End B [classical Tx, quantum Rx].
// Raman scattering only (no filter leakage, four-wave mixing, Rayleigh backscatter or Raman power transfer
// between classical channels). Uses the same model functions as the single-pump tab (raman_model.js).
(function () {
  "use strict";
  var M = window.RamanModel, c = M.c, h = M.h;
  var el = function (id) { return document.getElementById(id); };
  var N_INT = 201;
  var PAL = ["#d1495b", "#e08e0b", "#2a9d8f", "#6a4c93", "#3d8b37", "#b5651d", "#c2185b", "#455a64"];
  var QCOL = "#1f5fa8";

  // ------------------------------------------------------------ channel grids
  var GRIDS = { dwdm100: "DWDM 100G", dwdm50: "DWDM 50G", cwdm: "CWDM", custom: "Any λ (nm)" };
  function dwdmNm(n) { return c / ((190.0 + 0.1 * n) * 1e12) * 1e9; }     // ITU-T G.694.1, ch 35 = 193.5 THz = 1549.32 nm
  var CWDM = []; for (var l = 1271; l <= 1611; l += 20) CWDM.push(l);       // ITU-T G.694.2, 18 channels
  function dwdmList(step) { var o = []; for (var n = 17; n <= 61 + 1e-9; n += step) o.push(Math.round(n * 10) / 10); return o; }
  function wavelength(r) { return r.grid === "custom" ? r.nm : (r.grid === "cwdm" ? r.ch : dwdmNm(r.ch)); }
  function defaultCh(grid) { return grid === "cwdm" ? 1551 : 35; }
  function defaultBw(grid) { return grid === "cwdm" ? { bw: 13, bwu: "nm" } : { bw: grid === "dwdm50" ? 31 : 62, bwu: "GHz" }; }
  function chLabel(r) {
    var lam = wavelength(r).toFixed(2) + " nm";
    return r.grid === "dwdm100" || r.grid === "dwdm50" ? "ch " + r.ch + " · " + lam : (r.grid === "cwdm" ? "CWDM " + (r.ch - 1) + " nm (ITU " + r.ch + ")" : lam);
  }

  // ------------------------------------------------------------ state
  var uid = 0, S;
  function newTx(end, o) { return Object.assign({ id: ++uid, end: end, grid: "dwdm100", ch: 35, nm: 1550, p: -10, pmode: "launch" }, o || {}); }
  function newRx(end, o) { return Object.assign({ id: ++uid, end: end, grid: "custom", ch: 35, nm: 1310, bw: 100, bwu: "GHz", eta: 1, dark: 0, dead: 0, open: false }, o || {}); }
  function defaults() {
    uid = 0;
    S = { tx: [newTx("A")], rx: [newRx("B")], f: { L: 25, T: 21, x: 0, lossA: 0, lossB: 0, more: false } };
  }
  function find(kind, id) { return S[kind].filter(function (r) { return r.id === id; })[0]; }
  function txColor(t) { return PAL[S.tx.indexOf(t) % PAL.length]; }

  // ------------------------------------------------------------ physics
  function alpha(lam, extra) { return (M.alphadB(lam) + extra) * Math.LN10 / 10; }     // 1/km
  // photons/s leaving the fiber (before the end loss) from one classical channel with PmW launched into the fiber
  function contribution(PmW, lp, ls, bwGHz, f, direction) {
    var TK = f.T + 273.15, fp = c / (lp * 1e-9), fs = c / (ls * 1e-9);
    var n = N_INT - 1, f0 = fs - bwGHz * 1e9 / 2, step = bwGHz / n, sum = 0;
    for (var i = 0; i <= n; i++) {
      var b = M.beta(lp, c / (f0 + bwGHz * 1e9 * i / n) * 1e9, TK);
      sum += (i === 0 || i === n) ? b : (i % 2 ? 4 * b : 2 * b);
    }
    var ap = alpha(lp, f.x), as = alpha(ls, f.x), d = (fp - fs) / 1e12;
    var N = PmW * 1e-3 * lp * 1e-9 / (h * c) * (step / 3 * sum) * M.lengthFactor(ap, as, f.L, direction);
    var gainDB = 0;
    if (d > 0) gainDB = 10 / Math.LN10 * M.beta(lp, ls, TK) * 1e-9 / (2 * h * fp * M.thermalFactor(d, TK)) * PmW * 1e-3 * (1 - Math.exp(-ap * f.L)) / ap;
    return { N: N, shift: d, u: M.uncertainty(d), warn: M.check(lp, ls, bwGHz, f.T, gainDB) };
  }
  // power of a classical channel entering the fiber (mW), from its launch power at the Tx or its received power at the far end
  function fiberIn(t) {
    var f = S.f, near = t.end === "A" ? f.lossA : f.lossB, far = t.end === "A" ? f.lossB : f.lossA;
    if (t.pmode === "received") return Math.pow(10, (t.p + far + (M.alphadB(wavelength(t)) + f.x) * f.L) / 10);
    return Math.pow(10, (t.p - near) / 10);
  }
  function otherPower(t) {                                  // the power not entered, in dBm
    var f = S.f, near = t.end === "A" ? f.lossA : f.lossB, far = t.end === "A" ? f.lossB : f.lossA, pin = 10 * Math.log10(fiberIn(t));
    return t.pmode === "received" ? pin + near : pin - (M.alphadB(wavelength(t)) + f.x) * f.L - far;
  }
  function bwGHzOf(r) { return r.bwu === "nm" ? M.bwNmToGHz(r.bw, wavelength(r)) : r.bw; }
  function nuGHz(lam) { return c / (lam * 1e-9) / 1e9; }
  // classical channels that fall inside the filter passband of quantum receiver r (not allowed: same channel)
  function conflicts(r) {
    var nr = nuGHz(wavelength(r)), half = bwGHzOf(r) / 2;
    return S.tx.filter(function (t) { return Math.abs(nuGHz(wavelength(t)) - nr) <= half + 1e-6; });
  }
  function compute() {
    var f = S.f, out = {}, warn = {};
    S.rx.forEach(function (r) {
      var own = [], ls = wavelength(r), parts = [], tot = 0, uN = 0, rl = Math.pow(10, -(r.end === "A" ? f.lossA : f.lossB) / 10);
      S.tx.forEach(function (t) {
        var lp = wavelength(t), dir = t.end === r.end ? "backward" : "forward";
        var Pin = fiberIn(t);
        var q = contribution(Pin, lp, ls, bwGHzOf(r), f, dir);
        q.N *= rl; q.tx = t; q.dir = dir; parts.push(q); tot += q.N; uN += q.u * q.N;
        if (!conflicts(r).length) q.warn.forEach(function (w) { if (/^temperature/i.test(w)) warn[w] = 1; else if (own.indexOf(w) < 0) own.push(w); });
      });
      out[r.id] = { warn: own, rx: r, ls: ls, bw: bwGHzOf(r), N: tot, parts: parts, u: tot > 0 ? uN / tot : NaN,     // u: fully correlated
                    P_dBm: tot > 0 ? 10 * Math.log10(tot * h * c / (ls * 1e-9) / 1e-3) : -Infinity,
                    counts: M.countRate(tot, r.eta, r.dark, r.dead) };
    });
    return { byRx: out, warn: Object.keys(warn).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }) };
  }

  // ------------------------------------------------------------ formatting
  var SUP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻" };
  function num(x, n) {                                   // plain text with unicode exponents
    if (!isFinite(x)) return "–";
    if (x === 0) return "0";
    var a = Math.abs(x);
    if (a >= 1e-2 && a < 1e5) return String(Number(x.toPrecision(n || 3)));
    var e = Math.floor(Math.log10(a)), m = x / Math.pow(10, e);
    return m.toFixed((n || 3) - 1) + "×10" + String(e).split("").map(function (ch) { return SUP[ch]; }).join("");
  }
  function opt(v, t, cur) { return "<option value=\"" + v + "\"" + (String(v) === String(cur) ? " selected" : "") + ">" + t + "</option>"; }
  function gridSel(r) { return "<select data-k=grid aria-label=\"Channel type\">" + Object.keys(GRIDS).map(function (g) { return opt(g, GRIDS[g], r.grid); }).join("") + "</select>"; }
  function usedBy(kind, grid, v) {                         // items of the other kind on the same grid channel
    var other = kind === "tx" ? S.rx : S.tx, pre = kind === "tx" ? "Rx" : "Tx";
    return other.filter(function (o) { return o.grid === grid && String(o.ch) === String(v); }).map(function (o) { return pre + (other.indexOf(o) + 1); });
  }
  function freeCh(kind, grid, start) {                     // first channel at or after start not used by the other kind
    var L = grid === "cwdm" ? CWDM : dwdmList(grid === "dwdm50" ? 0.5 : 1), i0 = Math.max(0, L.indexOf(start));
    for (var k = 0; k < L.length; k++) { var v = L[(i0 + k) % L.length]; if (!usedBy(kind, grid, v).length) return v; }
    return start;
  }
  function chSel(r, kind) {
    if (r.grid === "custom") return "<span class=unitbox><input data-k=nm type=number step=any value=\"" + r.nm + "\" aria-label=\"Wavelength\"><i>nm</i></span>";
    var L = r.grid === "cwdm" ? CWDM : dwdmList(r.grid === "dwdm50" ? 0.5 : 1);
    return "<select data-k=ch aria-label=Channel>" + L.map(function (v) {
      var u = usedBy(kind, r.grid, v), t = (r.grid === "cwdm" ? (v - 1) + " nm (ITU " + v + ")" : "ch " + v + " · " + dwdmNm(v).toFixed(2)) + (u.length ? " (" + u.join(", ") + ")" : "");
      return opt(v, t, r.ch).replace("<option ", u.length && String(v) !== String(r.ch) ? "<option disabled " : "<option ");
    }).join("") + "</select>";
  }

  // ------------------------------------------------------------ rendering
  function txItem(t) {
    return "<div class=\"item tx\" data-kind=tx data-id=" + t.id + " style=\"--c:" + txColor(t) + "\">"
      + "<div class=ihead><span class=badge>Tx" + (S.tx.indexOf(t) + 1) + "</span>Classical transmitter<button type=button class=x data-act=del title=Remove>×</button></div>"
      + "<div class=irow>" + gridSel(t) + chSel(t, "tx") + "</div>"
      + "<div class=irow><select data-k=pmode aria-label=\"Power given as\">" + opt("launch", "Launch power", t.pmode) + opt("received", "Received power", t.pmode) + "</select>"
      + "<span class=unitbox><input data-k=p type=number step=any value=\"" + t.p + "\"><i>dBm</i></span></div>"
      + "<div class=pinfo id=pinfo-" + t.id + "></div></div>";
  }
  function detSummary(r) { return (r.eta === 1 && !r.dark && !r.dead) ? "ideal" : "η " + r.eta + " · dark " + r.dark + "/s · dead " + r.dead + " ns"; }
  function rxItem(r) {
    var s = "<div class=\"item rx\" data-kind=rx data-id=" + r.id + " style=\"--c:" + QCOL + "\">"
      + "<div class=ihead><span class=badge>Rx" + (S.rx.indexOf(r) + 1) + "</span>Quantum receiver<button type=button class=x data-act=del title=Remove>×</button></div>"
      + "<div class=irow>" + gridSel(r) + chSel(r, "rx") + "</div>"
      + "<div class=irow><span class=lbl title=\"Noise-equivalent bandwidth: integral of the filter transmission divided by its peak. This is not the channel spacing. Defaults are typical commercial values (DWDM 100 GHz grid: 0.5 nm = 62 GHz). A wide flat-top 100 GHz filter measured at NIST passes 83 GHz. Enter your filter's value if known.\">Filter bandwidth (noise-equivalent)</span><span class=unitbox><input data-k=bw type=number step=any min=0 value=\"" + r.bw + "\"><select data-k=bwu>" + opt("GHz", "GHz", r.bwu) + opt("nm", "nm", r.bwu) + "</select></span></div>"
      + "<button type=button class=fold data-act=det>" + (r.open ? "▾" : "▸") + " Detector: <span class=ds>" + detSummary(r) + "</span></button>";
    if (r.open) s += "<div class=detbox>"
      + "<label>Efficiency η<input data-k=eta type=number step=any min=0 max=1 value=\"" + r.eta + "\"></label>"
      + "<label>Dark counts<span class=unitbox><input data-k=dark type=number step=any min=0 value=\"" + r.dark + "\"><i>/s</i></span></label>"
      + "<label>Dead time<span class=unitbox><input data-k=dead type=number step=any min=0 value=\"" + r.dead + "\"><i>ns</i></span></label></div>";
    return s + "<div class=res id=res-" + r.id + "></div></div>";
  }
  function endHTML(E) {
    var T = S.tx.filter(function (t) { return t.end === E; }), R = S.rx.filter(function (r) { return r.end === E; });
    return "<div class=endhead>End " + E + "</div>"
      + "<div class=secthead>Classical Tx</div>" + T.map(txItem).join("")
      + "<button type=button class=add data-act=addtx data-end=" + E + ">+ Classical Tx</button>"
      + "<div class=secthead>Quantum Rx</div>" + R.map(rxItem).join("")
      + "<button type=button class=add data-act=addrx data-end=" + E + ">+ Quantum Rx</button>";
  }
  function fiberHTML() {
    var f = S.f;
    var s = "<div class=fibtitle>Fiber</div>"
      + "<div id=fibDraw></div>"
      + "<label class=frow>Length<span class=unitbox><input data-f=L type=number step=any min=0.001 value=\"" + f.L + "\"><i>km</i></span></label>"
      + "<label class=frow>Temperature<span class=unitbox><input data-f=T type=number step=any value=\"" + f.T + "\"><i>°C</i></span></label>"
      + "<button type=button class=fold data-act=more>" + (f.more ? "▾" : "▸") + " Losses" + (f.x || f.lossA || f.lossB ? "" : " (none)") + "</button>";
    if (f.more) s += "<div class=detbox>"
      + "<label>Extra attenuation<span class=unitbox><input data-f=x type=number step=any value=\"" + f.x + "\"><i>dB/km</i></span></label>"
      + "<label>MUX loss, end A<span class=unitbox><input data-f=lossA type=number step=any min=0 value=\"" + f.lossA + "\"><i>dB</i></span></label>"
      + "<label>MUX loss, end B<span class=unitbox><input data-f=lossB type=number step=any min=0 value=\"" + f.lossB + "\"><i>dB</i></span></label>"
      + "<p class=hint>Extra attenuation adds to the SMF-28 model. MUX loss includes connectors and patch panels.</p></div>";
    return s;
  }
  function drawFiber() {
    var W = 240, H = 120, y = 60, s = "<svg viewBox=\"0 0 " + W + " " + H + "\" class=fdraw aria-hidden=true><defs>";
    S.tx.forEach(function (t) {
      s += "<marker id=m" + t.id + " markerWidth=7 markerHeight=7 refX=5 refY=3 orient=auto><path d=\"M0,0 L6,3 L0,6 z\" fill=\"" + txColor(t) + "\"/></marker>";
    });
    s += "</defs>";
    if (true) {                                            // fiber coil
      s += "<line x1=0 y1=" + y + " x2=" + (W / 2 - 42) + " y2=" + y + " class=fl /><line x1=" + (W / 2 + 42) + " y1=" + y + " x2=" + W + " y2=" + y + " class=fl />";
      for (var k = 0; k < 5; k++) s += "<ellipse cx=" + (W / 2 - 24 + 12 * k) + " cy=" + y + " rx=13 ry=24 class=coil />";
    } else {
      var p = "M0," + y;
      for (var x = 0; x < W; x += 32) p += " q8,-10 16,0 t16,0";
      s += "<path d=\"" + p + "\" class=fl fill=none />";
    }
    var a = 0, b = 0;
    S.tx.forEach(function (t) {
      if (t.end === "A") { var ya = y - 34 - 7 * a++; s += "<line x1=8 y1=" + ya + " x2=" + (W - 14) + " y2=" + ya + " stroke=\"" + txColor(t) + "\" stroke-width=2 marker-end=url(#m" + t.id + ") />"; }
      else { var yb = y + 34 + 7 * b++; s += "<line x1=" + (W - 8) + " y1=" + yb + " x2=14 y2=" + yb + " stroke=\"" + txColor(t) + "\" stroke-width=2 marker-end=url(#m" + t.id + ") />"; }
    });
    el("fibDraw").innerHTML = s + "</svg>";
  }
  function drawMux() {
    var fd = el("fibDraw"), fc = el("fibCard");
    if (!fd || !fd.firstChild) return;
    var fr = fd.getBoundingClientRect(), yFibAbs = fr.top + fr.height * 60 / 120;
    fc.style.setProperty("--fy", (yFibAbs - fc.getBoundingClientRect().top) + "px");
    ["A", "B"].forEach(function (E) {
      var col = el("mux" + E), cr = col.getBoundingClientRect(), W = cr.width, H = cr.height;
      if (!W || !H) return;
      var items = [].slice.call(el("end" + E).querySelectorAll(".item"));
      var yF = yFibAbs - cr.top, n = Math.max(items.length, 1), mh = Math.max(170, 44 * n + 60);
      var top = Math.min(Math.max(yF - mh / 2, 4), H - mh - 4), inset = mh * 0.28;
      var A = E === "A", xo = A ? 0 : W, xm0 = A ? W / 2 - 12 : W / 2 + 12, xm1 = A ? W / 2 + 14 : W / 2 - 14, xf = A ? W : 0;   // outer edge, MUX faces, fiber edge
      var s = "<svg width=" + W + " height=" + H + " viewBox=\"0 0 " + W + " " + H + "\"><defs><linearGradient id=mg" + E + " x1=0 y1=0 x2=0 y2=1>"
        + "<stop offset=0 stop-color=\"#4f6074\"/><stop offset=1 stop-color=\"#2f3d4e\"/></linearGradient></defs>";
      items.forEach(function (it, i) {
        var y = it.getBoundingClientRect().top - cr.top + 22, yp = top + inset * 0.6 + (mh - 1.2 * inset) * (n === 1 ? 0.5 : i / (n - 1));
        var c1 = xo + (xm0 - xo) * 0.55, c = getComputedStyle(it).getPropertyValue("--c").trim() || "#888";
        s += "<path d=\"M" + xo + "," + y + " C" + c1 + "," + y + " " + c1 + "," + yp + " " + xm0 + "," + yp + "\" fill=none stroke=\"" + c + "\" stroke-width=2 />"
          + "<circle cx=" + xm0 + " cy=" + yp + " r=2.6 fill=\"" + c + "\" />";
        // arrowhead at the middle of the wire: Tx light goes into the MUX, Rx light comes out of it
        var mx = (xo + 3 * c1 + 3 * c1 + xm0) / 8, my = (y + 3 * y + 3 * yp + yp) / 8;
        var tx = xm0 + c1 - c1 - xo, ty = yp + yp - y - y, tl = Math.sqrt(tx * tx + ty * ty) || 1;
        if (it.getAttribute("data-kind") === "rx") { tx = -tx; ty = -ty; }
        tx /= tl; ty /= tl;
        var ax = mx + 7 * tx, ay = my + 7 * ty, bx = mx - 5 * tx + 6 * ty, by = my - 5 * ty - 6 * tx, dx = mx - 5 * tx - 6 * ty, dy = my - 5 * ty + 6 * tx;
        s += "<polygon points=\"" + ax + "," + ay + " " + bx + "," + by + " " + dx + "," + dy + "\" fill=\"" + c + "\" />";
      });
      var pts = A ? [xm0 + "," + top, xm1 + "," + (top + inset), xm1 + "," + (top + mh - inset), xm0 + "," + (top + mh)]
                  : [xm1 + "," + (top + inset), xm0 + "," + top, xm0 + "," + (top + mh), xm1 + "," + (top + mh - inset)];
      s += "<line x1=" + xm1 + " y1=" + yF + " x2=" + xf + " y2=" + yF + " stroke=\"#333\" stroke-width=3 />"
        + "<polygon points=\"" + pts.join(" ") + "\" fill=\"url(#mg" + E + ")\" stroke=\"#26323f\" stroke-width=1 stroke-linejoin=round />"
        + "<text x=" + ((xm0 + xm1) / 2) + " y=" + (top + mh / 2) + " fill=#fff font-size=10 font-weight=700 text-anchor=middle dominant-baseline=central"
        + " transform=\"rotate(-90 " + ((xm0 + xm1) / 2) + " " + (top + mh / 2) + ")\" letter-spacing=1>MUX</text>"
        + "<text x=" + ((xm0 + xm1) / 2) + " y=" + (top + mh + 13) + " fill=\"#5b6470\" font-size=10 text-anchor=middle>" + ((A ? S.f.lossA : S.f.lossB) ? (A ? S.f.lossA : S.f.lossB) + " dB" : "") + "</text>";
      col.innerHTML = s + "</svg>";
    });
  }
  window.addEventListener("resize", function () { if (!el("tab-link").hidden) drawMux(); });
  function renderAll() { el("endA").innerHTML = endHTML("A"); el("endB").innerHTML = endHTML("B"); el("fibCard").innerHTML = fiberHTML(); update(); }

  var lastCsv = "";
  function update() {
    var f = S.f;
    if (![f.L, f.T, f.x, f.lossA, f.lossB].every(isFinite) || !(f.L > 0)) { el("lWarn").innerHTML = "<li>Enter a valid fiber length, temperature and losses.</li>"; return; }
    drawFiber();
    S.tx.forEach(function (t) {                               // the other power, for information
      var b = el("pinfo-" + t.id); if (!b) return;
      var o = otherPower(t);
      b.textContent = isFinite(o) ? (t.pmode === "received" ? "launch power: " : "received at end " + (t.end === "A" ? "B" : "A") + ": ") + (Math.abs(o) < 0.05 ? 0 : o).toFixed(1) + " dBm" : "";
    });
    var totN = 0, totC = 0, totTx = S.tx.map(function () { return 0; });
    var R = compute(), rows = [], csv = ["receiver,end,wavelength_nm,bandwidth_GHz,detection_efficiency,photons_per_s,power_dBm,count_rate_per_s,u_rel_k1" + S.tx.map(function (t, k) { return ",from_tx" + (k + 1) + "_photons_per_s"; }).join("")];
    S.rx.forEach(function (r, j) {
      var o = R.byRx[r.id], box = el("res-" + r.id);
      if (!box) return;
      if (!S.tx.length) { box.innerHTML = "<div class=sub>Add a classical Tx to see the Raman noise.</div>"; return; }
      if (!(isFinite(o.N) && wavelength(r) > 0 && r.bw > 0)) { box.innerHTML = "<div class=sub>Enter valid numbers.</div>"; return; }
      var cf = conflicts(r), item = box.closest(".item");
      item.classList.toggle("bad", cf.length > 0);
      if (cf.length) {
        box.innerHTML = "<div class=err>Not allowed: " + cf.map(function (t) { return "Tx" + (S.tx.indexOf(t) + 1) + " (" + chLabel(t) + ")"; }).join(", ")
          + (cf.length > 1 ? " are" : " is") + " inside the filter band of this receiver. Quantum and classical signals cannot share a channel: choose another channel or a narrower filter.</div>";
        rows.push("<tr class=big><td>Rx" + (j + 1) + "</td><td>end " + r.end + "</td><td>" + chLabel(r) + "</td><td colspan=5 class=errc>shares a channel with a classical Tx (not allowed)</td></tr>");
        return;
      }
      var bar = "", leg = "";
      o.parts.forEach(function (p) {
        var sh = o.N > 0 ? 100 * p.N / o.N : 0, col = txColor(p.tx), k = S.tx.indexOf(p.tx) + 1;
        var how = (p.dir === "forward" ? "co-propagating" : "counter-propagating") + ", " + (p.shift > 0 ? "Stokes" : "anti-Stokes") + " " + Math.abs(p.shift).toFixed(1) + " THz";
        bar += "<span style=\"width:" + sh.toFixed(2) + "%;background:" + col + "\" title=\"Tx" + k + ": " + num(p.N) + " photons/s (" + how + ")\"></span>";
        if (o.parts.length > 1) leg += "<div class=lg><span class=sw style=\"background:" + col + "\"></span>Tx" + k + " " + sh.toFixed(sh < 10 ? 1 : 0) + " % <span class=muted>(" + how + ")</span></div>";
        else leg += "<div class=lg><span class=muted>from Tx" + k + ", " + how + "</span></div>";
        rows.push("<tr class=part><td></td><td colspan=3>from Tx" + k + ": " + chLabel(p.tx) + ", end " + p.tx.end + ", " + how + "</td><td class=v>" + num(p.N) + "</td><td class=v>" + sh.toFixed(1) + " %</td><td></td><td></td></tr>");
      });
      rows.splice(rows.length - o.parts.length, 0, "<tr class=big><td>Rx" + (j + 1) + "</td><td>end " + r.end + "</td><td>" + chLabel(r) + "</td><td class=v>" + num(o.bw, 4) + " GHz</td><td class=v>" + num(o.N) + "</td><td class=v>" + (isFinite(o.P_dBm) ? o.P_dBm.toFixed(1) + " dBm" : "–") + "</td><td class=v>" + num(o.counts) + "</td><td class=v>" + (isFinite(o.u) ? (100 * o.u).toFixed(1) + " %" : "–") + "</td></tr>");
      box.innerHTML = "<div class=big>" + num(o.counts) + "<span> counts/s</span></div>"
        + "<div class=sub>" + num(o.N) + " Raman photons/s · " + (isFinite(o.P_dBm) ? o.P_dBm.toFixed(1) + " dBm" : "–") + " · ±" + (isFinite(o.u) ? (100 * o.u).toFixed(1) : "–") + " % (k = 1)</div>"
        + (o.parts.length > 1 ? "<div class=bar>" + bar + "</div>" : "") + leg
        + o.warn.map(function (w) { return "<div class=rwarn>⚠ " + w.charAt(0).toUpperCase() + w.slice(1) + "</div>"; }).join("");
      totN += o.N; totC += o.counts;
      csv.push([j + 1, r.end, wavelength(r).toFixed(3), o.bw.toPrecision(5), r.eta, o.N.toPrecision(5), o.P_dBm.toFixed(3), o.counts.toPrecision(5), o.u.toFixed(4)].concat(S.tx.map(function (t) { var n = 0; o.parts.forEach(function (p) { if (p.tx === t) n += p.N; }); totTx[S.tx.indexOf(t)] += n; return n.toPrecision(5); })).join(","));
    });
    el("lResults").innerHTML = "<table class=ltab><tr><th>Rx</th><th>End</th><th>Channel</th><th>Filter</th><th>Raman photons/s</th><th>Power</th><th>Counts/s</th><th>u (k = 1)</th></tr>" + rows.join("") + "</table>";
    var hdr = ["# Raman noise simulator " + M.version + ", network link (Raman only)",
      "# Fiber: " + f.L + " km, " + f.T + " C, extra attenuation " + f.x + " dB/km, MUX loss end A " + f.lossA + " dB, end B " + f.lossB + " dB",
      "# Classical channels (transmitters)", "# tx,end,channel,wavelength_nm,launch_power_dBm,received_power_dBm"];
    S.tx.forEach(function (t, k) {
      var o2 = otherPower(t), pl = t.pmode === "received" ? o2 : t.p, pr = t.pmode === "received" ? t.p : o2;
      hdr.push("# " + [k + 1, t.end, "\"" + chLabel(t) + "\"", wavelength(t).toFixed(3), (+pl).toFixed(2), (+pr).toFixed(2)].join(","));
    });
    hdr.push("# Quantum channels (receivers): Raman noise");
    csv.push(["total", "", "", "", "", totN.toPrecision(5), "", totC.toPrecision(5), ""].concat(totTx.map(function (n) { return n.toPrecision(5); })).join(","));
    lastCsv = hdr.join("\n") + "\n" + csv.join("\n");
    el("lWarn").innerHTML = R.warn.map(function (w) { return "<li>" + w + "</li>"; }).join("");
    requestAnimationFrame(drawMux);
  }

  // ------------------------------------------------------------ events
  function onInput(e) {
    var t = e.target, k = t.getAttribute("data-k"), fk = t.getAttribute("data-f");
    if (fk) { S.f[fk] = parseFloat(t.value); update(); return; }
    var it = t.closest(".item"); if (!it || !k) return;
    var r = find(it.getAttribute("data-kind"), +it.getAttribute("data-id")), v = t.value;
    if (k === "grid") {
      var lam = wavelength(r); r.grid = v; r.ch = v === "custom" ? r.ch : freeCh(it.getAttribute("data-kind"), v, defaultCh(v));
      if (v === "custom") r.nm = Math.round(lam * 100) / 100;
      if (it.getAttribute("data-kind") === "rx") Object.assign(r, defaultBw(v));
      renderAll(); return;
    }
    if (k === "bwu") {                                       // keep the same bandwidth when switching unit
      var g1 = M.bwNmToGHz(1, wavelength(r));
      r.bw = Number((v === "nm" ? r.bw / g1 : r.bw * g1).toPrecision(4)); r.bwu = v; renderAll(); return;
    }
    if (k === "pmode") { r.pmode = v; update(); return; }
    r[k] = parseFloat(v);
    if (k === "eta" || k === "dark" || k === "dead") { var ds = it.querySelector(".ds"); if (ds) ds.textContent = detSummary(r); }
    update();
  }
  function onClick(e) {
    var b = e.target.closest("button[data-act]"); if (!b) return;
    var a = b.getAttribute("data-act"), it = b.closest(".item");
    if (a === "addtx") {
      var last = S.tx[S.tx.length - 1], o = null;
      if (last) o = { grid: last.grid, ch: last.grid === "custom" ? last.ch : freeCh("tx", last.grid, last.grid === "cwdm" ? Math.min(last.ch + 20, 1611) : Math.min(last.ch + 1, 61)), nm: last.nm, p: last.p, pmode: last.pmode };
      S.tx.push(newTx(b.getAttribute("data-end"), o));
    }
    else if (a === "addrx") S.rx.push(newRx(b.getAttribute("data-end")));
    else if (a === "del") { var kind = it.getAttribute("data-kind"); S[kind] = S[kind].filter(function (r) { return r.id !== +it.getAttribute("data-id"); }); }
    else if (a === "det") { var r = find("rx", +it.getAttribute("data-id")); r.open = !r.open; }
    else if (a === "more") S.f.more = !S.f.more;
    else return;
    renderAll();
  }

  var app = el("linkApp");
  app.addEventListener("input", function (e) { if (e.target.tagName === "INPUT") onInput(e); });
  app.addEventListener("change", function (e) { if (e.target.tagName === "SELECT") onInput(e); });
  app.addEventListener("click", onClick);
  el("lReset").addEventListener("click", function () { defaults(); renderAll(); });
  el("lCsv").addEventListener("click", function () {
    if (!lastCsv) return;
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + lastCsv + "\n"], { type: "text/csv" }));
    a.download = "raman_link_noise.csv"; a.click();
  });

  // tabs
  function show(t) {
    ["single", "link"].forEach(function (x) { el("tab-" + x).hidden = x !== t; el("tb-" + x).classList.toggle("on", x === t); });
    if (t === "link") requestAnimationFrame(drawMux);
    if (t === "single" && window.Plotly) ["specPlot", "vsPlot"].forEach(function (id) { try { Plotly.Plots.resize(id); } catch (e) {} });
  }
  el("tb-single").addEventListener("click", function () { show("single"); });
  el("tb-link").addEventListener("click", function () { show("link"); });

  defaults(); renderAll();
  if (/[?&]tab=link/.test(location.search)) show("link");

  window.RamanLink = { compute: compute, contribution: contribution, wavelength: wavelength,      // for tests
                       state: function () { return S; }, refresh: renderAll };
})();
