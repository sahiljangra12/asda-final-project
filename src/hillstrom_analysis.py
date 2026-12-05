"""Analysis 1 (presentation): Hillstrom email marketing experiment.

Research question
-----------------
Customers were randomized to a men's-merchandise email, a women's-merchandise
email, or no email. Over the next two weeks:
  (Q1) Does each email raise revenue per customer?
  (Q2) Is the revenue lift driven by MORE BUYERS (conversion) or BIGGER
       BASKETS (spend per buyer)?
  (Q3) Which email turns more customers into buyers?
  (Q4) For whom does each email work: does it matter whether the email matches
       what the customer bought before (men's vs women's merchandise)?

Course concepts used (Fall 2026 syllabus numbering)
---------------------------------------------------
  * Randomized experiment / A/B test, test statistic, p-value, Type I error,
    nonparametric bootstrap CIs
  * Bayesian inference: Beta prior, Binomial likelihood, conjugate and
    sequential updating, Monte Carlo P(theta_A > theta_B)
  * Logistic regression fitted by maximum likelihood, odds ratios,
    predicted probabilities; AIC to compare models

Revenue identity used for Q2. For an arm with conversion probability p and
mean spend per buyer m, mean revenue per customer is mu = p * m. The ratio
of treatment to control revenue factors exactly:

    mu_T / mu_C = (p_T / p_C) * (m_T / m_C)
    log-lift    =  buyer effect + basket effect.

Run from the project root:   python src/hillstrom_analysis.py
Outputs: outputs/results/hillstrom_results.json, outputs/figures/H*.{pdf,png},
         interactive/hillstrom_data.json
"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

import sys
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from asda import stats_tools as st          # noqa: E402
from asda import plotstyle as ps            # noqa: E402

SEED = 20261207            # fixed seed: every number in the slides is reproducible
B = 10_000                 # bootstrap replicates
M = 400_000                # Monte Carlo draws from posteriors
FIG = ROOT / "outputs" / "figures"
RES = ROOT / "outputs" / "results"
CONTROL, MENS, WOMENS = "No E-Mail", "Mens E-Mail", "Womens E-Mail"
EMAILS = [MENS, WOMENS]


# ---------------------------------------------------------------------------
# Data
# ---------------------------------------------------------------------------
def load():
    """Load the data and run the documented data checks."""
    h = pd.read_csv(ROOT / "data" / "hillstrom.csv")
    assert len(h) == 64_000, "expected 64,000 customers"
    assert h.isna().sum().sum() == 0, "no missing values expected"
    # conversion is exactly 'spent something'; spend is never negative
    assert ((h.conversion == 1) == (h.spend > 0)).all()
    assert (h.spend >= 0).all()
    # past-purchase category; every customer bought men's and/or women's items
    h["past"] = np.select(
        [(h.mens == 1) & (h.womens == 0), (h.mens == 0) & (h.womens == 1)],
        ["Men's only", "Women's only"], "Both")
    return h


def randomization_check(h):
    """Covariates should be balanced across arms if randomization worked.

    Welch t-statistics of each pre-treatment covariate, each email vs control.
    Under successful randomization these behave like N(0,1) draws.
    """
    out = {}
    for cov in ["recency", "history", "newbie", "mens", "womens"]:
        for arm in EMAILS:
            r = st.welch_t(h.loc[h.segment == arm, cov], h.loc[h.segment == CONTROL, cov])
            out[f"{cov}|{arm}"] = round(float(r["t"]), 3)
    return out


# ---------------------------------------------------------------------------
# Concept 1: A/B test of mean revenue + Type I error
# ---------------------------------------------------------------------------
def welch_family(h):
    """Two pre-planned comparisons (each email vs no email) plus men's vs women's.

    Test statistic T = (Xbar_A - Xbar_B) / sqrt(S_A^2/n_A + S_B^2/n_B); by the CLT
    it is approximately N(0,1) under H0, giving the p-value.
    """
    pairs = [(MENS, CONTROL, True), (WOMENS, CONTROL, True), (MENS, WOMENS, False)]
    rows = []
    for a, b, primary in pairs:
        r = st.welch_t(h.loc[h.segment == a, "spend"], h.loc[h.segment == b, "spend"])
        rows.append({"comparison": f"{a} vs {b}", "primary": primary,
                     **{k: (list(v) if isinstance(v, tuple) else float(v)) for k, v in r.items()}})
    return rows


def type1_demo(h, rng, reps=2000):
    """A/A tests: split the no-email group in two at random and test for a difference.

    Nothing differs, so every rejection is a Type I error; the rejection rate should be
    close to alpha = 0.05. With k independent tests, P(at least one false alarm) = 1 - 0.95^k
    (complement rule).
    """
    c = h.loc[h.segment == CONTROL, "spend"].to_numpy()
    n = len(c)
    rej = 0
    for _ in range(reps):
        idx = rng.permutation(n)
        r = st.welch_t(c[idx[: n // 2]], c[idx[n // 2:]])
        rej += r["p"] < 0.05
    return {"reps": reps, "rejection_rate": rej / reps,
            "p_any_false_alarm": {k: 1 - 0.95 ** k for k in (1, 3, 6, 10, 20)}}


# ---------------------------------------------------------------------------
# Concept 1 (cont.): nonparametric bootstrap of the revenue decomposition
# ---------------------------------------------------------------------------
def many_hypotheses(h, rng, splits=1000, keep=100):
    """Multiple testing on ONE dataset: split the no-email group in two at random (so every null
    hypothesis is true by construction) and test 20 different questions on that same split, the way
    an analyst might slice the data looking for something. Repeat for many random splits to measure
    P(at least one false alarm) when the 20 tests share data and are therefore correlated.
    """
    from scipy.stats import norm
    c = h[h.segment == CONTROL].reset_index(drop=True)
    every = np.ones(len(c), bool)
    tests = [("Visited the site", "visit", every), ("Bought something", "conversion", every), ("Spend", "spend", every)]
    for ch in ["Phone", "Web", "Multichannel"]:
        tests.append((f"Spend, {ch.lower()} customers", "spend", (c.channel == ch).to_numpy()))
    tests += [("Spend, returning customers", "spend", (c.newbie == 0).to_numpy()),
              ("Spend, new customers", "spend", (c.newbie == 1).to_numpy())]
    for z, lab in [("Urban", "urban"), ("Surburban", "suburban"), ("Rural", "rural")]:
        tests.append((f"Spend, {lab} customers", "spend", (c.zip_code == z).to_numpy()))
    for g in GROUPS:
        tests.append((f"Spend, past buyers of {g.lower()}" if g != "Both" else "Spend, past buyers of both", "spend", (c.past == g).to_numpy()))
    for ch in ["Phone", "Web", "Multichannel"]:
        tests.append((f"Bought, {ch.lower()} customers", "conversion", (c.channel == ch).to_numpy()))
    tests += [("Bought, returning customers", "conversion", (c.newbie == 0).to_numpy()),
              ("Bought, new customers", "conversion", (c.newbie == 1).to_numpy()),
              ("Visited, recent customers (≤ 3 months)", "visit", (c.recency <= 3).to_numpy())]
    assert len(tests) == 20
    Z = rng.random((splits, len(c))) < 0.5                 # True = fake "email" half
    P = np.empty((splits, len(tests)))
    for j, (_, col, m) in enumerate(tests):
        y = c[col].to_numpy(float) * m
        y2 = y * y
        mf = m.astype(float)
        n1, n0 = Z @ mf, (~Z) @ mf
        s1, s0 = Z @ y, (~Z) @ y
        q1, q0 = Z @ y2, (~Z) @ y2
        m1, m0 = s1 / n1, s0 / n0
        v1 = (q1 - n1 * m1 ** 2) / (n1 - 1)
        v0 = (q0 - n0 * m0 ** 2) / (n0 - 1)
        t = (m1 - m0) / np.sqrt(v1 / n1 + v0 / n0)
        P[:, j] = 2 * norm.sf(np.abs(t))
    sig = P < 0.05
    any_sig = sig.any(axis=1)
    return {"labels": [t[0] for t in tests], "splits": splits,
            "fwer": float(any_sig.mean()), "fwer_independent": float(1 - 0.95 ** len(tests)),
            "mean_false_alarms": float(sig.sum(axis=1).mean()), "per_test_rate": float(sig.mean()),
            "bonferroni_fwer": float((P < 0.05 / len(tests)).any(axis=1).mean()),
            "p": P[:keep].round(5).tolist()}


def spend_robustness(h):
    """Do a few big orders drive the revenue lift? Recompute each email's lift per customer after
    dropping the top k spenders from every group, or capping every order (winsorizing)."""
    A = {a: h.loc[h.segment == a, "spend"].to_numpy() for a in ps.ARMS}
    c = A[CONTROL]
    out = {}
    for arm in (MENS, WOMENS):
        t = A[arm]
        r = {"all data": t.mean() - c.mean()}
        for k in (5, 10, 25):
            r[f"drop top {k} each"] = np.sort(t)[:-k].mean() - np.sort(c)[:-k].mean()
        for cap in (300, 200, 100):
            r[f"cap at ${cap}"] = np.minimum(t, cap).mean() - np.minimum(c, cap).mean()
        r["buyers"] = int((t > 0).sum())
        out[arm] = {k: float(v) for k, v in r.items()}
    out["buyers_control"] = int((c > 0).sum())
    out["top10_share_of_revenue"] = {a: float(np.sort(v)[-10:].sum() / v.sum()) for a, v in A.items()}
    return out


def decomposition_stats(t, c):
    """Statistics on bootstrap resamples t (k, n_T) and c (k, n_C) of spend.

    Columns: [mu_T - mu_C, mu_T/mu_C, p_T/p_C, m_T/m_C]
    where p = share of customers who bought and m = mean spend among buyers.
    """
    t, c = np.atleast_2d(t), np.atleast_2d(c)
    pt, pc = (t > 0).mean(1), (c > 0).mean(1)
    mt = t.sum(1) / (t > 0).sum(1)
    mc = c.sum(1) / (c > 0).sum(1)
    return np.column_stack([t.mean(1) - c.mean(1), t.mean(1) / c.mean(1), pt / pc, mt / mc])


DECOMP_NAMES = ["diff", "revenue_ratio", "buyer_ratio", "basket_ratio"]


def bootstrap_decomposition(h, rng):
    c = h.loc[h.segment == CONTROL, "spend"].to_numpy()
    out = {}
    for i, arm in enumerate(EMAILS):
        t = h.loc[h.segment == arm, "spend"].to_numpy()
        obs = decomposition_stats(t, c)[0]
        reps = st.bootstrap_two_sample(decomposition_stats, t, c, B=B, rng=rng)
        res = {}
        for j, name in enumerate(DECOMP_NAMES):
            lo, hi = st.percentile_ci(reps[:, j])
            res[name] = {"obs": float(obs[j]), "lo": lo, "hi": hi,
                         "se_boot": float(reps[:, j].std(ddof=1))}
        # share of the log revenue lift explained by more buyers
        share = np.log(reps[:, 2]) / np.log(reps[:, 1])
        res["buyer_share"] = {"obs": float(np.log(obs[2]) / np.log(obs[1])),
                              "lo": st.percentile_ci(share)[0], "hi": st.percentile_ci(share)[1]}
        res["welch_se"] = float(st.welch_t(t, c)["se"])
        res["reps"] = reps            # kept in memory for figures only
        out[arm] = res
    return out


# ---------------------------------------------------------------------------
# Concept 2: Bayesian Beta-Binomial inference
# ---------------------------------------------------------------------------
PRIORS = {"Uniform Beta(1,1)": (1.0, 1.0),
          "Jeffreys Beta(0.5,0.5)": (0.5, 0.5),
          # 'a typical email converts ~1%' prior worth 200 customers
          "Informative Beta(2,198)": (2.0, 198.0),
          # sceptical: every arm's prior centred at the control rate (~0.57%),
          # worth 5,000 customers, i.e. a prior belief of 'no email effect'
          "Sceptical Beta(29,4971)": (29.0, 4971.0)}


def bayes_arms(h, rng, prior=(1.0, 1.0)):
    """Posterior for each arm's conversion probability theta_arm."""
    post = {}
    for arm in ps.ARMS:
        d = h[h.segment == arm]
        a, b = st.beta_posterior(int(d.conversion.sum()), len(d), *prior)
        post[arm] = {"a": a, "b": b, "n": len(d), "h": int(d.conversion.sum()),
                     **{k: float(v) for k, v in st.beta_summary(a, b).items()}}
    comps = {}
    for x, y in [(MENS, CONTROL), (WOMENS, CONTROL), (MENS, WOMENS)]:
        pg, diff = st.prob_greater((post[x]["a"], post[x]["b"]), (post[y]["a"], post[y]["b"]), M=M, rng=rng)
        lo, hi = np.quantile(diff, [0.025, 0.975])
        comps[f"{x} > {y}"] = {"prob": pg, "diff_mean": float(diff.mean()),
                              "diff_lo": float(lo), "diff_hi": float(hi)}
    return post, comps


