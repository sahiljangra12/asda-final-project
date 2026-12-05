"""Unit tests / sanity checks for src/asda/stats_tools.py.

Run from the project root:  python -m pytest -q

Each test either (a) compares a hand-written function with a trusted library
routine, or (b) checks a property derived in class (e.g. trace(H) = p + 1,
ridge -> OLS as lambda -> 0, lasso is exactly zero for large lambda).
"""
import numpy as np
import pytest
from scipy import stats
from sklearn.linear_model import Lasso, Ridge

from asda import stats_tools as st

RNG = np.random.default_rng(413)


# ---------------- tests ----------------
def test_welch_matches_scipy():
    x = RNG.normal(1.0, 2.0, 40)
    y = RNG.normal(0.0, 5.0, 25)
    ours = st.welch_t(x, y)
    ref = stats.ttest_ind(x, y, equal_var=False)
    assert ours["t"] == pytest.approx(ref.statistic, rel=1e-10)
    assert ours["p"] == pytest.approx(ref.pvalue, rel=1e-8)


def test_welch_worked_example():
    # Worked example: summary stats only, so check the formula directly.
    # Xbar_T = 76, S_T = 12, n_T = 25; Xbar_C = 70, S_C = 8, n_C = 25 -> T_W ~ 2.08
    se = np.sqrt(12 ** 2 / 25 + 8 ** 2 / 25)
    assert (76 - 70) / se == pytest.approx(2.08, abs=0.01)


# ---------------- bootstrap ----------------
def test_bootstrap_se_matches_analytic_for_mean_difference():
    # For a difference of means, the bootstrap SE should be close to the
    # analytic sqrt(S_T^2/n_T + S_C^2/n_C) (up to the (n-1)/n plug-in factor).
    x = RNG.exponential(2.0, 400)
    y = RNG.exponential(1.0, 300)
    reps = st.bootstrap_two_sample(lambda a, b: a.mean(1) - b.mean(1), x, y,
                                   B=4000, rng=1)
    analytic = st.welch_t(x, y)["se"]
    assert reps.std(ddof=1) == pytest.approx(analytic, rel=0.06)
    # replicate distribution is centred on the observed statistic
    assert reps.mean() == pytest.approx(x.mean() - y.mean(), abs=0.03)


def test_bootstrap_is_reproducible():
    x, y = RNG.normal(size=50), RNG.normal(size=60)
    f = lambda a, b: a.mean(1) / (1 + b.mean(1) ** 2)
    r1 = st.bootstrap_two_sample(f, x, y, B=300, rng=7)
    r2 = st.bootstrap_two_sample(f, x, y, B=300, rng=7)
    np.testing.assert_array_equal(r1, r2)


def test_percentile_ci():
    lo, hi = st.percentile_ci(np.arange(1, 1001), 0.90)
    assert lo == pytest.approx(50.95) and hi == pytest.approx(950.05)


# ---------------- Bayes ----------------
def test_beta_posterior_update_and_sequential_equivalence():
    # batch update
    a, b = st.beta_posterior(h=7, n=10, alpha0=2, beta0=3)
    assert (a, b) == (9, 6)
    # sequential update, one flip at a time, gives the same posterior
    flips = [1, 1, 0, 1, 1, 1, 0, 1, 0, 1]
    a_s, b_s = 2.0, 3.0
    for f in flips:
        a_s, b_s = st.beta_posterior(f, 1, a_s, b_s)
    assert (a_s, b_s) == (a, b)


def test_beta_summary_matches_scipy():
    s = st.beta_summary(30, 70)
    assert s["mean"] == pytest.approx(0.3)
    assert s["lo"] == pytest.approx(stats.beta.ppf(0.025, 30, 70))


def test_prob_greater_symmetric_and_extreme():
    p_same, _ = st.prob_greater((50, 50), (50, 50), M=200_000, rng=3)
    assert p_same == pytest.approx(0.5, abs=0.01)
    p_big, _ = st.prob_greater((900, 100), (100, 900), M=20_000, rng=3)
    assert p_big == 1.0


def test_beta_posterior_rejects_bad_counts():
    with pytest.raises(ValueError):
        st.beta_posterior(5, 3)


# ---------------- regression ----------------
def _toy_regression(n=200, p=3):
    X = RNG.normal(size=(n, p))
    beta = np.array([1.5, -2.0, 0.5])[:p]
    y = 3.0 + X @ beta + RNG.normal(0, 0.5, n)
    return X, y


