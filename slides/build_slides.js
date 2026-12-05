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
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.25, w: 9.0, h: 0.65, fontSize: 24, bold: true, color: S.text1, valign: "top", align: "left", fontFace: THEME.headFontFace }, text: "" } },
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
// ---------- statistical talk slides: why this method -> formulation -> assumptions checked -> result (all text >= 12 pt) ----------
const MATH = "Cambria";
function runs(str, opt = {}) { const out = []; const re = /([_^])\{([^}]*)\}/g; let i = 0, m;
  while ((m = re.exec(str))) { if (m.index > i) out.push({ text: str.slice(i, m.index), options: { ...opt } });
    out.push({ text: m[2], options: { ...opt, [m[1] === "_" ? "subscript" : "superscript"]: true } }); i = re.lastIndex; }
  if (i < str.length) out.push({ text: str.slice(i), options: { ...opt } }); return out; }
function eqLines(lines, fs_ = 14) { const out = [];
  lines.forEach((ln, k) => { const r = runs(ln, { fontFace: MATH, fontSize: fs_ }); if (k < lines.length - 1) r[r.length - 1].options.breakLine = true; out.push(...r); });
  return out; }
function label(slide, text, x, y, w, name) { tb(slide, text, { x, y, w, h: 0.22, fontSize: 10, bold: true, color: "8A5D00", charSpacing: 1.5, ...(name ? { objectName: name } : {}) }); }
function who(slide, id) { const [name] = TALK[id];
  tb(slide, [{ text: `${name}  ·  ` , options: { bold: true } }, { text: "live demo: email.html#" + id, options: { hyperlink: { url: `${SITE}#${id}` }, color: HEX.accent1 } }], { x: 3.6, y: 5.25, w: 4.5, h: 0.25, fontSize: 9, color: "5C5C5C", align: "right" }); }
const OK = t => [{ text: "✓ ", options: { bold: true, color: "1E7B34" } }, { text: t }];
const NO = t => [{ text: "✗ ", options: { bold: true, color: "C0392B" } }, { text: t }];
const CLIP = f => path.join(ROOT, "slides/clips", f);
function media(slide, f, x, y, w, h, name) { const b = fs.readFileSync(CLIP(f + ".png")), pw = b.readUInt32BE(16), ph = b.readUInt32BE(20), k = Math.min(w / pw, h / ph), ww = pw * k, hh = ph * k;
  slide.addMedia({ type: "video", path: CLIP(f + ".mp4"), cover: "image/png;base64," + b.toString("base64"), x: x + (w - ww) / 2, y, w: ww, h: hh, objectName: "clip " + name });
  tb(slide, "▶ click the picture to play the demo", { x, y: y + hh + 0.02, w, h: 0.2, fontSize: 9, color: "5C5C5C", align: "center" }); }