def bayes_prior_sensitivity(h, rng):
    out = {}
    for name, pr in PRIORS.items():
        _, comps = bayes_arms(h, rng, prior=pr)
        out[name] = {k: round(v["prob"], 4) for k, v in comps.items()}
    return out


# ---------------------------------------------------------------------------
# Concept 3: logistic regression for "for whom"
# ---------------------------------------------------------------------------
GROUPS = ["Men's only", "Women's only", "Both"]


def logistic_design(h, interactions=True):
    """Columns of X for logit P(buy) = x^T beta.

    Baseline customer: bought both kinds of merchandise, got no email, phone channel.
    Main effects: men's email M, women's email W, past group (men's only, women's only),
    new customer, log(1 + past-year spend), recency, web / multichannel buyer.
    Interactions M x group and W x group let the email effect differ by past purchases.
    """
    M_ = (h.segment == MENS).astype(float).to_numpy()
    W_ = (h.segment == WOMENS).astype(float).to_numpy()
    mo = (h.past == "Men's only").astype(float).to_numpy()
    wo = (h.past == "Women's only").astype(float).to_numpy()
    cols = {"intercept": np.ones(len(h)), "men's email": M_, "women's email": W_,
            "past: men's only": mo, "past: women's only": wo,
            "new customer": h.newbie.to_numpy(float),
            "log(1 + past spend)": np.log1p(h.history.to_numpy(float)),
            "recency (months)": h.recency.to_numpy(float),
            "channel: web": (h.channel == "Web").astype(float).to_numpy(),
            "channel: multichannel": (h.channel == "Multichannel").astype(float).to_numpy()}
    if interactions:
        cols.update({"men's email x men's only": M_ * mo, "men's email x women's only": M_ * wo,
                     "women's email x men's only": W_ * mo, "women's email x women's only": W_ * wo})
    return list(cols), np.column_stack(list(cols.values()))


