/* Mission 02 story page. Fitted parameters (nonlinear law, spline model, held-out comparison)
   come from the Python analysis (outputs/results/concrete_results.json); the scatter,
   diagnostics, exam split and lasso are computed live in the browser from data/concrete.csv. */
"use strict";
initPage();
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ING = ["cement", "slag", "ash", "water", "sp", "coarse", "fine"];
const ING_L = { cement: "cement", slag: "slag", ash: "fly ash", water: "water", sp: "superplast.", coarse: "coarse agg.", fine: "fine agg." };
const AGES = [3, 7, 28, 90, 365], AGE_L = { 3: "3 days", 7: "1 week", 28: "4 weeks", 90: "3 months", 365: "1 year" };
const ageCol = age => AGE_RAMP[age <= 3 ? 0 : age <= 7 ? 1 : age <= 14 ? 2 : age <= 28 ? 3 : age <= 100 ? 4 : 5];
const pm = (v, s, d = 2) => `${fmt(v, d)} ± ${fmt(s, d)}`;

/* ---------- slide navigator ---------- */
{ const slides = $$("section[id^=s]"), lab = $("#slideLab"); let cur = 0;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { cur = slides.indexOf(e.target); lab.textContent = `${cur + 1} / ${slides.length} · ${e.target.dataset.title}`; } }), { threshold: 0.45 });
  slides.forEach(s => io.observe(s));
  const go = d => { const i = clamp(cur + d, 0, slides.length - 1); slides[i].scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); };
  $("#prevS").onclick = () => go(-1); $("#nextS").onclick = () => go(1);
  addEventListener("keydown", e => { if (document.documentElement.classList.contains("present") || e.target.closest("input,textarea,select,button,summary")) return;
    if (e.key === "ArrowRight" || e.key === "PageDown") { e.preventDefault(); go(1); } if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); go(-1); } }); }

