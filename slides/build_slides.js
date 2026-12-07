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
// the email-only site we present from, and the section of it that matches each slide
const STORY = "https://sahiljangra12.github.io/hillstrom-email-experiment/";
const STORY_AT = { s1: "data", s2: "approach", s3: "q1", s4: "alarms", s5: "q2", s6: "q3", s7: "q4", s8: "limits", s9: "verdict" };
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
  tb(slide, [{ text: "Live: hillstrom-email-experiment/#" + (STORY_AT[id] || "top"), options: { hyperlink: { url: `${STORY}#${STORY_AT[id] || "top"}` }, color: HEX.accent1 } }], { x: 2.4, y: 4.95, w: 3.5, h: 0.24, fontSize: 9.5, valign: "middle" }); }
function speak(slide, id, script, extra = "") { note(slide, TALK[id][0], `SAY (simple words): ${TALK[id][2]}  ${script}${extra ? "  IF ASKED: " + extra : ""}  LIVE VERSION: ${STORY}#${STORY_AT[id] || "top"}`); }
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
  tb(slide, [{ text: `${name}  ·  ` , options: { bold: true } }, { text: "live: hillstrom-email-experiment/#" + (STORY_AT[id] || "top"), options: { hyperlink: { url: `${STORY}#${STORY_AT[id] || "top"}` }, color: HEX.accent1 } }], { x: 3.6, y: 5.25, w: 4.5, h: 0.25, fontSize: 9, color: "5C5C5C", align: "right" }); }
const OK = t => [{ text: "✓ ", options: { bold: true, color: "1E7B34" } }, { text: t }];
const NO = t => [{ text: "✗ ", options: { bold: true, color: "C0392B" } }, { text: t }];
const CLIP = f => path.join(ROOT, "slides/clips", f);
// animated GIF of the live demo: plays by itself and loops in slide-show mode, no click needed
function media(slide, f, x, y, w, h, name) { const b = fs.readFileSync(CLIP(f + ".png")), pw = b.readUInt32BE(16), ph = b.readUInt32BE(20), k = Math.min(w / pw, h / ph), ww = pw * k, hh = ph * k;
  slide.addImage({ path: CLIP(f + ".gif"), x: x + (w - ww) / 2, y, w: ww, h: hh, objectName: "demo " + name, altText: "Animated demo: " + name }); }
function mslide(id, title, o) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" });
  const LX = 0.5, LW = 5.3, RX = 5.95, RW = 3.55;
  tb(s, [{ text: "1  Why this method:  ", options: { bold: true, color: "8A5D00" } }, { text: o.why }], { x: LX, y: 0.98, w: LW, h: 0.62, fontSize: 12.5, objectName: "g1 why" });
  const eh = 0.36 + 0.3 * o.eq.length;
  s.addShape(pres.shapes.RECTANGLE, { x: LX, y: 1.66, w: LW, h: eh, fill: { color: HEX.lt2 }, line: { color: "D9D9D9" }, objectName: "g2 formulation box" });
  label(s, "2  FORMULATION", LX + 0.12, 1.7, LW, "g2 formulation label");
  tb(s, eqLines(o.eq, o.eqFs || 14), { x: LX + 0.12, y: 1.94, w: LW - 0.2, h: eh - 0.3, paraSpaceAfter: 3, objectName: "g2 formulation equations" });
  const ay = 1.66 + eh + 0.12;
  const hdr = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } });
  s.addTable([[hdr("3  Assumption"), hdr("Holds in our data?")], ...o.assume.map(([x, y]) => [{ text: x, options: { bold: true } }, { text: y }])],
    { x: LX, y: ay, w: LW, colW: [1.9, 3.4], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [3, 6, 3, 6], objectName: "g3 assumptions table" });
  let ry = 0.98;
  // the demo plays by itself on the slide (looping GIF); a static chart otherwise. Nothing to click.
  if (o.video) { media(s, o.video, RX, ry, RW, o.imgH || 2.1, title); ry += (o.imgH || 2.1) + 0.12; }
  else if (o.img) { picture(s, o.img, RX, ry, RW, o.imgH || 1.9, title); ry += (o.imgH || 1.9) + 0.12; }
  label(s, "4  RESULT", RX, ry, RW, "g4 result label");
  tb(s, o.results.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < o.results.length - 1 } })), { x: RX, y: ry + 0.26, w: RW, h: 5.05 - ry - 0.26, fontSize: 12.5, paraSpaceAfter: 6, objectName: "g4 result text" });
  who(s, id);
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

