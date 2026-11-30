"""Analysis 2 (written report): Concrete compressive strength.

Research question
-----------------
Abrams' law (1918): strength falls exponentially as the water-to-cement ratio
rises, f = A exp(-k w/c). Engineers also know concrete gains strength with age
along a saturating curve, f(t) = f_inf t / (c + t), and that slag and fly ash
(which replace part of the cement) change both how strong concrete ends up and
how fast it gets there. We ask:

  (Q1) Does a physical law with a handful of interpretable parameters, fitted
       directly as a NONLINEAR regression, describe strength across 1,030 tests?
       What does it say about slag and fly ash?
  (Q2) Does a FLEXIBLE additive spline model (a GAM), which imposes no shape,
       find the same shapes as the law, or does the law miss real curvature?
  (Q3) Judged on mixtures never seen during fitting, how does the law compare
       with the flexible model, a linear-regression baseline and a 44-term
       regularized black box? When the lasso may choose any ingredient, does
       it pick the water/binder ratio?

Course concepts used (Fall 2026 syllabus numbering)
---------------------------------------------------
  * Parametric nonlinear regression: Y = f(X; theta) + eps fitted by nonlinear
    least squares (Gaussian MLE); standard errors; diagnostics   (L20; L13)
  * Flexible regression: B-spline basis expansion, smoothing penalty,
    generalized additive model; flexibility chosen by CV          (L21; L14)
  * Generalization and regularization: grouped K-fold CV, held-out test
    mixtures, AIC/BIC, ridge and lasso                             (L14, L15, L16)
  * Baseline: multiple linear regression in matrix form            (L11, L12)

Design choice: 1,030 tests come from 427 distinct mixtures, many tested at
several ages, so CV folds and the held-out test set are formed from whole
MIXTURES. All models are fitted to log strength (variance grows with the mean;
see the diagnostics).

Run from the project root:   python src/concrete_analysis.py
Outputs: outputs/results/concrete_results.json, outputs/figures/C*.{pdf,png},
         report/macros.tex (every number quoted in the report)
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from asda import stats_tools as st          # noqa: E402
from asda import plotstyle as ps            # noqa: E402

SEED = 553413
K = 10                       # folds
TEST_FRAC = 0.2              # share of mixtures held out for the final test
FIG = ROOT / "outputs" / "figures"
RES = ROOT / "outputs" / "results"

ING = ["cement", "slag", "ash", "water", "sp", "coarse", "fine"]
ING_LABEL = {"cement": "cement", "slag": "slag", "ash": "fly ash", "water": "water",
             "sp": "superplast.", "coarse": "coarse agg.", "fine": "fine agg."}


# ---------------------------------------------------------------------------
# Data
# ---------------------------------------------------------------------------
def load():
    d = pd.read_csv(ROOT / "data" / "concrete.csv").rename(columns={
        "blast_furnace_slag": "slag", "fly_ash": "ash", "superplasticizer": "sp",
        "coarse_aggregate": "coarse", "fine_aggregate": "fine",
        "compressive_strength": "strength"})
    assert len(d) == 1030 and d.isna().sum().sum() == 0
    assert (d.strength > 0).all() and (d.cement > 0).all()
    d["binder"] = d.cement + d.slag + d.ash
    d["wc"] = d.water / d.cement                     # Abrams' original ratio
    d["wb"] = d.water / d.binder                     # water / binder ratio
    d["slag_share"] = d.slag / d.binder
    d["ash_share"] = d.ash / d.binder
    d["sp10"] = d.sp / 10                            # superplasticizer, per 10 kg/m3
    d["log_age"] = np.log(d.age)
    d["y"] = np.log(d.strength)                      # response: log strength
    d["mix"] = pd.factorize(d[ING].round(3).astype(str).agg("|".join, axis=1))[0]
    return d


def split_by_mixture(d, rng):
    mixes = rng.permutation(d.mix.unique())
    test_mix = mixes[: int(round(TEST_FRAC * len(mixes)))]
    is_test = d.mix.isin(test_mix).to_numpy()
    return d[~is_test].reset_index(drop=True), d[is_test].reset_index(drop=True)


# ---------------------------------------------------------------------------
# Concept 1: nonlinear regression (L20)
# ---------------------------------------------------------------------------
# log f = log A - k w/b + d_s s + d_a a + b_sp sp + log( t / (c + t) ),
# c = exp(g0 + g_s s + g_a a)   (days to reach half the long-run strength)
# s, a = slag and fly-ash shares of the binder; t = age in days.
LAW_FULL = ["log A", "k", "delta_slag", "delta_ash", "beta_sp", "gamma_0", "gamma_slag", "gamma_ash"]
LAW_SIMPLE = ["log A", "k", "gamma_0"]


def law_X(d):
    return np.column_stack([d.wb, d.slag_share, d.ash_share, d.sp10, d.age])


def law_full(X, th):
    wb, s, a, sp, t = X.T
    c = np.exp(th[5] + th[6] * s + th[7] * a)
    return th[0] - th[1] * wb + th[2] * s + th[3] * a + th[4] * sp + np.log(t) - np.log(c + t)


def law_full_jac(X, th):
    wb, s, a, sp, t = X.T
    c = np.exp(th[5] + th[6] * s + th[7] * a)
    q = -c / (c + t)
    return np.column_stack([np.ones(len(t)), -wb, s, a, sp, q, q * s, q * a])


def law_simple(X, th):
    wb, t = X[:, 0], X[:, 4]
    c = np.exp(th[2])
    return th[0] - th[1] * wb + np.log(t) - np.log(c + t)


def law_simple_jac(X, th):
    wb, t = X[:, 0], X[:, 4]
    c = np.exp(th[2])
    return np.column_stack([np.ones(len(t)), -wb, -c / (c + t)])


LAWS = {"simple": (law_simple, law_simple_jac, [np.log(100), 2.0, np.log(7)]),
        "full": (law_full, law_full_jac, [np.log(100), 2.0, 0, 0, 0, np.log(7), 0, 0])}


def fit_law(d, which="full"):
    f, j, th0 = LAWS[which]
    return st.nls_fit(f, j, th0, law_X(d), d.y.to_numpy())


def predict_law(fit, d, which="full"):
    return LAWS[which][0](law_X(d), fit["theta"])


# ---------------------------------------------------------------------------
# Baseline: linear regression (L11-L12), Abrams in log-linear form
# ---------------------------------------------------------------------------
LA_CENTER = np.log(28.0)


def linear_X(d, ratio="wb"):
    la = d.log_age.to_numpy() - LA_CENTER
    return np.column_stack([d[ratio], la, la ** 2])


# ---------------------------------------------------------------------------
# Concept 2: generalized additive model of P-splines (L21)
# ---------------------------------------------------------------------------
GAM_TERMS = [("wb", "water / binder", 0.23, 0.91), ("log_age", "log age (days)", 0.0, np.log(366)),
             ("slag_share", "slag share", 0.0, 0.62), ("ash_share", "fly-ash share", 0.0, 0.42),
             ("sp10", "superplast. (10 kg/m3)", 0.0, 3.3)]
N_INNER = 8


def gam_blocks(d):
    return [st.bspline_basis(d[c].to_numpy(), lo, hi, n_inner=N_INNER) for c, _, lo, hi in GAM_TERMS]


def fit_gam(d, lam):
    return st.gam_fit(gam_blocks(d), d.y.to_numpy(), [lam] * len(GAM_TERMS))


def predict_gam(fit, d):
    return st.gam_predict(fit, gam_blocks(d))


# ---------------------------------------------------------------------------
# Concept 3: regularized black box (L16) on all ingredients
# ---------------------------------------------------------------------------
def quad_X(d):
    base = np.column_stack([d[ING].to_numpy(), d.log_age.to_numpy() - LA_CENTER])
    names = [ING_LABEL[c] for c in ING] + ["log age"]
    cols, nm = [base], list(names)
    for i in range(base.shape[1]):
        for j in range(i, base.shape[1]):
            cols.append(base[:, [i]] * base[:, [j]])
            nm.append(f"{names[i]}^2" if i == j else f"{names[i]} x {names[j]}")
    return np.column_stack(cols), nm


def mixed_X(d):
    la = d.log_age.to_numpy() - LA_CENTER
    X = np.column_stack([d.wb, d.wc, d[ING].to_numpy(), la, la ** 2])
    return X, ["w/b", "w/c"] + [ING_LABEL[c] for c in ING] + ["log age", "(log age)^2"]


def penalized_fit(Xtr, ytr, method, lam, beta=None):
    Z, mu, sd = st.standardize(Xtr)
    if method == "ridge":
        b0, b = st.ridge(Z, ytr, lam)
    else:
        b0, b = st.lasso(Z, ytr, lam, beta_init=beta, tol=1e-7, max_iter=20_000)
    return {"b0": b0, "beta": b, "mu": mu, "sd": sd}


def penalized_predict(fit, X):
    return fit["b0"] + ((X - fit["mu"]) / fit["sd"]) @ fit["beta"]


# ---------------------------------------------------------------------------
# Grouped K-fold CV helpers (L14)
# ---------------------------------------------------------------------------
def cv_errors(d, folds, fit_fn, pred_fn):
    sq = np.empty(len(d))
    for f in folds:
        tr = np.setdiff1d(np.arange(len(d)), f)
        m = fit_fn(d.iloc[tr])
        sq[f] = (d.y.to_numpy()[f] - pred_fn(m, d.iloc[f])) ** 2
    return float(sq.mean()), float(sq.std(ddof=1) / np.sqrt(len(sq)))


def cv_penalized(d, folds, Xfun, method, lams):
    X, _ = Xfun(d)
    y = d.y.to_numpy()
    err = np.zeros((len(lams), len(y)))
    for f in folds:
        tr = np.setdiff1d(np.arange(len(y)), f)
        beta = None
        for i, lam in enumerate(lams):                       # large -> small, warm starts
            m = penalized_fit(X[tr], y[tr], method, lam, beta)
            beta = m["beta"]
            err[i, f] = (y[f] - penalized_predict(m, X[f])) ** 2
    return err.mean(1), err.std(1, ddof=1) / np.sqrt(len(y))


# ---------------------------------------------------------------------------
# Diagnostics (L13) for the nonlinear law
# ---------------------------------------------------------------------------
def diagnostics(d, fit_full):
    out = {}
    # raw-scale linear fit: shows why we model log strength
    Xl = st.add_intercept(linear_X(d))
    raw = st.ols(Xl, d.strength.to_numpy())
    out["n_neg_fitted_raw"] = int((raw["fitted"] < 0).sum())

    def spread_ratio(fitted, resid):
        q = np.quantile(fitted, [1 / 3, 2 / 3])
        return float(resid[fitted >= q[1]].std() / resid[fitted <= q[0]].std())

    out["spread_ratio_raw"] = spread_ratio(raw["fitted"], raw["resid"])
    out["spread_ratio_law"] = spread_ratio(fit_full["fitted"], fit_full["resid"])
    # leverage from the linearized model: H = J (J^T J)^{-1} J^T at the optimum
    J = law_full_jac(law_X(d), fit_full["theta"])
    h = st.hat_diag(J)
    cook = st.cooks_distance(fit_full["resid"], h, fit_full["sigma2"], fit_full["k"])
    out["max_cook"] = float(cook.max())
    out["n_cook_gt_4n"] = int((cook > 4 / len(h)).sum())
    sr = fit_full["resid"] / np.sqrt(fit_full["sigma2"] * (1 - h))
    osm, osr = stats.probplot(sr, dist="norm", fit=False)
    out["qq_corr"] = float(np.corrcoef(osm, osr)[0, 1])
    # correlation of the parameter estimates (collinearity, L13)
    cov = fit_full["cov"]
    corr = cov / np.sqrt(np.outer(np.diag(cov), np.diag(cov)))
    out["max_param_corr"] = float(np.max(np.abs(corr - np.eye(len(corr)))))
    Zq, *_ = st.standardize(quad_X(d)[0])
    out["kappa_quadratic"] = st.condition_number(st.add_intercept(Zq))
    return out, raw, h, cook, sr


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------
def fig_diagnostics(raw, fit, h, cook, sr):
    ps.apply()
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.1))
    ax = axes[0]
    ax.scatter(raw["fitted"], raw["resid"], s=7, color=ps.GREY, alpha=0.6, lw=0)
    ax.axhline(0, color=ps.INK, lw=1)
    ax.set(title="(a) Linear model, raw MPa", xlabel="Fitted strength (MPa)", ylabel="Residual (MPa)")
    ax = axes[1]
    big = cook > 4 / len(cook)
    ax.scatter(fit["fitted"][~big], fit["resid"][~big], s=7, color=ps.BLUE, alpha=0.6, lw=0)
    ax.scatter(fit["fitted"][big], fit["resid"][big], s=10, color=ps.ORANGE, lw=0)
    ax.axhline(0, color=ps.INK, lw=1)
    ax.set(title="(b) Nonlinear law, log MPa", xlabel="Fitted log strength", ylabel="Residual")
    ax = axes[2]
    osm, osr = stats.probplot(sr, dist="norm", fit=False)
    ax.scatter(osm, osr, s=7, color=ps.BLUE, alpha=0.6, lw=0)
    lim = [min(osm.min(), osr.min()), max(osm.max(), osr.max())]
    ax.plot(lim, lim, color=ps.INK, lw=1)
    ax.set(title="(c) Normal Q-Q, nonlinear law", xlabel="Theoretical quantile", ylabel="Studentized residual")
    fig.tight_layout()
    ps.save(fig, FIG / "C1_diagnostics")


def fig_law(d, fit):
    """(a) strength vs w/b at several ages; (b) strength gain over time by binder."""
    ps.apply()
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 3.5))
    ax = axes[0]
    ages = [3, 7, 28, 90, 365]
    cols = ["#c7dcf5", "#8fbbeb", "#257de0", "#1a5aa6", "#0e3266"]
    for age, col in zip(ages, cols):
        sub = d[d.age == age]
        ax.scatter(sub.wb, sub.strength, s=9, color=col, alpha=0.45, lw=0)
        w = np.linspace(0.25, 0.9, 100)
        X = np.column_stack([w, 0 * w, 0 * w, 0 * w + d.sp10.mean(), 0 * w + age])
        ax.plot(w, np.exp(law_full(X, fit["theta"])), color=col, lw=2.2, label=f"{age} days")
    ax.set(xlabel="Water / binder ratio", ylabel="Strength (MPa)", ylim=(0, 90),
           title="(a) Abrams' law: exponential fall with w/b")
    ax.legend(ncol=2, fontsize=8)
    ax = axes[1]
    t = np.geomspace(1, 365, 200)
    for lab, s, a, col in [("All cement", 0, 0, ps.INK), ("30% slag", .3, 0, ps.BLUE), ("30% fly ash", 0, .3, ps.ORANGE)]:
        X = np.column_stack([0 * t + 0.5, 0 * t + s, 0 * t + a, 0 * t + d.sp10.mean(), t])
        ax.plot(t, np.exp(law_full(X, fit["theta"])), color=col, lw=2.4, label=lab)
    ax.set_xscale("log")
    ax.set_xticks([1, 3, 7, 28, 90, 365], ["1", "3", "7", "28", "90", "365"])
    ax.set(xlabel="Age (days, log scale)", ylabel="Predicted strength (MPa)",
           title="(b) Strength gain at w/b = 0.5")
    ax.legend()
    fig.tight_layout()
    ps.save(fig, FIG / "C2_law")


def fig_gam(d, gfit, cvrows, lam, fit_law_):
    ps.apply()
    fig, axes = plt.subplots(1, 4, figsize=(13, 3.0))
    th = fit_law_["theta"]
    for k, ax in enumerate(axes[:3]):
        col, lab, lo, hi = GAM_TERMS[k]
        x = np.linspace(lo, hi, 200)
        B = st.bspline_basis(x, lo, hi, n_inner=N_INNER)
        s = st.gam_term(gfit, k, B)
        ax.plot(x if col != "log_age" else np.exp(x), s, color=ps.BLUE, lw=2.4, label="GAM (spline)")
        # the law's implied shape for the same input (centred at the data mean)
        if col == "wb":
            law_s = -th[1] * x
            law_s -= np.mean(-th[1] * d.wb)
        elif col == "log_age":
            c0 = np.exp(th[5])
            law_s = x - np.log(c0 + np.exp(x))
            law_s -= np.mean(d.log_age - np.log(c0 + d.age))
        else:
            law_s = None
        if law_s is not None:
            ax.plot(x if col != "log_age" else np.exp(x), law_s, color=ps.ORANGE, lw=1.8, ls="--", label="Nonlinear law")
        ax.set(title=f"({'abc'[k]}) {lab}", ylabel="Effect on log strength" if k == 0 else None)
        if col == "log_age":
            ax.set_xscale("log")
            ax.set_xticks([1, 7, 28, 90, 365], ["1", "7", "28", "90", "365"])
            ax.set_xlabel("days")
        if k == 0:
            ax.legend(fontsize=8)
    ax = axes[3]
    lams = [r["lam"] for r in cvrows]
    cv = np.array([r["cv_mse"] for r in cvrows]); se = np.array([r["cv_se"] for r in cvrows])
    ax.errorbar(lams, cv, yerr=se, fmt="o-", color=ps.AQUA, capsize=2, ms=4)
    ax.axvline(lam, color=ps.INK2, ls="--", lw=1)
    ax.set_xscale("log")
    ax.set(title="(d) Choosing smoothness by CV", xlabel=r"Penalty $\lambda$ (bigger = smoother)", ylabel="CV MSE")
    fig.tight_layout()
    ps.save(fig, FIG / "C3_gam")


def fig_comparison(rows):
    ps.apply()
    fig, ax = plt.subplots(figsize=(7.8, 3.2))
    labels = [r["label"] for r in rows]
    y = np.arange(len(rows))[::-1]
    ax.barh(y, [100 * r["test_mape"] for r in rows], color=[r["color"] for r in rows], height=0.62)
    for yi, r in zip(y, rows):
        ax.text(100 * r["test_mape"] + 0.3, yi, f"{100 * r['test_mape']:.1f}%", va="center", fontsize=9)
    ax.set_yticks(y, labels)
    ax.set(xlabel="Typical % error on held-out mixtures", title="Prediction error on unseen mixtures")
    ax.grid(axis="y", visible=False)
    fig.tight_layout()
    ps.save(fig, FIG / "C4_comparison")


def fig_lasso_path(lams, Bl, names, lam_sel):
    ps.apply()
    fig, ax = plt.subplots(figsize=(7.5, 3.4))
    ll = np.log10(lams)
    hl = {"w/b": ps.BLUE, "w/c": ps.ORANGE, "log age": ps.AQUA, "(log age)^2": ps.VIOLET}
    for j, nm in enumerate(names):
        ax.plot(ll, Bl[:, j], color=hl.get(nm, ps.GREY), lw=2.2 if nm in hl else 1.1,
                alpha=1 if nm in hl else 0.7, label=nm if nm in hl else None)
    ax.axvline(np.log10(lam_sel), color=ps.INK2, ls="--", lw=1)
    ax.invert_xaxis()
    ax.set(xlabel=r"$\log_{10}\lambda$  (strict $\rightarrow$ free)", ylabel="Standardized coefficient",
           title="Lasso path: w/b enters first")
    ax.legend(fontsize=8.5)
    fig.tight_layout()
    ps.save(fig, FIG / "C5_lasso_path")


# ---------------------------------------------------------------------------
def main():
    FIG.mkdir(parents=True, exist_ok=True)
    RES.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    d = load()
    train, test = split_by_mixture(d, rng)
    folds = st.kfold_indices(len(train), K=K, rng=rng, groups=train.mix.to_numpy())
    ytr, yte = train.y.to_numpy(), test.y.to_numpy()

    summary = {"n": len(d), "n_mix": int(d.mix.nunique()),
               "n_dup": int(d.duplicated(subset=ING + ["age", "strength"]).sum()),
               "n_multi_age_mix": int((d.groupby("mix").age.nunique() > 1).sum()),
               "n_train": len(train), "n_test": len(test),
               "n_mix_train": int(train.mix.nunique()), "n_mix_test": int(test.mix.nunique()),
               "wb_min": float(d.wb.min()), "wb_max": float(d.wb.max()),
               "strength_min": float(d.strength.min()), "strength_max": float(d.strength.max())}

    # --- Concept 1: nonlinear law (L20) ---
    law = fit_law(train, "full")
    law_s = fit_law(train, "simple")
    th, se = law["theta"], law["se"]
    tss = float(((ytr - ytr.mean()) ** 2).sum())
    law_r2 = 1 - law["rss"] / tss
    law_s_r2 = 1 - law_s["rss"] / tss
    ic_full = st.gaussian_ic(law["rss"], law["n"], law["k"] + 1)
    ic_simple = st.gaussian_ic(law_s["rss"], law_s["n"], law_s["k"] + 1)
    c0 = float(np.exp(th[5]))
    days_half = {"cement": c0, "slag30": float(np.exp(th[5] + .3 * th[6])), "ash30": float(np.exp(th[5] + .3 * th[7]))}

    def pct(share_idx, gamma_idx, share, t):
        """% change vs all-cement at age t when `share` of the binder is replaced."""
        X0 = np.array([[0.5, 0, 0, 0, t]])
        X1 = np.array([[0.5, share if share_idx == 2 else 0, share if share_idx == 3 else 0, 0, t]])
        return float(100 * (np.exp(law_full(X1, th) - law_full(X0, th))[0] - 1))
    repl = {f"{nm}|{t}": pct(i, None, .3, t) for nm, i in [("slag", 2), ("ash", 3)] for t in (7, 28, 365)}
    repl["slag|inf"] = float(100 * (np.exp(.3 * th[2]) - 1))
    repl["ash|inf"] = float(100 * (np.exp(.3 * th[3]) - 1))
    law_cv, law_cv_se = cv_errors(train, folds, lambda tr: fit_law(tr, "full"), lambda m, te: predict_law(m, te, "full"))
    law_s_cv, law_s_cv_se = cv_errors(train, folds, lambda tr: fit_law(tr, "simple"), lambda m, te: predict_law(m, te, "simple"))

    diag, raw, h, cook, sr = diagnostics(train, law)
    fig_diagnostics(raw, law, h, cook, sr)
    fig_law(train, law)

    # --- baseline: linear regression (L11-L12) ---
    lin = st.ols(st.add_intercept(linear_X(train)), ytr)
    lin_wc = st.ols(st.add_intercept(linear_X(train, "wc")), ytr)

    def lin_fit(tr, ratio="wb"):
        return st.ols(st.add_intercept(linear_X(tr, ratio)), tr.y.to_numpy())

    lin_cv = cv_errors(train, folds, lin_fit, lambda m, te: st.add_intercept(linear_X(te)) @ m["beta"])
    lin_wc_cv = cv_errors(train, folds, lambda tr: lin_fit(tr, "wc"),
                          lambda m, te: st.add_intercept(linear_X(te, "wc")) @ m["beta"])

    # --- Concept 2: GAM with smoothing chosen by grouped CV (L21, L14) ---
    gam_lams = np.geomspace(0.01, 1e4, 13)
    gam_rows = []
    for lam in gam_lams:
        cv, cvse = cv_errors(train, folds, lambda tr: fit_gam(tr, lam), predict_gam)
        g = fit_gam(train, lam)
        gam_rows.append({"lam": float(lam), "cv_mse": cv, "cv_se": cvse, "edf": g["edf"]})
    best = min(gam_rows, key=lambda r: r["cv_mse"])
    gam_lam = best["lam"]
    gfit = fit_gam(train, gam_lam)
    gam_r2 = 1 - gfit["rss"] / tss
    fig_gam(train, gfit, gam_rows, gam_lam, law)
    # curvature check: how far is the w/b spline from a straight line (on the log scale)?
    xw = np.linspace(0.3, 0.8, 50)
    sw = st.gam_term(gfit, 0, st.bspline_basis(xw, *GAM_TERMS[0][2:], n_inner=N_INNER))
    line = np.polyfit(xw, sw, 1)
    wb_curv = float(np.max(np.abs(sw - np.polyval(line, xw))))
    gam_curves = {}
    for k, (col, lab, lo, hi) in enumerate(GAM_TERMS):
        x = np.linspace(lo, hi, 60)
        gam_curves[col] = {"label": lab, "x": x.round(4).tolist(),
                           "s": st.gam_term(gfit, k, st.bspline_basis(x, lo, hi, n_inner=N_INNER)).round(4).tolist()}

    # --- Concept 3: regularization (L16), lasso path on mixed features ---
    Xm, names_m = mixed_X(train)
    Zm, *_ = st.standardize(Xm)
    lams_m = np.geomspace(600, 0.05, 70)
    Bl, beta = [], None
    for lam in lams_m:
        _, beta = st.lasso(Zm, ytr, lam, beta_init=beta, tol=1e-7, max_iter=5000)
        Bl.append(beta.copy())
    Bl = np.array(Bl)
    entry = []
    for j, nm in enumerate(names_m):
        nz = np.flatnonzero(np.abs(Bl[:, j]) > 1e-10)
        entry.append((float(lams_m[nz[0]]) if len(nz) else 0.0, nm))
    entry.sort(reverse=True)
    mse_m, _ = cv_penalized(train, folds, mixed_X, "lasso", lams_m)
    lam_m = float(lams_m[np.argmin(mse_m)])
    fig_lasso_path(lams_m, Bl, names_m, lam_m)

    lams_q = np.geomspace(1000, 0.05, 30)
    lams_r = np.geomspace(1000, 1e-4, 50)
    mse_r, se_r = cv_penalized(train, folds, quad_X, "ridge", lams_r)
    mse_l, se_l = cv_penalized(train, folds, quad_X, "lasso", lams_q)
    lam_r, lam_l = float(lams_r[np.argmin(mse_r)]), float(lams_q[np.argmin(mse_l)])

    # --- held-out comparison ---
    Xq_tr, _ = quad_X(train); Xq_te, _ = quad_X(test)
    ridge_m = penalized_fit(Xq_tr, ytr, "ridge", lam_r)
    lasso_m = penalized_fit(Xq_tr, ytr, "lasso", lam_l)
    preds = {
        "Linear: water/cement + age (L12)": (st.add_intercept(linear_X(test, "wc")) @ lin_wc["beta"], lin_wc_cv, 4, ps.GREY),
        "Linear: water/binder + age (L12)": (st.add_intercept(linear_X(test)) @ lin["beta"], lin_cv, 4, ps.GREY),
        "Nonlinear law, 3 parameters (L20)": (predict_law(law_s, test, "simple"), (law_s_cv, law_s_cv_se), 3, ps.ORANGE),
        "Nonlinear law + binder, 8 parameters (L20)": (predict_law(law, test, "full"), (law_cv, law_cv_se), 8, ps.ORANGE),
        "Additive splines, GAM (L21)": (predict_gam(gfit, test), (best["cv_mse"], best["cv_se"]), round(gfit["edf"], 1), ps.BLUE),
        "44-term quadratic + ridge (L16)": (penalized_predict(ridge_m, Xq_te), (float(mse_r.min()), float(se_r[np.argmin(mse_r)])), 45, "#b9bec6"),
        "44-term quadratic + lasso (L16)": (penalized_predict(lasso_m, Xq_te), (float(mse_l.min()), float(se_l[np.argmin(mse_l)])),
                                           int((np.abs(lasso_m["beta"]) > 1e-10).sum()) + 1, "#b9bec6"),
    }
    comp = []
    for label, (pred, (cv, cvse), npar, colr) in preds.items():
        r = yte - pred
        comp.append({"label": label, "cv_mse": cv, "cv_se": cvse, "n_params": npar,
                     "test_rmse": float(np.sqrt((r ** 2).mean())),
                     "test_mape": float(np.mean(np.abs(np.expm1(-r)))), "color": colr})
    fig_comparison(comp)

    results = {
        "summary": summary, "diagnostics": diag,
        "law": {"names": LAW_FULL, "theta": th.tolist(), "se": se.tolist(), "r2": law_r2,
                "sigma": float(np.sqrt(law["sigma2"])), "aic": float(ic_full["aic"]), "bic": float(ic_full["bic"]),
                "iterations": law["iterations"], "days_half": days_half, "replacement30": repl,
                "cv_mse": law_cv},
        "law_simple": {"names": LAW_SIMPLE, "theta": law_s["theta"].tolist(), "se": law_s["se"].tolist(),
                       "r2": law_s_r2, "aic": float(ic_simple["aic"]), "bic": float(ic_simple["bic"]), "cv_mse": law_s_cv},
        "linear": {"beta": lin["beta"].tolist(), "se": lin["se"].tolist(), "r2": lin["r2"], "r2_wc": lin_wc["r2"]},
        "gam": {"lam": gam_lam, "edf": gfit["edf"], "r2": gam_r2, "rows": gam_rows, "wb_curvature": wb_curv,
                "curves": gam_curves},
        "lasso_entry_order": entry, "lam_mixed": lam_m, "lam_ridge": lam_r, "lam_lasso": lam_l,
        "comparison": comp,
    }
    (RES / "concrete_results.json").write_text(json.dumps(results, indent=2))
    write_macros(results)
    print(json.dumps({k: v for k, v in results.items() if k not in ("gam",)}, indent=1)[:5000])
    print("GAM", gam_lam, gfit["edf"], gam_r2, "wb curvature", wb_curv)


def write_macros(r):
    """Every number quoted in the report, as LaTeX macros (no hand-copied numbers)."""
    s, dg, L, Ls, G = r["summary"], r["diagnostics"], r["law"], r["law_simple"], r["gam"]
    comp = {c["label"]: c for c in r["comparison"]}
    m = {}
    m["NObs"] = f"{s['n']:,}"; m["NMix"] = s["n_mix"]; m["NMultiAge"] = s["n_multi_age_mix"]
    m["NTrain"] = s["n_train"]; m["NTest"] = s["n_test"]; m["NDup"] = s["n_dup"]
    m["NMixTrain"] = s["n_mix_train"]; m["NMixTest"] = s["n_mix_test"]
    m["StrMin"] = f"{s['strength_min']:.1f}"; m["StrMax"] = f"{s['strength_max']:.1f}"
    m["WBmin"] = f"{s['wb_min']:.2f}"; m["WBmax"] = f"{s['wb_max']:.2f}"
    th, se = L["theta"], L["se"]
    for i, key in enumerate(["LogA", "K", "DSlag", "DAsh", "BSP", "GZero", "GSlag", "GAsh"]):
        m[f"Th{key}"] = f"{th[i]:.2f}"; m[f"Se{key}"] = f"{se[i]:.2f}"; m[f"T{key}"] = f"{th[i] / se[i]:.1f}"
    m["AUlt"] = f"{np.exp(th[0]):.0f}"
    m["PctPerTenth"] = f"{100 * (1 - np.exp(-0.1 * th[1])):.0f}"
    m["LawRsq"] = f"{L['r2']:.3f}"; m["LawSigma"] = f"{L['sigma']:.3f}"; m["LawIter"] = L["iterations"]
    m["SimpleRsq"] = f"{Ls['r2']:.3f}"; m["LinRsq"] = f"{r['linear']['r2']:.3f}"; m["LinWCRsq"] = f"{r['linear']['r2_wc']:.3f}"
    m["LawAIC"] = f"{L['aic']:.0f}"; m["SimpleAIC"] = f"{Ls['aic']:.0f}"
    m["LawBIC"] = f"{L['bic']:.0f}"; m["SimpleBIC"] = f"{Ls['bic']:.0f}"
    dh = L["days_half"]
    m["DaysCement"] = f"{dh['cement']:.1f}"; m["DaysSlag"] = f"{dh['slag30']:.1f}"; m["DaysAsh"] = f"{dh['ash30']:.1f}"
    rp = L["replacement30"]
    for nm, key in [("slag", "Slag"), ("ash", "Ash")]:
        for t, w in [("7", "Seven"), ("28", "TwentyEight"), ("365", "Year"), ("inf", "Inf")]:
            m[f"Repl{key}{w}"] = f"{rp[nm + '|' + t]:+.0f}"
    m["NNegRaw"] = dg["n_neg_fitted_raw"]; m["SpreadRaw"] = f"{dg['spread_ratio_raw']:.2f}"
    m["SpreadLaw"] = f"{dg['spread_ratio_law']:.2f}"; m["QQcorr"] = f"{dg['qq_corr']:.3f}"
    m["MaxCook"] = f"{dg['max_cook']:.3f}"; m["NCook"] = dg["n_cook_gt_4n"]
    m["MaxCorr"] = f"{dg['max_param_corr']:.2f}"
    m["KappaQuad"] = f"{dg['kappa_quadratic']:.1e}".replace("e+0", r"\times10^{").replace("e+", r"\times10^{") + "}"
    m["GamLam"] = f"{G['lam']:.3g}"; m["GamEDF"] = f"{G['edf']:.1f}"; m["GamRsq"] = f"{G['r2']:.3f}"
    m["WBCurv"] = f"{G['wb_curvature']:.3f}"
    m["FirstEntry"] = r["lasso_entry_order"][0][1]; m["SecondEntry"] = r["lasso_entry_order"][1][1]
    m["LamRidge"] = f"{r['lam_ridge']:.3g}"; m["LamLasso"] = f"{r['lam_lasso']:.3f}"
    keymap = {"Linear: water/cement + age (L12)": "WC", "Linear: water/binder + age (L12)": "WB",
              "Nonlinear law, 3 parameters (L20)": "Simple", "Nonlinear law + binder, 8 parameters (L20)": "Law",
              "Additive splines, GAM (L21)": "Gam", "44-term quadratic + ridge (L16)": "Ridge",
              "44-term quadratic + lasso (L16)": "Lasso"}
    for lab, key in keymap.items():
        c = comp[lab]
        m[f"CV{key}"] = f"{np.sqrt(c['cv_mse']):.3f}"
        m[f"Test{key}"] = f"{c['test_rmse']:.3f}"
        m[f"Mape{key}"] = f"{100 * c['test_mape']:.1f}"
        m[f"P{key}"] = c["n_params"]
    lines = ["% Auto-generated by src/concrete_analysis.py -- do not edit by hand."]
    for k, v in m.items():
        assert k.isalpha(), k
        lines.append(f"\\newcommand{{\\{k}}}{{{v}}}")
    (ROOT / "report").mkdir(exist_ok=True)
    (ROOT / "report" / "macros.tex").write_text("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