def logistic_analysis(h, rng, draws=4000):
    names, X = logistic_design(h)
    y = h.conversion.to_numpy(float)
    fit = st.logistic_fit(X, y)
    names0, X0 = logistic_design(h, interactions=False)
    fit0 = st.logistic_fit(X0, y)
    aic = {"with interactions": -2 * fit["loglik"] + 2 * len(names),
           "no interactions": -2 * fit0["loglik"] + 2 * len(names0)}
    coef = [{"term": n, "beta": float(b), "se": float(s_), "odds_ratio": float(np.exp(b)),
             "or_lo": float(np.exp(b - 1.96 * s_)), "or_hi": float(np.exp(b + 1.96 * s_)),
             "z": float(b / s_)} for n, b, s_ in zip(names, fit["beta"], fit["se"])]
    # Average predicted P(buy) for each past group if everyone in it got arm a:
    # set the email columns, keep each customer's own features, average (standardization).
    sims = rng.multivariate_normal(fit["beta"], fit["cov"], size=draws)   # Monte Carlo
    pred = []
    for g in GROUPS:
        d = h[h.past == g]
        out = {}
        for arm in ps.ARMS:
            dd = d.copy()
            dd["segment"] = arm
            _, Xg = logistic_design(dd)
            p_hat = float(st.logistic_predict(Xg, fit["beta"]).mean())
            p_sim = np.array([st.logistic_predict(Xg, b).mean() for b in sims[:400]])
            out[arm] = (p_hat, p_sim)
        for arm in ps.ARMS:
            lift = out[arm][1] - out[CONTROL][1]
            pred.append({"group": g, "arm": arm, "n": int(len(d)),
                         "p": out[arm][0], "p_lo": float(np.quantile(out[arm][1], .025)),
                         "p_hi": float(np.quantile(out[arm][1], .975)),
                         "lift": out[arm][0] - out[CONTROL][0],
                         "lift_lo": float(np.quantile(lift, .025)), "lift_hi": float(np.quantile(lift, .975)),
                         "prob_lift_pos": float((lift > 0).mean())})
    return {"coef": coef, "loglik": fit["loglik"], "iterations": fit["iterations"],
            "aic": aic, "n": int(len(y)), "pred": pred, "names": names,
            "beta": fit["beta"].tolist(), "cov": fit["cov"].tolist()}


def logistic_holdout(h, rng, test_share=0.3):
    """Does the logistic model predict customers it has not seen? Fit on a random 70% of customers,
    predict the other 30%, and compare with the simplest baseline: "nobody buys" (equivalently, every
    customer gets the overall buying rate). Accuracy cannot separate the two because buying is rare
    (about 1%), so we also report log-loss, AUC, and precision / recall for the top 10% of scores.
    """
    names, X = logistic_design(h)
    y = h.conversion.to_numpy(float)
    idx = rng.permutation(len(y))
    n_te = int(round(test_share * len(y)))
    te, tr = idx[:n_te], idx[n_te:]
    fit = st.logistic_fit(X[tr], y[tr])
    p = st.logistic_predict(X[te], fit["beta"])
    base = np.full(n_te, y[tr].mean())                       # constant prediction: the training buying rate
    prec, rec = st.precision_recall_at_top(y[te], p, 0.10)
    yhat = p >= 0.5
    return {"n_train": int(len(tr)), "n_test": int(n_te), "buyers_test": int(y[te].sum()),
            "base_rate_test": float(y[te].mean()), "max_predicted_p": float(p.max()),
            "accuracy_model": float((yhat == y[te]).mean()), "accuracy_baseline": float((y[te] == 0).mean()),
            "n_predicted_buyers": int(yhat.sum()),
            "logloss_model": st.log_loss(y[te], p), "logloss_baseline": st.log_loss(y[te], base),
            "auc_model": st.auc_score(y[te], p), "auc_baseline": 0.5,
            "top10_precision": prec, "top10_recall": rec, "top10_lift": float(prec / y[te].mean())}