// ---------- helpers for the explained-formula slides ----------
const F = str => ({ text: runs(str, { fontFace: MATH, fontSize: 13.5 }) });                       // formula cell
const E = (lead, rest) => ({ text: [{ text: lead + "  ", options: { bold: true } }, { text: rest }] });   // explanation cell
const HD = t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } });
// "How the method works": every formula with what it does in our analysis and our numbers plugged in
function fslide(id, title, why, rows, foot) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" });
  tb(s, [{ text: "Why this method:  ", options: { bold: true, color: "8A5D00" } }, { text: why }], { x: 0.5, y: 0.98, w: 9.0, h: 0.52, fontSize: 13 });
  s.addTable([[HD("Step"), HD("Formula"), HD("What it does here, with our numbers")], ...rows.map(([st, f, e]) => [{ text: st, options: { bold: true } }, F(f), e])],
    { x: 0.5, y: 1.58, w: 9.0, colW: [1.3, 3.6, 4.1], fontSize: 13, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [7, 8, 7, 8], valign: "middle", objectName: "formula table" });
  if (foot) tb(s, foot, { x: 0.5, y: 4.72, w: 9.0, h: 0.4, fontSize: 12.5, bold: true, color: "8A5D00", objectName: "g2 takeaway" });
  who(s, id); return s; }
// "Checks and result": assumptions verified on our data, the result with its uncertainty, and the chart or self-playing demo
function rslide(id, title, o) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
  s.addText(title, { placeholder: "title" });
  const LX = 0.5, LW = 5.2, RX = 5.9, RW = 3.6;
  s.addTable([[HD("Assumption"), HD("Does it hold in our data?")], ...o.assume.map(([x, y]) => [{ text: x, options: { bold: true } }, { text: y }])],
    { x: LX, y: 1.0, w: LW, colW: [1.7, 3.5], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [4, 6, 4, 6], objectName: "assumptions table" });
  const ry = o.resY || 3.05;
  label(s, "RESULT AND INTERPRETATION", LX, ry, LW, "g2 result label");
  tb(s, o.results.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < o.results.length - 1 } })), { x: LX, y: ry + 0.26, w: LW, h: 5.1 - ry - 0.26, fontSize: 13, paraSpaceAfter: 6, objectName: "g2 result text" });
  if (o.video) media(s, o.video, RX, 1.0, RW, 3.3, title); else if (o.img) picture(s, o.img, RX, 1.0, RW, 3.3, title);
  if (o.cap) tb(s, o.cap, { x: RX, y: 4.4, w: RW, h: 0.6, fontSize: 11, color: "5C5C5C", align: "center" });
  who(s, id); return s; }
const pMW = pc["Mens E-Mail > Womens E-Mail"].prob;
const mo = { c: lgp("Men's only", "No E-Mail").p, m: lgp("Men's only", "Mens E-Mail").p, w: lgp("Men's only", "Womens E-Mail").p };
const wo = { c: lgp("Women's only", "No E-Mail").p, m: lgp("Women's only", "Mens E-Mail").p, w: lgp("Women's only", "Womens E-Mail").p };
const PM = R.posterior["Mens E-Mail"], PWm = R.posterior["Womens E-Mail"], PC = R.posterior["No E-Mail"];

