/* Code Lab: loads Pyodide (CPython compiled to WebAssembly), our project files and both datasets,
   then runs editable notebook-style cells. */
"use strict";
initPage();
const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.27.2/full/";
const FILES = ["src/asda/__init__.py", "src/asda/stats_tools.py", "src/asda/plotstyle.py", "src/hillstrom_analysis.py", "src/concrete_analysis.py", "src/build_interactive.py",
  "tests/test_stats_tools.py", "tests/test_hillstrom.py", "tests/test_concrete.py", "pyproject.toml", "data/hillstrom.csv", "data/concrete.csv"];

const CELLS = [
  { id: "setup", title: "Setup: import our project", explain: "Imports the course method library (<code>stats_tools.py</code>) and both analysis modules, exactly as on a laptop.", code:
`import numpy as np, pandas as pd, matplotlib.pyplot as plt
from asda import stats_tools as st          # every method, written from the course formulas
import hillstrom_analysis as ha, concrete_analysis as ca
print("numpy", np.__version__, "| pandas", pd.__version__, "| functions:", [f for f in dir(st) if not f.startswith("_")][:8], "...")` },

  { id: "email", needs: ["setup"], title: "Mission 01 · Load the email experiment", explain: "<code>ha.load()</code> asserts 64,000 rows, no missing values and conversion = (spend > 0). Then a randomization check: Welch t-statistics of pre-treatment covariates should look like N(0,1) noise.", code:
`h = ha.load()
summary = h.groupby("segment").agg(customers=("spend", "size"), visited=("visit", "mean"),
                                   bought=("conversion", "mean"), revenue=("spend", "mean"))
print(summary.round(4))
print("\\nmax |T| over 10 covariate balance tests:", max(abs(v) for v in ha.randomization_check(h).values()))` },

  { id: "welch", needs: ["email"], title: "A/B test, p-values and Type I error", explain: "T = (X̄<sub>T</sub> − X̄<sub>C</sub>) / √(S²<sub>T</sub>/n<sub>T</sub> + S²<sub>C</sub>/n<sub>C</sub>) ≈ N(0,1) under H<sub>0</sub> by the CLT. Then A/A tests: split the no-email group at random; every rejection is a Type I error.", code:
`C, M, W = (h.loc[h.segment == s, "spend"].to_numpy() for s in ["No E-Mail", "Mens E-Mail", "Womens E-Mail"])
for name, (a, b) in {"men vs control": (M, C), "women vs control": (W, C), "men vs women (not planned)": (M, W)}.items():
    t = st.welch_t(a, b)
    print(f"{name:27s} diff=\${t['diff']:.3f}  SE={t['se']:.3f}  T={t['t']:5.2f}  p={t['p']:.1e}")

t1 = ha.type1_demo(h, np.random.default_rng(0), reps=300)    # try reps=2000
print(f"\\nA/A tests rejected at 5%: {100 * t1['rejection_rate']:.1f}% of {t1['reps']}")
print("P(at least one false alarm) for k tests:", {k: round(v, 2) for k, v in t1["p_any_false_alarm"].items()})` },

  { id: "boot", needs: ["welch"], title: "Bootstrap the revenue decomposition", explain: "Each replicate resamples both arms with replacement and recomputes revenue ratio = buyer ratio × basket ratio.", code:
`B = 2000                                     # try 500 or 5000
reps = st.bootstrap_two_sample(ha.decomposition_stats, M, C, B=B, rng=7)
names = ["diff ($)", "revenue ratio", "buyer ratio", "basket ratio"]
for j, nm in enumerate(names):
    lo, hi = st.percentile_ci(reps[:, j])
    print(f"{nm:14s} 95% CI [{lo:.3f}, {hi:.3f}]")
print("bootstrap SE of diff:", round(reps[:, 0].std(ddof=1), 4), "| formula SE:", round(st.welch_t(M, C)["se"], 4))

fig, axes = plt.subplots(1, 3, figsize=(10, 2.6), sharex=True)
for ax, j in zip(axes, [1, 2, 3]):
    ax.hist(reps[:, j], bins=50, color="#257de0"); ax.axvline(1, color="k", ls="--"); ax.set_title(names[j])
show(fig)` },

  { id: "bayes", needs: ["welch"], title: "Beta–Binomial posteriors", explain: "Change the prior (try <code>alpha0=29, beta0=4971</code>, a sceptical prior centred on the control rate) and rerun.", code:
`alpha0, beta0 = 1, 1
post = {}
for seg in ["No E-Mail", "Mens E-Mail", "Womens E-Mail"]:
    x = h.loc[h.segment == seg, "conversion"]
    post[seg] = st.beta_posterior(int(x.sum()), len(x), alpha0, beta0)
    s = st.beta_summary(*post[seg])
    print(f"{seg:14s} Beta{post[seg]}  mean {100*s['mean']:.3f}%  95% CrI [{100*s['lo']:.3f}, {100*s['hi']:.3f}]%")

p, diff = st.prob_greater(post["Mens E-Mail"], post["Womens E-Mail"], M=200_000, rng=1)
print("\\nP(theta_men > theta_women | data) =", round(p, 5))

from scipy import stats
grid = np.linspace(0.003, 0.016, 600)
fig, ax = plt.subplots(figsize=(8, 3))
for seg, c in [("No E-Mail", "#8c8c8c"), ("Mens E-Mail", "#257de0"), ("Womens E-Mail", "#f47230")]:
    ax.plot(grid * 100, stats.beta.pdf(grid, *post[seg]), color=c, lw=2.2, label=seg)
ax.set_xlabel("conversion probability (%)"); ax.legend(frameon=False); show(fig)` },

  { id: "logit", needs: ["email"], title: "Logistic regression: for whom?", explain: "P(buy | x) = 1 / (1 + e<sup>−xᵀβ</sup>), fitted by maximum likelihood with Newton–Raphson; e<sup>β</sup> are odds ratios.", code:
`names, X = ha.logistic_design(h)
fit = st.logistic_fit(X, h.conversion.to_numpy(float))
print(f"converged in {fit['iterations']} Newton steps, log-likelihood {fit['loglik']:.1f}\\n")
for nm, b, se in zip(names, fit["beta"], fit["se"]):
    print(f"{nm:30s} odds ratio {np.exp(b):6.2f}   95% CI [{np.exp(b - 1.96*se):.2f}, {np.exp(b + 1.96*se):.2f}]")

# predicted chance of buying for an average men's-only buyer under each email
d = h[h.past == "Men's only"].copy()
for arm in ["No E-Mail", "Mens E-Mail", "Womens E-Mail"]:
    d["segment"] = arm
    print(f"men's-only buyers, {arm:14s}: {100 * st.logistic_predict(ha.logistic_design(d)[1], fit['beta']).mean():.2f}%")` },

  { id: "found", needs: ["email"], title: "Deep dive: probability, estimation and power", explain: "Binomial vs Poisson for the buyer count, Bayes' rule on the funnel, Markov's bound, method of moments vs maximum likelihood for basket size, the Cramér–Rao limit, power and a Bayesian test. Try a different prior in <code>bayes_test_same_vs_different</code>.", code:
`import numpy as np
from scipy import stats
d = h[h.segment == "Mens E-Mail"]; n, k = len(d), int(d.conversion.sum()); th = k / n
print(f"buyers {k} of {n}: Binomial SD {np.sqrt(n*th*(1-th)):.2f}, Poisson SD {np.sqrt(n*th):.2f}, Geometric mean wait 1/theta = {1/th:.0f}")
print(f"P(visit) x P(buy | visit) = {d.visit.mean():.4f} x {d.loc[d.visit==1,'conversion'].mean():.4f} = {th:.5f}")
buyers = h[h.conversion == 1]
print("P(arm | bought):", (buyers.segment.value_counts(normalize=True)).round(3).to_dict())
x = h.spend.to_numpy()
print(f"Markov: P(spend >= 100) <= {st.markov_bound(x.mean(), 100):.4f}; actual {np.mean(x >= 100):.4f}")

b = h.loc[h.spend > 0, "spend"].to_numpy()
for name, (kk, ss) in {"moments": st.gamma_mom(b), "likelihood": st.gamma_mle(b)}.items():
    print(f"Gamma by {name:10s}: k = {kk:.3f}, s = {ss:.2f}, log-lik = {st.gamma_loglik(b, kk, ss):.1f}")

a_, b_ = k + 1, n - k + 1
print(f"Cramer-Rao SE {np.sqrt(st.cramer_rao_bernoulli(th, n)):.5f}  vs posterior SD {np.sqrt(a_*b_/((a_+b_)**2*(a_+b_+1))):.5f}")
pc = h.loc[h.segment == "No E-Mail", "conversion"].mean()
print(f"power at n = 21,306: {st.power_two_proportions(pc, th, 21306):.4f};  n for 80%: {st.n_for_power(pc, th)}")
w = h[h.segment == "Womens E-Mail"]
for a_, b_ in [(1, 1), (1, 99)]:
    r = st.bayes_test_same_vs_different(k, n, int(w.conversion.sum()), len(w), a=a_, b=b_)
    print(f"prior Beta({a_},{b_}): P(men's and women's rates differ | data) = {r['p_diff']:.3f}")` },
  { id: "concrete", needs: ["setup"], title: "Fit the nonlinear law", explain: "log f = log A − k·w/b + δ<sub>s</sub>s + δ<sub>a</sub>a + β<sub>sp</sub>sp + log(t/(c+t)), c = e<sup>γ₀+γ<sub>s</sub>s+γ<sub>a</sub>a</sup>, by Levenberg–Marquardt.", code:
`d = ca.load()                                  # 1,030 tests, 427 mixtures
rng = np.random.default_rng(ca.SEED)
train, test = ca.split_by_mixture(d, rng)      # whole recipes held out
law = ca.fit_law(train, "full")
for nm, th, se in zip(ca.LAW_FULL, law["theta"], law["se"]):
    print(f"{nm:11s} {th:8.3f}   SE {se:.3f}")
y = train.y.to_numpy()
print(f"\\nR^2 = {1 - law['rss'] / ((y - y.mean())**2).sum():.3f} | iterations {law['iterations']}")
print(f"each +0.1 w/b costs {100 * (1 - np.exp(-0.1 * law['theta'][1])):.0f}% of strength")
print("days to half strength: cement", round(np.exp(law["theta"][5]), 1), "| 30% slag", round(np.exp(law["theta"][5] + .3 * law["theta"][6]), 1))` },

  { id: "gam", needs: ["concrete"], title: "Splines and an additive model", explain: "Each input gets a penalized cubic B-spline; λ chosen by grouped CV. Compare the free water/binder curve with the law's straight line.", code:
`folds = st.kfold_indices(len(train), K=10, rng=rng, groups=train.mix.to_numpy())
for lam in [0.1, 1, 10, 100, 1000]:
    cv, se = ca.cv_errors(train, folds, lambda tr: ca.fit_gam(tr, lam), ca.predict_gam)
    print(f"lambda {lam:7.1f}: CV MSE {cv:.4f} (SE {se:.4f})")
g = ca.fit_gam(train, 10)
print("effective df:", round(g["edf"], 1))
x = np.linspace(0.25, 0.9, 100)
s = st.gam_term(g, 0, st.bspline_basis(x, *ca.GAM_TERMS[0][2:], n_inner=ca.N_INNER))
fig, ax = plt.subplots(figsize=(7, 3))
ax.plot(x, s - s.mean(), lw=3, label="spline (free shape)")
ax.plot(x, -law["theta"][1] * (x - x.mean()), "--", lw=2, label="nonlinear law")
ax.set_xlabel("water / binder"); ax.set_ylabel("effect on log strength"); ax.legend(frameon=False); show(fig)` },

  { id: "reg", needs: ["gam"], title: "Held-out exam and the lasso", explain: "Typical % miss on the locked-away recipes, then the lasso path: which input enters first as λ falls?", code:
`yt = test.y.to_numpy()
mape = lambda pred: 100 * np.mean(np.abs(np.expm1(pred - yt)))
lin = st.ols(st.add_intercept(ca.linear_X(train)), train.y.to_numpy())
print(f"linear w/b + age: {mape(st.add_intercept(ca.linear_X(test)) @ lin['beta']):.1f}%")
print(f"nonlinear law   : {mape(ca.predict_law(law, test)):.1f}%")
print(f"spline model    : {mape(ca.predict_gam(g, test)):.1f}%")

Xm, names = ca.mixed_X(train)
Z, *_ = st.standardize(Xm)
beta, first = None, []
for lam in np.geomspace(600, 1, 40):
    _, beta = st.lasso(Z, train.y.to_numpy(), lam, beta_init=beta, tol=1e-7)
    first += [nm for nm, b in zip(names, beta) if abs(b) > 1e-10 and nm not in first]
print("\\nlasso: order of entry ->", first[:6])` },

  { id: "tests", needs: ["setup"], title: "Run all the unit tests", explain: "Our methods checked against SciPy / scikit-learn and against known theoretical properties (trace H = p + 1, ridge → OLS as λ → 0, sequential Bayes = batch Bayes, logistic score = 0 at the MLE, GAM → straight line as λ → ∞…).", code:
`import micropip, pyodide_js
await pyodide_js.loadPackage("scikit-learn")
await micropip.install("pytest")
import pytest
exit_code = pytest.main(["-q", "-p", "no:cacheprovider", "tests"])
print("exit code:", exit_code, "(0 = all passed)")` },

  { id: "scratch", needs: ["setup"], title: "Scratchpad", explain: "Everything defined above is still in memory. Try anything.", code:
`# e.g. predicted strength from the law for a recipe of your own
X = np.array([[0.45, 0.2, 0.0, 0.5, 28]])        # w/b, slag share, ash share, superplast./10, age
print(f"{np.exp(ca.law_full(X, law['theta']))[0]:.1f} MPa")` },
];

