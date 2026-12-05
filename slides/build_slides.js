// Build the presentation deck (Hillstrom analysis) as a PowerPoint file.
// Every number is read from outputs/results/hillstrom_results.json, so the deck
// always matches the code.  Run from the project root:
//     node slides/build_slides.js
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const ROOT = path.resolve(__dirname, "..");
const R = JSON.parse(fs.readFileSync(path.join(ROOT, "outputs/results/hillstrom_results.json")));
const FIG = f => path.join(ROOT, "outputs/figures/slides", f);
const OUT = path.join(ROOT, "slides/Hillstrom_Presentation.pptx");

// ---------- numbers ----------
const A = R.arms, C0 = A["No E-Mail"], M = A["Mens E-Mail"], W = A["Womens E-Mail"];
const pct = (x, d = 2) => (100 * x).toFixed(d) + "%";
const usd = x => "$" + x.toFixed(2);
const sci = p => p < 1e-4 ? p.toExponential(1).replace("e-", " × 10^-").replace("e+", " × 10^") : p.toFixed(p < 0.01 ? 4 : 3);
const wel = Object.fromEntries(R.welch.map(w => [w.comparison, w]));
const wMC = wel["Mens E-Mail vs No E-Mail"], wWC = wel["Womens E-Mail vs No E-Mail"], wMW = wel["Mens E-Mail vs Womens E-Mail"];
const bM = R.bootstrap["Mens E-Mail"], bW = R.bootstrap["Womens E-Mail"];
const pc = R.posterior_comparisons;
const LG = R.logistic, lgp = (g, a) => LG.pred.find(o => o.group === g && o.arm === a), lgc = t => LG.coef.find(c => c.term === t);
const ci = (o, d = 2) => `${o.obs.toFixed(d)} [${o.lo.toFixed(d)}, ${o.hi.toFixed(d)}]`;

// ---------- theme ----------
const THEME = {
  name: "ASDA Hillstrom", headFontFace: "Arial", bodyFontFace: "Calibri",
  colors: { dk1: "191919", lt1: "FFFFFF", dk2: "2B2B2B", lt2: "F3F4F6",
            accent1: "257DE0", accent2: "F47230", accent3: "8C8C8C", accent4: "00B894",
            accent5: "6A4CE2", accent6: "EC4647", hlink: "257DE0", folHlink: "6A4CE2" } };
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";               // 10 x 5.625 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Do marketing emails make money? Group 10";
pres.author = "Sahil and team";
const S = pres.SchemeColor;

// ---------- layouts ----------
pres.defineSlideMaster({
  title: "DARK_TITLE", background: { color: HEX.dk1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.35, w: 8.8, h: 1.7, fontSize: 38, bold: true, color: S.background1, valign: "bottom", align: "left", fontFace: THEME.headFontFace }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 3.2, w: 8.8, h: 1.6, fontSize: 16, color: "C8C8C8", valign: "top" }, text: "" } },
  ] });
pres.defineSlideMaster({
  title: "CONTENT", background: { color: HEX.lt1 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.25, w: 9.0, h: 0.75, fontSize: 26, bold: true, color: S.text1, valign: "top", align: "left", fontFace: THEME.headFontFace }, text: "" } },
    { text: { text: "ASDA final project · Hillstrom email experiment", options: { x: 0.5, y: 5.25, w: 6, h: 0.25, fontSize: 9, color: "8C8C8C" } } },
  ],
  slideNumber: { x: 9.0, y: 5.25, w: 0.5, h: 0.25, fontSize: 9, color: "8C8C8C", align: "right" } });

// helpers
const tb = (slide, text, o) => slide.addText(text, { isTextBox: true, margin: 0, fontFace: THEME.bodyFontFace, color: S.text1, fontSize: 14, valign: "top", ...o });
const fig = (slide, file, x, y, w, aspect, name) => slide.addImage({ path: FIG(file), x, y, w, h: w / aspect, objectName: name, altText: name });
function kicker(slide, text) { tb(slide, text, { x: 0.5, y: 0.98, w: 9, h: 0.3, fontSize: 12, color: "5C5C5C", italic: true }); }
function stat(slide, x, y, w, big, small, color) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: 1.05, fill: { color: HEX.lt2 }, line: { color: HEX.lt2 }, rectRadius: 0.08, objectName: "stat card" });
  slide.addShape(pres.shapes.OVAL, { x: x + 0.18, y: y + 0.2, w: 0.16, h: 0.16, fill: { color }, line: { color }, objectName: "arm dot" });
  tb(slide, big, { x: x + 0.45, y: y + 0.08, w: w - 0.55, h: 0.48, fontSize: 26, bold: true, fontFace: THEME.headFontFace });
  tb(slide, small, { x: x + 0.18, y: y + 0.58, w: w - 0.3, h: 0.42, fontSize: 11, color: "4A4A4A" });
}
const note = (slide, who, text) => slide.addNotes(`[Presenter: ${who}] ` + text);

// =====================================================================
// MAIN TALK: one slide per website screen (email.html#s1 … #s9), same order, same claims.
// The picture on each slide is a capture of that screen's live chart (slides/screens/*.png,
// made by slides/capture_screens.py), so the deck matches the website when Wi-Fi fails.
const SITE = "https://sahiljangra12.github.io/asda-final-project/email.html";
const TALK = (() => { const t = fs.readFileSync(path.join(ROOT, "assets/js/talk.js"), "utf8");
  const a = t.indexOf("email: {"), b = t.indexOf("concrete: {");
  return new Function("return {" + t.slice(a, b).trim().replace(/,$/, "") + "}")(); })().email;
const TALKF = (() => { const t = fs.readFileSync(path.join(ROOT, "assets/js/talk.js"), "utf8");
  const a = t.indexOf("email: {"), b = t.indexOf("concrete: {");
  return new Function("return {" + t.slice(a, b).trim().replace(/,$/, "") + "}")(); })().foundations;