// 3 · design and data
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Design and data: why the comparison is causal", { placeholder: "title" });
tb(s, [{ text: "Why it matters:  ", options: { bold: true, color: "8A5D00" } }, { text: "before any test we must know what a difference between groups means. Here the email was assigned at random." }], { x: 0.5, y: 0.98, w: 5.7, h: 0.52, fontSize: 13 });
s.addTable([[HD("Step"), HD("Formula"), HD("What it does here, with our numbers")],
  [{ text: "Target", options: { bold: true } }, F("Δ = μ_{T} − μ_{C}"), E("The causal effect:", "change in mean revenue per customer if a customer is emailed.")],
  [{ text: "Estimator", options: { bold: true } }, F("X̄_{T} − X̄_{C}"), E("Difference of sample means.", "Unbiased for Δ because random assignment makes the arms alike in everything except the email.")],
  [{ text: "Balance check", options: { bold: true } }, F("T = (X̄_{T} − X̄_{C}) / SE  on pre-email variables"), E("Did the randomization work?", `10 tests on past spend, recency, new/returning…: largest |T| = ${R.max_abs_balance_t.toFixed(2)}, all below 2.`)]],
  { x: 0.5, y: 1.58, w: 5.7, colW: [1.1, 1.9, 2.7], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [4, 6, 4, 6], valign: "middle", objectName: "design table" });
media(s, "n_rand", 6.4, 1.0, 3.1, 2.3, "Chance assigns each customer to one of three boxes");
label(s, "THE DATA", 6.4, 3.4, 3.1);
tb(s, ["n = 21,306 / 21,307 / 21,387; no missing values", "99% of customers spent $0; buyers spend $29.99 to $499", "So spend is far from normal: we rely on the CLT with large n, and on the bootstrap"].map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < 2 } })), { x: 6.4, y: 3.64, w: 3.1, h: 1.45, fontSize: 12, paraSpaceAfter: 4 });
who(s, "s2");
note(s, "Sahil", "Why can we trust the comparison? Our target is delta, the change in mean revenue caused by the email. We estimate it with the difference in sample means, which is unbiased because the email was assigned by randomization, so the arms are alike in everything except the email. We checked that the randomization worked with ten balance tests on pre-email variables: the largest T is 0.89. One thing to note about the data: 99 percent of customers spent zero and spend has a floor and a cap, so it is far from normal. That is why the next slides rely on the CLT with large n and on the bootstrap. IF ASKED: no interference means one customer's email does not change another customer's purchase.");

// 4 · Q1 method
s = fslide("s3", "Q1 · Method: two-sample test of means", "Q1 asks whether mean revenue differs between two independent random groups. Spreads differ between arms, so we use the unpooled standard error.", [
  ["Hypotheses", "H_{0}: μ_{T} = μ_{C}   vs   H_{1}: μ_{T} ≠ μ_{C}", E("H0: the email does not change mean revenue.", "Two-sided, α = 0.05, fixed before looking at outcomes.")],
  ["Estimate", "X̄_{T} − X̄_{C}", E("Observed gap:", `$${M.revenue_per_customer.toFixed(2)} − $${C0.revenue_per_customer.toFixed(2)} = ${usd(wMC.diff)} per customer (men's email).`)],
  ["Standard error", "SE = √( S_{T}^{2}/n_{T} + S_{C}^{2}/n_{C} )", E("How much the gap would vary by chance alone.", `S² is the sample variance of each arm: SE = $${wMC.se.toFixed(3)}.`)],
  ["Test statistic", "T_{W} = (X̄_{T} − X̄_{C}) / SE  ≈  N(0, 1) under H_{0}", E("The gap in SE units.", `By the CLT it is standard normal if H0 is true: T = ${wMC.diff.toFixed(3)} / ${wMC.se.toFixed(3)} = ${wMC.t.toFixed(2)}.`)],
  ["p-value, CI", "p = 2[1 − Φ(|t|)];   (X̄_{T} − X̄_{C}) ± 1.96 SE", E("Chance of a gap this extreme if H0 were true:", `p = 1.2 × 10⁻⁷. Plausible effects: [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}].`)]]);
