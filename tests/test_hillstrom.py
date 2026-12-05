"""Sanity checks for the Hillstrom analysis (src/hillstrom_analysis.py)."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import hillstrom_analysis as ha  # noqa: E402
from asda import stats_tools as st  # noqa: E402


@pytest.fixture(scope="module")
def data():
    return ha.load()          # load() itself asserts row count, no NAs, conversion == (spend > 0)


def test_revenue_identity_holds_exactly():
    # mu_T / mu_C = (p_T / p_C) * (m_T / m_C) for any spend vectors
    rng = np.random.default_rng(0)
    t = np.where(rng.random((5, 500)) < 0.03, rng.gamma(2, 50, (5, 500)), 0)
    c = np.where(rng.random((5, 400)) < 0.02, rng.gamma(2, 50, (5, 400)), 0)
    s = ha.decomposition_stats(t, c)
    np.testing.assert_allclose(s[:, 1], s[:, 2] * s[:, 3], rtol=1e-12)
    np.testing.assert_allclose(s[:, 0], t.mean(1) - c.mean(1))


def test_decomposition_of_identical_samples_is_one():
    x = np.array([0, 0, 0, 30.0, 0, 120.0])
    s = ha.decomposition_stats(x, x)[0]
    np.testing.assert_allclose(s, [0, 1, 1, 1])


def test_arms_and_groups_are_complete(data):
    assert set(data.segment) == {ha.CONTROL, ha.MENS, ha.WOMENS}
    assert data.past.value_counts().sum() == 64_000
    # every customer bought men's or women's merchandise before
    assert ((data.mens + data.womens) >= 1).all()


def test_randomization_balance(data):
    # with 10 balance tests, |T| > 3 would be a red flag for the randomization
    bal = ha.randomization_check(data)
    assert max(abs(v) for v in bal.values()) < 3


def test_spend_bounds(data):
    buyers = data.loc[data.spend > 0, "spend"]
    assert buyers.min() == pytest.approx(29.99)
    assert buyers.max() == pytest.approx(499.0)


def test_logistic_design_and_fit(data):
    names, X = ha.logistic_design(data)
    assert X.shape == (len(data), len(names)) and names[0] == "intercept"
    fit = st.logistic_fit(X, data.conversion.to_numpy(float))
    # average fitted probability equals the observed conversion rate (score equation for the intercept)
    assert np.isclose(fit["p"].mean(), data.conversion.mean(), atol=1e-8)
    # the men's email raises the odds of buying for the baseline customer
    assert fit["beta"][names.index("men's email")] > 0


def test_type1_error_rate_is_near_alpha(data):
    out = ha.type1_demo(data, np.random.default_rng(0), reps=400)
    assert 0.02 < out["rejection_rate"] < 0.09
    assert np.isclose(out["p_any_false_alarm"][20], 1 - 0.95 ** 20)


def test_foundations_probability_model(data):
    h = data
    import numpy as np
    rng = np.random.default_rng(0)
    f = ha.foundations(h, rng)
    a = f["arms"]["Mens E-Mail"]
    # Binomial vs Poisson: theta is tiny so the two SDs nearly agree
    assert abs(a["sd_binom"] - a["sd_poisson"]) / a["sd_poisson"] < 0.01
    # multiplication rule: P(buy) = P(visit) P(buy | visit)
    assert np.isclose(a["p_visit"] * a["p_buy_given_visit"], a["theta"])
    # Bayes' rule over arms sums to one; men's email has the largest share of buyers
    assert np.isclose(sum(f["bayes_rule"].values()), 1)
    assert max(f["bayes_rule"], key=f["bayes_rule"].get) == "Mens E-Mail"
    # Markov / Chebyshev bounds hold on the real spend data
    assert all(r["actual"] <= r["bound"] for r in f["tails"]["markov"] + f["tails"]["chebyshev"])
    # MLE beats MoM on likelihood; Cramér–Rao SE matches the Beta posterior SD closely
    assert f["basket"]["mle"]["loglik"] >= f["basket"]["mom"]["loglik"]
    assert abs(a["se_mle"] - a["post_sd"]) / a["se_mle"] < 0.02
    # power curve is increasing in n
    c = f["power"]["curve_mc"]
    assert all(x <= y + 1e-12 for x, y in zip(c, c[1:]))


def test_many_hypotheses_on_one_split(data):
    import numpy as np
    m = ha.many_hypotheses(data, np.random.default_rng(1), splits=300, keep=5)
    assert len(m["labels"]) == 20 and len(m["p"]) == 5
    assert 0.03 < m["per_test_rate"] < 0.07                     # each test alone: about 5% false alarms
    assert m["fwer"] < m["fwer_independent"]                     # shared data -> correlated tests -> fewer than 64%
    assert m["bonferroni_fwer"] <= 0.06                          # Bonferroni controls the family-wise rate


def test_spend_robustness_lift_survives(data):
    r = ha.spend_robustness(data)
    for arm in ("Mens E-Mail", "Womens E-Mail"):
        assert all(v > 0 for k, v in r[arm].items() if k != "buyers")
        assert r[arm]["drop top 10 each"] > 0.9 * r[arm]["all data"]


def test_logistic_holdout_beats_constant_baseline(data):
    import numpy as np
    r = ha.logistic_holdout(data, np.random.default_rng(3))
    assert r["n_train"] + r["n_test"] == len(data)
    assert r["accuracy_model"] == r["accuracy_baseline"]        # rare event: no one is predicted to buy at 0.5
    assert r["logloss_model"] < r["logloss_baseline"]            # but the probabilities are better than a constant
    assert r["auc_model"] > 0.6 and r["top10_lift"] > 1.5        # and they rank customers usefully