function mslide(id, title, o) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" });
  const LX = 0.5, LW = 5.5, RX = 6.2, RW = 3.3;
  tb(s, [{ text: "1  Why this method:  ", options: { bold: true, color: "8A5D00" } }, { text: o.why }], { x: LX, y: 0.98, w: LW, h: 0.62, fontSize: 12.5, objectName: "g1 why" });
  const eh = 0.36 + 0.3 * o.eq.length;
  s.addShape(pres.shapes.RECTANGLE, { x: LX, y: 1.66, w: LW, h: eh, fill: { color: HEX.lt2 }, line: { color: "D9D9D9" }, objectName: "g2 formulation box" });
  label(s, "2  FORMULATION", LX + 0.12, 1.7, LW, "g2 formulation label");
  tb(s, eqLines(o.eq, o.eqFs || 14), { x: LX + 0.12, y: 1.94, w: LW - 0.2, h: eh - 0.3, paraSpaceAfter: 3, objectName: "g2 formulation equations" });
  const ay = 1.66 + eh + 0.12;
  const hdr = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } });
  s.addTable([[hdr("3  Assumption"), hdr("Holds in our data?")], ...o.assume.map(([x, y]) => [{ text: x, options: { bold: true } }, { text: y }])],
    { x: LX, y: ay, w: LW, colW: [1.95, 3.55], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [3, 6, 3, 6], objectName: "g3 assumptions table" });
  let ry = 0.98;
  const src = o.video ? CLIP(o.video + ".png") : SHOT(o.img), n = pres.slides.length;       // this slide is number n; its pop-out is n + 1
  { const b = fs.readFileSync(src), pw = b.readUInt32BE(16), ph = b.readUInt32BE(20), ih = o.imgH || 1.7, k = Math.min(RW / pw, ih / ph);
    s.addImage({ path: src, x: RX + (RW - pw * k) / 2, y: ry, w: pw * k, h: ph * k, hyperlink: { slide: n + 1, tooltip: "Click to enlarge" }, objectName: "thumbnail", altText: title });
    tb(s, o.video ? "▶ click the picture: it opens large and plays" : "click the picture to enlarge", { x: RX, y: ry + ph * k + 0.02, w: RW, h: 0.2, fontSize: 9, color: "5C5C5C", align: "center" });
    ry += ih + 0.27; }
  label(s, "4  RESULT", RX, ry, RW, "g4 result label");
  tb(s, o.results.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < o.results.length - 1 } })), { x: RX, y: ry + 0.26, w: RW, h: 5.05 - ry - 0.26, fontSize: 12.5, paraSpaceAfter: 6, objectName: "g4 result text" });
  who(s, id);
  // hidden pop-out slide right after: the picture or demo clip, large. Reached only by clicking the thumbnail; → continues the talk.
  { const pop = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
    pop.addText(title, { placeholder: "title" });
    const b = fs.readFileSync(src), pw = b.readUInt32BE(16), ph = b.readUInt32BE(20), AW = 8.6, AH = 3.85, k = Math.min(AW / pw, AH / ph), ww = pw * k, hh = ph * k, x = 0.5 + (9.0 - ww) / 2;
    if (o.video) pop.addMedia({ type: "video", path: CLIP(o.video + ".mp4"), cover: "image/png;base64," + b.toString("base64"), x, y: 0.98, w: ww, h: hh, objectName: "clip " + o.video });
    else pop.addImage({ path: src, x, y: 0.98, w: ww, h: hh, objectName: "popout picture", altText: title });
    tb(pop, o.video ? "Demo clip (plays automatically; click it to replay).  Press → to continue." : "Press → to continue.", { x: 0.5, y: 4.9, w: 9.0, h: 0.25, fontSize: 11, color: "5C5C5C", align: "center", objectName: "popout caption" });
    pop.addNotes("Pop-out of the previous slide's picture. Hidden slide: shown only when the thumbnail is clicked. Press → to go on to the next slide."); }
  return s; }

// s1 · research question, notation, methods
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Research question, notation and methods", { placeholder: "title" });
tb(s, "Do marketing emails raise revenue? How, which email, and for whom?  64,000 customers randomized to no email (C), men's (M) or women's email (W); two-week outcomes (Hillstrom, 2008).", { x: 0.5, y: 0.98, w: 9.0, h: 0.55, fontSize: 13 });
s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 1.6, w: 9.0, h: 0.78, fill: { color: HEX.lt2 }, line: { color: "D9D9D9" }, objectName: "notation box" });
tb(s, eqLines(["B_{i} ∈ {0, 1} bought,   X_{i} ≥ 0 dollars spent,   μ = E[X] revenue per customer",
  "θ = P(B = 1),   m = E[X | B = 1] spend per buyer,   so   μ = θ m"], 14), { x: 0.65, y: 1.66, w: 8.7, h: 0.68, paraSpaceAfter: 3 });
{ const H = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } }), B = t => ({ text: t, options: { bold: true } });
  s.addTable([[H("Question"), H("Target"), H("Method"), H("Why this method")],
    [B("Q1  Does an email raise revenue?"), "H0: μT = μC", "Two-sample test, p-value, CI", "Two means, independent groups, large n"],
    [B("Q2  More buyers or more spend each?"), "μT/μC = (θT/θC)(mT/mC)", "Nonparametric bootstrap", "No SE formula for a ratio of ratios"],
    [B("Q3  Which email converts better?"), "P(θM > θW | data)", "Bayesian: Beta prior, Binomial data", "Yes/no outcome; direct probability"],
    [B("Q4  For whom does it work?"), "P(B = 1 | x)", "Logistic regression (MLE)", "Binary outcome with covariates"]],
    { x: 0.5, y: 2.5, w: 9.0, colW: [2.75, 2.05, 2.2, 2.0], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [4, 6, 4, 6], objectName: "g2 question-method table" }); }