note(s, "Zimo", "Question one: is the revenue gap bigger than chance? Walk down the table. The null hypothesis says the email does not change mean revenue. Our estimate is the difference in sample means, 77 cents for the men's email. The standard error says how much that gap would move by chance; we use the unpooled version because the arms have different spreads: 14.5 cents. Dividing gives T = 5.30, the gap measured in standard errors, and by the CLT T is standard normal under the null. The p-value is the chance of a gap this extreme if the null were true, about one in nine million, and the 95 percent interval is 49 cents to 1.05 dollars.");

// 5 · Q1 checks and result
s = rslide("s3", "Q1 · Checks and result: both emails raise revenue", {
  assume: [["Independent samples", OK("Yes: arms formed by randomization")],
    ["CLT: sample means ≈ normal, although X is 99% zeros", OK(`Verified: bootstrap SE ${bM.diff.se_boot.toFixed(3)} = formula SE ${bM.welch_se.toFixed(3)}; simulated 95% CI coverage ${Math.round(100 * R.foundations.coverage["20000"])}% at our n (only ${Math.round(100 * R.foundations.coverage["200"])}% at n = 200)`)],
    ["Equal variances", [{ text: "Not needed: the SE is unpooled" }]]],
  resY: 3.2,
  results: [`Men's email: +${usd(wMC.diff)}, T = ${wMC.t.toFixed(2)}, p = 1.2 × 10⁻⁷, 95% CI [${wMC.ci95[0].toFixed(2)}, ${wMC.ci95[1].toFixed(2)}]`,
    `Women's email: +${usd(wWC.diff)}, T = ${wWC.t.toFixed(2)}, p = ${wWC.p.toFixed(4)}, 95% CI [${wWC.ci95[0].toFixed(2)}, ${wWC.ci95[1].toFixed(2)}]`,
    "We reject H0 for both: each email raises revenue per customer, and neither interval includes 0"],
  video: "n_shuffle", cap: "Shuffling the group labels 2,000 times: the gaps luck alone makes (grey) and the real gap (blue line)" });
note(s, "Zimo", "Does the method apply to our data? Independence holds by randomization. The CLT is the assumption to worry about, because spend is 99 percent zeros, so we verified it two ways: the bootstrap standard error equals the formula one, and in simulation the 95 percent interval covers the truth 94 percent of the time at our sample size, but only 60 percent at n = 200. Equal variances are not needed. Result: both emails raise revenue per customer; T is 5.30 and 3.26, and both intervals are well away from zero. IF ASKED: the p-value is the probability of the data given the null, not the probability that the null is true.");

// 6 · Type I error and multiple testing
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Type I error and multiple testing", { placeholder: "title" });
tb(s, [{ text: "Why it matters:  ", options: { bold: true, color: "8A5D00" } }, { text: "p < 0.05 means little if we run many tests. We show this on our own data and state the rule we followed." }], { x: 0.5, y: 0.98, w: 5.6, h: 0.52, fontSize: 13 });
s.addTable([[HD("Formula"), HD("What it does here, with our numbers")],
  [F("α = P(reject H_{0} | H_{0} true)"), E("Type I error (false alarm):", `5% per test by design. Demo: split the no-email group at random, so H0 is true: ${(100 * R.multiple_tests.per_test_rate).toFixed(1)}% of tests reject.`)],
  [F("P(≥ 1 alarm) = 1 − (1 − α)^{k}"), E("k independent tests:", `64% for k = 20. Our 20 questions share customers, so they are correlated: ${Math.round(100 * R.multiple_tests.fwer)}% measured over ${R.multiple_tests.splits.toLocaleString()} splits.`)],
  [F("Bonferroni: test each at α/k"), E("Keeps the overall rate ≤ α:", `${(100 * R.multiple_tests.bonferroni_fwer).toFixed(1)}% in the demo. Our two planned tests pass α/2 = 0.025.`)],
  [F("Power = 1 − β"), E("Chance to detect a real effect", `(β = Type II error, a miss): ≥ ${Math.round(100 * Math.min(R.foundations.power.women_vs_control.power, R.foundations.power.men_vs_women.power))}% at n = 21,306 per arm.`)]],
  { x: 0.5, y: 1.58, w: 5.6, colW: [2.6, 3.0], fontSize: 12, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.75, color: "D9D9D9" }, margin: [4, 6, 4, 6], valign: "middle", objectName: "type I table" });