const SHOT = f => path.join(ROOT, "slides/screens", f + ".png");
const imgSize = f => { const b = fs.readFileSync(SHOT(f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const oneIn = p => { const k = 1 / p; if (k >= 1e6) return `1 in ${Math.round(k / 1e6)} million`; const st = k > 1000 ? 100 : 10; return `1 in ${(Math.round(k / st) * st).toLocaleString()}`; };
const mmss = m => `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, "0")}`;
function picture(slide, f, x, y, w, h, name) { const [pw, ph] = imgSize(f), k = Math.min(w / pw, h / ph);
  slide.addImage({ path: SHOT(f), x: x + (w - pw * k) / 2, y: y + (h - ph * k) / 2, w: pw * k, h: ph * k, objectName: name, altText: name }); }
function simpleBox(slide, id, x, y, w, h) {
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: "FFF8E6" }, line: { color: "FFF8E6" }, objectName: "simple words box" });
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w: 0.06, h, fill: { color: "E8A317" }, line: { color: "E8A317" }, objectName: "simple words bar" });
  tb(slide, [{ text: "IN SIMPLE WORDS", options: { bold: true, fontSize: 9.5, color: "8A5D00", charSpacing: 2, breakLine: true } },
    { text: TALK[id][2], options: { fontSize: TALK[id][2].length > 150 ? 11.5 : 13 } }], { x: x + 0.2, y: y + 0.1, w: w - 0.3, h: h - 0.15, paraSpaceAfter: 3 });
}
function proofs(slide, items, x, y, w, h, fs_ = 12.5) {
  tb(slide, items.map((t, i) => ({ text: t, options: { bullet: { code: "2713" }, breakLine: i < items.length - 1 } })), { x, y, w, h, fontSize: fs_, paraSpaceAfter: 6, color: "2B2B2B" });
}
function footer(slide, id) { const [who, m] = TALK[id];
  slide.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 4.93, w: 1.75, h: 0.27, fill: { color: HEX.dk1 }, line: { color: HEX.dk1 }, objectName: "speaker chip" });
  tb(slide, `${who.toUpperCase()} · ~${mmss(m)}`, { x: 0.58, y: 4.95, w: 1.65, h: 0.24, fontSize: 9.5, bold: true, color: "FFFFFF", valign: "middle" });
  tb(slide, [{ text: "Live: email.html#" + id, options: { hyperlink: { url: `${SITE}#${id}` }, color: HEX.accent1 } }], { x: 2.4, y: 4.95, w: 3.5, h: 0.24, fontSize: 9.5, valign: "middle" }); }
function speak(slide, id, script, extra = "") { note(slide, TALK[id][0], `SAY (simple words): ${TALK[id][2]}  ${script}${extra ? "  IF ASKED: " + extra : ""}  LIVE VERSION: ${SITE}#${id}`); }
function screen(id, title, kick, opts) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" }); kicker(s, kick);
  if (opts.wide) { simpleBox(s, id, 0.5, 1.3, 9.0, 0.72); picture(s, opts.img, 0.5, 2.12, 9.0, opts.imgH || 1.9, title); if (opts.proofs) proofs(s, opts.proofs, 0.5, 2.15 + (opts.imgH || 1.9), 9.0, 0.75, 12); }
  else { simpleBox(s, id, 0.5, 1.3, 4.0, 1.12); if (opts.proofs) proofs(s, opts.proofs, 0.5, 2.55, 4.0, 2.3); if (opts.img) picture(s, opts.img, 4.75, 1.3, 4.75, 3.55, title); }
  footer(s, id); return s; }

let s;
pres.addSection({ title: "Talk" });
// title slide
s = pres.addSlide({ masterName: "DARK_TITLE", sectionTitle: "Talk" });
s.addText("Do marketing emails make money?", { placeholder: "title" });
s.addText([{ text: "A randomized experiment on 64,000 customers", options: { breakLine: true, fontSize: 18, color: "FFFFFF" } },
  { text: " ", options: { breakLine: true, fontSize: 8 } },
  { text: "Group 10 · Sahil · Zimo · Feipeng Liu · Sreekar · Shounak", options: { breakLine: true, fontSize: 15, bold: true, color: "FFFFFF" } },
  { text: "EN.553.413/613 Applied Statistics and Data Science I · Prof. Suryanarayana Maddu", options: { breakLine: true, fontSize: 13 } },
  { text: "Johns Hopkins University · Final project presentation · December 7, 2026", options: { fontSize: 13 } }], { placeholder: "body" });
note(s, "Sahil", "Good afternoon. We are Group 10: Sahil, Zimo, Feipeng, Sreekar and Shounak. Our question: do marketing emails make money, and how? (10 seconds, then next slide.)");
// ---------- statistical talk slides: question -> method (why) -> formulation -> assumptions (checked) -> result ----------
const MATH = "Cambria";
// "X_{T}" -> subscript, "S^{2}" -> superscript
function runs(str, opt = {}) { const out = []; const re = /([_^])\{([^}]*)\}/g; let i = 0, m;
  while ((m = re.exec(str))) { if (m.index > i) out.push({ text: str.slice(i, m.index), options: { ...opt } });
    out.push({ text: m[2], options: { ...opt, [m[1] === "_" ? "subscript" : "superscript"]: true } }); i = re.lastIndex; }
  if (i < str.length) out.push({ text: str.slice(i), options: { ...opt } }); return out; }
function eqLines(lines, fs_ = 10.5) { const out = [];
  lines.forEach((ln, k) => { const lab = Array.isArray(ln) ? ln[0] : null, body = Array.isArray(ln) ? ln[1] : ln;
    if (lab) out.push({ text: lab + "  ", options: { fontSize: fs_ - 2, bold: true, color: "5C5C5C" } });
    const r = runs(body, { fontFace: MATH, fontSize: fs_ }); if (k < lines.length - 1) r[r.length - 1].options.breakLine = true; out.push(...r); });
  return out; }