who(s, "s1");
note(s, "Sahil", "A shop emailed 64,000 past customers a men's email, a women's email, or nothing, chosen at random. Notation: mu is revenue per customer, theta the probability of buying, m the mean spend among buyers, and mu = theta times m. Four questions, each matched to one method from the course, and the last column says why that method fits. Q1 and Q2 form one concept (testing plus bootstrap), Q3 is Bayesian inference, Q4 is logistic regression.");

// s2 · design and data
s = mslide("s2", "Design and data: why the comparison is causal", {
  why: "the email was assigned at random, so the arm is independent of customer traits and a difference in means is a causal effect.",
  eq: ["Estimand:   Δ = μ_{T} − μ_{C}", "Estimator:   X̄_{T} − X̄_{C}   (unbiased under randomization)", "Balance check:   T = (X̄_{T} − X̄_{C}) / SE,   expect |T| < 2"],
  assume: [["Random assignment", OK(`max |T| = ${R.max_abs_balance_t.toFixed(2)} over 10 pre-email variables`)],
    ["No interference", OK("one email per customer")],
    ["Well-behaved outcome", NO("99% spent $0; floor $29.99, cap $499. So: CLT with large n, and bootstrap")]],
  img: "s2", imgH: 1.85,
  results: ["n = 21,306 / 21,307 / 21,387; no missing values", "Groups alike before the email, so later differences are effects of the email", "Scope: one retailer, two weeks"] });
note(s, "Sahil", "Why can we trust the comparison? The email was assigned by randomization, so the arm is independent of everything about the customer. The difference in sample means is then an unbiased estimate of the causal effect. We checked the randomization: ten balance tests, largest T is 0.89. The outcome is unusual, 99 percent zeros with a floor and a cap, which is why the next slides lean on the CLT with large n and on the bootstrap. IF ASKED: no interference means one customer's email does not change another's purchase.");

// s3 · A/B test
s = mslide("s3", "Q1 · Both emails raise revenue per customer", {
  why: "we compare two means from independent random groups. Spreads differ between arms, so we use the unpooled standard error.",
  eq: ["H_{0}: μ_{T} = μ_{C}    vs    H_{1}: μ_{T} ≠ μ_{C}     (two-sided, α = 0.05)",
    "T_{W} = (X̄_{T} − X̄_{C}) / √( S_{T}^{2}/n_{T} + S_{C}^{2}/n_{C} )",
    "Under H_{0}:  T_{W} ≈ N(0, 1) by the CLT,   p = 2[1 − Φ(|t|)]",
    "95% CI:  (X̄_{T} − X̄_{C}) ± 1.96 SE"],
  assume: [["Independent samples", OK("randomized")],
    ["CLT (X is 99% zeros)", OK(`bootstrap SE ${bM.diff.se_boot.toFixed(3)} = formula ${bM.welch_se.toFixed(3)}; CI coverage ${Math.round(100 * R.foundations.coverage["20000"])}% at our n`)],
    ["Equal variances", [{ text: "not needed (unpooled SE)" }]]],
  img: "s3", imgH: 1.75,
  results: [`Men's: +${usd(wMC.diff)}, t = ${wMC.t.toFixed(2)}, p = 1.2 × 10⁻⁷, CI [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}]`,
    `Women's: +${usd(wWC.diff)}, t = ${wWC.t.toFixed(2)}, p = ${wWC.p.toFixed(4)}, CI [${wWC.ci95[0].toFixed(2)}, ${wWC.ci95[1].toFixed(2)}]`,
    "Reject H0 for both emails"] });
note(s, "Zimo", "Question one: is the gap bigger than chance? Null: the email does nothing to mean revenue. Because the arms have different spreads we use the unpooled statistic. With 21,000 customers per arm the CLT makes T approximately standard normal under the null, even though spend is 99 percent zeros, and we verified that: the bootstrap standard error equals the formula one, and simulated coverage is 94 percent at our sample size but only 60 percent at n = 200. Results: T = 5.30 and 3.26; both intervals exclude zero. IF ASKED: on the board T = 0.770 / 0.145 = 5.30.");