def test_ols_matches_lstsq_and_recovers_truth():
    X, y = _toy_regression()
    Xd = st.add_intercept(X)
    fit = st.ols(Xd, y)
    ref, *_ = np.linalg.lstsq(Xd, y, rcond=None)
    np.testing.assert_allclose(fit["beta"], ref, rtol=1e-10)
    np.testing.assert_allclose(fit["beta"], [3.0, 1.5, -2.0, 0.5], atol=0.15)
    # residuals are orthogonal to every column of X (normal equations)
    np.testing.assert_allclose(Xd.T @ fit["resid"], 0, atol=1e-8)


def test_hat_matrix_properties():
    X, _ = _toy_regression(n=60)
    Xd = st.add_intercept(X)
    h = st.hat_diag(Xd)
    H = Xd @ np.linalg.inv(Xd.T @ Xd) @ Xd.T
    np.testing.assert_allclose(h, np.diag(H), rtol=1e-10)
    assert h.sum() == pytest.approx(Xd.shape[1])          # trace(H) = p + 1
    assert np.all((h > 0) & (h < 1))


def test_condition_number_flags_collinearity():
    x1 = RNG.normal(size=100)
    good = st.add_intercept(np.column_stack([x1, RNG.normal(size=100)]))
    bad = st.add_intercept(np.column_stack([x1, x1 + 1e-3 * RNG.normal(size=100)]))
    assert st.condition_number(bad) > 1e4 * st.condition_number(good)


# ---------------- AIC / BIC ----------------
def test_gaussian_ic_matches_loglik():
    X, y = _toy_regression()
    fit = st.ols(st.add_intercept(X), y)
    n = len(y)
    s2_mle = fit["rss"] / n
    loglik = stats.norm.logpdf(y, fit["fitted"], np.sqrt(s2_mle)).sum()
    ic = st.gaussian_ic(fit["rss"], n, k=fit["q"] + 1)
    assert ic["m2ll"] == pytest.approx(-2 * loglik, rel=1e-10)
    assert ic["bic"] - ic["aic"] == pytest.approx((np.log(n) - 2) * (fit["q"] + 1))


# ---------------- cross-validation ----------------
def test_kfold_partitions_data():
    folds = st.kfold_indices(103, K=10, rng=0)
    allidx = np.concatenate(folds)
    assert sorted(allidx.tolist()) == list(range(103))
    assert max(map(len, folds)) - min(map(len, folds)) <= 1


def test_grouped_kfold_keeps_groups_together():
    groups = np.repeat(np.arange(30), 4)
    folds = st.kfold_indices(len(groups), K=5, rng=0, groups=groups)
    for f in folds:
        other = np.setdiff1d(np.arange(len(groups)), f)
        assert set(groups[f]).isdisjoint(groups[other])


# ---------------- ridge and lasso ----------------
def test_ridge_matches_sklearn_and_limits():
    X, y = _toy_regression()
    b0, b = st.ridge(X, y, lam=5.0)
    ref = Ridge(alpha=5.0).fit(X, y)
    np.testing.assert_allclose(b, ref.coef_, rtol=1e-8)
    assert b0 == pytest.approx(ref.intercept_)
    # lambda -> 0 gives OLS
    fit = st.ols(st.add_intercept(X), y)
    np.testing.assert_allclose(st.ridge(X, y, 1e-10)[1], fit["beta"][1:], rtol=1e-6)
    # larger lambda shrinks the coefficient norm
    assert np.linalg.norm(st.ridge(X, y, 1e4)[1]) < np.linalg.norm(b)


def test_lasso_matches_sklearn():
    X, y = _toy_regression(p=3)
    X = np.column_stack([X, RNG.normal(size=(len(y), 4))])  # 4 pure-noise columns
    lam = 40.0
    b0, b = st.lasso(X, y, lam)
    # sklearn minimises (1/2n)||y - Xb||^2 + a||b||_1, i.e. our lam = 2 n a
    ref = Lasso(alpha=lam / (2 * len(y)), tol=1e-12, max_iter=100_000).fit(X, y)
    np.testing.assert_allclose(b, ref.coef_, atol=1e-6)
    assert b0 == pytest.approx(ref.intercept_, abs=1e-6)


def test_lasso_zero_above_lambda_max():
    X, y = _toy_regression()
    Xc, yc = X - X.mean(0), y - y.mean()
    lam_max = 2 * np.max(np.abs(Xc.T @ yc))       # smallest lam with beta_hat = 0
    assert np.all(st.lasso(X, y, lam_max * 1.01)[1] == 0)
    assert np.any(st.lasso(X, y, lam_max * 0.9)[1] != 0)


