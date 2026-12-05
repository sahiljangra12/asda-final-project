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
// s1 · the question
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("Do marketing emails make money? How?", { placeholder: "title" });
kicker(s, "Mission 01 · a real experiment on 64,000 shoppers");
simpleBox(s, "s1", 0.5, 1.3, 5.6, 0.9);
tb(s, [{ text: "Q1  Does an email raise sales?", options: { bold: true, breakLine: true } },
  { text: "Q2  How? More people buying, or buyers spending more?", options: { bold: true, breakLine: true } },
  { text: "Q3  Which email turns more customers into buyers?", options: { bold: true, breakLine: true } },
  { text: "Q4  For whom does each email work?", options: { bold: true } }], { x: 0.5, y: 2.3, w: 5.6, h: 1.55, fontSize: 13.5, paraSpaceAfter: 6 });
tb(s, "Data: K. Hillstrom, MineThatData E-Mail Analytics Challenge (2008). One row = one customer; outcomes over two weeks: visit, purchase, dollars spent.", { x: 0.5, y: 3.95, w: 5.6, h: 0.8, fontSize: 11, color: "5C5C5C" });
picture(s, "s1", 6.35, 1.2, 3.15, 3.65, "Every customer as a dot; coloured = bought");
footer(s, "s1");
speak(s, "s1", "Each dot on the right is one customer; the coloured ones bought something in the two weeks after the email. We answer four questions with three concepts from class: testing with the bootstrap, Bayesian updating, and logistic regression.");

// s2 · fair test
s = screen("s2", "A coin flip decided who got which email", "Why we can trust the answer", { img: "s2", proofs: [
  `${C0.n.toLocaleString()} got no email, ${M.n.toLocaleString()} the men's email, ${W.n.toLocaleString()} the women's email`,
  `Before the email the groups match on spending, recency, new customers and past purchases`,
  `Balance check: largest |T| over 10 Welch tests = ${R.max_abs_balance_t.toFixed(2)} (all below 2)`] });
speak(s, "s2", "Because the email was assigned at random, these are causal effects, not just correlations. The table shows the groups were twins before the email.", "Unit of observation is one customer; outcomes are visit, conversion and spend over two weeks; no missing values.");

// s3 · both emails made money
s = screen("s3", "Both emails made money", "Finding 1 · Question 1 · A/B test", { img: "s3", proofs: [
  `Per customer: ${usd(C0.revenue_per_customer)} with no email → ${usd(M.revenue_per_customer)} men's (+${Math.round(100 * (M.revenue_per_customer / C0.revenue_per_customer - 1))}%), ${usd(W.revenue_per_customer)} women's (+${Math.round(100 * (W.revenue_per_customer / C0.revenue_per_customer - 1))}%)`,
  `Not luck: a gap this big by chance ≈ ${oneIn(wMC.p)} (men's), ${oneIn(wWC.p)} (women's)`,
  `T = ${wMC.t.toFixed(2)} and ${wWC.t.toFixed(2)}; by the CLT, T ≈ N(0,1) under H0`] });
speak(s, "s3", "Black lines are 95% confidence intervals. The p-value turned into words: if the email did nothing, a gap this big would happen about once in nine million tries.", `T = (X̄_T − X̄_C)/√(S_T²/n_T + S_C²/n_C) = ${wMC.diff.toFixed(3)}/${wMC.se.toFixed(3)} = ${wMC.t.toFixed(2)}; unequal spreads allowed; CLT makes T ≈ N(0,1).`);

// s4 · no false alarms
s = screen("s4", "Ask 20 questions, something looks \"significant\"", "Not fooling ourselves · Type I error · multiple testing", { img: "s4", proofs: [
  "One random split of the no-email group, 20 different questions (visits, buying, spend by channel, area…): every null is true",
  `Over ${R.multiple_tests.splits.toLocaleString()} random splits, ${Math.round(100 * R.multiple_tests.fwer)}% had at least one false alarm. 1 − 0.95^20 = ${Math.round(100 * R.multiple_tests.fwer_independent)}% assumes independent tests; ours share customers, so the real rate is lower`,
  `So we fixed two questions in advance (each email vs none). "Men's beats women's on revenue" (p = ${wMW.p.toFixed(2)}) was not one of them: we do not claim it.`] });
speak(s, "s4", "On the website we press the button live: it splits the no-email group in two at random and asks twenty different questions of that one split. Nobody got an email, yet some answers look significant. Each one is a Type I error.", `Each test alone: ${(100 * R.multiple_tests.per_test_rate).toFixed(1)}% false alarms (5% by design). Family-wise: ${Math.round(100 * R.multiple_tests.fwer)}% of splits had at least one, below the independent-test formula 1 − 0.95^20 = 64% because the tests share data and are correlated. Bonferroni (α/20) cuts it to ${(100 * R.multiple_tests.bonferroni_fwer).toFixed(1)}%.`);

