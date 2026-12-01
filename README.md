# ASDA Final Project: EN.553.413/613 Applied Statistics and Data Science I (Fall 2026)

**Live website: https://sahiljangra12.github.io/asda-final-project/**

| Page | What it does |
|---|---|
| [Home](https://sahiljangra12.github.io/asda-final-project/) | Both missions at a glance |
| [Mission 01 · Email](https://sahiljangra12.github.io/asda-final-project/email.html) | A/B test with a live Type I error simulator, a live bootstrap of buyers × basket, Beta–Binomial posteriors you can play forward, a logistic-regression customer builder |
| [Mission 01 · Deep dive](https://sahiljangra12.github.io/asda-final-project/foundations.html) | The probability under the experiment (Q&A backup): Binomial / Poisson / Geometric buyers, visit → buy funnel and Bayes' rule, LLN with Markov and Chebyshev, 95% interval coverage and one- vs two-sided tests, method of moments vs MLE with parametric and nonparametric bootstrap, Fisher information and Cramér–Rao, power, MAP vs MLE, Bayesian hypothesis test |
| [Mission 02 · Concrete](https://sahiljangra12.github.io/asda-final-project/concrete.html) | Nonlinear law as a strength predictor, diagnostics toggle, slag/fly-ash hardening curves, spline model vs the law, held-out exam, live lasso budget |
| [Methods and Q&A](https://sahiljangra12.github.io/asda-final-project/methods.html) | Every concept: plain-words summary, formula, board derivation, function and unit test |
| [Code Lab](https://sahiljangra12.github.io/asda-final-project/lab.html) | Our real Python (`stats_tools.py`, both analyses, all 50 tests) running in the browser via Pyodide |

**Presenting:** press **Start presentation** on the home page (or open `email.html?talk=1`). Open the Code Lab and press *Start Python* before the talk, so cells run instantly.

Fitted parameters on the mission pages come from the Python scripts below; the scatter plots, diagnostics, exam split and lasso are also computed live in the browser.

Team: Sahil, Zimo, Feipeng Liu, Sreekar, Shounak

Two analyses on two different datasets from the course collection, each built on different course concepts:

| | Presentation | Written report |
|---|---|---|
| Dataset | P04 Hillstrom Email Marketing Experiment (64,000 customers) | P01 Concrete Compressive Strength (1,030 tests) |
| Question | Do the emails raise revenue; is the lift from **more buyers or bigger baskets**; which email converts better; and **for whom** does each work? | Does **Abrams' law** with a strength-gain curve, fitted as a nonlinear regression, explain strength? Does a free-shape spline model agree? How close does the law get to a black box on unseen recipes? |
| Concepts | A/B test, p-values, Type I error, bootstrap · Beta–Binomial conjugate updating · logistic regression by MLE (deep dive: probability models, LLN/CLT, intervals, MoM vs MLE, Cramér–Rao, power, MAP, Bayesian tests) | Nonlinear least squares + diagnostics · B-splines and an additive model · grouped CV, AIC/BIC, ridge & lasso |
| Code | `src/hillstrom_analysis.py` | `src/concrete_analysis.py` |
| Output | `slides/Hillstrom_Presentation.pptx`, `interactive/hillstrom_explorer.html` | `report/report.pdf` |

## Reproduce everything

```bash
pip install -r requirements.txt
python run_all.py          # both analyses, interactive page, tests (~2 min)
```

or step by step:

```bash
python src/hillstrom_analysis.py     # ~20 s  -> outputs/results/hillstrom_results.json, outputs/figures/H*
python src/concrete_analysis.py      # ~5 min -> outputs/results/concrete_results.json, outputs/figures/C*, report/macros.tex
python src/build_interactive.py      # -> interactive/hillstrom_explorer.html (open in any browser)
python -m pytest                     # 50 unit tests / sanity checks
cd report && latexmk -pdf report.tex # 4-page report; every number comes from macros.tex
python slides/capture_screens.py     # with the site served on :8765: refresh the screen captures used in the deck
node slides/build_slides.js          # rebuild the deck: slides 1-9 mirror email.html screens 1-9, then backup slides
```

All random steps use fixed seeds (`SEED` at the top of each script), so every number in the report and slides is reproduced exactly.

## Layout

```
index.html, email.html, concrete.html, lab.html, methods.html   the website (GitHub Pages)
assets/                   site CSS and JavaScript (core.js = maths, charts; one file per page)
data/                     hillstrom.csv, concrete.csv (see data/SOURCES.md)
src/asda/stats_tools.py   every statistical method, written from the course formulas
src/asda/plotstyle.py     shared figure style (fixed colours per experimental arm)
src/hillstrom_analysis.py analysis 1 (presentation)
src/concrete_analysis.py  analysis 2 (report)
src/build_interactive.py  builds the interactive explorer
tests/                    unit tests: methods vs scipy/scikit-learn and theoretical properties
interactive/              explorer_template.html (source) + hillstrom_explorer.html (built)
report/                   report.tex, macros.tex (generated), report.pdf
slides/                   build_slides.js, Hillstrom_Presentation.pptx (speaker notes inside)
outputs/                  figures (report size + slides/ larger-type versions), results JSON
```

## Where each method lives (for Q&A at the board)

| Method | Function (`src/asda/stats_tools.py`) | Test |
|---|---|---|
| Two-sample test statistic, p-value | `welch_t` | `test_welch_matches_scipy`, `test_welch_worked_example` |
| Type I error (A/A tests) | `hillstrom_analysis.type1_demo` | `test_type1_error_rate_is_near_alpha` |
| Nonparametric bootstrap, percentile CI | `bootstrap_two_sample`, `percentile_ci` | `test_bootstrap_se_matches_analytic_for_mean_difference` |
| Beta–Binomial posterior; sequential = batch | `beta_posterior`, `beta_summary` | `test_beta_posterior_update_and_sequential_equivalence` |
| P(θ_A > θ_B) by Monte Carlo | `prob_greater` | `test_prob_greater_symmetric_and_extreme` |
| Logistic regression (Newton–Raphson MLE) | `logistic_fit`, `logistic_predict` | `test_logistic_matches_sklearn_unpenalized`, `test_logistic_score_is_zero_at_mle_and_se_matches_simulation` |
| Markov / Chebyshev bounds | `markov_bound`, `chebyshev_bound` | `test_markov_and_chebyshev_bounds_hold_on_simulated_data` |
| Method of moments vs MLE (Gamma) | `gamma_mom`, `gamma_mle`, `gamma_loglik` | `test_gamma_mom_and_mle_recover_parameters`, `test_gamma_mle_matches_scipy` |
| Parametric bootstrap | `parametric_bootstrap` | `test_parametric_bootstrap_se_of_mean_matches_formula` |
| Fisher information, Cramér–Rao bound | `bernoulli_fisher_info`, `cramer_rao_bernoulli` | `test_cramer_rao_is_attained_by_bernoulli_mle` |
| Power, Type II error, sample size | `power_two_proportions`, `n_for_power` | `test_power_and_sample_size_are_consistent` |
| MAP; Bayesian hypothesis test | `beta_map`, `log_marginal_beta_binomial`, `bayes_test_same_vs_different` | `test_beta_map_between_mle_and_prior_mode`, `test_beta_binomial_marginal_and_bayes_test` |
| OLS in matrix form (baseline) | `ols` | `test_ols_matches_lstsq_and_recovers_truth` |
| Leverage, Cook's distance, collinearity | `hat_diag`, `cooks_distance`, `condition_number` | `test_hat_matrix_properties`, `test_condition_number_flags_collinearity` |
| (Grouped) K-fold CV | `kfold_indices` | `test_grouped_kfold_keeps_groups_together` |
| AIC / BIC | `gaussian_ic` | `test_gaussian_ic_matches_loglik` |
| Ridge and lasso | `ridge`, `lasso`, `soft_threshold` | `test_ridge_matches_sklearn_and_limits`, `test_lasso_matches_sklearn` |
| Nonlinear least squares (Levenberg–Marquardt) | `nls_fit` | `test_nls_recovers_parameters_and_matches_scipy`, `test_nls_on_linear_model_equals_ols` |
| B-splines, penalized additive model | `bspline_basis`, `gam_fit` | `test_bspline_partition_of_unity_and_nonnegative`, `test_gam_large_lambda_gives_straight_line` |

Analysis-specific checks: `tests/test_hillstrom.py` (revenue identity μ_T/μ_C = (p_T/p_C)(m_T/m_C), randomization balance, spend bounds) and `tests/test_concrete.py` (ratios, 427 mixtures, train/test mixtures disjoint, the law's Jacobian against finite differences, physical behaviour of the law).

## Key data decisions

* **Hillstrom.** No missing values; `conversion == (spend > 0)` is asserted. Spend has a $29.99 floor and a $499 cap, a limitation for basket-size estimates. The bootstrap resamples each arm separately, keeping arm sizes fixed as in the randomized design.
* **Concrete.** 1,030 tests come from 427 distinct mixtures, many tested at several ages. Tests of one mixture are not independent, so the held-out test set (85 mixtures) and every CV fold are formed from **whole mixtures**. The 25 exact duplicate rows are replicate cylinders and are kept. Strength is modelled on the log scale, where Abrams' law is linear in w/b and the error spread is roughly constant.

AI-assisted coding was used; every team member is responsible for and able to explain every line.
