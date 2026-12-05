/* Mission 01 deep dive: the probability model under the experiment. Interactive charts are computed
   in the browser from the data; fitted values (Gamma MLE, power, Bayes tests) come from the Python
   analysis in src/hillstrom_analysis.py (foundations()). */
"use strict";
initPage();
const ARMS = ["No E-Mail", "Mens E-Mail", "Womens E-Mail"], CTRL = ARMS[0], MEN = ARMS[1], WOM = ARMS[2];
const NAME = { [CTRL]: "No email", [MEN]: "Men's email", [WOM]: "Women's email" };
const AC = { [CTRL]: COL.ctrl, [MEN]: COL.men, [WOM]: COL.women };
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pct = (x, d = 1) => fmt(100 * x, d) + "%";
const Phi = z => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), d = 0.3989423 * Math.exp(-z * z / 2), p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const tbl = (head, rows) => `<div class="scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };

/* slide navigator */
{ const slides = $$("section[id^=s]"), lab = $("#slideLab"); let cur = 0;
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { cur = slides.indexOf(e.target); lab.textContent = `${cur + 1} / ${slides.length} · ${e.target.dataset.title}`; } }), { threshold: 0.45 });
  slides.forEach(s => io.observe(s));
  const go = d => slides[clamp(cur + d, 0, slides.length - 1)].scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  $("#prevS").onclick = () => go(-1); $("#nextS").onclick = () => go(1); }

(async () => {
  const [D, R] = await Promise.all(["assets/data/hillstrom_compact.json", "outputs/results/hillstrom_results.json"].map(u => fetch(u, { cache: "no-cache" }).then(r => r.json())));
  const F = D.foundations, P = F.arms;

  /* ---------- 1 · Binomial, Poisson, normal, geometric ---------- */
  set("sdB", fmt(P[MEN].sd_binom, 2)); set("sdP", fmt(P[MEN].sd_poisson, 2));
  set("g1", Math.round(P[MEN].geom_mean)); set("g0", Math.round(P[CTRL].geom_mean));
  set("none100", ARMS.map(a => `${NAME[a]} ${pct(P[a].p_none_first_100, 0)}`).join(" · "));
  $("#armTab").innerHTML = tbl(["Group", "n", "Buyers h", "θ̂ = h/n", "E[H] = nθ", "SD Binomial", "SD Poisson", "1/θ"],
    ARMS.map(a => [NAME[a], P[a].n.toLocaleString(), P[a].buyers, fmt(P[a].theta, 4), fmt(P[a].mean, 0), fmt(P[a].sd_binom, 2), fmt(P[a].sd_poisson, 2), fmt(P[a].geom_mean, 0)]));
  { let arm = MEN; const nOf = v => Math.round(Math.exp(Math.log(200) + v / 100 * (Math.log(P[arm].n) - Math.log(200))));
    const logBin = (h, n, p) => lgamma(n + 1) - lgamma(h + 1) - lgamma(n - h + 1) + h * Math.log(p) + (n - h) * Math.log1p(-p);
    const logPois = (h, l) => -l + h * Math.log(l) - lgamma(h + 1);
    const draw = () => { const n = nOf(+$("#nSl").value), th = P[arm].theta, mu = n * th, sd = Math.sqrt(n * th * (1 - th)); set("nL", n.toLocaleString());
      const lo = Math.max(0, Math.floor(mu - 4.5 * sd - 1)), hi = Math.ceil(mu + 4.5 * sd + 2), hs = []; for (let h = lo; h <= hi; h++) hs.push(h);
      const pb = hs.map(h => Math.exp(logBin(h, n, th))), pp = hs.map(h => Math.exp(logPois(h, mu))), ymax = Math.max(...pb, ...pp) * 1.15;
      chart($("#binPlot"), (W, H) => { const Fr = frame(W, H, [lo - .5, hi + .5], [0, ymax], { xlab: "number of buyers in the group", ylab: "probability", yfmt: v => fmt(v, 2), m: { l: 56 } }), X = Fr.X, Y = Fr.Y;
        const bw = Math.max(1, (X(1) - X(0)) * .8); let s = Fr.svg;
        hs.forEach((h, i) => s += `<rect x="${X(h) - bw / 2}" y="${Y(pb[i])}" width="${bw}" height="${Y(0) - Y(pb[i])}" fill="${AC[arm]}" opacity=".55"><title>P(H = ${h}) = ${fmt(pb[i], 4)}</title></rect>`);
        s += `<path d="${path(hs.map((h, i) => [X(h), Y(pp[i])]))}" fill="none" stroke="${COL.women}" stroke-width="2"/>`;
        const xs = Array.from({ length: 160 }, (_, i) => lo + (hi - lo) * i / 159);
        s += `<path d="${path(xs.map(x => [X(x), Y(normPdf(x, mu, sd))]))}" fill="none" stroke="${COL.violet}" stroke-width="2" stroke-dasharray="6 4"/>`;
        if (n === P[arm].n) s += `<line x1="${X(P[arm].buyers)}" x2="${X(P[arm].buyers)}" y1="${Y(0)}" y2="${Y(ymax * .95)}" stroke="${COL.ink}" stroke-width="2"/><text x="${X(P[arm].buyers) + 6}" y="${Y(ymax * .9)}" class="lbl">observed ${P[arm].buyers}</text>`;
        s += `<text x="${W - 16}" y="22" text-anchor="end" class="lbl">n = ${n.toLocaleString()} · nθ = ${fmt(mu, 1)} · SD = ${fmt(sd, 2)}</text>`;
        $("#binPlot").innerHTML = s; }); };
    seg($("#segArm1"), ARMS.map(a => [a, NAME[a]]), MEN, v => { arm = v; draw(); });
    $("#nSl").addEventListener("input", draw); draw(); }

  /* ---------- 2 · funnel and Bayes' rule ---------- */
  set("v0", pct(P[CTRL].p_visit)); set("v1", pct(P[MEN].p_visit)); set("c0", pct(P[CTRL].p_buy_given_visit)); set("c1", pct(P[MEN].p_buy_given_visit)); set("bm", pct(F.bayes_rule[MEN], 0));
  $("#funTab").innerHTML = tbl(["Group", "P(visit)", "P(buy | visit)", "P(visit)·P(buy | visit)", "P(buy)", "P(group)", "P(group | bought)"],
    ARMS.map(a => [NAME[a], pct(P[a].p_visit), pct(P[a].p_buy_given_visit, 2), pct(P[a].p_visit * P[a].p_buy_given_visit, 3), pct(P[a].theta, 3), pct(F.p_arm[a]), pct(F.bayes_rule[a])]));
  chart($("#funPlot"), (W, H) => { const m = { l: 20, r: 20, t: 30, b: 40 }, half = (W - m.l - m.r) / 2, Y1 = scale(0, .25, H - m.b, m.t), Y2 = scale(0, .09, H - m.b, m.t); let s = "";
    [["Visited the site", "p_visit", Y1], ["Bought, given a visit", "p_buy_given_visit", Y2]].forEach(([lab, k, Y], j) => { const x0 = m.l + j * half, bw = (half - 30) / 3;
      s += `<text x="${x0 + 4}" y="18" class="lbl" font-weight="600">${lab}</text><line x1="${x0}" x2="${x0 + half - 20}" y1="${Y(0)}" y2="${Y(0)}" stroke="${COL.ink}"/>`;
      ARMS.forEach((a, i) => { const v = P[a][k], x = x0 + i * bw + 4; s += `<rect x="${x}" y="${Y(v)}" width="${bw - 8}" height="${Y(0) - Y(v)}" rx="4" fill="${AC[a]}"><title>${NAME[a]}: ${pct(v, 2)}</title></rect><text x="${x + (bw - 8) / 2}" y="${Y(v) - 6}" text-anchor="middle" class="lbl">${pct(v, 1)}</text><text x="${x + (bw - 8) / 2}" y="${H - m.b + 16}" text-anchor="middle" class="lbl">${["None", "Men's", "Women's"][i]}</text>`; }); });
    $("#funPlot").innerHTML = s; });
  chart($("#bayesBar"), (W, H) => { const m = { l: 120, r: 16 }, X = scale(0, 1, m.l, W - m.r), rows = [["Got the email", F.p_arm], ["Bought something", F.bayes_rule]], rh = (H - 20) / 2; let s = "";
    rows.forEach(([lab, sh], j) => { let acc = 0; const y = 6 + j * rh; s += `<text x="${m.l - 10}" y="${y + rh / 2}" text-anchor="end" class="lbl">${lab}</text>`;
      ARMS.forEach(a => { const w = sh[a]; s += `<rect x="${X(acc) + 1}" y="${y}" width="${Math.max(0, X(acc + w) - X(acc) - 2)}" height="${rh - 10}" rx="4" fill="${AC[a]}"><title>${NAME[a]}: ${pct(w)}</title></rect><text x="${(X(acc) + X(acc + w)) / 2}" y="${y + (rh - 10) / 2 + 5}" text-anchor="middle" fill="#fff" class="lbl">${pct(w, 0)}</text>`; acc += w; }); });
    $("#bayesBar").innerHTML = s; });

  /* ---------- 3 · law of large numbers + Markov / Chebyshev ---------- */
  const T = F.tails; set("mu", fmt(T.mean, 2)); const mk100 = T.markov.find(r => r.a === 100); set("mk", pct(mk100.bound)); set("mkA", pct(mk100.actual, 2));
  $("#boundTab").innerHTML = tbl(["Event", "Bound", "Actual share"], [...T.markov.map(r => [`spend ≥ $${r.a}`, `≤ ${pct(r.bound, 2)} (Markov)`, pct(r.actual, 3)]), ...T.chebyshev.map(r => [`|spend − μ| ≥ ${r.k}σ`, `≤ ${pct(r.bound, 1)} (Chebyshev)`, pct(r.actual, 3)])]);
  { const all = []; for (const a of ARMS) { const s = D.buyer_spend[a]; for (const v of s) all.push(v); for (let i = s.length; i < D.arms[a].n; i++) all.push(0); }
    const N = all.length, mu = mean(all), sd = Math.sqrt(variance(all)), pts = Array.from({ length: 90 }, (_, i) => Math.round(Math.exp(Math.log(10) + i / 89 * Math.log(N / 10))));
    let seed = 1, runs = [];
    const run = () => { const r = rngFrom(seed++), x = shuffle(all.slice(), r); let c = 0, j = 0; const out = []; for (let i = 0; i < N; i++) { c += x[i]; if (i + 1 === pts[j]) { out.push([pts[j], c / (i + 1)]); while (pts[j] === i + 1) j++; } } return out; };
    const draw = () => chart($("#llnPlot"), (W, H) => { const L = Math.log10, Fr = frame(W, H, [1, L(N)], [0, 4], { xticks: [1, 2, 3, 4], xfmt: v => (10 ** v).toLocaleString(), xlab: "customers so far (log scale)", ylab: "running average spend ($)", yfmt: v => "$" + v, m: { l: 58 } }), X = Fr.X, Y = Fr.Y;
      let s = Fr.svg; const band = pts.map(n => [X(L(n)), Y(Math.min(4, mu + 2 * sd / Math.sqrt(n)))]), band2 = pts.map(n => [X(L(n)), Y(Math.max(0, mu - 2 * sd / Math.sqrt(n)))]).reverse();
      s += `<path d="${path(band.concat(band2))}Z" fill="${COL.line}" opacity=".7"/><line x1="${X(1)}" x2="${X(L(N))}" y1="${Y(mu)}" y2="${Y(mu)}" stroke="${COL.ink}" stroke-dasharray="4 4"/><text x="${X(1) + 4}" y="${Y(mu) - 6}" class="lbl">μ = $${fmt(mu, 2)}</text>`;
      runs.forEach((rn, i) => s += `<path d="${path(rn.map(([n, v]) => [X(L(n)), Y(Math.min(4, v))]))}" fill="none" stroke="${i === runs.length - 1 ? COL.men : "#9aa3ad"}" stroke-width="${i === runs.length - 1 ? 2.2 : 1}" opacity="${i === runs.length - 1 ? 1 : .6}"/>`);
      $("#llnPlot").innerHTML = s; });
    $("#shufBtn").onclick = () => { runs.push(run()); if (runs.length > 6) runs.shift(); draw(); }; runs.push(run()); draw(); }

  /* ---------- 4 · confidence intervals by simulation ---------- */
  set("cv200", pct(F.coverage["200"], 0)); set("cv1k", pct(F.coverage["1000"], 0)); set("cv20k", pct(F.coverage["20000"], 0));
  { const s0 = D.buyer_spend[CTRL], n0 = D.arms[CTRL].n, pop = s0.concat(new Array(n0 - s0.length).fill(0)), mu = mean(pop);
    const wm = R.welch.find(w => w.comparison === WOM + " vs " + CTRL); set("p2", fmt(wm.p, 4)); set("p1", fmt(wm.p / 2, 4));
    let nS = "200", res = null, seed = 7;
    const sim = () => { const n = +nS, r = rngFrom(seed++), out = []; for (let k = 0; k < 400; k++) { let s = 0, ss = 0; for (let i = 0; i < n; i++) { const v = pop[Math.floor(r() * pop.length)]; s += v; ss += v * v; } const m = s / n, v = (ss - n * m * m) / (n - 1), h = 1.96 * Math.sqrt(v / n); out.push([m - h, m + h]); } return out; };
    const draw = () => { const hit = res.filter(([a, b]) => a <= mu && mu <= b).length; set("ciRes", `${hit} of 400 cover the truth (${pct(hit / 400, 0)})`);
      chart($("#ciPlot"), (W, H) => { const show = res.slice(0, 60), hiV = Math.max(mu * 3.2, ...show.map(x => x[1])) , Fr = frame(W, H, [Math.min(-.2, ...show.map(x => x[0])), hiV], [0, show.length + 1], { yticks: [], xlab: "95% interval for average spend ($)", xfmt: v => "$" + fmt(v, 1), m: { l: 16 } }), X = Fr.X, Y = Fr.Y;
        let s = Fr.svg + `<line x1="${X(mu)}" x2="${X(mu)}" y1="${Y(0)}" y2="${Y(show.length + 1)}" stroke="${COL.ink}" stroke-width="2"/><text x="${X(mu) + 6}" y="14" class="lbl">true μ = $${fmt(mu, 2)}</text>`;
        show.forEach(([a, b], i) => { const ok = a <= mu && mu <= b; s += `<line x1="${X(a)}" x2="${X(b)}" y1="${Y(i + 1)}" y2="${Y(i + 1)}" stroke="${ok ? COL.men : COL.women}" stroke-width="${ok ? 2 : 3}"/>`; });
        $("#ciPlot").innerHTML = s; }); };
    seg($("#segN"), [["200", "n = 200"], ["1000", "n = 1,000"], ["5000", "n = 5,000"]], "200", v => { nS = v; res = sim(); draw(); });
    $("#ciBtn").onclick = () => { res = sim(); draw(); }; res = sim(); draw(); }

  /* ---------- 5 · Gamma fits: method of moments vs MLE ---------- */
  { const B = F.basket; set("llL", fmt(B.mle.loglik, 1)); set("llM", fmt(B.mom.loglik, 1)); set("seP", "$" + fmt(B.se_param, 2)); set("seN", "$" + fmt(B.se_nonparam, 2));
    $("#fitTab").innerHTML = tbl(["", "shape k", "scale s", "log-likelihood"], [["Method of moments", fmt(B.mom.k, 3), fmt(B.mom.s, 2), fmt(B.mom.loglik, 1)], ["Maximum likelihood", fmt(B.mle.k, 3), fmt(B.mle.s, 2), fmt(B.mle.loglik, 1)]]) +
      tbl(["SE of …", "Formula S/√n", "Parametric bootstrap", "Nonparametric bootstrap"], [["mean basket", "$" + fmt(B.se_formula, 2), "$" + fmt(B.se_param, 2), "$" + fmt(B.se_nonparam, 2)], ["median basket", "–", "$" + fmt(B.se_median_param, 2), "$" + fmt(B.se_median_nonparam, 2)]]);
    const gpdf = (x, k, s) => Math.exp((k - 1) * Math.log(x) - x / s - lgamma(k) - k * Math.log(s));
    let show = "both";
    const e0 = B.hist_edges, e = [], hist = []; for (let i = 0; i + 5 <= B.hist.length; i += 5) { e.push(e0[i]); hist.push(B.hist.slice(i, i + 5).reduce((a, b) => a + b, 0) / 5); } e.push(e0[Math.floor(B.hist.length / 5) * 5]);
    const draw = () => chart($("#fitPlot"), (W, H) => { const ymax = Math.max(...hist) * 1.15, Fr = frame(W, H, [0, 520], [0, ymax], { xlab: "basket size ($)", ylab: "density", xfmt: v => "$" + v, yfmt: v => fmt(v, 3), m: { l: 60 } }), X = Fr.X, Y = Fr.Y;
      let s = Fr.svg; hist.forEach((h, i) => s += `<rect x="${X(e[i]) + .5}" y="${Y(h)}" width="${Math.max(0, X(e[i + 1]) - X(e[i]) - 1)}" height="${Y(0) - Y(h)}" fill="#c9ced6"/>`);
      const xs = Array.from({ length: 200 }, (_, i) => 1 + 519 * i / 199);
      if (show !== "mle") s += `<path d="${path(xs.map(x => [X(x), Y(Math.min(ymax, gpdf(x, B.mom.k, B.mom.s)))]))}" fill="none" stroke="${COL.women}" stroke-width="2.4"/><text x="${X(300)}" y="${Y(ymax * .82)}" class="lbl" fill="${COL.women}">method of moments, k = ${fmt(B.mom.k, 2)}</text>`;
      if (show !== "mom") s += `<path d="${path(xs.map(x => [X(x), Y(Math.min(ymax, gpdf(x, B.mle.k, B.mle.s)))]))}" fill="none" stroke="${COL.men}" stroke-width="2.4"/><text x="${X(300)}" y="${Y(ymax * .7)}" class="lbl" fill="${COL.men}">maximum likelihood, k = ${fmt(B.mle.k, 2)}</text>`;
      $("#fitPlot").innerHTML = s; });
    seg($("#segFit"), [["both", "Both"], ["mom", "Moments"], ["mle", "Likelihood"]], "both", v => { show = v; draw(); }); draw(); }

  /* ---------- 6 · Cramér–Rao and power ---------- */
  set("thM", fmt(P[MEN].theta, 4)); set("crM", fmt(P[MEN].se_mle, 5)); set("psM", fmt(P[MEN].post_sd, 5));
  { const PW = F.power; set("n80a", PW.men_vs_control.n80.toLocaleString()); set("n80b", PW.men_vs_women.n80.toLocaleString()); set("t2", pct(1 - Math.min(PW.women_vs_control.power, PW.men_vs_women.power), 0));
    $("#crTab").innerHTML = tbl(["Group", "θ̂", "I(θ̂) per customer", "Cramér–Rao SE √(θ̂(1−θ̂)/n)", "95% CI", "Posterior SD (flat prior)"], ARMS.map(a => [NAME[a], fmt(P[a].theta, 4), fmt(P[a].fisher, 0), fmt(P[a].se_mle, 5), `${fmt(P[a].ci_lo, 4)} – ${fmt(P[a].ci_hi, 4)}`, fmt(P[a].post_sd, 5)])) +
      tbl(["Comparison", "Power at n = 21,306", "n per group for 80%"], [["Men's vs no email", PW.men_vs_control], ["Women's vs no email", PW.women_vs_control], ["Men's vs women's", PW.men_vs_women]].map(([l, r]) => [l, pct(r.power, 1), r.n80.toLocaleString()]));
    const pc = P[CTRL].theta, pm = P[MEN].theta, pw = P[WOM].theta, za = 1.959964;
    const pow = (a, b, n) => { const se = Math.sqrt((a * (1 - a) + b * (1 - b)) / n), d = Math.abs(a - b) / se; return Phi(d - za) + Phi(-d - za); };
    const nOf = v => Math.round(Math.exp(Math.log(300) + v / 100 * (Math.log(100000) - Math.log(300))));
    const draw = () => { const n = nOf(+$("#pwSl").value); set("pwL", n.toLocaleString());
      chart($("#pwPlot"), (W, H) => { const L = Math.log10, Fr = frame(W, H, [L(300), 5], [0, 1], { xticks: [3, 4, 5], xfmt: v => (10 ** v).toLocaleString(), yfmt: v => pct(v, 0), xlab: "customers per group (log scale)", ylab: "power = P(detect the effect)", m: { l: 58 } }), X = Fr.X, Y = Fr.Y;
        const xs = Array.from({ length: 160 }, (_, i) => L(300) + (5 - L(300)) * i / 159); let s = Fr.svg;
        s += `<line x1="${X(L(300))}" x2="${X(5)}" y1="${Y(.8)}" y2="${Y(.8)}" stroke="${COL.ink2}" stroke-dasharray="6 4"/><line x1="${X(L(PW.n_arm))}" x2="${X(L(PW.n_arm))}" y1="${Y(0)}" y2="${Y(1)}" stroke="${COL.ink2}" stroke-dasharray="2 4"/>`;
        [[pc, pm, COL.men], [pw, pm, COL.women]].forEach(([a, b, c]) => { s += `<path d="${path(xs.map(x => [X(x), Y(pow(a, b, 10 ** x))]))}" fill="none" stroke="${c}" stroke-width="2.4"/>`;
          const v = pow(a, b, n); s += `<circle cx="${X(L(n))}" cy="${Y(v)}" r="6" fill="${c}" stroke="#fff" stroke-width="2"><title>${pct(v)}</title></circle><text x="${X(L(n)) - 9}" y="${Y(v) + (c === COL.men ? -10 : 18)}" text-anchor="end" class="lbl">${pct(v, 0)}</text>`; });
        $("#pwPlot").innerHTML = s; }); };
    $("#pwSl").addEventListener("input", draw); draw(); }

  /* ---------- 7 · MAP vs MLE, Bayesian hypothesis test ---------- */
  { const M = F.map_vs_mle, rows = M.rows, last = rows[rows.length - 1]; set("mleE", pct(last.mle, 2)); set("mapE", pct(last.map, 2));
    const BP = F.bayes_test_priors, k1 = "uniform Beta(1,1)", k2 = "realistic Beta(1,99)";
    set("bt1", pct(BP[k1].men_vs_women, 0)); set("bt2", pct(BP[k2].men_vs_women, 1));
    $("#btTab").innerHTML = tbl(["n", "buyers", "MLE", "MAP", "Posterior mean"], rows.map(r => [r.n.toLocaleString(), r.k, pct(r.mle, 2), pct(r.map, 2), pct(r.post_mean, 2)])) +
      tbl(["Comparison", "P(different | data), flat prior", "P(different | data), Beta(1, 99) prior", "p-value (two-sided)"], [["Men's vs women's", "men_vs_women", MEN + " vs " + WOM], ["Women's vs no email", "women_vs_control", WOM + " vs " + CTRL], ["Men's vs no email", "men_vs_control", MEN + " vs " + CTRL]].map(([l, k, c]) => { const w = R.welch.find(x => x.comparison === c); return [l, pct(BP[k1][k], 1), pct(BP[k2][k], 2), w ? (w.p < 1e-4 ? w.p.toExponential(1) : fmt(w.p, 4)) : "–"]; })) +
      `<p class="small">p-values here are for spend per customer; the Bayesian tests compare buying rates.</p>`;
    chart($("#mapPlot"), (W, H) => { const L = Math.log10, Fr = frame(W, H, [1.5, L(25000)], [0, .02], { xticks: [2, 3, 4], xfmt: v => (10 ** v).toLocaleString(), yfmt: v => pct(v, 1), xlab: "men's-email customers so far (log scale)", ylab: "estimated buying rate", m: { l: 58 } }), X = Fr.X, Y = Fr.Y;
      const pr = M.prior[0] / (M.prior[0] + M.prior[1]); let s = Fr.svg + `<line x1="${X(1.5)}" x2="${X(L(25000))}" y1="${Y(pr)}" y2="${Y(pr)}" stroke="${COL.ctrl}" stroke-dasharray="5 4"/>`;
      s += `<path d="${path(rows.map(r => [X(L(r.n)), Y(r.mle)]))}" fill="none" stroke="${COL.women}" stroke-width="2"/><path d="${path(rows.map(r => [X(L(r.n)), Y(r.map)]))}" fill="none" stroke="${COL.men}" stroke-width="2"/>`;
      rows.forEach(r => s += `<circle cx="${X(L(r.n))}" cy="${Y(r.mle)}" r="5" fill="${COL.women}"><title>n = ${r.n}: MLE ${pct(r.mle, 2)}</title></circle><circle cx="${X(L(r.n))}" cy="${Y(r.map)}" r="5" fill="${COL.men}"><title>n = ${r.n}: MAP ${pct(r.map, 2)}</title></circle>`);
      $("#mapPlot").innerHTML = s; }); }
})();