function label(slide, text, x, y, w) { tb(slide, text, { x, y, w, h: 0.2, fontSize: 8.5, bold: true, color: "8A5D00", charSpacing: 1.5 }); }
function mslide(id, title, plain, o) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" }); kicker(s, plain);
  const LX = 0.5, LW = 5.15, RX = 5.85, RW = 3.65;
  label(s, "QUESTION AND WHY THIS METHOD", LX, 1.33, LW);
  tb(s, o.why, { x: LX, y: 1.52, w: LW, h: 0.52, fontSize: 9.5 });
  const eh = o.eqH || 1.25;
  s.addShape(pres.shapes.RECTANGLE, { x: LX, y: 2.08, w: LW, h: eh, fill: { color: HEX.lt2 }, line: { color: "E3E3E3" }, objectName: "formulation box" });
  label(s, "FORMULATION (course notation)", LX + 0.1, 2.12, LW);
  tb(s, eqLines(o.eq, o.eqFs || 10.5), { x: LX + 0.1, y: 2.32, w: LW - 0.2, h: eh - 0.27, paraSpaceAfter: 2 });
  const ay = 2.08 + eh + 0.08;
  const hdr = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } });
  s.addTable([[hdr("Assumption"), hdr("Does it hold in our data?")], ...o.assume], { x: LX, y: ay, w: LW, colW: [1.6, 3.55], fontSize: 8.5, fontFace: THEME.bodyFontFace, color: S.text1,
    border: { type: "solid", pt: 0.5, color: "E3E3E3" }, margin: [2, 5, 2, 5], objectName: "assumptions table" });
  if (o.img) picture(s, o.img, RX, 1.33, RW, o.imgH || 2.0, title);
  const ry = 1.33 + (o.img ? (o.imgH || 2.0) + 0.1 : 0);
  label(s, "RESULT AND INTERPRETATION", RX, ry, RW);
  tb(s, o.results.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < o.results.length - 1 } })), { x: RX, y: ry + 0.22, w: RW, h: 4.85 - ry - 0.22, fontSize: o.resFs || 10.5, paraSpaceAfter: 4 });
  footer(s, id); return s; }
const cell = (t, o = {}) => ({ text: t, options: o });

// s1 · research question, notation, methods
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Research question, notation and methods", { placeholder: "title" });
kicker(s, "Do marketing emails raise revenue, how, which email, and for whom? Randomized experiment, 64,000 customers (Hillstrom, 2008)");
tb(s, eqLines([["Unit", "customer i = 1, …, 64,000, randomized 1:1:1 to arm Z_{i} ∈ {C: no email, M: men's email, W: women's email}"],
  ["Outcomes (2 weeks)", "B_{i} ∈ {0, 1} bought;   X_{i} ≥ 0 dollars spent (X_{i} = 0 if B_{i} = 0)"],
  ["Parameters", "μ_{a} = E[X | Z = a] revenue per customer;   θ_{a} = P(B = 1 | Z = a);   m_{a} = E[X | B = 1, Z = a];   μ_{a} = θ_{a} m_{a}"]], 11),
  { x: 0.5, y: 1.38, w: 9.0, h: 0.95, paraSpaceAfter: 3 });
{ const H = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } });
  s.addTable([[H("Research question"), H("Hypothesis / target"), H("Method (course concept)"), H("Why this method")],
    ["Q1  Does an email raise revenue?", "H0: μT = μC  vs  H1: μT ≠ μC", "Two-sample test statistic, p-value, 95% CI; Type I error control", "Compares two means from independent random groups; CLT applies with n ≈ 21,000 per arm"],
    ["Q2  How: more buyers or more spend per buyer?", "μT/μC = (θT/θC) × (mT/mC)", "Nonparametric bootstrap, percentile CI", "No formula for the SE of a ratio of ratios; no distribution assumed for skewed spend"],
    ["Q3  Which email converts better?", "P(θM > θW | data)", "Bayesian inference: Beta prior, Binomial likelihood, Monte Carlo", "Yes/no outcome; conjugate posterior in closed form; direct probability statement"],
    ["Q4  For whom does each email work?", "P(B = 1 | x) and email × group terms", "Logistic regression by maximum likelihood", "Binary outcome with covariates; coefficients are odds ratios"]],
    { x: 0.5, y: 2.4, w: 9.0, colW: [2.0, 2.0, 2.4, 2.6], fontSize: 9.5, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, margin: [3, 5, 3, 5], objectName: "question-method table" }); }
footer(s, "s1");
note(s, "Sahil", "A shop emailed 64,000 past customers a men's email, a women's email, or nothing, chosen at random. Notation: mu is revenue per customer, theta the probability of buying, m the mean spend among buyers, and mu = theta times m. Four questions, each matched to one method from the course, and the last column says why that method fits. Q1 and Q2 form one concept (testing plus bootstrap), Q3 is Bayesian inference, Q4 is logistic regression.");

// s2 · design, data, identifying assumptions
s = mslide("s2", "Design and data: why the comparison is causal", "Randomized assignment: differences in outcomes are caused by the email, not by pre-existing differences", {
  why: "Before any test we ask what a difference between groups can mean. Assignment Z was randomized, so Z is independent of every pre-treatment variable, and a difference in means estimates a causal effect.",
  eq: [["Estimand", "Δ = μ_{T} − μ_{C} = E[X | Z = T] − E[X | Z = C]"],
    ["Estimator", "X̄_{T} − X̄_{C},   X̄_{a} = (1/n_{a}) Σ X_{i} over arm a   (unbiased)"],
    ["Balance check", "T = (X̄_{T} − X̄_{C}) / SE for each pre-email variable;  expect |T| < 2"]],
  eqH: 0.98,
  assume: [["Random assignment", `Yes. 10 balance tests on pre-email variables: largest |T| = ${R.max_abs_balance_t.toFixed(2)}`],
    ["Independent customers (no interference)", "Plausible: one email per customer, separate purchases"],
    ["Outcome measured for everyone", "Yes: no missing values; n = 21,306 / 21,307 / 21,387"],
    ["Well-behaved outcome", "No: 99% of X are $0; buyers spend $29.99 to $499 (floor and cap). Handled by large n (CLT) and the bootstrap"]],
  img: "s2", imgH: 1.95,
  results: ["Unit: one customer. Variables: arm, visit, purchase, spend; pre-email: past spend, recency, new/returning, channel, past category",
    "Groups look the same before the email, so we read differences afterwards as effects of the email",
    "Limit of scope: one retailer, two-week outcome window"] });