// s4 · Type I error and multiple testing
s = mslide("s4", "Type I error and multiple testing", {
  why: "p < 0.05 means little if we run many tests. We show this on our own data, then state the rule we followed.",
  eq: ["α = P(reject H_{0} | H_{0} true) = 0.05 per test",
    "k independent tests:  P(≥ 1 false alarm) = 1 − (1 − α)^{k}",
    "Bonferroni: test each at α/k",
    "Power = 1 − β = 1 − P(miss | H_{1} true)"],
  assume: [["H0 true in the demo", OK("no-email group split at random, 20 questions asked")],
    ["Independent tests", NO(`tests share customers: ${Math.round(100 * R.multiple_tests.fwer)}% measured vs 64% by formula (k = 20)`)],
    ["5% level per test", OK(`${(100 * R.multiple_tests.per_test_rate).toFixed(1)}% of tests were false alarms`)]],
  video: "s4_twenty_questions", imgH: 1.75,
  results: ["Two hypotheses fixed in advance; both pass Bonferroni", `Men's vs women's revenue (p = ${wMW.p.toFixed(2)}) was unplanned: not claimed`,
    `Power ≥ ${Math.round(100 * Math.min(R.foundations.power.women_vs_control.power, R.foundations.power.men_vs_women.power))}% at n = 21,306`] });
note(s, "Zimo", "Before more results, how we avoid fooling ourselves. A Type I error is rejecting a true null; at alpha 0.05 it happens 5 percent of the time per test. We show it on our data: split the no-email group at random, so nothing differs, and ask twenty questions of that split. Each row is one question; orange dots are false alarms. The textbook formula gives 64 percent for twenty independent tests; ours share customers, so they are correlated and the measured rate is 47 percent. That is why we fixed two hypotheses in advance, and why we do not claim the unplanned men's versus women's revenue gap. On the website press the button live.");

// s5 · bootstrap decomposition
s = mslide("s5", "Q2 · More buyers; spend per buyer looks similar", {
  why: "revenue splits exactly into buyers × spend per buyer. A ratio of ratios has no SE formula and spend is skewed, so we bootstrap.",
  eq: ["μ = θ m    ⇒    μ_{T}/μ_{C} = (θ_{T}/θ_{C}) × (m_{T}/m_{C})",
    "Resample each arm with replacement, B = 10,000 times",
    "95% CI = [2.5%, 97.5%] quantiles of the B ratios"],
  assume: [["i.i.d. within arm, large n", OK("randomized; n ≈ 21,000 per arm")],
    ["Agrees with theory", OK(`bootstrap SE ${bM.diff.se_boot.toFixed(3)} vs formula ${bM.welch_se.toFixed(3)}`)],
    ["Buyers comparable across arms", NO("the email adds new buyers, so mT/mC only describes; it is not a causal effect")]],
  video: "s5_bootstrap", imgH: 1.6,
  results: [`Buyers: ×${bM.buyer_ratio.obs.toFixed(2)} [${bM.buyer_ratio.lo.toFixed(2)}, ${bM.buyer_ratio.hi.toFixed(2)}] men's, ×${bW.buyer_ratio.obs.toFixed(2)} [${bW.buyer_ratio.lo.toFixed(2)}, ${bW.buyer_ratio.hi.toFixed(2)}] women's`,
    `Spend per buyer: ×${bM.basket_ratio.obs.toFixed(2)} [${bM.basket_ratio.lo.toFixed(2)}, ${bM.basket_ratio.hi.toFixed(2)}] and ×${bW.basket_ratio.obs.toFixed(2)} [${bW.basket_ratio.lo.toFixed(2)}, ${bW.basket_ratio.hi.toFixed(2)}]: similar, but ±20% not ruled out`] });