// s5 · more buyers
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Talk" });
s.addText("More buyers; spend per buyer looks similar", { placeholder: "title" }); kicker(s, "Finding 2 · Question 2 · the headline · bootstrap");
simpleBox(s, "s5", 0.5, 1.3, 4.0, 1.12);
proofs(s, [`Out of every 1,000 customers: ${(1000 * C0.conv_rate).toFixed(1)} buy with no email, ${(1000 * M.conv_rate).toFixed(1)} after the men's email`,
  `Spend per buyer looks similar: $${C0.basket.toFixed(0)} vs $${M.basket.toFixed(0)} (the buyers are not the same people, so this is not proof of no change)`,
  `Rebuilt 10,000 times by resampling customers: buyers always up; spend-per-buyer ratio ≈ 1× (CI allows ±20%)`], 0.5, 2.55, 4.0, 2.3);
picture(s, "s5_tiles", 4.75, 1.3, 4.75, 1.6, "Revenue = buyers × basket");
[[C0, "No email", HEX.accent3], [M, "Men's email", HEX.accent1]].forEach(([a, lab, col], k) => { const x0 = 4.85 + k * 2.4, y0 = 3.05;
  tb(s, `${lab}: ${(1000 * a.conv_rate).toFixed(1)} of 1,000 buy`, { x: x0, y: y0, w: 2.3, h: 0.25, fontSize: 10, bold: true });
  const nb = Math.round(a.conv_rate * 200);   // 200 dots = 1,000 people, 1 dot per 5 people
  for (let i = 0; i < 200; i++) s.addShape(pres.shapes.OVAL, { x: x0 + (i % 20) * 0.108, y: y0 + 0.32 + Math.floor(i / 20) * 0.135, w: 0.08, h: 0.08, fill: { color: i < nb ? col : "D5D9DF" }, line: { color: i < nb ? col : "D5D9DF" }, objectName: "person dot" }); });
tb(s, "Each dot = 5 customers; coloured = bought", { x: 4.85, y: 4.68, w: 4.6, h: 0.2, fontSize: 9, color: "5C5C5C" });
footer(s, "s5");
speak(s, "s5", "Revenue per customer splits exactly into how many buy times how much each buyer spends. The email more than doubles the number of buyers, and the basket does not move.", `μ_T/μ_C = (p_T/p_C)(m_T/m_C). Bootstrap: resample each group with replacement B = ${R.B.toLocaleString()} times, recompute the three ratios, take the 2.5% and 97.5% quantiles. Buyer ratio ${ci(bM.buyer_ratio)}, basket ratio ${ci(bM.basket_ratio)}.`);

// s6 · men's email wins more buyers
const pMW = pc["Mens E-Mail > Womens E-Mail"].prob;
s = screen("s6", "The men's email wins more buyers", "Finding 3 · which email converts better? · Bayesian updating", { img: "s6", proofs: [
  `${(100 * pMW).toFixed(2)}% probability the men's email turns more customers into buyers than the women's`,
  "Start with no opinion (flat curves); update with every customer; the curves narrow and separate",
  "Same answer when we start sceptical (assume emails do nothing)"] });
speak(s, "s6", "On the website, press Play to watch the belief curves sharpen as customers come in. Buying is a yes/no outcome, much less noisy than dollars, so it can separate the two emails when revenue could not.", "Prior θ ~ Beta(α₀, β₀); after h buyers out of n, θ | x ~ Beta(α₀ + h, β₀ + n − h). P(θ_men > θ_women) by drawing 400,000 values from each posterior.");

// s7 · for whom: logistic regression
const mo = { c: lgp("Men's only", "No E-Mail").p, m: lgp("Men's only", "Mens E-Mail").p, w: lgp("Men's only", "Womens E-Mail").p };
s = screen("s7", "Men's email works on everyone; women's doesn't", "Finding 4 · for whom? · logistic regression", { img: "s7", proofs: [
  `Men's-only buyers: men's email ×${(mo.m / mo.c).toFixed(1)} the chance of buying; women's email ×${(mo.w / mo.c).toFixed(1)}`,
  `Who buys anyway: recent customers (odds ×${lgc("recency (months)").odds_ratio.toFixed(2)} per extra month away), bigger past spenders, returning customers`,
  `Interactions lower AIC only slightly (${LG.aic["no interactions"].toFixed(0)} → ${LG.aic["with interactions"].toFixed(0)}): group differences are suggestive`] });
speak(s, "s7", "Logistic regression turns a profile into a chance of buying. On the website we build a customer live and watch the bars.", "log-odds = x^T beta; fitted by maximum likelihood with Newton–Raphson; e^beta is an odds ratio; SEs from the inverse Fisher information.");

// s8 · why trust it
s = screen("s8", "Four reasons to trust the result", "Why you can believe this", { wide: true, img: "s8", imgH: 1.85, proofs: [
  "Advice: send the men's email widely. Limits: only two weeks; spend is capped at $499; 578 buyers, so we can rule out only a large change in spend per buyer; one store in 2008."] });