note(s, "Sahil", "Why can we trust the comparison? The email was assigned by randomization, so the arm is independent of everything about the customer. The difference in sample means is then an unbiased estimate of the causal effect. We checked the randomization: ten balance tests, largest T is 0.89. The outcome is unusual, 99 percent zeros with a floor and a cap, which is why the next slides lean on the CLT with large n and on the bootstrap. IF ASKED: no interference means one customer's email does not change another's purchase.");

// s3 · A/B test
s = mslide("s3", "Q1 · Both emails raise revenue per customer", "Two-sample test of means, unequal variances; two comparisons fixed in advance; two-sided, α = 0.05", {
  why: "Is the revenue gap larger than chance alone would produce? We compare two means from independent random groups. Spreads differ between arms, so we use the unpooled (Welch) statistic, not the pooled t.",
  eq: [["Hypotheses", "H_{0}: μ_{T} = μ_{C}   vs   H_{1}: μ_{T} ≠ μ_{C}"],
    ["Statistic", "T_{W} = (X̄_{T} − X̄_{C}) / √( S_{T}^{2}/n_{T} + S_{C}^{2}/n_{C} )"],
    ["Sample variance", "S^{2} = (1/(n − 1)) Σ (X_{i} − X̄)^{2}"],
    ["Null distribution", "T_{W} ≈ N(0, 1) by the CLT;   p = 2[1 − Φ(|t|)]"],
    ["95% CI", "(X̄_{T} − X̄_{C}) ± 1.96 √( S_{T}^{2}/n_{T} + S_{C}^{2}/n_{C} )"]],
  eqH: 1.42,
  assume: [["Independent samples", "Yes, by randomization"],
    ["CLT: sample means ≈ normal", `Checked, since X is 99% zeros: bootstrap SE ${bM.diff.se_boot.toFixed(3)} vs formula ${bM.welch_se.toFixed(3)}; simulated 95% CI coverage ${Math.round(100 * R.foundations.coverage["20000"])}% at n = 20,000 (only ${Math.round(100 * R.foundations.coverage["200"])}% at n = 200)`],
    ["Equal variances", "Not needed (unpooled SE)"]],
  img: "s3", imgH: 1.75,
  results: [`Men's: difference ${usd(wMC.diff)}, SE ${wMC.se.toFixed(3)}, t = ${wMC.t.toFixed(2)}, p = ${sci(wMC.p)}, CI [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}]`,
    `Women's: ${usd(wWC.diff)}, SE ${wWC.se.toFixed(3)}, t = ${wWC.t.toFixed(2)}, p = ${sci(wWC.p)}, CI [${wWC.ci95[0].toFixed(2)}, ${wWC.ci95[1].toFixed(2)}]`,
    "Reject H0 for both: revenue per customer rises from $0.65 to $1.42 and $1.08",
    "p is P(gap this extreme | H0), not P(H0 | data)"], resFs: 10 });
note(s, "Zimo", "Question one: is the gap bigger than chance? Null: the email does nothing to mean revenue. Because the arms have different spreads we use the unpooled statistic. With 21,000 customers per arm the CLT makes T approximately standard normal under the null, even though spend is 99 percent zeros, and we verified that: the bootstrap standard error equals the formula one, and simulated coverage is 94 percent at our sample size but only 60 percent at n = 200. Results: T = 5.30 and 3.26; both intervals exclude zero. IF ASKED: on the board T = 0.770 / 0.145 = 5.30.");

// s4 · Type I error and multiple testing
s = mslide("s4", "Type I error and multiple testing", "Ask 20 questions where nothing differs and something looks \"significant\", so we fixed our hypotheses first", {
  why: "A p-value below 0.05 is only meaningful if we limit how many tests we run. We demonstrate the Type I error on our own data and state the rule we followed.",
  eq: [["Type I error", "α = P(reject H_{0} | H_{0} true) = 0.05 per test"],
    ["k independent tests", "P(≥ 1 false alarm) = 1 − (1 − α)^{k}   (0.64 for k = 20)"],
    ["Bonferroni", "test each at level α/k, so P(≥ 1 false alarm) ≤ α"],
    ["Type II error", "β = P(not reject H_{0} | H_{1} true);  power = 1 − β"]],
  eqH: 1.2,
  assume: [["H0 true in the demo", "Yes by construction: the no-email group is split in two at random, so no question has a real effect"],
    ["Tests independent", `No: the 20 questions share customers, so they are correlated. Measured rate ${Math.round(100 * R.multiple_tests.fwer)}% over ${R.multiple_tests.splits.toLocaleString()} splits, below the 64% formula`],
    ["Per-test level is 5%", `Yes: ${(100 * R.multiple_tests.per_test_rate).toFixed(1)}% of all tests; ${(100 * R.type1.rejection_rate).toFixed(1)}% of ${R.type1.reps.toLocaleString()} single fake experiments`]],
  img: "s4", imgH: 1.95,
  results: ["Two hypotheses fixed in advance (each email vs none); both pass even Bonferroni (p < 0.025)",
    `Men's vs women's revenue (p = ${wMW.p.toFixed(3)}) was not planned and fails 0.05/3: not claimed`,
    `Bonferroni in the demo: ${(100 * R.multiple_tests.bonferroni_fwer).toFixed(1)}% of splits`,
    `Power at n = 21,306 per arm ≥ ${Math.round(100 * Math.min(R.foundations.power.women_vs_control.power, R.foundations.power.men_vs_women.power))}%: a miss was unlikely`], resFs: 10 });
