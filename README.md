# ASDA Final Project: EN.553.413/613 Applied Statistics and Data Science I (Fall 2026)

**Group 10:** Sahil, Zimo, Feipeng Liu, Sreekar, Shounak

**Live website: https://sahiljangra12.github.io/asda-final-project/**

| Page | What it does |
|---|---|
| [Home](https://sahiljangra12.github.io/asda-final-project/) | Both missions at a glance |
| [Mission 01 · Email](https://sahiljangra12.github.io/asda-final-project/email.html) | A/B test with a live Type I error simulator, a live bootstrap of buyers × basket, Beta–Binomial posteriors you can play forward, a logistic-regression customer builder |
| [Mission 01 · Deep dive](https://sahiljangra12.github.io/asda-final-project/foundations.html) | The probability under the experiment (Q&A backup): Binomial / Poisson / Geometric buyers, visit → buy funnel and Bayes' rule, LLN with Markov and Chebyshev, 95% interval coverage and one- vs two-sided tests, method of moments vs MLE with parametric and nonparametric bootstrap, Fisher information and Cramér–Rao, power, MAP vs MLE, Bayesian hypothesis test |
| [Mission 02 · Concrete](https://sahiljangra12.github.io/asda-final-project/concrete.html) | Nonlinear law as a strength predictor, diagnostics toggle, slag/fly-ash hardening curves, spline model vs the law, held-out exam, live lasso budget |
| [Methods and Q&A](https://sahiljangra12.github.io/asda-final-project/methods.html) | Every concept: plain-words summary, formula, board derivation, function and unit test |
| [Code Lab](https://sahiljangra12.github.io/asda-final-project/lab.html) | Our real Python (`stats_tools.py`, both analyses, all 55 tests) running in the browser via Pyodide |

**Presenting:** press **Start presentation** on the home page (or open `email.html?talk=1`). Open the Code Lab and press *Start Python* before the talk, so cells run instantly.

Fitted parameters on the mission pages come from the Python scripts below; the scatter plots, diagnostics, exam split and lasso are also computed live in the browser.

Team: Sahil, Zimo, Feipeng Liu, Sreekar, Shounak

Two analyses on two different datasets from the course collection, each built on different course concepts:

| | Presentation | Written report |
|---|---|---|
| Dataset | P04 Hillstrom Email Marketing Experiment (64,000 customers) | P01 Concrete Compressive Strength (1,030 tests) |
| Question | Do the emails raise revenue; is the lift from **more buyers or more spend per buyer**; which email converts better; and **for whom** does each work? | Does **Abrams' law** with a strength-gain curve, fitted as a nonlinear regression, explain strength? Does a free-shape spline model agree? How close does the law get to a black box on unseen recipes? |
| Concepts | A/B test, p-values, Type I error, bootstrap · Beta–Binomial conjugate updating · logistic regression by MLE (deep dive: probability models, LLN/CLT, intervals, MoM vs MLE, Cramér–Rao, power, MAP, Bayesian tests) | Nonlinear least squares + diagnostics · B-splines and an additive model · grouped CV, AIC/BIC, ridge & lasso |
| Code | `src/hillstrom_analysis.py` | `src/concrete_analysis.py` |
| Output | `slides/Hillstrom_Presentation.pptx`, `interactive/hillstrom_explorer.html` | `report/report.pdf` |

## Submission package (what is in the ZIP)

| Required item | Where |
|---|---|
| Presentation slides + PDF backup | `slides/Hillstrom_Presentation.pptx` and `.pdf` (15 slides in the same ten steps as the email site, in a light theme: title, data, what happened, the four questions, the coin flip, then for each question a method slide with the formulas and our numbers and a result slide with the assumption checks, a slide on the alternative methods, conclusion and limits, questions; the moving pictures are recordings of the email site; speaker notes with a script for each presenter are inside) |
| Written report | `report/report.pdf` (source `report/report.tex`; every number comes from the generated `report/macros.tex`) |
| One-command reproduction | `run_all.py` (runs everything and verifies the headline numbers) |
| Source code, both analyses | `src/hillstrom_analysis.py` (presentation), `src/concrete_analysis.py` (report), shared methods in `src/asda/stats_tools.py` |
| Notebooks, both analyses | `notebooks/01_hillstrom_email_experiment.ipynb`, `notebooks/02_concrete_strength.ipynb` (saved with outputs) |
| Interactive displays | the website (`index.html` and the pages it links; live at the URL above) and `interactive/hillstrom_explorer.html` (single file, opens offline) |
| Interactive display for the talk | `email_site/` in the ZIP: the email-only site we present from (live at https://sahiljangra12.github.io/hillstrom-email-experiment/), with its own code and tests. See "Email-only presentation site" below |
| Tests | `tests/` (55 unit tests; `python -m pytest`) |
| Data | `data/hillstrom.csv`, `data/concrete.csv` (sources in `data/SOURCES.md`) |

**Team:** Sahil, Zimo, Feipeng Liu, Sreekar, Shounak

## Email-only presentation site (`email_site/`)

The site we present from. It covers the email experiment only and has two pages.

* **The story** (`index.html`): ten short steps from the raw data to the answer. Each step has a plain headline, two
  lines of explanation, one animated or interactive picture, and a "what we found" box. Formulas, assumption checks,
  annotated code and the other methods we compared are folded under "More detail" in each step.
* **The analysis** (`analysis.html`): our Python as nine notebook-style steps. Each step shows the code that ran and
  exactly what it printed.

* Live: https://sahiljangra12.github.io/hillstrom-email-experiment/ and https://sahiljangra12.github.io/hillstrom-email-experiment/analysis.html (source: https://github.com/sahiljangra12/hillstrom-email-experiment)
* In the ZIP it is the folder `email_site/`, a complete copy of that repository.
* Offline: `cd email_site && python -m http.server 8001`, then open http://localhost:8001.
* Present mode: click **Present** or press `P` (15 screens, sized for a 12 to 15 minute talk; press `S` to add the detail screens).
* The animations in the slide deck are recordings of this site (`slides/record_site_demos.py`).
* It adds three scripts on top of the main analysis, with the same dependencies:

```bash
cd email_site
python src/data_profile.py           # descriptive statistics of every column
python src/hillstrom_analysis.py     # the same email analysis as in the main project (same seed, same numbers)
python src/alternatives.py           # other methods for each question: pooled t, permutation, Mann-Whitney, delta method, z / Fisher / chi-square, probit, linear probability model
python src/make_analysis_page.py     # runs the analysis step by step and records each step's code and output for analysis.html
python -m pytest                     # 54 unit tests
```

## Software dependencies

* Python ≥ 3.10 (tested with 3.11 and 3.13) and the packages in `requirements.txt`: numpy, scipy, pandas, matplotlib, scikit-learn (tests only), pytest, and jupyter (notebooks only).
* Optional, only to rebuild the documents: a LaTeX distribution with `latexmk` (report) and Node.js ≥ 18 with `pptxgenjs` (deck).
* Viewing the website offline needs only a browser; serve the folder so the pages can load their data files:
  `python -m http.server 8000`, then open http://localhost:8000. The Code Lab page downloads Pyodide from a CDN, so it needs internet.

## Reproduce everything

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt                        # or requirements-lock.txt for the exact tested versions
python run_all.py
```

`run_all.py` prints the Python and package versions, runs both analyses, rebuilds the interactive explorer, runs all
55 unit tests, and then **verifies 49 headline numbers** (every number quoted in the slides and the report) against
`outputs/expected_key_numbers.json`. It ends with `Verification: 49 of 49 headline numbers match`. Total time 3–6 minutes,
mostly the concrete cross-validation. `python run_all.py --verify` checks existing outputs without rerunning.

Or step by step:

```bash
python src/hillstrom_analysis.py     # ~20 s  -> outputs/results/hillstrom_results.json, outputs/figures/H1-H8
python src/concrete_analysis.py      # ~3-5 min -> outputs/results/concrete_results.json, outputs/figures/C1-C5, report/macros.tex
python src/build_interactive.py      # -> interactive/hillstrom_explorer.html (open in any browser)
python -m pytest                     # 55 unit tests / sanity checks
cd report && latexmk -pdf report.tex # 4-page report; every number comes from macros.tex
python slides/capture_site_shots.py  # with the email site served on :8765: still pictures used in the deck (slides/shots)
python slides/capture_site_shots.py && python slides/record_site_demos.py   # with the email site served on :8765 and ffmpeg: re-take the stills (slides/shots) and re-record the animation clips (slides/clips)
PPTX_SKILL=... node slides/build_slides.js   # rebuild the deck (slides/add_motion.py then adds fades). Light theme by default; set DECK_THEME=dark for the three commands above to get the dark version (slides/site_theme.py re-colours the recordings). The first version of the deck is slides/build_slides_v1.js
#: the deck follows the ten steps of the email site
```

The notebooks (`jupyter notebook notebooks/`) call the same functions with the same seeds and print the same numbers.

All random steps use fixed seeds (`SEED` at the top of each script: 20261207 for the email analysis, 553413 for concrete),
so every number in the report and slides is reproduced exactly. Tested on Python 3.11 and 3.13 (Linux) from a fresh virtual environment.

## Layout

```
index.html, email.html, foundations.html, concrete.html, lab.html, methods.html   the website (GitHub Pages)
assets/                   site CSS and JavaScript (core.js = maths, charts; one file per page)
data/                     hillstrom.csv, concrete.csv (see data/SOURCES.md)
src/asda/stats_tools.py   every statistical method, written from the course formulas
src/asda/plotstyle.py     shared figure style (fixed colours per experimental arm)
src/hillstrom_analysis.py analysis 1 (presentation)
src/concrete_analysis.py  analysis 2 (report)
src/build_interactive.py  builds the interactive explorer
notebooks/                step-by-step notebooks for both analyses (outputs saved)
tests/                    unit tests: methods vs scipy/scikit-learn and theoretical properties
interactive/              explorer_template.html (source) + hillstrom_explorer.html (built)
report/                   report.tex, macros.tex (generated), report.pdf
slides/                   build_slides.js, Hillstrom_Presentation.pptx (speaker notes inside) + .pdf backup, clips/ and shots/ (recordings of the email site)
outputs/                  figures (report size + slides/ larger-type versions), results JSON
```

## Where each method lives (for Q&A at the board)

| Method | Function (`src/asda/stats_tools.py`) | Test |
|---|---|---|
| Two-sample test statistic, p-value | `welch_t` | `test_welch_matches_scipy`, `test_welch_worked_example` |
| Type I error (A/A tests) | `hillstrom_analysis.type1_demo` | `test_type1_error_rate_is_near_alpha` |
| Multiple testing on one dataset (20 questions, correlated tests) | `hillstrom_analysis.many_hypotheses` | `test_many_hypotheses_on_one_split` |
| Held-out check of the logistic model vs a constant baseline (accuracy, log-loss, AUC, precision/recall) | `hillstrom_analysis.logistic_holdout`, `auc_score`, `log_loss`, `precision_recall_at_top` | `test_logistic_holdout_beats_constant_baseline`, `test_auc_and_log_loss_match_sklearn` |
| Influence of the biggest orders | `hillstrom_analysis.spend_robustness` | `test_spend_robustness_lift_survives` |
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