media(s, "n_alarms", 6.3, 1.0, 3.2, 2.75, "Twenty questions asked of one random split");
tb(s, `So: two hypotheses fixed in advance. Men's vs women's revenue (p = ${wMW.p.toFixed(2)}) was unplanned: not claimed.`, { x: 6.3, y: 3.85, w: 3.2, h: 1.1, fontSize: 13, bold: true, color: "8A5D00", objectName: "g2 takeaway" });
who(s, "s4");
note(s, "Zimo", "Before more results, how we avoid fooling ourselves. A Type I error is rejecting a true null; at alpha 0.05 it happens 5 percent of the time per test. The animation shows it on our data: we split the no-email group at random, so nothing differs, and ask twenty questions of that split; orange dots are false alarms. For twenty independent tests the formula gives 64 percent; ours share customers, so they are correlated, and the measured rate is 47 percent. Bonferroni brings it back to about 3 percent. Power, the chance of detecting a real effect, was at least 96 percent. So we fixed two hypotheses in advance, and we do not claim the unplanned men's versus women's revenue gap.");

// 7 · Q2 method
s = fslide("s5", "Q2 · Method: split the lift, then bootstrap", "Q2 asks where the lift comes from. Revenue splits exactly into buyers × spend per buyer; a ratio of ratios has no SE formula and spend is skewed, so we simulate the uncertainty.", [
  ["Identity", "μ = θ m   ⇒   μ_{T}/μ_{C} = (θ_{T}/θ_{C}) × (m_{T}/m_{C})", E("Revenue per customer = P(buy) × mean spend per buyer.", `Men's email: ${bM.revenue_ratio.obs.toFixed(2)} = ${bM.buyer_ratio.obs.toFixed(2)} × ${bM.basket_ratio.obs.toFixed(2)}.`)],
  ["Resample", "draw n_{T}, n_{C} customers with replacement", E("Treat the sample as the population:", "redraw each arm's customers with replacement, keeping the arm sizes of the design.")],
  ["Recompute", "R*_{b} = ratios in resample b,   b = 1, …, B", E("Repeat B = 10,000 times.", "The spread of the 10,000 ratios shows how much they vary by chance.")],
  ["Percentile CI", "[2.5%, 97.5%] quantiles of R*_{1}, …, R*_{B}", E("The middle 95% of the bootstrap values.", `Buyer ratio: [${bM.buyer_ratio.lo.toFixed(2)}, ${bM.buyer_ratio.hi.toFixed(2)}].`)]]);
note(s, "Sreekar", "Question two: where does the extra revenue come from? Revenue per customer is the probability of buying times the mean spend per buyer, so the revenue ratio factors exactly: 2.18 equals 2.19 times 1.00 for the men's email. To put uncertainty on these ratios there is no simple formula, and spend is very skewed, so we use the nonparametric bootstrap. We treat the sample as the population: redraw each arm's customers with replacement, recompute the three ratios, and repeat ten thousand times. The middle 95 percent of those values is the confidence interval.");