note(s, "Zimo", "Before more results, how we avoid fooling ourselves. A Type I error is rejecting a true null; at alpha 0.05 it happens 5 percent of the time per test. We show it on our data: split the no-email group at random, so nothing differs, and ask twenty questions of that split. Each row is one question; orange dots are false alarms. The textbook formula gives 64 percent for twenty independent tests; ours share customers, so they are correlated and the measured rate is 47 percent. That is why we fixed two hypotheses in advance, and why we do not claim the unplanned men's versus women's revenue gap. On the website press the button live.");

// s5 · bootstrap decomposition
s = mslide("s5", "Q2 · More buyers; spend per buyer looks similar", "Revenue per customer = P(buy) × mean spend per buyer; uncertainty by the nonparametric bootstrap", {
  why: "Where does the lift come from? Revenue factors exactly into a buyer ratio and a spend-per-buyer ratio. A ratio of ratios has no simple SE formula and spend is skewed, so we use the nonparametric bootstrap.",
  eq: [["Identity", "μ = θ m   ⇒   μ_{T}/μ_{C} = (θ_{T}/θ_{C}) × (m_{T}/m_{C})"],
    ["Bootstrap", "for b = 1, …, B (B = 10,000): resample n_{T} and n_{C} customers with"],
    "replacement within each arm; recompute the three ratios R*_{b}",
    ["Percentile 95% CI", "[2.5% quantile, 97.5% quantile] of R*_{1}, …, R*_{B}"]],
  eqH: 1.2,
  assume: [["Sample represents the population; i.i.d. within arm", "Yes: randomized arms, n ≈ 21,000 each; arms resampled separately, sizes fixed as in the design"],
    ["Bootstrap matches known theory", `Yes: bootstrap SE of the mean difference = ${bM.diff.se_boot.toFixed(3)} vs formula ${bM.welch_se.toFixed(3)}`],
    ["Buyers comparable across arms", "No: the email brings in new buyers, so mT/mC is descriptive, not a causal effect on any one customer"]],
  img: "s5_tiles", imgH: 1.2,
  results: [`Men's: revenue ×${ci(bM.revenue_ratio)}; buyers ×${ci(bM.buyer_ratio)}; spend per buyer ×${ci(bM.basket_ratio)}`,
    `Women's: revenue ×${ci(bW.revenue_ratio)}; buyers ×${ci(bW.buyer_ratio)}; spend per buyer ×${ci(bW.basket_ratio)}`,
    `Per 1,000 customers ${(1000 * C0.conv_rate).toFixed(1)} buy without an email, ${(1000 * M.conv_rate).toFixed(1)} with the men's email; mean spend per buyer $${C0.basket.toFixed(0)} vs $${M.basket.toFixed(0)}`,
    "Buyer-ratio CIs exclude 1; spend-per-buyer CIs include 1 but allow ±20%, so we say \"looks similar\", not \"unchanged\"",
    "Robust to big orders: dropping the top 10 spenders per arm moves the lift $0.77 → $0.74"], resFs: 9.5 });
note(s, "Sreekar", "Question two: where does the extra revenue come from? Revenue per customer is the probability of buying times the mean spend per buyer, so the revenue ratio factors exactly into a buyer ratio times a spend-per-buyer ratio. There is no simple standard error for these ratios and spend is very skewed, so we bootstrap: resample each arm with replacement ten thousand times, recompute the three ratios each time, and take the middle 95 percent. We validated the bootstrap against the formula SE for the mean difference. Result: the buyer ratio is 2.19 with an interval well above one; the spend-per-buyer ratio is 1.00 with an interval that includes one but still allows about 20 percent either way. One caution: buyers with and without the email are not the same people, so we say spending per buyer looks similar, not that it is unchanged.");

// s6 · Bayesian inference
const pMW = pc["Mens E-Mail > Womens E-Mail"].prob;
s = mslide("s6", "Q3 · The men's email converts more customers", "Bayesian inference for the buying probability θ of each arm: Beta prior, Binomial likelihood, Beta posterior", {
  why: "Which email is better? On revenue the two emails could not be separated (unplanned, p = 0.03). Buying is a yes/no outcome with far less noise, and the Bayesian posterior gives a direct probability that θM > θW.",
  eq: [["Likelihood", "B_{i} ~ Bernoulli(θ), h = Σ B_{i}:   p(x | θ) = θ^{h} (1 − θ)^{n − h}"],
    ["Prior", "θ ~ Beta(α_{0}, β_{0});    posterior ∝ likelihood × prior"],
    ["Posterior", "θ | x ~ Beta(α_{0} + h, β_{0} + n − h)"],
    ["Posterior mean", "E[θ | x] = (α_{0} + h) / (α_{0} + β_{0} + n)"],
    ["Comparison", "P(θ_{M} > θ_{W} | x) by Monte Carlo: 400,000 posterior draws"]],
  eqH: 1.42,
  assume: [["Independent Bernoulli trials, one θ per arm", "Reasonable for an arm-level rate (randomized); differences between customers are modelled in Q4"],
    ["Prior choice", "Checked: flat Beta(1,1), Jeffreys, Beta(2,198) and a sceptical Beta(29,4971) all give P ≥ 0.9998"],
    ["Monte Carlo error", "Negligible with 400,000 draws; sequential updating equals one batch update (unit test)"]],
  img: "s6", imgH: 1.8,
  results: [`Posteriors (flat prior): C Beta(${R.posterior["No E-Mail"].a}, ${R.posterior["No E-Mail"].b}), M Beta(${R.posterior["Mens E-Mail"].a}, ${R.posterior["Mens E-Mail"].b}), W Beta(${R.posterior["Womens E-Mail"].a}, ${R.posterior["Womens E-Mail"].b})`,
    `Posterior means ${pct(R.posterior["No E-Mail"].mean)}, ${pct(R.posterior["Mens E-Mail"].mean)}, ${pct(R.posterior["Womens E-Mail"].mean)}`,
    `P(θM > θW | data) = ${pMW.toFixed(4)}; 95% credible interval for θM − θW: ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_lo).toFixed(2)} to ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_hi).toFixed(2)} points`,
    "The curves look Gaussian because n is large (posterior ≈ normal)"], resFs: 10 });
