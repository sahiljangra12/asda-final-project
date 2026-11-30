"""Sanity checks for the Concrete analysis (src/concrete_analysis.py)."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import concrete_analysis as ca  # noqa: E402
from asda import stats_tools as st  # noqa: E402


@pytest.fixture(scope="module")
def data():
    return ca.load()       # load() asserts 1,030 rows, no NAs, positive strength and cement


def test_derived_ratios(data):
    np.testing.assert_allclose(data.wb, data.water / (data.cement + data.slag + data.ash))
    assert (data.wb <= data.wc + 1e-12).all()        # binder >= cement, so w/b <= w/c
    assert np.isclose(data.slag_share + data.ash_share + data.cement / data.binder, 1).all()


def test_mixture_ids(data):
    # 427 distinct recipes; every row of one mixture has identical ingredients
    assert data.mix.nunique() == 427
    assert (data.groupby("mix")[ca.ING].nunique() == 1).all().all()


def test_train_test_split_keeps_mixtures_apart(data):
    tr, te = ca.split_by_mixture(data, np.random.default_rng(ca.SEED))
    assert set(tr.mix).isdisjoint(te.mix)
    assert len(tr) + len(te) == len(data)


def test_design_shapes(data):
    Xq, nq = ca.quad_X(data)
    assert Xq.shape[1] == 8 + 8 * 9 // 2 == 44 == len(nq)    # linear + squares + pairwise
    assert np.allclose(ca.linear_X(data[data.age == 28])[:, 1:], 0)   # age centred at 28 days
    blocks = ca.gam_blocks(data)
    assert len(blocks) == len(ca.GAM_TERMS) and all(np.allclose(B.sum(1), 1) for B in blocks)


def test_nonlinear_law_jacobian_matches_finite_differences(data):
    X = ca.law_X(data.iloc[:50])
    th = np.array([5.0, 2.5, 0.1, -0.5, 0.01, 1.5, 1.0, 0.3])
    J = ca.law_full_jac(X, th)
    eps = 1e-6
    for j in range(len(th)):
        e = np.zeros_like(th); e[j] = eps
        num = (ca.law_full(X, th + e) - ca.law_full(X, th - e)) / (2 * eps)
        assert np.allclose(J[:, j], num, atol=1e-6)


def test_nonlinear_law_physics(data):
    # More water per unit binder -> weaker (k > 0); strength rises with age and saturates (c > 0)
    fit = ca.fit_law(data, "simple")
    logA, k, g0 = fit["theta"]
    assert k > 0 and np.exp(g0) > 0
    pred = ca.law_simple(np.array([[0.5, 0, 0, 0, t] for t in (3, 28, 365, 10_000)]), fit["theta"])
    assert np.all(np.diff(pred) > 0) and pred[-1] < logA - k * 0.5 + 1e-9


def test_cv_error_exceeds_in_sample_error(data):
    # A model judged on held-out folds cannot beat its own in-sample fit
    folds = st.kfold_indices(len(data), K=5, rng=0, groups=data.mix.to_numpy())
    cv_mse, _ = ca.cv_errors(data, folds, lambda tr: ca.fit_law(tr, "full"),
                             lambda m, te: ca.predict_law(m, te, "full"))
    assert cv_mse > ca.fit_law(data, "full")["rss"] / len(data)