const PRELUDE = `
import sys, os, io, base64
os.chdir("/home/pyodide/project"); sys.path.insert(0, "/home/pyodide/project/src")
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as _plt
_images = []
def show(fig=None):
    fig = fig or _plt.gcf(); buf = io.BytesIO(); fig.savefig(buf, format="png", dpi=110, bbox_inches="tight"); _plt.close(fig)
    _images.append(base64.b64encode(buf.getvalue()).decode())
`;

let py = null, booting = false, busy = false;
const editors = {}, ran = new Set();
$("#toc").innerHTML = CELLS.map(c => `<a class="tag" href="#cell-${c.id}">${esc(c.title.split("·").pop().trim())}</a>`).join("");
$("#cells").innerHTML = CELLS.map(c => `<article class="cell" id="cell-${c.id}"><div class="bar"><h3>${esc(c.title)}</h3><span class="status" id="st-${c.id}"></span><button class="btn sm solid" type="button" data-run="${c.id}">Run ▶</button></div>
  <div class="explain">${c.explain}</div><textarea class="code" id="code-${c.id}" spellcheck="false" aria-label="Python code">${esc(c.code)}</textarea><div class="out" id="out-${c.id}" aria-live="polite"></div></article>`).join("");
for (const c of CELLS) { const ta = $("#code-" + c.id);
  if (window.CodeMirror) { const cm = CodeMirror.fromTextArea(ta, { mode: "python", lineNumbers: true, indentUnit: 4, viewportMargin: Infinity, extraKeys: { "Shift-Enter": () => runCell(c.id), Tab: cm => cm.replaceSelection("    ") } }); editors[c.id] = () => cm.getValue(); }
  else { ta.rows = c.code.split("\n").length + 1; ta.addEventListener("keydown", e => { if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); runCell(c.id); } if (e.key === "Tab") { e.preventDefault(); ta.setRangeText("    ", ta.selectionStart, ta.selectionEnd, "end"); } }); editors[c.id] = () => ta.value; } }