note(s, "Feipeng Liu", "Question three: which email converts better? Each customer buys or not, a Bernoulli trial with probability theta. With a Beta prior the posterior is again Beta: add the buyers to alpha and the non-buyers to beta. We compare the two emails by drawing 400,000 values from each posterior and counting how often men's is larger: 0.9999. The answer does not depend on the prior: four priors, including a sceptical one centred on the no-email rate, all give at least 0.9998. The posteriors are Beta but look Gaussian because n is about 21,000. On the website press Play to watch sequential updating. IF ASKED: this is a probability about theta given the data, unlike a p-value.");

// s7 · logistic regression
const mo = { c: lgp("Men's only", "No E-Mail").p, m: lgp("Men's only", "Mens E-Mail").p, w: lgp("Men's only", "Womens E-Mail").p };
{ const HOt = R.logistic_holdout, wo = { c: lgp("Women's only", "No E-Mail").p, m: lgp("Women's only", "Mens E-Mail").p, w: lgp("Women's only", "Womens E-Mail").p };
s = mslide("s7", "Q4 · For whom does each email work?", "Logistic regression for P(buy | customer profile), fitted by maximum likelihood, with email × past-purchase interactions", {
  why: "Does the effect differ by customer type? The outcome is binary and we want to adjust for customer features, so we model the log-odds linearly; interactions let each email's effect depend on what the customer bought before.",
  eq: [["Model", "p_{i} = P(B_{i} = 1 | x_{i}) = 1 / (1 + exp(−x_{i}^{T}β)),   log(p_{i}/(1 − p_{i})) = x_{i}^{T}β"],
    ["Log-likelihood", "ℓ(β) = Σ [ y_{i} x_{i}^{T}β − log(1 + exp(x_{i}^{T}β)) ]"],
    ["Newton–Raphson", "β ← β + (X^{T}WX)^{−1} X^{T}(y − p),   W = diag(p_{i}(1 − p_{i}))"],
    ["Uncertainty", "Cov(β̂) ≈ (X^{T}WX)^{−1} (inverse Fisher information); odds ratio e^{β}"]],
  eqH: 1.25, eqFs: 10,
  assume: [["Log-odds linear in features", "Past spend enters as log(1 + spend); other features are indicators"],
    ["Independent customers; no perfect collinearity", `Yes; Newton–Raphson converged in ${LG.iterations} iterations; our fit matches scikit-learn (unit test)`],
    ["Model is useful out of sample", `Held-out 30%: accuracy ${(100 * HOt.accuracy_model).toFixed(1)}% only ties the "nobody buys" baseline (rare event), but log-loss ${HOt.logloss_model.toFixed(4)} < ${HOt.logloss_baseline.toFixed(4)} and AUC ${HOt.auc_model.toFixed(2)} > 0.5`]],
  img: "s7", imgH: 1.75,
  results: [`Men's-wear buyers: P(buy) ${pct(mo.c)} → ${pct(mo.m)} (men's email, ×${(mo.m / mo.c).toFixed(1)}) or ${pct(mo.w)} (women's, ×${(mo.w / mo.c).toFixed(1)})`,
    `Women's-wear buyers: ${pct(wo.c)} → ${pct(wo.m)} (×${(wo.m / wo.c).toFixed(1)}) or ${pct(wo.w)} (×${(wo.w / wo.c).toFixed(1)})`,
    `Odds ratios: recency ${lgc("recency (months)").odds_ratio.toFixed(2)} per month [${lgc("recency (months)").or_lo.toFixed(2)}, ${lgc("recency (months)").or_hi.toFixed(2)}]; new customer ${lgc("new customer").odds_ratio.toFixed(2)}`,
    `Interactions: AIC ${LG.aic["no interactions"].toFixed(1)} → ${LG.aic["with interactions"].toFixed(1)}, a small gain, so group differences are suggestive, not established`], resFs: 10 }); }
note(s, "Shounak", "Question four: for whom? The outcome is yes or no, so we model the log-odds of buying as linear in the customer's features, with interactions between each email and what the customer bought before. There is no closed form, so we maximise the likelihood by Newton-Raphson; standard errors come from the inverse Fisher information. Results: the men's email about doubles the chance of buying for every group; the women's email does little for men's-wear buyers. But the interactions improve AIC only slightly, so that difference is suggestive. We also tested the model on 30 percent of customers it had not seen: accuracy only ties the nobody-buys baseline because buying is rare, but log-loss and AUC are better, so we use the model to explain, not to forecast individuals.");