def sequential_updating(h, rng, arm=MENS, steps=60):
    """processing customers one batch at a time gives the same final
    posterior as all at once. Records P(theta_arm > theta_control) as data arrive."""
    t = rng.permutation(h.loc[h.segment == arm, "conversion"].to_numpy())
    c = rng.permutation(h.loc[h.segment == CONTROL, "conversion"].to_numpy())
    n = min(len(t), len(c))
    checkpoints = np.unique(np.geomspace(50, n, steps).astype(int))
    out = []
    for k in checkpoints:
        pt = st.beta_posterior(int(t[:k].sum()), k)
        pc = st.beta_posterior(int(c[:k].sum()), k)
        pg, _ = st.prob_greater(pt, pc, M=40_000, rng=rng)
        out.append({"n": int(k), "prob": pg, "a_t": pt[0], "b_t": pt[1], "a_c": pc[0], "b_c": pc[1]})
    return out


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------
def fig_funnel(h):
    ps.apply()
    fig, axes = ps.subplots(1, 3, figsize=(10.5, 3.4))
    metrics = [("visit", "Visited site (%)", 100), ("conversion", "Bought something (%)", 100),
               ("spend", "Revenue per customer ($)", 1)]
    for ax, (col, title, scale) in zip(axes, metrics):
        for i, arm in enumerate(ps.ARMS):
            x = h.loc[h.segment == arm, col].to_numpy() * scale
            m, se = x.mean(), x.std(ddof=1) / np.sqrt(len(x))
            ax.bar(i, m, color=ps.ARM_COLORS[arm], width=0.62)
            ax.errorbar(i, m, yerr=1.96 * se, color=ps.INK, capsize=4, lw=1.3)
            ax.text(i, m + 1.96 * se, f"{m:.2f}" if scale == 1 else f"{m:.2f}%",
                    ha="center", va="bottom", fontsize=(11.5 if ps.SLIDES else 9), color=ps.INK)
        ax.set_xticks(range(3), ["No email", "Men's", "Women's"])
        ax.set_title(title)
        ax.grid(axis="x", visible=False)
        ax.set_ylim(0, ax.get_ylim()[1] * 1.12)
    if not ps.SLIDES:
        fig.suptitle("Both emails lift visits, purchases and revenue (bars: 95% CI for the mean)",
                     x=0.01, ha="left", fontsize=11, color=ps.INK2)
    fig.tight_layout()
    ps.save(fig, FIG / "H1_funnel")


def fig_spend_distribution(h):
    ps.apply()
    fig, axes = ps.subplots(1, 2, figsize=(10.5, 3.4), gridspec_kw={"width_ratios": [1, 1.6]})
    ax = axes[0]
    zero = [(h.loc[h.segment == a, "spend"] == 0).mean() * 100 for a in ps.ARMS]
    ax.bar(range(3), zero, color=[ps.ARM_COLORS[a] for a in ps.ARMS], width=0.62)
    for i, z in enumerate(zero):
        ax.text(i, z, f"{z:.2f}%", ha="center", va="bottom", fontsize=(11.5 if ps.SLIDES else 9))
    ax.set_ylim(95, 100.2)
    ax.set_xticks(range(3), ["No email", "Men's", "Women's"])
    ax.set_title("Customers who spent $0")
    ax.grid(axis="x", visible=False)
    ax = axes[1]
    for a in ps.ARMS:
        x = np.sort(h.loc[(h.segment == a) & (h.spend > 0), "spend"].to_numpy())
        ecdf = np.arange(1, len(x) + 1) / len(x)
        ax.step(x, ecdf, where="post", color=ps.ARM_COLORS[a],
                label=f"{ps.ARM_LABELS[a]} (n = {len(x)} buyers)")
    ax.set_xscale("log")
    ax.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax.set_xticks([29.99, 50, 100, 200, 499], ["$29.99\nfloor", "$50", "$100", "$200", "$499\ncap"])
    ax.set_xlabel("Spend among buyers (log scale)")
    ax.set_ylabel("Share of buyers spending $\\leq$ x")
    ax.set_title("Among buyers: skewed spend, same distribution in every arm")
    ax.legend(fontsize=(11 if ps.SLIDES else 8.5), loc="lower right")
    fig.tight_layout()
    ps.save(fig, FIG / "H2_spend_distribution")