// 8 · Q2 checks and result
s = rslide("s5", "Q2 · Checks and result: more buyers", {
  assume: [["Sample represents the population; i.i.d. within arm", OK("Yes: randomized arms, n ≈ 21,000 each, resampled separately")],
    ["Bootstrap agrees with known theory", OK(`Yes: bootstrap SE of the mean difference ${bM.diff.se_boot.toFixed(3)} vs formula ${bM.welch_se.toFixed(3)}`)],
    ["Buyers comparable across arms", NO("No: the email brings in new buyers, so mT/mC describes the data; it is not a causal effect on any one customer")]],
  resY: 3.5,
  results: [`Buyers: ×${bM.buyer_ratio.obs.toFixed(2)} [${bM.buyer_ratio.lo.toFixed(2)}, ${bM.buyer_ratio.hi.toFixed(2)}] men's, ×${bW.buyer_ratio.obs.toFixed(2)} [${bW.buyer_ratio.lo.toFixed(2)}, ${bW.buyer_ratio.hi.toFixed(2)}] women's: both exclude 1`,
    `Spend per buyer: ×${bM.basket_ratio.obs.toFixed(2)} [${bM.basket_ratio.lo.toFixed(2)}, ${bM.basket_ratio.hi.toFixed(2)}] and ×${bW.basket_ratio.obs.toFixed(2)} [${bW.basket_ratio.lo.toFixed(2)}, ${bW.basket_ratio.hi.toFixed(2)}]: looks similar, ±20% not ruled out`,
    "Not driven by big orders: lift $0.74 without the top 10 spenders"],
  video: "n_boot", cap: "The bootstrap running: 2,000 resamples build the three distributions" });
note(s, "Sreekar", "Checks first. The arms are random samples and we resample each one separately, as in the design. We validated the bootstrap against theory: its standard error for the mean difference matches the formula. One assumption does not hold: buyers with and without the email are not the same people, because the email brings in new buyers, so the spend-per-buyer ratio describes the data and is not a causal effect on any one customer. Result: the buyer ratio is 2.19 with an interval well above one. The spend-per-buyer ratio is 1.00, with an interval that includes one but still allows about 20 percent either way. So the lift comes mainly from more buyers, and spending per buyer looks similar. It is not driven by a few big orders.");

// 9 · Q3 method
s = fslide("s6", "Q3 · Method: Bayesian updating of the buying rate", "Q3 asks which email converts better. Buying (yes/no) is far less noisy than dollars, and a posterior gives the probability that θM > θW directly.", [
  ["Likelihood", "p(x | θ) = θ^{h} (1 − θ)^{n−h},   B_{i} ~ Bernoulli(θ)", E("Each customer buys with probability θ.", `Men's arm: h = ${PM.h} buyers out of n = ${PM.n.toLocaleString()}.`)],
  ["Prior", "θ ~ Beta(α_{0}, β_{0})", E("Belief about θ before the data.", "Beta(1, 1) is flat: every buying rate equally plausible.")],
  ["Posterior", "θ | x ~ Beta(α_{0} + h,  β_{0} + n − h)", E("Posterior ∝ likelihood × prior:", `add buyers to α, non-buyers to β. Men's: Beta(${PM.a}, ${PM.b}), mean ${pct(PM.mean)}.`)],
  ["Compare", "P(θ_{M} > θ_{W} | x)  by Monte Carlo", E("Draw 400,000 values from each posterior", "and count how often the men's rate is the larger one.")]]);
note(s, "Feipeng Liu", "Question three: which email converts better? Each customer buys or not, a Bernoulli trial with probability theta; the men's arm has 267 buyers out of 21,307. We start with a Beta prior; Beta(1,1) is flat. Because the Beta is conjugate to this likelihood, the posterior is again a Beta: add the buyers to alpha and the non-buyers to beta, which gives Beta(268, 21041) for the men's email. To compare the two emails we draw 400,000 values from each posterior and count how often the men's rate is larger.");