note(s, "Sreekar", "Question two: where does the extra revenue come from? Revenue per customer is the probability of buying times the mean spend per buyer, so the revenue ratio factors exactly into a buyer ratio times a spend-per-buyer ratio. There is no simple standard error for these ratios and spend is very skewed, so we bootstrap: resample each arm with replacement ten thousand times, recompute the three ratios each time, and take the middle 95 percent. We validated the bootstrap against the formula SE for the mean difference. Result: the buyer ratio is 2.19 with an interval well above one; the spend-per-buyer ratio is 1.00 with an interval that includes one but still allows about 20 percent either way. One caution: buyers with and without the email are not the same people, so we say spending per buyer looks similar, not that it is unchanged.");

// s6 · Bayesian inference
const pMW = pc["Mens E-Mail > Womens E-Mail"].prob;
s = mslide("s6", "Q3 · The men's email converts more customers", {
  why: "buying (yes/no) is far less noisy than dollars, and the posterior gives P(θM > θW) directly.",
  eq: ["Likelihood:   p(x | θ) = θ^{h} (1 − θ)^{n − h},   h buyers of n",
    "Prior:   θ ~ Beta(α_{0}, β_{0})",
    "Posterior:   θ | x ~ Beta(α_{0} + h, β_{0} + n − h)",
    "P(θ_{M} > θ_{W} | x) by Monte Carlo, 400,000 draws"],
  assume: [["Bernoulli trials, one θ per arm", OK("arm-level rate, randomized")],
    ["Prior choice", OK("4 priors, incl. a sceptical one: all P ≥ 0.9998")],
    ["Monte Carlo error", OK("negligible with 400,000 draws")]],
  video: "s6_updating", imgH: 1.6,
  results: [`Posterior means: ${pct(R.posterior["No E-Mail"].mean)} none, ${pct(R.posterior["Mens E-Mail"].mean)} men's, ${pct(R.posterior["Womens E-Mail"].mean)} women's`,
    `P(θM > θW | data) = ${pMW.toFixed(4)}`,
    `θM − θW: ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_lo).toFixed(2)} to ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_hi).toFixed(2)} points (95% credible)`] });
note(s, "Feipeng Liu", "Question three: which email converts better? Each customer buys or not, a Bernoulli trial with probability theta. With a Beta prior the posterior is again Beta: add the buyers to alpha and the non-buyers to beta. We compare the two emails by drawing 400,000 values from each posterior and counting how often men's is larger: 0.9999. The answer does not depend on the prior: four priors, including a sceptical one centred on the no-email rate, all give at least 0.9998. The posteriors are Beta but look Gaussian because n is about 21,000. On the website press Play to watch sequential updating. IF ASKED: this is a probability about theta given the data, unlike a p-value.");

// s7 · logistic regression
const mo = { c: lgp("Men's only", "No E-Mail").p, m: lgp("Men's only", "Mens E-Mail").p, w: lgp("Men's only", "Womens E-Mail").p };
{ const HOt = R.logistic_holdout, wo = { c: lgp("Women's only", "No E-Mail").p, m: lgp("Women's only", "Mens E-Mail").p, w: lgp("Women's only", "Womens E-Mail").p };
s = mslide("s7", "Q4 · For whom does each email work?", {
  why: "binary outcome with customer features, so we model the log-odds. Email × past-purchase interactions show for whom.",
  eq: ["P(B_{i} = 1 | x_{i}) = 1 / (1 + exp(−x_{i}^{T}β))",
    "ℓ(β) = Σ [ y_{i} x_{i}^{T}β − log(1 + exp(x_{i}^{T}β)) ]",
    "Newton–Raphson:  β ← β + (X^{T}WX)^{−1} X^{T}(y − p)",
    "Cov(β̂) ≈ (X^{T}WX)^{−1};   odds ratio = e^{β}"],
  assume: [["Log-odds linear in x", OK("past spend enters as log(1 + spend)")],
    ["MLE found", OK(`converged in ${LG.iterations} steps; matches scikit-learn`)],
    ["Predicts unseen customers", [{ text: `weakly: AUC ${HOt.auc_model.toFixed(2)}; accuracy only ties "nobody buys"` }]]],
  video: "s7_build_customer", imgH: 1.6,
  results: [`Men's-wear buyers: men's email ×${(mo.m / mo.c).toFixed(1)}, women's ×${(mo.w / mo.c).toFixed(1)}`,
    `Women's-wear buyers: ×${(wo.m / wo.c).toFixed(1)} and ×${(wo.w / wo.c).toFixed(1)}`,
    `Interactions: AIC ${LG.aic["no interactions"].toFixed(1)} → ${LG.aic["with interactions"].toFixed(1)}, so suggestive only`] }); }