def fig_spend_robustness(h, robust):
    """Backup figure: spending of every buyer by group (left) and the revenue lift after removing or
    capping the biggest orders (right)."""
    ps.apply()
    fig, axes = ps.subplots(1, 2, figsize=(10.5, 3.9), gridspec_kw={"width_ratios": [1.1, 1.3]})
    ax = axes[0]
    rng = np.random.default_rng(0)                                     # jitter only, no effect on results
    for i, a in enumerate(ps.ARMS):
        x = h.loc[(h.segment == a) & (h.spend > 0), "spend"].to_numpy()
        ax.scatter(i + rng.uniform(-0.28, 0.28, len(x)), x, s=7, alpha=0.45, color=ps.ARM_COLORS[a], linewidths=0)
        ax.plot([i - 0.33, i + 0.33], [x.mean()] * 2, color="black", lw=2)
        ax.text(i, x.mean() + 14, f"${x.mean():.0f}", ha="center", va="bottom", fontsize=(10 if ps.SLIDES else 8), fontweight="bold",
                bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.85))
    ax.axhline(499, color="0.5", ls="--", lw=1)
    ax.set_ylim(0, 540)
    labs = [f"{n}\n{int(((h.segment == a) & (h.spend > 0)).sum())} buyers"
            for a, n in zip(ps.ARMS, ["No email", "Men's", "Women's"])]
    ax.set_xticks(range(3), labs)
    ax.tick_params(axis="x", labelsize=(10 if ps.SLIDES else 8.5))
    ax.set_ylabel("Spend per buyer ($)")
    ax.set_title("Spend of every buyer")
    ax.grid(axis="x", visible=False)
    ax = axes[1]
    keys = ["all data", "drop top 10 each", "drop top 25 each", "cap at $200", "cap at $100"]
    y = np.arange(len(keys))[::-1]
    for j, (arm, off) in enumerate([(MENS, 0.18), (WOMENS, -0.18)]):
        v = [robust[arm][k] for k in keys]
        ax.barh(y + off, v, height=0.34, color=ps.ARM_COLORS[arm], label=ps.ARM_LABELS[arm])
        for yy, vv in zip(y + off, v):
            ax.text(vv + 0.01, yy, f"${vv:.2f}", va="center", fontsize=(10.5 if ps.SLIDES else 8))
    ax.set_yticks(y, keys)
    ax.set_xlim(0, 0.98)
    ax.set_xticks([0, 0.25, 0.5, 0.75])
    ax.set_xlabel("Lift per customer vs no email ($)")
    ax.set_title("Lift without the biggest orders")
    ax.grid(axis="y", visible=False)
    fig.legend(*ax.get_legend_handles_labels(), loc="upper right", ncol=2, frameon=False, fontsize=(10.5 if ps.SLIDES else 8))
    fig.tight_layout(rect=(0, 0, 1, 0.9))
    ps.save(fig, FIG / "H8_spend_robustness")


def fig_posteriors(post):
    ps.apply()
    fig, ax = ps.subplots(figsize=(8.5, 3.6), slide_scale=(0.82, 1.0))
    grid = np.linspace(0.003, 0.016, 1200)
    for arm in ps.ARMS:
        p = post[arm]
        dens = stats.beta.pdf(grid, p["a"], p["b"])
        ax.fill_between(grid * 100, dens, color=ps.ARM_COLORS[arm], alpha=0.18, lw=0)
        ax.plot(grid * 100, dens, color=ps.ARM_COLORS[arm], lw=2)
        k = np.argmax(dens)
        ax.text(grid[k] * 100, dens[k] * 1.03,
                (f"{ps.ARM_LABELS[arm]}" if ps.SLIDES else
                 f"{ps.ARM_LABELS[arm]}\nBeta({p['a']:.0f}, {p['b']:,.0f})"),
                ha="center", va="bottom", fontsize=(11.5 if ps.SLIDES else 9), color=ps.INK)
    ax.set_xlabel(r"Conversion probability $\theta$ (%)")
    ax.set_ylabel(r"Posterior density $p(\theta\mid\mathbf{x})$")
    ax.set_ylim(0, ax.get_ylim()[1] * 1.28)
    if not ps.SLIDES:
        ax.set_title("Posterior conversion rates, uniform Beta(1,1) prior")
    fig.tight_layout()
    ps.save(fig, FIG / "H3_posteriors")


def fig_decomposition(boot):
    ps.apply()
    fig, ax = ps.subplots(figsize=(8.5, 3.6), slide_scale=(0.78, 1.15))
    labels = {"revenue_ratio": "Revenue per customer", "buyer_ratio": "Buyers (conversion)",
              "basket_ratio": "Basket (spend per buyer)"}
    y = 0
    yt, yl = [], []
    for arm in EMAILS:
        for key in ["revenue_ratio", "buyer_ratio", "basket_ratio"]:
            r = boot[arm][key]
            ax.plot([r["lo"], r["hi"]], [y, y], color=ps.ARM_COLORS[arm], lw=3, solid_capstyle="round")
            ax.plot(r["obs"], y, "o", ms=8, color=ps.ARM_COLORS[arm], mec="white", mew=2)
            ax.text(r["hi"] + 0.05, y, f"{r['obs']:.2f}  [{r['lo']:.2f}, {r['hi']:.2f}]",
                    va="center", fontsize=(11 if ps.SLIDES else 8.5), color=ps.INK)
            yt.append(y)
            yl.append(f"{'Men' if arm == MENS else 'Women'}'s: {key.split('_')[0]}" if ps.SLIDES
                      else f"{'Men' if arm == MENS else 'Women'}'s email: {labels[key]}")
            y -= 1
        y -= 0.6
    ax.axvline(1, color=ps.INK2, lw=1, ls="--")
    ax.set_yticks(yt, yl, fontsize=(11.5 if ps.SLIDES else 9))
    ax.set_xlabel("Ratio email / control  (1 = no effect)")
    ax.set_xlim(0.6, 3.6)
    ax.grid(axis="y", visible=False)
    if not ps.SLIDES:
        ax.set_title(f"Revenue lift = buyer effect x basket effect (bootstrap 95% CIs, B = {B:,})")
    fig.tight_layout()
    ps.save(fig, FIG / "H4_decomposition")


def fig_heterogeneity(logit):
    """Predicted P(buy) by past purchases and email, from the logistic model."""
    ps.apply()
    fig, ax = ps.subplots(figsize=(8.5, 3.6), slide_scale=(1.0, 1.3))
    x0 = 0
    for gi, g in enumerate(GROUPS):
        for ai, arm in enumerate(ps.ARMS):
            r = next(r for r in logit["pred"] if r["group"] == g and r["arm"] == arm)
            x = gi * 4 + ai
            ax.bar(x, r["p"] * 100, color=ps.ARM_COLORS[arm], width=0.85)
            ax.errorbar(x, r["p"] * 100, yerr=[[100 * (r["p"] - r["p_lo"])], [100 * (r["p_hi"] - r["p"])]],
                        color=ps.INK, capsize=3, lw=1.2)
        ax.text(gi * 4 + 1, -0.17, {"Men's only": "Bought men's only", "Women's only": "Bought women's only",
                                    "Both": "Bought both"}[g], ha="center", va="top", fontsize=(12 if ps.SLIDES else 9.5),
                fontweight="bold")
    ax.set_xticks([])
    ax.set_ylabel("Predicted chance of buying (%)")
    from matplotlib.patches import Patch
    ax.legend(handles=[Patch(color=ps.ARM_COLORS[a], label=l) for a, l in
                       zip(ps.ARMS, ["No email", "Men's email", "Women's email"])], frameon=False, loc="upper left")
    ax.set_ylim(0, None)
    if not ps.SLIDES:
        ax.set_title("Logistic regression: the women's email does little for men's-only buyers", pad=10)
    fig.tight_layout()
    ps.save(fig, FIG / "H5_heterogeneity")