(async () => {
  const [txt, R] = await Promise.all([fetch("data/concrete.csv").then(r => r.text()), fetch("outputs/results/concrete_results.json").then(r => r.json())]);
  const mixKey = new Map();
  const D = txt.trim().split("\n").slice(1).map(l => { const v = l.split(",").map(Number), o = {};
    ING.forEach((k, i) => o[k] = v[i]); o.age = v[7]; o.f = v[8]; o.binder = o.cement + o.slag + o.ash;
    o.wb = o.water / o.binder; o.wc = o.water / o.cement; o.s = o.slag / o.binder; o.a = o.ash / o.binder; o.sp10 = o.sp / 10;
    o.la = Math.log(o.age / 28); o.y = Math.log(o.f);
    const key = ING.map(k => o[k]).join("|"); if (!mixKey.has(key)) mixKey.set(key, mixKey.size); o.mix = mixKey.get(key); return o; });
  const N = D.length, nMix = mixKey.size, spMean = D.reduce((a, o) => a + o.sp10, 0) / N;
  const recipe = o => `<b>${fmt(o.f, 1)} MPa</b> after ${o.age} day${o.age > 1 ? "s" : ""}<br>water / binder ${fmt(o.wb)}<br>cement ${o.cement} · slag ${o.slag} · fly ash ${o.ash}<br>water ${o.water} (kg/m³)`;

  /* the nonlinear law (parameters fitted in Python on the training mixtures) */
  const L = R.law, th = L.theta, se = L.se, sig = L.sigma;
  const logLaw = (wb, s, a, sp, t) => { const c = Math.exp(th[5] + th[6] * s + th[7] * a); return th[0] - th[1] * wb + th[2] * s + th[3] * a + th[4] * sp + Math.log(t) - Math.log(c + t); };
  const law = (wb, s, a, t) => Math.exp(logLaw(wb, s, a, spMean, t));

  /* ---------- 1 · hero ---------- */
  { const svg = $("#heroCurves"); let drawn = false;
    chart(svg, (W, H) => { const wide = W > 900, tt = $("#s1 .kicker").getBoundingClientRect().top - svg.getBoundingClientRect().top;
      const X = scale(.22, .92, wide ? W * .56 : 24, W - 40), Y = scale(0, 95, wide ? H - 90 : Math.max(200, tt - 34), wide ? 110 : 96); let s = "";
      for (const o of D) s += `<circle cx="${X(o.wb).toFixed(1)}" cy="${Y(o.f).toFixed(1)}" r="2.4" fill="${ageCol(o.age)}" opacity=".35"/>`;
      AGES.forEach((age, i) => { const pts = []; for (let w = .25; w <= .9 + 1e-9; w += .01) { const f = law(w, 0, 0, age); if (f <= 95) pts.push([X(w), Y(f)]); }
        s += `<path class="hc" d="${path(pts)}" fill="none" stroke="${AGE_RAMP[i + 1]}" stroke-width="3" pathLength="1" stroke-dasharray="1" stroke-dashoffset="${drawn ? 0 : 1}" style="transition:stroke-dashoffset 2s ${i * .25}s ease-out"/>`;
        s += `<text x="${pts[pts.length - 1][0] + 6}" y="${pts[pts.length - 1][1] + 4}" font-size="13" font-weight="600">${AGE_L[age]}</text>`; });
      s += `<text x="${X(.22)}" y="${Y(95) - 12}" font-size="13" fill="${COL.ink2}">STRENGTH ↑ · MORE WATER PER KILO OF BINDER →</text>`;
      svg.innerHTML = s; });
    setTimeout(() => { drawn = true; $$(".hc", svg).forEach(p => p.setAttribute("stroke-dashoffset", 0)); }, 300); }

  /* ---------- 2 · data ---------- */
  $("#nObs").textContent = N.toLocaleString(); $("#nMix").textContent = nMix;
  { const ages = new Map(); D.forEach(o => { if (!ages.has(o.mix)) ages.set(o.mix, new Set()); ages.get(o.mix).add(o.age); });
    $("#nMulti").textContent = [...ages.values()].filter(s => s.size > 1).length;
    const seen = new Set(); let dup = 0; D.forEach(o => { const k = ING.map(c => o[c]).join("|") + "|" + o.age + "|" + o.f; if (seen.has(k)) dup++; seen.add(k); }); $("#nDup").textContent = dup; }
  chart($("#scatter"), (W, H) => { const F = frame(W, H, [.2, .94], [0, 88], { xlab: "Water / binder ratio (kg water per kg binder)", ylab: "Strength (MPa)" });
    let s = F.svg; D.forEach(o => s += `<circle cx="${F.X(o.wb).toFixed(1)}" cy="${F.Y(o.f).toFixed(1)}" r="3.3" fill="${ageCol(o.age)}" opacity=".7"/>`);
    [["3 days or less", 0], ["1 week", 1], ["4 weeks", 3], ["2–3 months", 4], ["4 months +", 5]].forEach(([l, c], j) => s += `<circle cx="${W - 120}" cy="${F.m.t + 10 + j * 18}" r="5" fill="${AGE_RAMP[c]}"/><text x="${W - 110}" y="${F.m.t + 14 + j * 18}" font-size="12.5">${l}</text>`);
    s += `<circle id="hp" r="7" fill="none" stroke="${COL.ink}" stroke-width="2" opacity="0"/><rect id="hr" x="${F.m.l}" y="${F.m.t}" width="${W - F.m.l - F.m.r}" height="${H - F.m.t - F.m.b}" fill="transparent"/>`;
    const svg = $("#scatter"); svg.innerHTML = s; const hr = $("#hr", svg), hp = $("#hp", svg);
    hr.onmousemove = e => { const b = svg.getBoundingClientRect(), mx = e.clientX - b.left, my = e.clientY - b.top; let best = 0, bd = Infinity;
      D.forEach((o, i) => { const d2 = (F.X(o.wb) - mx) ** 2 + (F.Y(o.f) - my) ** 2; if (d2 < bd) { bd = d2; best = i; } });
      if (bd > 900) { hp.setAttribute("opacity", 0); return untip(); } hp.setAttribute("cx", F.X(D[best].wb)); hp.setAttribute("cy", F.Y(D[best].f)); hp.setAttribute("opacity", 1); tip(e, recipe(D[best])); };
    hr.onmouseleave = () => { hp.setAttribute("opacity", 0); untip(); }; });

  /* ---------- 3 · the law as a predictor ---------- */
  $("#r2big").textContent = fmt(100 * L.r2, 0) + "%"; $("#per01").textContent = fmt(100 * (1 - Math.exp(-.1 * th[1])), 0) + "%";
  $("#tK").textContent = fmt(th[1] / se[1], 0); $("#iters").textContent = L.iterations;
  { const lab = { "log A": "log A (strength scale)", "k": "k (water effect)", "delta_slag": "δ slag (end strength)", "delta_ash": "δ fly ash (end strength)", "beta_sp": "β superplasticizer", "gamma_0": "γ₀ (log half-strength days)", "gamma_slag": "γ slag (speed)", "gamma_ash": "γ fly ash (speed)" };
    $("#lawTab").innerHTML = `<div class="scroll"><table><tr><th>Parameter</th><th>θ̂</th><th>SE</th><th>θ̂ / SE</th></tr>` + L.names.map((n, i) => `<tr><td>${lab[n]}</td><td>${fmt(th[i], 3)}</td><td>${fmt(se[i], 3)}</td><td>${fmt(th[i] / se[i], 1)}</td></tr>`).join("") + `</table></div><p>Fitted on ${R.summary.n_train} training tests: R² = ${fmt(L.r2, 3)} on log strength, σ̂ = ${fmt(sig, 3)}. A 3-parameter version without the binder terms reaches R² = ${fmt(R.law_simple.r2, 3)}.</p>`; }
  const sA = seg($("#segAge"), AGES.map(a => [String(a), AGE_L[a]]), "28", drawLaw);
  ["wb", "sl", "as"].forEach(id => $("#" + id).addEventListener("input", drawLaw));
  function drawLaw() { const wb = +$("#wb").value / 100, s = +$("#sl").value / 100, a = Math.min(+$("#as").value / 100, 1 - s), age = +sA.get(), f = law(wb, s, a, age);
    $("#wbLab").textContent = fmt(wb, 2); $("#slLab").textContent = Math.round(100 * s) + "%"; $("#asLab").textContent = Math.round(100 * a) + "%";
    $("#pred").textContent = fmt(f, 0) + " MPa"; $("#predCI").textContent = `Half of real cylinders like this land between ${fmt(f * Math.exp(-.674 * sig), 0)} and ${fmt(f * Math.exp(.674 * sig), 0)} MPa`;
    chart($("#curves"), (W, H) => { const F = frame(W, H, [0, Math.log(365)], [0, 95], { xticks: [0, Math.log(7), Math.log(28), Math.log(90), Math.log(365)], xfmt: v => String(Math.round(Math.exp(v))), xlab: "Age (days, log scale)", ylab: "Strength (MPa)" }); let s2 = F.svg;
      const curve = (sl, as) => { const pts = []; for (let k = 0; k <= 120; k++) { const t = Math.exp(Math.log(365) * k / 120); pts.push([F.X(Math.log(t)), F.Y(Math.min(95, law(wb, sl, as, t)))]); } return pts; };
      if (s > 0 || a > 0) { const cem = curve(0, 0); s2 += `<path d="${path(cem)}" fill="none" stroke="${COL.ink2}" stroke-width="1.6" stroke-dasharray="5 4"/><text x="${cem[cem.length - 1][0] - 4}" y="${cem[cem.length - 1][1] - 8}" text-anchor="end" font-size="12" fill="${COL.ink2}">all cement</text>`; }
      s2 += `<path d="${path(curve(s, a))}" fill="none" stroke="${COL.men}" stroke-width="3.5"/>`;
      s2 += `<line x1="${F.X(Math.log(age))}" x2="${F.X(Math.log(age))}" y1="${F.Y(0)}" y2="${F.Y(Math.min(95, f))}" stroke="${COL.ink}" stroke-dasharray="4 3"/><circle cx="${F.X(Math.log(age))}" cy="${F.Y(Math.min(95, f))}" r="8" fill="${COL.women}" stroke="#fff" stroke-width="2"/>`;
      $("#curves").innerHTML = s2; }); }
  drawLaw();

  /* ---------- 4 · diagnostics ---------- */
  const lin = ols(D.map(o => [1, o.wb, o.la, o.la * o.la]), D.map(o => o.f));
  $("#nNeg").textContent = lin.fitted.filter(v => v < 0).length;
  $("#maxCook").textContent = fmt(R.diagnostics.max_cook, 2); $("#qq").textContent = fmt(R.diagnostics.qq_corr, 3); $("#maxCorr").textContent = fmt(R.diagnostics.max_param_corr, 2);
  const lawFit = D.map(o => logLaw(o.wb, o.s, o.a, o.sp10, o.age)), lawRes = D.map((o, i) => o.y - lawFit[i]);
  const sS = seg($("#segScale"), [["raw", "Linear · raw MPa"], ["law", "Nonlinear law · log MPa"]], "raw", drawDiag);
  function drawDiag() { const raw = sS.get() === "raw", xs = raw ? lin.fitted : lawFit, ys = raw ? lin.resid : lawRes;
    const xd = [Math.min(...xs), Math.max(...xs)], lim = Math.max(...ys.map(Math.abs)) * 1.05, px = (xd[1] - xd[0]) * .04;
    const ord = xs.map((x, i) => [x, ys[i]]).sort((a, b) => a[0] - b[0]), k = 60, trend = [];
    for (let i = k; i < ord.length - k; i += 10) { const w = ord.slice(i - k, i + k).map(p => p[1]).sort((a, b) => a - b); trend.push([ord[i][0], w[w.length >> 1]]); }
    chart($("#rvf"), (W, H) => { const F = frame(W, H, [xd[0] - px, xd[1] + px], [-lim, lim], { xlab: raw ? "Predicted strength (MPa)" : "Predicted log strength", ylab: "Error (actual − predicted)", m: { l: 56 } }); let s = F.svg;
      if (raw) s += `<rect x="${F.X(xd[0] - px)}" y="${F.m.t}" width="${Math.max(0, F.X(0) - F.X(xd[0] - px))}" height="${F.Y(-lim) - F.m.t}" fill="${COL.women}" opacity=".1"/><text x="${F.X(xd[0] - px) + 6}" y="${F.m.t + 16}" font-size="12.5" fill="${COL.women}" font-weight="600">predicted below 0 MPa</text>`;
      s += `<line x1="${F.m.l}" x2="${W - F.m.r}" y1="${F.Y(0)}" y2="${F.Y(0)}" stroke="${COL.ink}"/>`;
      xs.forEach((x, i) => s += `<circle cx="${F.X(x).toFixed(1)}" cy="${F.Y(ys[i]).toFixed(1)}" r="2.4" fill="${raw ? COL.ctrl : COL.men}" opacity=".45"/>`);
      s += `<path d="${path(trend.map(([x, y]) => [F.X(x), F.Y(y)]))}" fill="none" stroke="${COL.ink}" stroke-width="3"/>`;
      $("#rvf").innerHTML = s; });
    $("#rvfNote").textContent = raw ? "Each dot is one cylinder. Black line: the typical error at each predicted value. It bends, so a straight line on raw strength is systematically wrong at both ends." : "Each dot is one cylinder (all 1,030; the law was fitted on the training recipes). The black line stays flat at zero: no systematic mistake."; }
  drawDiag();

  /* ---------- 5 · slag and fly ash over time ---------- */
  { const dh = L.days_half, rp = L.replacement30;
    $("#dCem").textContent = fmt(dh.cement, 1); $("#dSlag").textContent = fmt(dh.slag30, 1);
    $("#uSlag").textContent = (rp["slag|inf"] >= 0 ? "+" : "−") + fmt(Math.abs(rp["slag|inf"]), 0) + "%"; $("#uAsh").textContent = fmt(-rp["ash|inf"], 0) + "%";
    $("#dS").textContent = pm(th[2], se[2]); $("#gS").textContent = pm(th[6], se[6]); $("#dA").textContent = pm(th[3], se[3]); $("#gA").textContent = pm(th[7], se[7]);
    const drawGain = () => { const sh = +$("#shr").value / 100; $("#shrLab").textContent = Math.round(100 * sh) + "%";
      chart($("#gain"), (W, H) => { const F = frame(W, H, [0, Math.log(365)], [0, 55], { xticks: [0, Math.log(3), Math.log(7), Math.log(28), Math.log(90), Math.log(365)], xfmt: v => String(Math.round(Math.exp(v))), xlab: "Age (days, log scale)", ylab: "Predicted strength (MPa)" }); let s = F.svg;
        [["All cement", 0, 0, COL.ink], [`${Math.round(100 * sh)}% slag`, sh, 0, COL.men], [`${Math.round(100 * Math.min(sh, .4))}% fly ash`, 0, Math.min(sh, .4), COL.women]].forEach(([lab, sl, as, col], k) => {
          const pts = []; for (let i = 0; i <= 120; i++) { const t = Math.exp(Math.log(365) * i / 120); pts.push([F.X(Math.log(t)), F.Y(law(.5, sl, as, t))]); }
          s += `<path d="${path(pts)}" fill="none" stroke="${col}" stroke-width="${k ? 3.5 : 2.5}"/><text x="${pts[pts.length - 1][0] - 6}" y="${pts[pts.length - 1][1] + (k === 0 ? -10 : 20)}" text-anchor="end" font-size="13.5" font-weight="600" fill="${col}">${lab}</text>`; });
        [7, 365].forEach(t => s += `<line x1="${F.X(Math.log(t))}" x2="${F.X(Math.log(t))}" y1="${F.m.t}" y2="${F.Y(0)}" stroke="${COL.ink2}" stroke-dasharray="3 4" opacity=".6"/>`);
        $("#gain").innerHTML = s; }); };
    $("#shr").addEventListener("input", drawGain); drawGain(); }

  /* ---------- 6 · spline model vs the law ---------- */
  { const G = R.gam, C = G.curves; $("#gLam").textContent = fmt(G.lam, 0); $("#gEdf").textContent = fmt(G.edf, 1); $("#gR2").textContent = fmt(G.r2, 3);
    $("#curv").textContent = fmt(100 * G.wb_curvature, 0) + "% of strength";
    const meanOf = f => D.reduce((acc, o) => acc + f(o), 0) / N;
    const lawShape = { wb: x => -th[1] * x, log_age: x => x - Math.log(Math.exp(th[5]) + Math.exp(x)) };
    const centre = { wb: meanOf(o => -th[1] * o.wb), log_age: meanOf(o => Math.log(o.age) - Math.log(Math.exp(th[5]) + o.age)) };
    const sT = seg($("#segTerm"), [["wb", "Water / binder"], ["log_age", "Age"], ["slag_share", "Slag"], ["ash_share", "Fly ash"], ["sp10", "Superplast."]], "wb", draw);
    function draw() { const key = sT.get(), c = C[key], isAge = key === "log_age";
      const lawY = lawShape[key] ? c.x.map(x => lawShape[key](x) - centre[key]) : null, ys = [...c.s, ...(lawY || [])];
      const lo = Math.min(...ys) - .05, hi = Math.max(...ys) + .05;
      const xl = { wb: "Water / binder ratio", log_age: "Age (days, log scale)", slag_share: "Slag share of binder", ash_share: "Fly-ash share of binder", sp10: "Superplasticizer (10 kg/m³)" }[key];
      chart($("#gamPlot"), (W, H) => { const F = frame(W, H, [c.x[0], c.x[c.x.length - 1]], [lo, hi], Object.assign({ xlab: xl, ylab: "Effect on log strength", m: { l: 58 } },
          isAge ? { xticks: [0, Math.log(7), Math.log(28), Math.log(90), Math.log(365)], xfmt: v => String(Math.round(Math.exp(v))) } : {})); let s = F.svg;
        s += `<line x1="${F.m.l}" x2="${W - F.m.r}" y1="${F.Y(0)}" y2="${F.Y(0)}" stroke="${COL.ink2}" stroke-dasharray="2 4"/>`;
        if (lawY) s += `<path d="${path(c.x.map((x, i) => [F.X(x), F.Y(lawY[i])]))}" fill="none" stroke="${COL.women}" stroke-width="3" stroke-dasharray="9 6"/>`;
        s += `<path d="${path(c.x.map((x, i) => [F.X(x), F.Y(c.s[i])]))}" fill="none" stroke="${COL.men}" stroke-width="4"/>`;
        s += `<text x="${W - F.m.r}" y="${F.m.t + 14}" text-anchor="end" font-size="13"><tspan fill="${COL.men}" font-weight="700">━ spline model (free shape)</tspan>${lawY ? `<tspan dx="14" fill="${COL.women}" font-weight="700">╍ nonlinear law</tspan>` : ""}</text>`;
        $("#gamPlot").innerHTML = s; }); }
    draw(); }

  /* ---------- 7 · the exam ---------- */
  let seed = 553413, hold = new Set();
  const mixes = [...new Set(D.map(o => o.mix))], perMix = new Map(); D.forEach(o => perMix.set(o.mix, (perMix.get(o.mix) || 0) + 1));
  function split() { const sh = shuffle([...mixes], rngFrom(seed)); hold = new Set(sh.slice(0, Math.round(sh.length * .2))); drawGrid(); }
  function drawGrid() { const cv = $("#mixGrid"), ctx = cv.getContext("2d"), dpr = Math.min(2, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
    cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cols = W < 500 ? 19 : 25, rows = Math.ceil(mixes.length / cols), cell = Math.min(W / cols, (H - 30) / rows);
    ctx.fillStyle = COL.ink; ctx.font = "600 14px Barlow Condensed, Arial Narrow, sans-serif";
    ctx.fillText(`${nMix - hold.size} RECIPES TO LEARN FROM  ·  ${hold.size} LOCKED AWAY FOR THE EXAM`, 0, 16);
    mixes.forEach((m, i) => { const x = (i % cols) * cell, y = 28 + Math.floor(i / cols) * cell, held = hold.has(m), s = cell * .82;
      ctx.fillStyle = held ? COL.women : "#c9ced6"; ctx.fillRect(x, y, s, s);
      const k = perMix.get(m); if (k > 1 && cell > 12) { ctx.fillStyle = held ? "#fff" : COL.ink2; ctx.font = `600 ${Math.round(cell * .42)}px Barlow, sans-serif`; ctx.textAlign = "center"; ctx.fillText(k, x + s / 2, y + s * .68); ctx.textAlign = "left"; } });
    const nt = D.filter(o => hold.has(o.mix)).length;
    $("#mixNote").textContent = `Each square is one recipe; the number is how many cylinders of it were crushed (at different ages). Exam: ${nt} cylinders from ${hold.size} recipes, never seen while fitting.`; }
  new ResizeObserver(drawGrid).observe($("#mixGrid")); split();
  $("#reshuf").onclick = () => { seed += 1; split(); };

  /* ---------- 8 · held-out comparison ---------- */
  { const C = R.comparison, m = c => fmt(100 * c.test_mape, 0) + "%";
    const law8 = C.find(c => /binder, 8/.test(c.label)), gam = C.find(c => /GAM/.test(c.label)), box = C.filter(c => /44-term/.test(c.label));
    $("#eLaw").textContent = m(law8); $("#eGam").textContent = m(gam); $("#eBox").textContent = box.map(m).join(" to ");
    $("#aicL").textContent = fmt(L.aic, 0); $("#aicS").textContent = fmt(R.law_simple.aic, 0);
    const short = { "Linear: water/cement + age (L12)": "Linear, water/cement (1918 original)", "Linear: water/binder + age (L12)": "Linear, water/binder", "Nonlinear law, 3 parameters (L20)": "Nonlinear law, 3 numbers",
      "Nonlinear law + binder, 8 parameters (L20)": "Nonlinear law + binder, 8 numbers", "Additive splines, GAM (L21)": "Spline model (GAM), ~21 df", "44-term quadratic + ridge (L16)": "44-term black box + ridge", "44-term quadratic + lasso (L16)": "44-term black box + lasso" };
    const colr = c => /Nonlinear law \+/.test(c.label) ? COL.women : /GAM/.test(c.label) ? COL.men : /Nonlinear/.test(c.label) ? "#f6a77d" : /44-term/.test(c.label) ? "#b9bec6" : COL.ctrl;
    chart($("#cmpBars"), (W, H) => { const lw = Math.min(270, W * .48), X = scale(0, .32, lw + 12, W - 50), rh = (H - 40) / C.length; let s = "";
      C.forEach((c, k) => { const y = 8 + k * rh, hot = c === law8 || c === gam;
        s += `<text x="${lw}" y="${y + rh * .58}" text-anchor="end" font-size="${W < 520 ? 11.5 : 13.5}" font-weight="${hot ? 600 : 400}">${esc(short[c.label] || c.label)}</text>`;
        s += `<rect x="${X(0)}" y="${y + rh * .18}" width="${X(c.test_mape) - X(0)}" height="${rh * .62}" rx="4" fill="${colr(c)}"><title>${esc(c.label)}: typical miss ${m(c)}, RMSE(log f) ${fmt(c.test_rmse, 3)}</title></rect>`;
        s += `<text x="${X(c.test_mape) + 6}" y="${y + rh * .6}" font-size="15" font-weight="600">${fmt(100 * c.test_mape, 1)}%</text>`; });
      [0, .1, .2, .3].forEach(t => s += `<text x="${X(t)}" y="${H - 8}" text-anchor="middle" font-size="12" fill="${COL.ink2}">${t * 100}%</text>`);
      s += `<text x="${X(.32)}" y="${H - 24}" text-anchor="end" font-size="12" fill="${COL.ink2}">typical miss on unseen recipes</text>`; $("#cmpBars").innerHTML = s; });
    $("#cmpTab").innerHTML = `<div class="scroll"><table><tr><th>Model</th><th>Parameters / df</th><th>Grouped CV RMSE</th><th>Test RMSE</th><th>Test MAPE</th></tr>` + C.map(c => `<tr><td>${esc(c.label)}</td><td>${c.n_params}</td><td>${fmt(Math.sqrt(c.cv_mse), 3)}</td><td>${fmt(c.test_rmse, 3)}</td><td>${m(c)}</td></tr>`).join("") + `</table></div>`; }

  /* ---------- 9 · lasso live ---------- */
  { const names = ["water / binder", "water / cement", ...ING.map(k => ING_L[k]), "age (log)", "age² (log)"];
    const Xr = D.map(o => [o.wb, o.wc, ...ING.map(k => o[k]), o.la, o.la * o.la]), st = standardize(Xr), prep = lassoPrep(st.Ztr, D.map(o => o.y));
    const hl = { "water / binder": COL.men, "water / cement": COL.women, "age (log)": COL.aqua, "age² (log)": COL.aqua }, lamEl = $("#lam");
    const lamOf = v => 10 ** (3.2 - 4.4 * v / 100);
    const drawL = () => { const lam = lamOf(+lamEl.value), b = lassoCD(prep, lam, null).b, nz = b.filter(v => Math.abs(v) > 1e-9).length;
      chart($("#coefBars"), (W, H) => { const lim = .5, lw = Math.min(130, W * .3), X = scale(-lim, lim, lw + 10, W - 14), rh = (H - 34) / names.length; let s = `<line x1="${X(0)}" x2="${X(0)}" y1="6" y2="${H - 26}" stroke="${COL.ink}"/>`;
        names.forEach((nm, i) => { const y = 8 + i * rh, v = clamp(b[i], -lim, lim), on = Math.abs(b[i]) > 1e-9;
          s += `<text x="${lw}" y="${y + rh * .62}" text-anchor="end" font-size="13" font-weight="${hl[nm] ? 600 : 400}" fill="${on ? COL.ink : COL.ink2}">${nm}</text>`;
          if (on) s += `<rect x="${Math.min(X(0), X(v))}" y="${y + rh * .18}" width="${Math.abs(X(v) - X(0))}" height="${rh * .64}" rx="3" fill="${hl[nm] || COL.ctrl}"><title>${nm}: ${fmt(b[i], 3)}</title></rect>`;
          else s += `<text x="${X(0) + 8}" y="${y + rh * .62}" font-size="12" fill="${COL.ink2}">dropped</text>`; });
        s += `<text x="${X(-lim)}" y="${H - 8}" font-size="12" fill="${COL.ink2}">← lowers strength</text><text x="${X(lim)}" y="${H - 8}" text-anchor="end" font-size="12" fill="${COL.ink2}">raises strength →</text>`;
        $("#coefBars").innerHTML = s; });
      $("#lamNote").textContent = `${nz} of 11 inputs kept at this budget (λ = ${lam >= 10 ? fmt(lam, 0) : fmt(lam, 2)}). Bar length = effect of a one-standard-deviation change, on log strength.`; };
    lamEl.addEventListener("input", drawL); drawL();
    const nmMap = { "w/b": "water / binder", "w/c": "water / cement", "log age": "age", "(log age)^2": "age²" };
    $("#entry").innerHTML = "Order in which inputs enter as λ falls (Python, training data): " + R.lasso_entry_order.map(([l, n]) => `${nmMap[n] || n} (λ ≈ ${fmt(l, 0)})`).join(" → ") + "."; }
})();