note(s, "Shounak", "Question four: for whom? The outcome is yes or no, so we model the log-odds of buying as linear in the customer's features, with interactions between each email and what the customer bought before. There is no closed form, so we maximise the likelihood by Newton-Raphson; standard errors come from the inverse Fisher information. Results: the men's email about doubles the chance of buying for every group; the women's email does little for men's-wear buyers. But the interactions improve AIC only slightly, so that difference is suggestive. We also tested the model on 30 percent of customers it had not seen: accuracy only ties the nobody-buys baseline because buying is rare, but log-loss and AUC are better, so we use the model to explain, not to forecast individuals.");

// s8 · interpretation, uncertainty, limitations
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Interpretation, uncertainty and limitations", { placeholder: "title" });
{ const col = (grp, x, w, head, items, fill) => { s.addShape(pres.shapes.RECTANGLE, { x, y: 1.0, w, h: 4.05, fill: { color: fill }, line: { color: fill }, objectName: grp + " box" });
    tb(s, head, { x: x + 0.15, y: 1.08, w: w - 0.3, h: 0.35, fontSize: 17, bold: true, fontFace: THEME.headFontFace, objectName: grp + " head" });
    tb(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })), { x: x + 0.15, y: 1.5, w: w - 0.3, h: 3.5, fontSize: 14, paraSpaceAfter: 8, objectName: grp + " text" }); };
  col("g1", 0.5, 3.0, "Conclusions", [
    `Both emails raise revenue: +${usd(wMC.diff)} [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}] and +${usd(wWC.diff)} [${wWC.ci95[0].toFixed(2)}, ${wWC.ci95[1].toFixed(2)}] per customer (causal)`,
    `Mainly more buyers (×${bM.buyer_ratio.obs.toFixed(2)}, ×${bW.buyer_ratio.obs.toFixed(2)}); spend per buyer looks similar`,
    `Men's email converts best: P = ${pMW.toFixed(4)}`,
    "Advice: send the men's email"], "EAF2FD");
  col("g2", 3.6, 2.9, "Why we believe it", [
    "Randomized, balanced groups",
    "CLT checked: bootstrap SE = formula SE",
    "Hypotheses fixed in advance",
    "Same answer under four priors",
    "Lift survives removing the biggest orders"], HEX.lt2);
  col("g3", 6.6, 2.9, "Limitations", [
    "Only two weeks of outcomes",
    "Spend capped at $499; 578 buyers, so ±20% in spend per buyer not ruled out",
    "Buyers differ across arms",
    "Logistic model predicts weakly (AUC 0.64)",
    "One retailer, 2008"], "FDECE3"); }
who(s, "s8");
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
  { x: 6.2, y: 1.45, w: 3.3, colW: [1.75, 1.55], fontSize: 11.5, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, objectName: "odds ratio table" });
tb(s, [{ text: `Baseline: bought both, no email, phone. AIC ${LG.aic["no interactions"].toFixed(1)} without and ${LG.aic["with interactions"].toFixed(1)} with email × group interactions.`, options: { breakLine: true } },
  { text: `Held-out 30%: accuracy ${(100 * HO.accuracy_model).toFixed(1)}% ties the "nobody buys" baseline (rare event); log-loss ${HO.logloss_model.toFixed(4)} vs ${HO.logloss_baseline.toFixed(4)}; AUC ${HO.auc_model.toFixed(2)}; top 10% of scores hold ${Math.round(100 * HO.top10_recall)}% of buyers.` }], { x: 0.5, y: 3.95, w: 9, h: 1.2, fontSize: 12.5, paraSpaceAfter: 5 });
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

const { execFileSync } = require("child_process");
(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  execFileSync("python3", [path.join(ROOT, "slides/add_motion.py"), OUT], { stdio: "inherit" });
  console.log("wrote", OUT);
})();