// 10 · Q3 checks and result
s = rslide("s6", "Q3 · Checks and result: the men's email converts more", {
  assume: [["Independent Bernoulli trials with one θ per arm", OK("Reasonable for an arm-level rate (randomized); differences between customers are modelled in Q4")],
    ["Result does not depend on the prior", OK("Flat, Jeffreys, Beta(2,198) and a sceptical Beta(29,4971) centred on the no-email rate: all give P ≥ 0.9998")],
    ["Monte Carlo error", OK("Negligible with 400,000 draws")]],
  resY: 3.6,
  results: [`Posterior means: ${pct(PC.mean)} no email, ${pct(PM.mean)} men's, ${pct(PWm.mean)} women's`,
    `P(θM > θW | data) = ${pMW.toFixed(4)}; θM − θW is between ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_lo).toFixed(2)} and ${(100 * pc["Mens E-Mail > Womens E-Mail"].diff_hi).toFixed(2)} points (95% credible)`,
    "A probability about θ given the data, unlike a p-value"],
  video: "n_post", cap: "Sequential updating: the posteriors as customers arrive. They look Gaussian at the end because n is large" });
note(s, "Feipeng Liu", "Checks: one theta per arm is reasonable for an arm-level rate, and question four models differences between customers. The prior does not drive the answer: four priors, including a sceptical one centred on the no-email rate, all give at least 0.9998. The animation shows sequential updating: we start flat, and as customers arrive the three posteriors narrow and separate. They are Beta distributions, but they look Gaussian at the end because n is about 21,000. Result: the probability that the men's email has the higher buying rate is 0.9999, and this is a probability about theta given the data, which a p-value is not.");

// 11 · Q4 method
s = fslide("s7", "Q4 · Method: logistic regression", "Q4 asks for whom each email works. The outcome is binary and depends on customer features, so we model the log-odds; email × past-purchase interactions let the effect differ by customer type.", [
  ["Model", "log( p_{i} / (1 − p_{i}) ) = x_{i}^{T}β", E("With p = P(buy | x), the log-odds is linear in the features:", "email, past category, email × category, recency, log past spend, channel.")],
  ["Likelihood", "ℓ(β) = Σ [ y_{i} log p_{i} + (1 − y_{i}) log(1 − p_{i}) ]", E("How probable the 64,000 observed yes/no outcomes are under β.", "The MLE is the β that maximises it.")],
  ["Newton–Raphson", "β ← β + (X^{T}WX)^{−1} X^{T}(y − p)", E("No closed form, so we iterate", `until predicted and observed buyers balance, Xᵀ(y − p) = 0. W = diag(p(1 − p)). Converged in ${LG.iterations} steps.`)],
  ["Uncertainty", "Cov(β̂) ≈ (X^{T}WX)^{−1};   odds ratio = e^{β}", E("Inverse Fisher information gives the SEs.", `Example: recency odds ratio ${lgc("recency (months)").odds_ratio.toFixed(2)} per month [${lgc("recency (months)").or_lo.toFixed(2)}, ${lgc("recency (months)").or_hi.toFixed(2)}].`)]]);
note(s, "Shounak", "Question four: for whom does each email work? The outcome is yes or no, so we model the log-odds of buying as linear in the customer's features, with interactions between each email and what the customer bought before. The log-likelihood says how probable the 64,000 observed outcomes are under beta; the maximum likelihood estimate maximises it. There is no closed form, so we use Newton-Raphson, which converged in ten steps. Standard errors come from the inverse Fisher information, and e to the beta is an odds ratio: for example each extra month since the last purchase multiplies the odds of buying by 0.94.");