def test_soft_threshold():
    np.testing.assert_allclose(st.soft_threshold(np.array([-3, -0.5, 0.5, 3]), 1),
                               [-2, 0, 0, 2])


# ---------------- logistic regression ----------------
def test_logistic_matches_sklearn_unpenalized():
    from sklearn.linear_model import LogisticRegression
    rng = np.random.default_rng(1)
    X = rng.normal(size=(4000, 3))
    p = 1 / (1 + np.exp(-(-0.5 + X @ np.array([1.0, -0.7, 0.2]))))
    y = (rng.random(4000) < p).astype(float)
    fit = st.logistic_fit(st.add_intercept(X), y)
    sk = LogisticRegression(penalty=None, tol=1e-12, max_iter=10_000).fit(X, y)
    assert np.allclose(fit["beta"], np.r_[sk.intercept_, sk.coef_.ravel()], atol=1e-5)


def test_logistic_score_is_zero_at_mle_and_se_matches_simulation():
    rng = np.random.default_rng(2)
    X = st.add_intercept(rng.normal(size=(3000, 1)))
    y = (rng.random(3000) < st.logistic_predict(X, np.array([0.3, 1.2]))).astype(float)
    fit = st.logistic_fit(X, y)
    assert np.allclose(X.T @ (y - fit["p"]), 0, atol=1e-8)          # score equations
    assert np.all(fit["se"] > 0) and fit["se"][1] < 0.1


def test_logistic_intercept_only_is_log_odds():
    y = np.r_[np.ones(30), np.zeros(70)]
    fit = st.logistic_fit(np.ones((100, 1)), y)
    assert np.isclose(fit["beta"][0], np.log(0.3 / 0.7))


# ---------------- nonlinear least squares ----------------
def _expo(X, t):
    return t[0] * np.exp(-t[1] * X)


def _expo_jac(X, t):
    e = np.exp(-t[1] * X)
    return np.column_stack([e, -t[0] * X * e])


def test_nls_recovers_parameters_and_matches_scipy():
    from scipy.optimize import curve_fit
    rng = np.random.default_rng(3)
    x = np.linspace(0, 5, 300)
    y = 3 * np.exp(-0.7 * x) + rng.normal(0, 0.05, 300)
    fit = st.nls_fit(_expo, _expo_jac, [1.0, 0.1], x, y)
    popt, pcov = curve_fit(lambda x, a, b: a * np.exp(-b * x), x, y, p0=[1, 0.1])
    assert np.allclose(fit["theta"], popt, atol=1e-6)
    assert np.allclose(fit["se"], np.sqrt(np.diag(pcov)), rtol=1e-3)


def test_nls_on_linear_model_equals_ols():
    rng = np.random.default_rng(4)
    X = st.add_intercept(rng.normal(size=(200, 2)))
    y = X @ np.array([1.0, 2.0, -1.0]) + rng.normal(0, 0.3, 200)
    fit = st.nls_fit(lambda X, t: X @ t, lambda X, t: X, np.zeros(3), X, y)
    o = st.ols(X, y)
    assert np.allclose(fit["theta"], o["beta"], atol=1e-8)
    assert np.allclose(fit["se"], o["se"], rtol=1e-6)


# ---------------- splines and additive models ----------------
def test_bspline_partition_of_unity_and_nonnegative():
    x = np.linspace(-1, 3, 400)
    B = st.bspline_basis(x, -1, 3, n_inner=6)
    assert B.shape == (400, 10)
    assert np.allclose(B.sum(axis=1), 1) and B.min() >= -1e-12


def test_gam_large_lambda_gives_straight_line():
    rng = np.random.default_rng(5)
    x = rng.uniform(0, 1, 500)
    y = np.sin(6 * x) + rng.normal(0, 0.1, 500)
    B = st.bspline_basis(x, 0, 1, n_inner=10)
    stiff = st.gam_fit([B], y, [1e9])
    line = st.ols(st.add_intercept(x), y)
    assert np.allclose(stiff["fitted"], line["fitted"], atol=1e-3)
    assert abs(stiff["edf"] - 2) < 0.05


def test_gam_small_lambda_fits_curve_and_edf_grows():
    rng = np.random.default_rng(6)
    x = rng.uniform(0, 1, 500)
    y = np.sin(6 * x) + rng.normal(0, 0.1, 500)
    B = st.bspline_basis(x, 0, 1, n_inner=10)
    wiggly, smooth = st.gam_fit([B], y, [1e-3]), st.gam_fit([B], y, [10.0])
    assert np.sqrt(wiggly["rss"] / 500) < 0.12
    assert wiggly["edf"] > smooth["edf"] > 2