def fig_bootstrap_vs_clt(boot):
    ps.apply()
    fig, axes = ps.subplots(1, 2, figsize=(10.5, 3.3), slide_scale=(1.0, 1.15))
    for ax, arm in zip(axes, EMAILS):
        reps = boot[arm]["reps"][:, 0]
        ax.hist(reps, bins=60, density=True, color=ps.ARM_COLORS[arm], alpha=0.55)
        g = np.linspace(reps.min(), reps.max(), 300)
        d = boot[arm]["diff"]["obs"]
        ax.plot(g, stats.norm.pdf(g, d, boot[arm]["welch_se"]), color=ps.INK, lw=1.8,
                label=f"Normal, Welch SE = {boot[arm]['welch_se']:.3f}")
        ax.set_title(f"{ps.ARM_LABELS[arm]} minus control" if ps.SLIDES else
                     f"{ps.ARM_LABELS[arm]} minus control: bootstrap SE = {boot[arm]['diff']['se_boot']:.3f}")
        ax.set_xlabel(r"$\bar X_T^{*}-\bar X_C^{*}$  (\$ per customer)")
        ax.legend(fontsize=(11 if ps.SLIDES else 8.5), loc="upper left")
    fig.tight_layout()
    ps.save(fig, FIG / "H6_bootstrap_vs_clt")


def fig_sequential(seq):
    ps.apply()
    fig, ax = ps.subplots(figsize=(8.5, 3.0))
    n = [s["n"] for s in seq]
    ax.plot(n, [s["prob"] for s in seq], color=ps.BLUE)
    ax.axhline(0.95, color=ps.INK2, lw=1, ls="--")
    ax.text(n[-1], 0.90, "0.95", ha="right", va="top", fontsize=(11 if ps.SLIDES else 8.5), color=ps.INK2)
    ax.set_xscale("log")
    ax.set_xlabel("Customers observed per arm")
    ax.set_ylabel(r"$P(\theta_{\mathrm{men}} > \theta_{\mathrm{ctrl}} \mid \mathrm{data})$")
    ax.set_ylim(0, 1.03)
    ax.set_title("Sequential Bayesian updating: evidence accumulates as customers arrive")
    fig.tight_layout()
    ps.save(fig, FIG / "H7_sequential")