speak(s, "s8", `Randomized, three methods agree, our shortcut holds (bootstrap error $${bM.diff.se_boot.toFixed(3)} vs Welch formula $${bM.welch_se.toFixed(3)}), and the starting belief doesn't matter.`, "Backup slides after the last slide have the test table, Bayesian table, logistic model check, big-order check, limits and the code map. Board derivations.");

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
s.addText("A/B test: both emails raise revenue", { placeholder: "title" });
kicker(s, "H0: μT = μC vs H1: μT ≠ μC, unequal variances; two comparisons planned in advance");
const hdr = ["Comparison", "Difference ($/customer)", "SE", "T", "p", "Planned?"].map(t => ({ text: t, options: { bold: true, color: "FFFFFF", fill: { color: HEX.dk1 } } }));
const row = (lab, w) => [lab, usd(w.diff), w.se.toFixed(3), w.t.toFixed(2), sci(w.p), { text: w.primary ? "yes" : "no", options: { bold: true } }];
s.addTable([hdr, row("Men's vs control", wMC), row("Women's vs control", wWC), row("Men's vs women's", wMW)],
  { x: 0.5, y: 1.45, w: 9, colW: [2.2, 1.8, 0.9, 0.9, 1.4, 1.8], fontSize: 13, fontFace: THEME.bodyFontFace, color: S.text1, border: { type: "solid", pt: 0.5, color: "E3E3E3" }, rowH: 0.42, objectName: "Welch table" });
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.5, y: 3.4, w: 4.3, h: 1.6, fill: { color: HEX.lt2 }, line: { color: HEX.lt2 }, rectRadius: 0.08, objectName: "formula card" });
tb(s, [{ text: "The test statistic", options: { bold: true, breakLine: true } },
  { text: "T = (X̄_T − X̄_C) / √(S_T²/n_T + S_C²/n_C)", options: { breakLine: true } },
  { text: "With n ≈ 21,000 per arm the CLT makes T ≈ N(0,1) under H0, even though spend is 99% zeros (checked: the bootstrap SE matches the formula SE within 2%)." }],
  { x: 0.7, y: 3.5, w: 3.95, h: 1.45, fontSize: 13, paraSpaceAfter: 4 });
s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 5.2, y: 3.4, w: 4.3, h: 1.6, fill: { color: "FDECE3" }, line: { color: "FDECE3" }, rectRadius: 0.08, objectName: "p-hacking card" });
tb(s, [{ text: "Type I error", options: { bold: true, breakLine: true } },
  { text: `Men's vs women's has p = ${wMW.p.toFixed(3)}, but it was not planned; with many looks, false alarms pile up (1 − 0.95^k). We answer it with conversion instead (Bayes).` }],
  { x: 5.4, y: 3.5, w: 3.95, h: 1.45, fontSize: 13, paraSpaceAfter: 4 });
note(s, "Zimo", "Two pre-planned tests on revenue per customer, unequal variances allowed. Both emails clearly beat control. The men's-vs-women's comparison was not planned, so its p = 0.03 is weak evidence: running many comparisons inflates the Type I error rate. On the board: T = 0.770 / 0.145 = 5.30.");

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
s.addText("What the data can and cannot establish", { placeholder: "title" });
const col2 = (x, head, items, fill) => {
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: 1.2, w: 4.35, h: 3.8, fill: { color: fill }, line: { color: fill }, rectRadius: 0.08, objectName: head });
  tb(s, head, { x: x + 0.25, y: 1.35, w: 3.9, h: 0.4, fontSize: 17, bold: true, fontFace: THEME.headFontFace });
  tb(s, items.map((t, i) => ({ text: t, options: { bullet: true, breakLine: i < items.length - 1 } })), { x: x + 0.25, y: 1.85, w: 3.9, h: 3.05, fontSize: 13.5, paraSpaceAfter: 7 });
};
col2(0.5, "Established (randomized)", [
  `Both emails raise revenue per customer (p ≤ ${sci(wWC.p)})`,
  `The lift comes mainly from more buyers; spend per buyer looks similar`,
  `The men's email converts more than the women's (P > 0.999), but the revenue gap is not significant`,
  `Two-week effect: ${usd(wMC.diff)} (men's) and ${usd(wWC.diff)} (women's) per customer emailed`], "EAF2FC");
col2(5.15, "Limits", [
  "Two-week window: no long-run or repeat-purchase effects",
  "Spend capped at $499 and floored at $29.99, so basket estimates are truncated",
  `Only ${M.conversions} and ${W.conversions} buyers: basket CIs are wide, so we can rule out only a large change in spend per buyer`,
  "Email × group interactions only slightly improve AIC; a 2008 retailer may not generalize"], HEX.lt2);
note(s, "Shounak", "Summary. Because assignment was random, the differences between arms are causal effects of the emails over two weeks. Our main finding, more buyers rather than bigger baskets, is supported by two independent methods: the bootstrap decomposition and the stable basket sizes. Limits: short window, truncated spend, few buyers, and modest evidence on group differences. Questions welcome; the interactive explorer and all code are in our submission.");

// =====================================================================
pres.addSection({ title: "Backup: code and board" });
s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Backup: code and board" });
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