// s8 · interpretation, uncertainty, limitations
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Interpretation, uncertainty and limitations", { placeholder: "title" });
kicker(s, "What the data establish, how sure we are, and what they cannot tell us");
{ const col = (x, w, head, items, fill) => { s.addShape(pres.shapes.RECTANGLE, { x, y: 1.35, w, h: 3.45, fill: { color: fill }, line: { color: fill }, objectName: head });
    tb(s, head, { x: x + 0.15, y: 1.43, w: w - 0.3, h: 0.3, fontSize: 13, bold: true, fontFace: THEME.headFontFace });
    tb(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })), { x: x + 0.15, y: 1.8, w: w - 0.3, h: 2.95, fontSize: 10.5, paraSpaceAfter: 5 }); };
  col(0.5, 3.0, "Conclusions (with uncertainty)", [
    `Both emails raise revenue per customer: +${usd(wMC.diff)} [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}] and +${usd(wWC.diff)} [${wWC.ci95[0].toFixed(2)}, ${wWC.ci95[1].toFixed(2)}] in two weeks (causal: randomized)`,
    `The lift comes mainly from more buyers (×${bM.buyer_ratio.obs.toFixed(2)} and ×${bW.buyer_ratio.obs.toFixed(2)}); spend per buyer looks similar`,
    `The men's email converts more than the women's: P = ${pMW.toFixed(4)}`,
    "The men's email helps every customer group; group differences are suggestive"], "EAF2FD");
  col(3.6, 2.9, "Why we believe it (validity)", [
    "Randomized, balanced groups (max |T| = 0.89)",
    `CLT verified for 99%-zero spend: bootstrap SE = formula SE; coverage ${Math.round(100 * R.foundations.coverage["20000"])}% at our n`,
    "Hypotheses fixed in advance; unplanned comparison not claimed",
    "Posterior unchanged across four priors",
    "Lift survives dropping or capping the largest orders",
    "Three methods agree; own code checked by 55 unit tests against scipy / scikit-learn"], HEX.lt2);
  col(6.6, 2.9, "Limitations", [
    "Two-week window: no long-run or repeat-purchase effects",
    "Spend floor $29.99 and cap $499; only 578 buyers, so a ±20% change in spend per buyer cannot be ruled out",
    "Buyers differ across arms: spend per buyer is not a causal comparison",
    "Logistic model predicts weakly (AUC 0.64); interactions barely improve AIC",
    "One retailer in 2008: may not generalize"], "FDECE3"); }
footer(s, "s8");
note(s, "Shounak", "To summarise with the uncertainty attached: both emails raise revenue, with confidence intervals well away from zero, and because of randomization this is causal. The lift comes mainly from more buyers. The men's email converts best. Middle column: why we believe it, each assumption was checked on our data. Right column: what we cannot say: only two weeks, spend is capped, few buyers so a 20 percent change in spend per buyer cannot be excluded, and one retailer in 2008. Recommendation: send the men's email widely.");

// s9 · under the hood
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Everything is checkable · Questions?", { placeholder: "title" }); kicker(s, "Thank you · live site: sahiljangra12.github.io/asda-final-project");
simpleBox(s, "s9", 0.5, 1.3, 9.0, 0.6);
[["Run the real code", "Our Python, the full data and all 55 unit tests run live in the browser (Code Lab).", "lab.html"], ["Methods and Q&A", "Every concept: formula, board derivation, function and unit test.", "methods.html"], ["Report dataset", "Concrete strength: nonlinear regression, splines, ridge and lasso.", "concrete.html"]].forEach(([h, t, u], k) => { const x = 0.5 + k * 3.05;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 2.15, w: 2.85, h: 2.45, fill: { color: HEX.lt2 }, line: { color: "E3E3E3" }, objectName: h });
  tb(s, h, { x: x + 0.2, y: 2.3, w: 2.45, h: 0.4, fontSize: 16, bold: true, fontFace: THEME.headFontFace });
  tb(s, t, { x: x + 0.2, y: 2.8, w: 2.45, h: 1.1, fontSize: 12.5 });
  tb(s, [{ text: "Open " + u, options: { hyperlink: { url: SITE.replace("email.html", u) }, color: HEX.accent1, bold: true } }], { x: x + 0.2, y: 4.05, w: 2.45, h: 0.35, fontSize: 12 }); });
footer(s, "s9");
speak(s, "s9", "Thank you. We are happy to open any function or run any test.", "python -m pytest runs all 55 tests; run_all.py reproduces every number.");

pres.addSection({ title: "Backup: technical detail" });
// =====================================================================

s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup: technical detail" });
s.addText("Bayesian view: the men's email converts best", { placeholder: "title" });
kicker(s, "prior θ ~ Beta(1,1); posterior θ | x ~ Beta(1 + h, 1 + n − h); comparisons by Monte Carlo");
fig(s, "H3_posteriors.png", 0.4, 1.4, 5.8, 1.985, "Posterior densities");
const prow = (lab, k) => [lab, { text: pc[k].prob >= 0.9999 ? ">0.999" : pc[k].prob.toFixed(3), options: { bold: true, align: "right" } }, { text: `${(100 * pc[k].diff_lo).toFixed(2)} to ${(100 * pc[k].diff_hi).toFixed(2)} pp`, options: { align: "right" } }];
s.addTable([
  [{ text: "Posterior probability", options: { bold: true } }, { text: "P", options: { bold: true, align: "right" } }, { text: "95% interval of difference", options: { bold: true, align: "right" } }],
  prow("θ_men > θ_ctrl", "Mens E-Mail > No E-Mail"), prow("θ_women > θ_ctrl", "Womens E-Mail > No E-Mail"), prow("θ_men > θ_women", "Mens E-Mail > Womens E-Mail")],
  { x: 6.4, y: 1.45, w: 3.1, colW: [1.05, 0.75, 1.3], fontSize: 11, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, objectName: "posterior table" });
tb(s, `Unlike revenue, conversion separates the emails: buying is a 0/1 outcome with far less noise than dollar spend. Results are unchanged under Jeffreys, a 1% informative prior, and a sceptical prior centred on "no effect" worth 5,000 customers.`,
  { x: 6.4, y: 3.4, w: 3.1, h: 1.7, fontSize: 12 });
note(s, "Feipeng Liu", "Conjugacy: Beta prior times Binomial likelihood gives a Beta posterior, so updating is just adding buyers to alpha and non-buyers to beta. We estimate P(theta_A > theta_B) by drawing 400,000 values from each posterior. The difference in conversion between the two emails is clear, while the revenue difference was not: dollars are much noisier than 0/1 purchases. Prior sensitivity: even a sceptical prior centred at the control rate, worth 5,000 customers, leaves the probabilities above 0.999. Live demo: the interactive explorer lets you change the prior and the amount of data.");