# ---------------------------------------------------------------------------
# ---------------------------------------------------------------------------
# Foundations: the probability model behind the experiment, estimation, testing
# ---------------------------------------------------------------------------
def foundations(h, rng):
    """Everything 'before' the headline tests, computed on the same data.

    * Each customer's purchase is a Bernoulli(theta) trial; buyers per arm ~ Binomial(n, theta),
      E = n theta, SD = sqrt(n theta (1 - theta)); rare events -> Poisson(n theta); large n -> Gaussian.
      Customers until the first buyer ~ Geometric(theta), mean 1 / theta.
    * Multiplication rule and Bayes' rule on the visit -> buy funnel.
    * Markov and Chebyshev bounds against the real tail of spend; law of large numbers.
    * Basket size: method of moments vs maximum likelihood for a Gamma model; parametric vs
      nonparametric bootstrap standard errors.
    * Conversion MLE: Fisher information, Cramér–Rao bound, asymptotic normal CI vs Beta posterior;
      MAP vs MLE early in the experiment.
    * Type II error: power and required sample size.
    * Bayesian hypothesis test: same conversion rate vs different (Bayes factor).
    * Coverage of the 95% CI for mean spend, by simulation from the observed data.
    """
    from scipy import stats as ss
    out = {}
    pr = {}
    for arm in ps.ARMS:
        d = h[h.segment == arm]
        n, k = len(d), int(d.conversion.sum())
        th = k / n
        nv = int(d.visit.sum()); kv = int(d.loc[d.visit == 1, "conversion"].sum())
        pr[arm] = {"n": n, "buyers": k, "theta": th, "mean": n * th, "sd_binom": float(np.sqrt(n * th * (1 - th))),
                   "sd_poisson": float(np.sqrt(n * th)), "geom_mean": 1 / th,
                   "p_none_first_100": float((1 - th) ** 100),
                   "p_visit": nv / n, "p_buy_given_visit": kv / nv,
                   "se_mle": float(np.sqrt(st.cramer_rao_bernoulli(th, n))),
                   "ci_lo": th - 1.96 * np.sqrt(th * (1 - th) / n), "ci_hi": th + 1.96 * np.sqrt(th * (1 - th) / n),
                   "fisher": st.bernoulli_fisher_info(th)}
        post = st.beta_posterior(k, n, 1, 1)
        a_, b_ = post
        pr[arm]["post_sd"] = float(np.sqrt(a_ * b_ / ((a_ + b_) ** 2 * (a_ + b_ + 1))))   # Beta variance, closed form
        pr[arm]["binom_pmf_at_obs"] = float(ss.binom.pmf(k, n, th))
        pr[arm]["poisson_pmf_at_obs"] = float(ss.poisson.pmf(k, n * th))
    out["arms"] = pr
    tot_buy = sum(pr[a]["buyers"] for a in ps.ARMS)
    out["bayes_rule"] = {a: pr[a]["buyers"] / tot_buy for a in ps.ARMS}          # P(arm | bought)
    out["p_arm"] = {a: pr[a]["n"] / len(h) for a in ps.ARMS}

    # Tails of spend (all 64,000 customers, spend >= 0)
    x = h.spend.to_numpy()
    mu, sd = float(x.mean()), float(x.std())
    out["tails"] = {"mean": mu, "sd": sd,
                    "markov": [{"a": a, "bound": st.markov_bound(mu, a), "actual": float((x >= a).mean())} for a in (10, 50, 100, 250)],
                    "chebyshev": [{"k": k, "bound": st.chebyshev_bound(sd, k), "actual": float((np.abs(x - mu) >= k * sd).mean())} for k in (2, 3, 5, 10)]}
    # Law of large numbers: running mean of spend in a random order
    order = rng.permutation(len(x))
    cm = np.cumsum(x[order]) / np.arange(1, len(x) + 1)
    pts = np.unique(np.round(np.geomspace(5, len(x), 80)).astype(int))
    out["lln"] = {"n": pts.tolist(), "mean": cm[pts - 1].round(4).tolist(), "mu": mu, "sd": sd}

    # Basket: Gamma model by MoM and MLE; bootstrap SEs of the mean basket
    b = h.loc[h.spend > 0, "spend"].to_numpy()
    k_m, s_m = st.gamma_mom(b)
    k_l, s_l = st.gamma_mle(b)
    nb = len(b)
    par = st.parametric_bootstrap(lambda r: r.gamma(k_l, s_l, nb), np.mean, B=4000, rng=rng)
    nonpar = np.array([rng.choice(b, nb).mean() for _ in range(4000)])
    par_med = st.parametric_bootstrap(lambda r: r.gamma(k_l, s_l, nb), np.median, B=2000, rng=rng)
    nonpar_med = np.array([np.median(rng.choice(b, nb)) for _ in range(2000)])
    grid = np.linspace(0, 520, 131)
    out["basket"] = {"n": nb, "mean": float(b.mean()), "sd": float(b.std(ddof=1)), "median": float(np.median(b)),
                     "mom": {"k": k_m, "s": s_m, "loglik": st.gamma_loglik(b, k_m, s_m)},
                     "mle": {"k": k_l, "s": s_l, "loglik": st.gamma_loglik(b, k_l, s_l)},
                     "se_formula": float(b.std(ddof=1) / np.sqrt(nb)),
                     "se_param": float(par.std(ddof=1)), "se_nonparam": float(nonpar.std(ddof=1)),
                     "se_median_param": float(par_med.std(ddof=1)), "se_median_nonparam": float(nonpar_med.std(ddof=1)),
                     "hist_edges": grid.tolist(), "hist": np.histogram(b, bins=grid, density=True)[0].round(6).tolist(),
                     "values": np.sort(b).round(2).tolist()}

    # Type II error / power for the conversion comparisons we actually ran
    pc, pm, pw = pr[CONTROL]["theta"], pr[MENS]["theta"], pr[WOMENS]["theta"]
    n_arm = pr[CONTROL]["n"]
    ngrid = np.unique(np.round(np.geomspace(500, 200_000, 60)).astype(int))
    out["power"] = {"n_arm": n_arm,
                    "men_vs_control": {"power": st.power_two_proportions(pc, pm, n_arm), "n80": st.n_for_power(pc, pm)},
                    "women_vs_control": {"power": st.power_two_proportions(pc, pw, n_arm), "n80": st.n_for_power(pc, pw)},
                    "men_vs_women": {"power": st.power_two_proportions(pw, pm, n_arm), "n80": st.n_for_power(pw, pm)},
                    "grid": ngrid.tolist(),
                    "curve_mc": [st.power_two_proportions(pc, pm, int(n)) for n in ngrid],
                    "curve_mw": [st.power_two_proportions(pw, pm, int(n)) for n in ngrid]}

    # Bayesian hypothesis tests (same vs different conversion rate)
    pairs = {"men_vs_women": (MENS, WOMENS), "women_vs_control": (WOMENS, CONTROL), "men_vs_control": (MENS, CONTROL)}
    out["bayes_test_priors"] = {
        name: {pk: {nm: st.bayes_test_same_vs_different(pr[x]["buyers"], pr[x]["n"], pr[y]["buyers"], pr[y]["n"], a=a_, b=b_)["p_diff"]
                    for nm, (x, y) in pairs.items()}
               for pk, (a_, b_) in {"uniform Beta(1,1)": (1, 1), "realistic Beta(1,99)": (1, 99)}.items()}
        for name in ["p_diff"]}["p_diff"]
    out["bayes_test"] = {
        "men_vs_women": st.bayes_test_same_vs_different(pr[MENS]["buyers"], pr[MENS]["n"], pr[WOMENS]["buyers"], pr[WOMENS]["n"]),
        "women_vs_control": st.bayes_test_same_vs_different(pr[WOMENS]["buyers"], pr[WOMENS]["n"], pr[CONTROL]["buyers"], pr[CONTROL]["n"]),
        "men_vs_control": st.bayes_test_same_vs_different(pr[MENS]["buyers"], pr[MENS]["n"], pr[CONTROL]["buyers"], pr[CONTROL]["n"])}

    # MAP vs MLE early on: the first customers of the men's arm (random order)
    m = h.loc[h.segment == MENS, "conversion"].to_numpy()[rng.permutation(pr[MENS]["n"])]
    a0, b0 = 29.0, 4971.0                 # prior centred on the no-email rate, worth 5,000 customers
    early = []
    for n_ in (50, 200, 1000, 5000, 21307):
        k_ = int(m[:n_].sum())
        aa, bb = st.beta_posterior(k_, n_, a0, b0)
        early.append({"n": n_, "k": k_, "mle": k_ / n_, "map": st.beta_map(aa, bb), "post_mean": aa / (aa + bb)})
    out["map_vs_mle"] = {"prior": [a0, b0], "rows": early}

    # Coverage of the CLT 95% CI for mean spend, sampling from the observed control data
    c = h.loc[h.segment == CONTROL, "spend"].to_numpy()
    true = c.mean()
    cov = {}
    for n_ in (200, 1000, 5000, 20000):
        hit = 0
        for _ in range(800):
            s_ = rng.choice(c, n_)
            half = 1.96 * s_.std(ddof=1) / np.sqrt(n_)
            hit += abs(s_.mean() - true) <= half
        cov[str(n_)] = hit / 800
    out["coverage"] = cov
    return out


