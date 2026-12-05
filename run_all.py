"""Reproduce the whole ASDA final project with one command.

    python run_all.py            # run everything, then verify the headline numbers
    python run_all.py --verify   # only verify existing outputs against the reference values
    python run_all.py --update   # (maintainers) re-record the reference values after an intended change

Steps
  1. src/hillstrom_analysis.py   Mission 01, email experiment (presentation), ~20 s
  2. src/concrete_analysis.py    Mission 02, concrete strength (report), ~3-5 min
  3. src/build_interactive.py    single-file interactive explorer
  4. pytest                      55 unit tests of every statistical method
  5. verification                compares ~40 headline numbers (slides, report) with
                                 outputs/expected_key_numbers.json

All randomness uses fixed seeds (20261207 for the email analysis, 553413 for concrete), so a
fresh run reproduces every number in the slides and the report exactly.
"""
import json
import platform
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RES = ROOT / "outputs" / "results"
EXPECTED = ROOT / "outputs" / "expected_key_numbers.json"
REL_TOL = 1e-4


def key_numbers():
    """The numbers quoted in the slides and the report, read from the analysis outputs."""
    h = json.loads((RES / "hillstrom_results.json").read_text())
    c = json.loads((RES / "concrete_results.json").read_text())
    w = {x["comparison"]: x for x in h["welch"]}
    k = {}
    for name, comp in [("men", "Mens E-Mail vs No E-Mail"), ("women", "Womens E-Mail vs No E-Mail"),
                       ("men_vs_women", "Mens E-Mail vs Womens E-Mail")]:
        k[f"email.{name}.lift"] = w[comp]["diff"]
        k[f"email.{name}.t"] = w[comp]["t"]
        k[f"email.{name}.p"] = w[comp]["p"]
    for arm, tag in [("Mens E-Mail", "men"), ("Womens E-Mail", "women")]:
        b = h["bootstrap"][arm]
        for q in ("revenue_ratio", "buyer_ratio", "basket_ratio"):
            k[f"email.{tag}.{q}"] = b[q]["obs"]
            k[f"email.{tag}.{q}.lo"] = b[q]["lo"]
            k[f"email.{tag}.{q}.hi"] = b[q]["hi"]
        k[f"email.{tag}.posterior_mean"] = h["posterior"][arm]["mean"]
        k[f"email.{tag}.lift_drop_top10"] = h["spend_robustness"][arm]["drop top 10 each"]
    k["email.P(men>women)"] = h["posterior_comparisons"]["Mens E-Mail > Womens E-Mail"]["prob"]
    k["email.type1_rate"] = h["type1"]["rejection_rate"]
    k["email.multiple_tests_fwer"] = h["multiple_tests"]["fwer"]
    k["email.aic_interactions"] = h["logistic"]["aic"]["with interactions"]
    k["email.max_balance_t"] = h["max_abs_balance_t"]
    law = dict(zip(c["law"]["names"], c["law"]["theta"]))
    for n in ("k", "delta_ash", "gamma_0", "gamma_slag"):
        k[f"concrete.law.{n}"] = law[n]
    k["concrete.law.r2"] = c["law"]["r2"]
    k["concrete.gam.lambda"] = c["gam"]["lam"]
    for row in c["comparison"]:
        k[f"concrete.test_mape.{row['label']}"] = row["test_mape"]
    return k


def verify():
    if not EXPECTED.exists():
        print("No reference file; run with --update first.")
        return False
    exp, got = json.loads(EXPECTED.read_text()), key_numbers()
    bad = []
    for name, e in exp.items():
        g = got.get(name)
        ok = g is not None and abs(g - e) <= REL_TOL * max(1.0, abs(e))
        if not ok:
            bad.append((name, e, g))
    print(f"\nVerification: {len(exp) - len(bad)} of {len(exp)} headline numbers match the reference "
          f"(relative tolerance {REL_TOL:g}).")
    for name, e, g in bad:
        print(f"  MISMATCH {name}: expected {e}, got {g}")
    return not bad


def main():
    args = set(sys.argv[1:])
    if "--verify" in args:
        sys.exit(0 if verify() else 1)
    print(f"Python {platform.python_version()} on {platform.system()}")
    for mod in ("numpy", "scipy", "pandas", "matplotlib", "sklearn", "pytest"):
        try:
            print(f"  {mod} {__import__(mod).__version__}")
        except ImportError:
            sys.exit(f"Missing package '{mod}'. Run: pip install -r requirements.txt")
    steps = [("Email experiment (presentation)", [sys.executable, "src/hillstrom_analysis.py"]),
             ("Concrete strength (report)", [sys.executable, "src/concrete_analysis.py"]),
             ("Interactive explorer", [sys.executable, "src/build_interactive.py"]),
             ("Unit tests", [sys.executable, "-m", "pytest", "-q"])]
    for label, cmd in steps:
        t0 = time.time()
        print(f"\n>> {label}: {' '.join(cmd[1:])}", flush=True)
        subprocess.run(cmd, cwd=ROOT, check=True,
                       stdout=subprocess.DEVNULL if "analysis" in cmd[-1] else None)
        print(f"   done in {time.time() - t0:.0f} s", flush=True)
    if "--update" in args:
        EXPECTED.write_text(json.dumps(key_numbers(), indent=1))
        print(f"\nRecorded reference values in {EXPECTED.relative_to(ROOT)}")
        return
    ok = verify()
    print("\nAll outputs are in outputs/ (figures, results JSON) and report/macros.tex.")
    print("Rebuild the report PDF with:  cd report && latexmk -pdf report.tex")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