// ---------- logistic regression ----------
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup: technical detail" });
s.addText("Logistic regression: who buys, and for whom", { placeholder: "title" });
kicker(s, "P(buy | x) = 1 / (1 + e^(−xᵀβ)); MLE by Newton–Raphson; odds ratios e^β with 95% CIs");
fig(s, "H5_heterogeneity.png", 0.4, 1.4, 5.6, 2.37, "Predicted chance of buying by group and email");
const HO = R.logistic_holdout;
const orRows = ["men's email", "women's email", "new customer", "log(1 + past spend)", "recency (months)", "women's email x men's only"].map(t => { const c = lgc(t); return [t, `${c.odds_ratio.toFixed(2)} (${c.or_lo.toFixed(2)}–${c.or_hi.toFixed(2)})`]; });
s.addTable([[{ text: "Term", options: { bold: true } }, { text: "Odds ratio (95% CI)", options: { bold: true } }], ...orRows],
  { x: 6.2, y: 1.45, w: 3.3, colW: [1.75, 1.55], fontSize: 10.5, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, objectName: "odds ratio table" });
tb(s, [{ text: `Baseline: bought both, no email, phone. AIC ${LG.aic["no interactions"].toFixed(1)} without and ${LG.aic["with interactions"].toFixed(1)} with email × group interactions.`, options: { breakLine: true } },
  { text: `Held-out check (fit on 70%, test on ${HO.n_test.toLocaleString()} customers): accuracy ${(100 * HO.accuracy_model).toFixed(1)}% = baseline "nobody buys" (buying is rare, so accuracy is uninformative). Log-loss ${HO.logloss_model.toFixed(4)} vs ${HO.logloss_baseline.toFixed(4)}; AUC ${HO.auc_model.toFixed(2)} vs 0.5; top 10% of scores hold ${Math.round(100 * HO.top10_recall)}% of buyers (precision ${(100 * HO.top10_precision).toFixed(1)}%, ${HO.top10_lift.toFixed(1)}× base rate). We use the model to explain, not to forecast individuals.` }], { x: 0.5, y: 3.95, w: 9, h: 1.2, fontSize: 11, paraSpaceAfter: 4 });
note(s, "Shounak", "Bernoulli likelihood; log-odds linear in the features; no closed form, so Newton–Raphson: beta <- beta + (X'WX)^-1 X'(y - p). At the MLE the score X'(y - p) = 0, which also means the average fitted probability equals the observed buying rate. Group predictions switch each customer's email on and off and average their predicted probabilities. Feipeng's check: on a 30% test set the model ties the nobody-buys baseline on accuracy (99.1%) because buying is rare, but beats it on log-loss, AUC and precision/recall of the top 10%.");

// =====================================================================
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup: technical detail" });
s.addText("Do a few big orders drive the lift? No", { placeholder: "title" });
kicker(s, "Spend is 99% zeros with a $499 cap; recompute the lift after dropping or capping the biggest orders");
fig(s, "H8_spend_robustness.png", 0.6, 1.3, 8.8, 3.27, "Spend of every buyer and the lift without the biggest orders");
{ const RM = R.spend_robustness["Mens E-Mail"], RW = R.spend_robustness["Womens E-Mail"];
  tb(s, `Dropping the top 10 spenders from every group: men's lift $${RM["all data"].toFixed(2)} → $${RM["drop top 10 each"].toFixed(2)}, women's $${RW["all data"].toFixed(2)} → $${RW["drop top 10 each"].toFixed(2)}. Capping every order at $200 still leaves $${RM["cap at $200"].toFixed(2)} and $${RW["cap at $200"].toFixed(2)}. The lift comes mainly from more buyers (${RM.buyers} and ${RW.buyers} vs ${R.spend_robustness.buyers_control}).`,
    { x: 0.5, y: 4.6, w: 9.0, h: 0.6, fontSize: 12.5 }); }
note(s, "Zimo", "Zimo's check. Most customers spent nothing, so we asked whether a few large purchases drive the average revenue difference. We do not remove them, they are real revenue, but we measure their influence. The left panel shows every purchase by group with its mean; the right panel recomputes the lift after dropping the biggest spenders or capping orders. The lift barely moves, so it is stable; it comes mainly from the number of buyers, matching the bootstrap.");

// =====================================================================

s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup: technical detail" });
s.addText("Backup: where each method lives in the code", { placeholder: "title" });
const code = [
  ["Method", "Function in src/asda/stats_tools.py", "Unit test in tests/"],
  ["Test statistic, p-value", "welch_t(x_t, x_c)", "test_welch_matches_scipy"],
  ["Type I error, A/A tests", "hillstrom_analysis.type1_demo", "test_type1_error_rate_is_near_alpha"],
  ["Bootstrap, percentile CI", "bootstrap_two_sample, percentile_ci", "test_bootstrap_se_matches_analytic…"],
  ["Beta–Binomial update", "beta_posterior(h, n, α0, β0)", "test_beta_posterior_update_and_sequential…"],
  ["P(θA > θB), Monte Carlo", "prob_greater(post_a, post_b, M)", "test_prob_greater_symmetric_and_extreme"],
  ["Logistic regression, MLE", "logistic_fit(X, y)", "test_logistic_matches_sklearn_unpenalized"],
  ["Revenue identity", "hillstrom_analysis.decomposition_stats", "test_revenue_identity_holds_exactly"],
];
s.addTable(code.map((r, i) => r.map(t => ({ text: t, options: i === 0 ? { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } : {} }))),
  { x: 0.5, y: 1.2, w: 9, colW: [2.6, 3.3, 3.1], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, rowH: 0.4, objectName: "code map" });
tb(s, "Reproduce everything: python src/hillstrom_analysis.py (seed 20261207) · python -m pytest (55 tests)", { x: 0.5, y: 4.75, w: 9, h: 0.35, fontSize: 12, color: "5C5C5C" });
note(s, "All", "If asked to find a function: every statistical method is a short, commented function in stats_tools.py, written from the course formulas, and each has a test comparing it with scipy or with a property from lecture.");

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("wrote", OUT);
})();