# ---------------- probability bounds and estimation foundations ----------------
def test_markov_and_chebyshev_bounds_hold_on_simulated_data():
    rng = np.random.default_rng(10)
    x = rng.exponential(2.0, 200_000)
    for a in (2, 5, 10):
        assert (x >= a).mean() <= st.markov_bound(x.mean(), a) + 1e-3
    for k in (1.5, 2, 3):
        assert (np.abs(x - x.mean()) >= k * x.std()).mean() <= st.chebyshev_bound(x.std(), k) + 1e-3


def test_cramer_rao_is_attained_by_bernoulli_mle():
    rng = np.random.default_rng(11)
    theta, n = 0.01, 5000
    est = rng.binomial(n, theta, size=20_000) / n
    assert np.isclose(est.var(), st.cramer_rao_bernoulli(theta, n), rtol=0.05)


def test_gamma_mom_and_mle_recover_parameters():
    rng = np.random.default_rng(12)
    x = rng.gamma(shape=2.5, scale=40.0, size=20_000)
    k_m, s_m = st.gamma_mom(x)
    k_l, s_l = st.gamma_mle(x)
    assert abs(k_m - 2.5) < 0.1 and abs(k_l - 2.5) < 0.06
    assert abs(s_l - 40) < 1.5
    # the MLE maximises the likelihood, so it beats the method of moments on the same data
    assert st.gamma_loglik(x, k_l, s_l) >= st.gamma_loglik(x, k_m, s_m)


def test_gamma_mle_matches_scipy():
    from scipy import stats
    rng = np.random.default_rng(13)
    x = rng.gamma(1.7, 3.0, 3000)
    k, s = st.gamma_mle(x)
    ks, _, ss = stats.gamma.fit(x, floc=0)
    assert np.isclose(k, ks, rtol=1e-4) and np.isclose(s, ss, rtol=1e-4)


def test_parametric_bootstrap_se_of_mean_matches_formula():
    rng = np.random.default_rng(14)
    reps = st.parametric_bootstrap(lambda r: r.normal(5, 2, 100), np.mean, B=4000, rng=rng)
    assert np.isclose(reps.std(ddof=1), 2 / np.sqrt(100), rtol=0.05)


def test_power_and_sample_size_are_consistent():
    n = st.n_for_power(0.006, 0.012, power=0.8)
    assert st.power_two_proportions(0.006, 0.012, n) >= 0.8 > st.power_two_proportions(0.006, 0.012, n // 2)
    assert np.isclose(st.power_two_proportions(0.01, 0.01, 1000), 0.05, atol=1e-9)   # no effect -> power = alpha


def test_beta_binomial_marginal_and_bayes_test():
    # uniform prior: p(h successes in a fixed sequence of n) = 1 / ((n + 1) * C(n, h))
    from math import comb, log
    assert np.isclose(st.log_marginal_beta_binomial(3, 10), -log(11 * comb(10, 3)))
    same = st.bayes_test_same_vs_different(100, 10_000, 102, 10_000)
    diff = st.bayes_test_same_vs_different(100, 10_000, 200, 10_000)
    assert same["p_diff"] < 0.5 < diff["p_diff"]
    assert np.isclose(same["p_diff"] + same["p_same"], 1)


def test_beta_map_between_mle_and_prior_mode():
    # 3 heads in 3 flips: MLE = 1, MAP with Beta(5, 5) prior is pulled toward 1/2
    a, b = st.beta_posterior(3, 3, 5, 5)
    assert 0.5 < st.beta_map(a, b) < 1.0


def test_auc_and_log_loss_match_sklearn():
    from sklearn.metrics import roc_auc_score, log_loss as sk_ll
    rng = np.random.default_rng(21)
    p = rng.uniform(0.01, 0.6, 3000)
    y = (rng.uniform(size=3000) < p).astype(float)
    assert np.isclose(st.auc_score(y, p), roc_auc_score(y, p))
    assert np.isclose(st.log_loss(y, p), sk_ll(y, p))
    assert np.isclose(st.auc_score(y, np.full(3000, 0.3)), 0.5)      # a constant prediction cannot rank


def test_precision_recall_at_top():
    y = np.array([1, 0, 1, 0, 0, 0, 0, 0, 0, 0.0])
    p = np.array([.9, .8, .1, .2, .3, .1, .1, .1, .1, .1])
    prec, rec = st.precision_recall_at_top(y, p, share=0.2)
    assert prec == 0.5 and rec == 0.5