document.addEventListener("click", e => { const b = e.target.closest("[data-run]"); if (b) runCell(b.dataset.run); });

const setStatus = (t, p) => { $("#status").textContent = t; if (p !== undefined) $("#bootBar").style.width = p + "%"; };
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("could not load " + src)); document.head.appendChild(s); }); }

async function boot() {
  if (py) return py; if (booting) { while (!py) await new Promise(r => setTimeout(r, 200)); return py; }
  booting = true; $("#bootBtn").disabled = true;
  try {
    setStatus("Downloading the Python runtime…", 8); await loadScript(PYODIDE + "pyodide.js");
    const p = await loadPyodide({ indexURL: PYODIDE }); setStatus("Loading NumPy, pandas, SciPy, Matplotlib…", 35);
    await p.loadPackage(["numpy", "pandas", "scipy", "matplotlib", "micropip"]); setStatus("Copying our project files and both datasets…", 75);
    for (const [i, f] of FILES.entries()) { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw new Error("missing " + f); const buf = new Uint8Array(await r.arrayBuffer()), full = "/home/pyodide/project/" + f;
      p.FS.mkdirTree(full.slice(0, full.lastIndexOf("/"))); p.FS.writeFile(full, buf); setStatus(`Copying project files (${i + 1}/${FILES.length})…`, 75 + 20 * (i + 1) / FILES.length); }
    await p.runPythonAsync(PRELUDE); py = p; setStatus("Python ready · run any cell", 100); $("#bootBtn").textContent = "Python ready"; $("#runAll").disabled = false;
  } catch (e) { booting = false; $("#bootBtn").disabled = false; setStatus("Could not start Python: " + e.message + ". Check the connection and press Start again.", 0); throw e; }
  return py;
}
async function runCell(id, chained) {
  const c = CELLS.find(x => x.id === id); if (busy && !chained) return;
  busy = true; $$("[data-run]").forEach(b => b.disabled = true);
  try {
    const p = await boot();
    for (const need of c.needs || []) if (!ran.has(need)) await runCell(need, true);
    const out = $("#out-" + id), st = $("#st-" + id); out.innerHTML = ""; st.textContent = "running…"; const t0 = performance.now();
    const write = s => { out.appendChild(document.createTextNode(s + "\n")); }, dec = new TextDecoder();
    const raw = { write: buf => { out.appendChild(document.createTextNode(dec.decode(buf))); return buf.length; } };
    p.setStdout(raw); p.setStderr(raw);
    p.runPython("_images.clear()");
    try {
      await p.loadPackagesFromImports(editors[id]());
      const res = await p.runPythonAsync(editors[id]());
      if (res !== undefined && res !== null) { const r = p.globals.get("repr"); write(typeof res === "object" && res.toString ? r(res) : String(res)); if (res.destroy) res.destroy(); }
      for (const b64 of p.globals.get("_images").toJs()) { const img = new Image(); img.src = "data:image/png;base64," + b64; img.alt = "Figure output"; out.appendChild(img); }
      ran.add(id); $("#cell-" + id).dataset.ran = "1"; st.textContent = `done in ${fmt((performance.now() - t0) / 1000, 1)} s`;
    } catch (e) { const lines = String(e.message || e).trim().split("\n"); const div = document.createElement("div"); div.className = "err"; div.textContent = lines.slice(-14).join("\n"); out.appendChild(div); st.textContent = "error"; if (chained) throw e; }
  } finally { if (!chained) { busy = false; $$("[data-run]").forEach(b => b.disabled = false); } }
}
$("#bootBtn").addEventListener("click", () => boot().catch(() => {}));
$("#runAll").addEventListener("click", async () => { for (const c of CELLS) { if (c.id === "scratch") continue; await runCell(c.id); } });
if (location.hash && ["#email", "#concrete", "#found"].includes(location.hash)) { const el = $("#cell-" + location.hash.slice(1)); if (el) setTimeout(() => el.scrollIntoView(), 300); }