def main():
    global FIG
    FIG.mkdir(parents=True, exist_ok=True)
    RES.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(SEED)
    h = load()

    arms = {}
    for arm in ps.ARMS:
        d = h[h.segment == arm]
        buyers = d[d.spend > 0]
        arms[arm] = {"n": len(d), "visit_rate": float(d.visit.mean()),
                     "conv_rate": float(d.conversion.mean()), "conversions": int(d.conversion.sum()),
                     "revenue_per_customer": float(d.spend.mean()),
                     "basket": float(buyers.spend.mean()), "basket_median": float(buyers.spend.median()),
                     "n_at_cap": int((d.spend >= 499).sum()),
                     "n_at_floor": int((buyers.spend.round(2) == 29.99).sum())}

    balance = randomization_check(h)
    welch = welch_family(h)
    type1 = type1_demo(h, rng)
    robust = spend_robustness(h)
    holdout = logistic_holdout(h, np.random.default_rng(SEED + 2))   # own stream: other numbers unchanged
    multi = many_hypotheses(h, np.random.default_rng(SEED + 1))   # own stream: leaves every other number unchanged
    boot = bootstrap_decomposition(h, rng)
    post, comps = bayes_arms(h, rng)
    sens = bayes_prior_sensitivity(h, rng)
    logit = logistic_analysis(h, rng)
    seq = sequential_updating(h, rng)
    found = foundations(h, rng)

    fig_funnel(h)
    fig_spend_distribution(h)
    fig_posteriors(post)
    fig_decomposition(boot)
    fig_heterogeneity(logit)
    fig_bootstrap_vs_clt(boot)
    fig_sequential(seq)
    fig_spend_robustness(h, robust)

    # second pass: the same figures with larger type for the slides
    main_fig, FIG = FIG, FIG / "slides"
    FIG.mkdir(exist_ok=True)
    ps.SLIDES = True
    fig_funnel(h); fig_posteriors(post); fig_decomposition(boot); fig_heterogeneity(logit)
    fig_bootstrap_vs_clt(boot); fig_sequential(seq); fig_spend_robustness(h, robust)
    ps.SLIDES, FIG = False, main_fig

    boot_json = {arm: {k: v for k, v in r.items() if k != "reps"} for arm, r in boot.items()}
    results = {"seed": SEED, "B": B, "M": M, "arms": arms, "balance_t": balance,
               "max_abs_balance_t": max(abs(v) for v in balance.values()),
               "welch": welch, "type1": type1, "multiple_tests": {k: v for k, v in multi.items() if k != "p"}, "spend_robustness": robust, "logistic_holdout": holdout, "bootstrap": boot_json,
               "posterior": post, "posterior_comparisons": comps,
               "prior_sensitivity": sens,
               "logistic": {k: v for k, v in logit.items() if k not in ("cov",)},
               "foundations": {k: v for k, v in found.items() if k not in ("basket",)} | {"basket": {k: v for k, v in found["basket"].items() if k != "values"}}}
    (RES / "hillstrom_results.json").write_text(json.dumps(results, indent=2))

    # compact data for the interactive explorer (counts only: no individual records)
    inter = {"arms": {a: {"n": arms[a]["n"], "h": arms[a]["conversions"],
                          "revenue": arms[a]["revenue_per_customer"], "basket": arms[a]["basket"]}
                      for a in ps.ARMS},
             "groups": {g: {a: {"n": int(((h.past == g) & (h.segment == a)).sum()),
                                "h": int(h.loc[(h.past == g) & (h.segment == a), "conversion"].sum())}
                            for a in ps.ARMS} for g in ["Men's only", "Women's only", "Both"]},
             "sequential": [{"n": q["n"], "prob": round(q["prob"], 4)} for q in seq],
             # buyers' spend amounts per arm (non-buyers spent $0): enough for an exact
             # nonparametric bootstrap in the browser, with no customer-level records
             "buyer_spend": {a: np.round(np.sort(h.loc[(h.segment == a) & (h.spend > 0), "spend"].to_numpy()), 2).tolist()
                             for a in ps.ARMS},
             "foundations": found,
             "multiple_tests": multi, "spend_robustness": robust,
             "logistic": {"names": logit["names"], "beta": logit["beta"], "pred": logit["pred"],
                          "channel_mean": {"web": float((h.channel == "Web").mean()),
                                           "multi": float((h.channel == "Multichannel").mean())}},
             "results": {"welch": [{k: r[k] for k in ("comparison", "diff", "se", "t", "p", "primary")} for r in welch],
                         "decomp": {a: {k: boot_json[a][k] for k in ("revenue_ratio", "buyer_ratio", "basket_ratio", "buyer_share")}
                                    for a in EMAILS}}}
    (ROOT / "interactive" / "hillstrom_data.json").write_text(json.dumps(inter))

    # console summary
    print("Arms:", json.dumps(arms, indent=1))
    print("max |balance t| =", results["max_abs_balance_t"])
    for r in welch:
        print(f"{r['comparison']}: diff={r['diff']:.3f} SE={r['se']:.3f} T={r['t']:.2f} "
              f"p={r['p']:.2e}")
    print("type I:", type1)
    for arm in EMAILS:
        b = boot_json[arm]
        print(arm, {k: (round(v['obs'], 3), round(v['lo'], 3), round(v['hi'], 3))
                    for k, v in b.items() if isinstance(v, dict)},
              "welchSE", round(b["welch_se"], 4), "bootSE", round(b["diff"]["se_boot"], 4))
    print(json.dumps(comps, indent=1))
    print(json.dumps(sens, indent=1))
    for c in logit["coef"]:
        print(f"  {c['term']:32s} OR={c['odds_ratio']:.3f} [{c['or_lo']:.3f},{c['or_hi']:.3f}] z={c['z']:.2f}")
    print("AIC", logit["aic"])
    print(json.dumps({k: v for k, v in found.items() if k not in ("lln", "basket", "power")}, indent=1)[:3000])
    print({k: v for k, v in found["basket"].items() if k not in ("hist", "hist_edges", "values")})
    print({k: v for k, v in found["power"].items() if k not in ("grid", "curve_mc", "curve_mw")})
    for r in logit["pred"]:
        print(r["group"], r["arm"], round(100 * r["p"], 3), round(100 * r["lift"], 3), round(r["prob_lift_pos"], 3))

if __name__ == "__main__":
    main()