// 12 · Q4 checks and result
s = rslide("s7", "Q4 · Checks and result: for whom each email works", {
  assume: [["Log-odds linear in the features", OK("Past spend enters as log(1 + spend); the other features are indicators")],
    ["The MLE is found correctly", OK(`Converged in ${LG.iterations} steps; our own code matches scikit-learn (unit test)`)],
    ["The model is useful on unseen customers", [{ text: `Weakly. Held-out 30%: AUC ${R.logistic_holdout.auc_model.toFixed(2)}, log-loss better than a constant, but accuracy only ties "nobody buys" (rare event)` }]]],
  resY: 3.4,
  results: [`Men's-wear buyers: P(buy) ${pct(mo.c)} → ${pct(mo.m)} with the men's email (×${(mo.m / mo.c).toFixed(1)}), ${pct(mo.w)} with the women's (×${(mo.w / mo.c).toFixed(1)})`,
    `Women's-wear buyers: ×${(wo.m / wo.c).toFixed(1)} and ×${(wo.w / wo.c).toFixed(1)}`,
    `Interactions lower AIC only from ${LG.aic["no interactions"].toFixed(1)} to ${LG.aic["with interactions"].toFixed(1)}: group differences are suggestive, not established`],
  video: "n_build", cap: "Predicted chance of buying as the customer's profile changes" });
note(s, "Shounak", "Checks: past spend enters on the log scale; our Newton-Raphson code converges and matches scikit-learn. Is the model useful on customers it has not seen? Only weakly: on a held-out 30 percent, accuracy just ties the nobody-buys baseline because buying is rare, although AUC is 0.64 and log-loss beats a constant. So we use the model to explain, not to forecast individuals. Result: the men's email about doubles the chance of buying for every group; the women's email does little for men's-wear buyers. But the interactions improve AIC only slightly, so that group difference is suggestive, not established.");

// 13 · interpretation, uncertainty, limitations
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
note(s, "Shounak", "To summarise with the uncertainty attached: both emails raise revenue, with confidence intervals well away from zero, and because of randomization this is causal. The lift comes mainly from more buyers. The men's email converts best. Middle column: why we believe it, each assumption was checked on our data. Right column: what we cannot say: only two weeks, spend is capped, few buyers so a 20 percent change in spend per buyer cannot be excluded, and one retailer in 2008. Recommendation: send the men's email.");

// s9 · under the hood
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Everything is checkable · Questions?", { placeholder: "title" }); kicker(s, "Thank you · we present from: sahiljangra12.github.io/hillstrom-email-experiment");
simpleBox(s, "s9", 0.5, 1.3, 9.0, 0.6);
[["The story, live", "Ten short steps from the raw data to the answer, each with a picture you can play with. Press P to present from it.", STORY, "hillstrom-email-experiment"], ["The analysis", "Our Python, one step at a time: the code we ran and exactly what it printed.", STORY + "analysis.html", "analysis.html"], ["Run the real code", "Our Python, the full data and all 55 unit tests run live in the browser (Code Lab). The report dataset (concrete) is on the same site.", "lab.html", "lab.html"]].forEach(([h, t, u, lab], k) => { const x = 0.5 + k * 3.05;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 2.15, w: 2.85, h: 2.45, fill: { color: HEX.lt2 }, line: { color: "E3E3E3" }, objectName: h });
  tb(s, h, { x: x + 0.2, y: 2.3, w: 2.45, h: 0.4, fontSize: 16, bold: true, fontFace: THEME.headFontFace });
  tb(s, t, { x: x + 0.2, y: 2.8, w: 2.45, h: 1.1, fontSize: 12.5 });
  tb(s, [{ text: "Open " + lab, options: { hyperlink: { url: u.startsWith("http") ? u : SITE.replace("email.html", u) }, color: HEX.accent1, bold: true } }], { x: x + 0.2, y: 4.05, w: 2.45, h: 0.35, fontSize: 12 }); });
footer(s, "s9");
speak(s, "s9", "Thank you. We are happy to open any function or run any test.", "python -m pytest runs all 55 tests; run_all.py reproduces every number.");

pres.addSection({ title: "Backup: technical detail" });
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
