// Build the presentation deck (Hillstrom email experiment) as a PowerPoint file.
// Same ten-step story as the email site; the moving pictures are recordings of that site
// (slides/record_site_demos.py, slides/capture_site_shots.py). Run from the project root:
//     PPTX_SKILL=<path to pptx skill> node slides/build_slides.js
// Light theme by default. For the dark version set DECK_THEME=dark for the two recording scripts and for this one.
// The first version of the deck (different layout) is kept as slides/build_slides_v1.js.
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require(process.env.PPTX_SKILL + "/scripts/apply_theme.js");

const ROOT = path.resolve(__dirname, "..");
const R = JSON.parse(fs.readFileSync(path.join(ROOT, "outputs/results/hillstrom_results.json")));
const OUT = path.join(ROOT, "slides/Hillstrom_Presentation.pptx");
const STORY = "https://sahiljangra12.github.io/hillstrom-email-experiment/";
const MAIN = "https://sahiljangra12.github.io/asda-final-project/";

// ---------- numbers, read from the analysis output ----------
const A = R.arms, C0 = A["No E-Mail"], M = A["Mens E-Mail"], W = A["Womens E-Mail"];
const wel = Object.fromEntries(R.welch.map(w => [w.comparison, w]));
const wM = wel["Mens E-Mail vs No E-Mail"], wW = wel["Womens E-Mail vs No E-Mail"], wMW = wel["Mens E-Mail vs Womens E-Mail"];
const bM = R.bootstrap["Mens E-Mail"], bW = R.bootstrap["Womens E-Mail"], MT = R.multiple_tests, HO = R.logistic_holdout, LG = R.logistic;
const usd = x => "$" + x.toFixed(2), pc = (x, d = 1) => (100 * x).toFixed(d) + "%", iv = (o, d = 2) => `[${o.lo.toFixed(d)}, ${o.hi.toFixed(d)}]`;
const pred = (g, a) => 100 * LG.pred.find(o => o.group === g && o.arm === a).p;
const post = a => R.posterior[a], rec = LG.coef.find(c => c.term === "recency (months)");

// ---------- look ----------
const DARK = process.env.DECK_THEME === "dark";
const K = DARK
  ? { bg: "000000", panel: "0B0C0F", panel2: "121419", line: "2A2D35", ink: "F0F0FA", ink2: "A9ADB8", ink3: "6D727D", men: "3B9EFF", women: "F47A2E", ctrl: "A0A4AB", ok: "3DDC97", bad: "FF5D5D", gold: "F5C451" }
  : { bg: "FFFFFF", panel: "F5F6F8", panel2: "ECEEF2", line: "D9DCE3", ink: "14161A", ink2: "4A4F5A", ink3: "7A808C", men: "1F6FD0", women: "D9601A", ctrl: "8A8F99", ok: "0B7F50", bad: "D03A3A", gold: "B07A00" };
const THEME = { name: DARK ? "Hillstrom dark" : "Hillstrom light", headFontFace: "Arial", bodyFontFace: "Calibri",
  colors: { dk1: DARK ? "000000" : K.ink, lt1: DARK ? "F0F0FA" : "FFFFFF", dk2: DARK ? "0B0C0F" : K.ink2, lt2: DARK ? "A9ADB8" : K.panel, accent1: K.men, accent2: K.women, accent3: K.ctrl, accent4: K.ok, accent5: K.gold, accent6: K.bad, hlink: K.men, folHlink: K.men } };
const MATH = "Cambria";
const pres = new pptxgen();
pres.layout = "LAYOUT_16x9";                       // 10 x 5.625 in
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Do marketing emails make money? Group 10";
pres.author = "Group 10";

pres.defineSlideMaster({ title: "MAIN", background: { color: K.bg },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.5, w: 9.0, h: 0.66, fontSize: 25, bold: true, color: K.ink, valign: "top", align: "left", fontFace: THEME.headFontFace }, text: "" } },
    { text: { text: "Group 10 · Hillstrom email experiment", options: { x: 0.5, y: 5.3, w: 4, h: 0.2, fontSize: 8.5, color: K.ink3 } } } ],
  slideNumber: { x: 9.0, y: 5.3, w: 0.5, h: 0.2, fontSize: 8.5, color: K.ink3, align: "right" } });
pres.defineSlideMaster({ title: "COVER", background: { color: K.bg }, objects: [] });

// ---------- helpers ----------
const T = (s, text, o) => s.addText(text, { isTextBox: true, margin: 0, fontFace: THEME.bodyFontFace, color: K.ink, fontSize: 13, valign: "top", ...o });
function runs(str, opt = {}) { const out = []; const re = /([_^])\{([^}]*)\}/g; let i = 0, m;
  while ((m = re.exec(str))) { if (m.index > i) out.push({ text: str.slice(i, m.index), options: { ...opt } });
    out.push({ text: m[2], options: { ...opt, [m[1] === "_" ? "subscript" : "superscript"]: true } }); i = re.lastIndex; }
  if (i < str.length) out.push({ text: str.slice(i), options: { ...opt } }); return out; }
const pngSize = f => { const b = fs.readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const CLIP = f => path.join(ROOT, "slides/clips", f), SHOT = f => path.join(ROOT, "slides/shots", f + ".png");
// a picture or a looping recording, fitted inside a panel, with a caption under it
function visual(s, o) { const { x = 5.0, y = 1.3, w = 4.5, h = 2.86 } = o;
  s.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: K.panel }, line: { color: K.line, width: 0.75 }, objectName: "picture panel" });
  const file = o.clip ? CLIP(o.clip + ".gif") : SHOT(o.shot), [pw, ph] = pngSize(o.clip ? CLIP(o.clip + ".png") : SHOT(o.shot)), k = Math.min((w - 0.16) / pw, (h - 0.16) / ph), ww = pw * k, hh = ph * k;
  s.addImage({ path: file, x: x + (w - ww) / 2, y: y + (h - hh) / 2, w: ww, h: hh, objectName: o.alt, altText: o.alt });
  if (o.cap) T(s, o.cap, { x, y: y + h + 0.05, w, h: 0.2, fontSize: 9.5, color: K.ink3, italic: true }); }
// step label above the title, presenter in the footer
function head(s, kicker, title, who) { T(s, kicker.toUpperCase(), { x: 0.5, y: 0.28, w: 9, h: 0.2, fontSize: 9, color: K.ink2, charSpacing: 3, bold: true });
  s.addText(title, { placeholder: "title" });
  if (who) T(s, who, { x: 4.5, y: 5.3, w: 4.3, h: 0.2, fontSize: 8.5, color: K.ink3, align: "right" }); }
// the green "what we found" bar
function found(s, text, label = "WHAT WE FOUND") { s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 4.5, w: 9, h: 0.66, fill: { color: K.panel }, line: { color: K.panel }, objectName: "result bar" });
  s.addShape(pres.shapes.RECTANGLE, { x: 0.5, y: 4.5, w: 0.06, h: 0.66, fill: { color: K.ok }, line: { color: K.ok }, objectName: "result accent" });
  T(s, label, { x: 0.72, y: 4.56, w: 8.6, h: 0.16, fontSize: 8, bold: true, color: K.ok, charSpacing: 2.5 });
  T(s, text, { x: 0.72, y: 4.76, w: 8.65, h: 0.34, fontSize: 13.5, color: K.ink, valign: "middle", fit: "shrink" }); }
// plain lines under the title
const lines = (s, arr, o = {}) => T(s, arr.map((t, i) => ({ text: t, options: { breakLine: i < arr.length - 1 } })), { x: 0.5, y: 1.3, w: 4.25, h: 0.5, fontSize: 13, color: K.ink2, paraSpaceAfter: 3, ...o });
// rows of: small label | formula | what it means with our numbers
function rows(s, items, o = {}) { const { x = 0.5, y = 1.9, w = 4.25, rh = 0.64 } = o;
  items.forEach((it, i) => { const yy = y + i * rh;
    s.addShape(pres.shapes.LINE, { x, y: yy - 0.05, w, h: 0, line: { color: K.line, width: 0.75 } });
    T(s, it.lab.toUpperCase(), { x, y: yy + 0.03, w: 0.95, h: 0.3, fontSize: 8, bold: true, color: K.ink3, charSpacing: 1.5 });
    const fx = x + 1.0, fw = w - 1.0;
    if (it.f) T(s, runs(it.f, { fontFace: MATH, italic: true, fontSize: it.fs || 13.5, color: K.ink }), { x: fx, y: yy, w: fw, h: 0.25 });
    T(s, it.t, { x: fx, y: yy + (it.f ? 0.26 : 0.02), w: fw, h: rh - (it.f ? 0.33 : 0.1), fontSize: 11, color: K.ink2 }); }); }
const B = t => ({ text: t, options: { bold: true, color: K.ink } }), G = t => ({ text: t, options: { color: K.ink2 } });
const big = (s, x, y, w, value, label, color = K.ink) => { T(s, value, { x, y, w, h: 0.5, fontSize: 27, bold: true, color, fontFace: THEME.headFontFace }); T(s, label, { x, y: y + 0.52, w, h: 0.36, fontSize: 10.5, color: K.ink2 }); };
const note = (s, who, text) => s.addNotes(`[Presenter: ${who}] ${text}`);
const dtable = (s, data, o) => s.addTable(data, { fontFace: THEME.bodyFontFace, fontSize: 12, color: K.ink2, fill: { color: K.panel }, border: { type: "solid", pt: 0.75, color: K.line }, margin: [5, 8, 5, 8], valign: "middle", ...o });
const TH = t => ({ text: t.toUpperCase(), options: { bold: true, color: K.ink3, fontSize: 8.5, charSpacing: 1.5, fill: { color: K.panel2 } } });
const TW = t => ({ text: t, options: { color: K.ink, bold: true } });
const TF = t => ({ text: runs(t, { fontFace: MATH, italic: true, fontSize: 13, color: K.ink }) });
let s;

// ================= 1 · title =================
pres.addSection({ title: "Talk" });
s = pres.addSlide({ masterName: "COVER", sectionTitle: "Talk" });
s.addImage({ path: SHOT("hero"), x: 0, y: 0, w: 10, h: 5.625, objectName: "customers randomized into three groups", altText: "Dots for customers sorted into three groups, with the buyers marked" });
s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 1.85, w: 10, h: 3.775, fill: { color: K.bg, transparency: 15 }, line: { color: K.bg, transparency: 100 }, objectName: "shade" });
T(s, "EN.553.413/613 · APPLIED STATISTICS AND DATA SCIENCE I · FALL 2026", { x: 0.6, y: 2.0, w: 8.8, h: 0.22, fontSize: 10, color: K.ink2, charSpacing: 3, bold: true });
T(s, [{ text: "DO MARKETING EMAILS", options: { breakLine: true } }, { text: "MAKE MONEY?" }], { x: 0.6, y: 2.3, w: 8.8, h: 1.3, fontSize: 40, bold: true, fontFace: THEME.headFontFace, color: K.ink });
T(s, "A randomized experiment on 64,000 customers, analysed four ways", { x: 0.6, y: 3.68, w: 8.8, h: 0.35, fontSize: 17, color: K.ink2 });
T(s, [{ text: "Group 10", options: { bold: true, breakLine: true } }, { text: "Sahil · Zimo · Feipeng Liu · Sreekar · Shounak", options: { breakLine: true } },
  { text: "Prof. Suryanarayana Maddu · Johns Hopkins University · December 7, 2026", options: { color: K.ink2, fontSize: 12 } }], { x: 0.6, y: 4.25, w: 8.8, h: 0.95, fontSize: 15, paraSpaceAfter: 3 });
note(s, "Sahil", `Good afternoon. We are Group 10. A shop emailed 64,000 past customers. Chance alone decided who got the men's email, the women's email, or no email. The picture shows it: three groups, and the ${DARK ? "bright" : "dark"} dots are the few who bought. Our question: did the emails bring in more money? We answer it in ten short steps.`);

// ================= 2 · the data =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 1 · The data", "64,000 customers. One row each, 12 columns.", "Sahil");
{ const [pw, ph] = pngSize(SHOT("head_top")), w = 9, h = w * ph / pw; s.addImage({ path: SHOT("head_top"), x: 0.5, y: 1.3, w, h, objectName: "first rows of the data", altText: "First rows of the data file with its 12 columns" });
  T(s, [{ text: "8 columns: the customer, before the email", options: { color: K.ink2 } }, { text: "     1 column: the email, decided by chance", options: { color: K.gold } }, { text: "     3 columns: what happened in the next two weeks", options: { color: K.ok } }], { x: 0.5, y: 1.3 + h + 0.08, w: 9, h: 0.24, fontSize: 11.5 });
  const y = 1.3 + h + 0.5; [["64,000", "rows, no missing values"], [String(C0.conversions + M.conversions + W.conversions), "buyers (0.9% of customers)"], ["99.1%", "of customers spent $0"], ["$499", "largest purchase (capped); smallest $29.99"]].forEach(([v, l], i) => big(s, 0.5 + i * 2.3, y, 2.1, v, l)); }
found(s, "Buying is rare and spend is mostly $0. So we cannot take textbook assumptions for granted: we check each one.", "WHAT THE DATA TELL US FIRST");
note(s, "Sahil", "This is the raw file. One row is one customer. Eight columns describe the customer before the email, like months since the last purchase and past spend. One column is the email they were sent, decided by chance. Three columns are outcomes over the next two weeks: did they visit, did they buy, how much did they spend. Two facts shape everything: only 578 of 64,000 bought, and 99 percent spent zero dollars.");

// ================= 3 · what happened =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 2 · What happened", "Two weeks later: who visited, who bought", "Sahil");
lines(s, ["Take 1,000 customers from each group.", "Very few buy. With an email, more do."]);
rows(s, [[C0, "No email", K.ctrl], [M, "Men's email", K.men], [W, "Women's email", K.women]].map(([a, n, c]) => ({ lab: n, t: [{ text: `${pc(a.visit_rate)} visited · ${pc(a.conv_rate, 2)} bought`, options: { color: K.ink, bold: true, breakLine: true } }, { text: `${usd(a.revenue_per_customer)} per customer · ${usd(a.basket)} per buyer`, options: { color: K.ink2 } }] })), { y: 2.05, rh: 0.72 });
visual(s, { clip: "n_funnel", alt: "1,000 customers per arm: who visited and who bought", cap: `${DARK ? "Bright" : "Black"} dots bought: 6, 13 and 9 out of every 1,000` });
found(s, "With an email, more people visit and more buy. Each buyer spends about the same. Is that real, or luck?");
note(s, "Sahil", `Here are a thousand customers from each group. The ${DARK ? "lit" : "coloured"} dots visited the site, the ${DARK ? "white" : "black"} dots bought. Without an email six in a thousand bought; with the men's email thirteen; with the women's nine. Revenue per customer goes from 65 cents to a dollar 42 and a dollar 8. Notice spend per buyer is about the same in all three groups, around 114 to 122 dollars. That is the whole story in descriptive form. The rest of the talk asks whether we can trust it.`);

// ================= 4 · questions =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 3 · The questions", "Four questions, one method each", "Sahil");
dtable(s, [[TH(""), TH("Question"), TH("Formal statement"), TH("Method"), TH("Why this method")],
  [TW("1"), TW("Did the email bring in more money?"), TF("H_{0}: μ_{T} = μ_{C}  vs  H_{1}: μ_{T} ≠ μ_{C}"), { text: "Two-sample test, unequal variances" }, { text: "Tests the mean in dollars; gives a confidence interval" }],
  [TW("2"), TW("More buyers, or bigger orders?"), TF("θ_{T}/θ_{C}  and  m_{T}/m_{C}  with 95% intervals"), { text: "Bootstrap" }, { text: "A ratio of ratios has no simple formula; spend is skewed" }],
  [TW("3"), TW("Which email is better?"), TF("P(θ_{M} > θ_{W} | data)"), { text: "Beta–Binomial (Bayesian)" }, { text: "Gives the probability that one email is better" }],
  [TW("4"), TW("Who does it work for?"), TF("H_{0}: β_{email × group} = 0"), { text: "Logistic regression" }, { text: "Yes/no outcome; chances stay between 0 and 1" }]],
  { x: 0.5, y: 1.3, w: 9, colW: [0.4, 2.2, 2.75, 1.75, 1.9], fontSize: 11.5, objectName: "questions and methods" });
found(s, [{ text: "μ", options: { fontFace: MATH, italic: true } }, { text: " revenue per customer   ·   " }, { text: "θ", options: { fontFace: MATH, italic: true } }, { text: " chance of buying   ·   " }, { text: "m", options: { fontFace: MATH, italic: true } }, { text: " spend per buyer   ·   " }, { text: "μ = θ × m", options: { fontFace: MATH, italic: true, bold: true } }, { text: "   ·   T = treated, C = control" }], "NOTATION");
note(s, "Sahil", "The shop wants four things. One: did the email bring in more money? That is a hypothesis test on mean revenue. Two: if so, how? More buyers or bigger orders? We estimate two ratios with the bootstrap. Three: which email is better? A Bayesian comparison of buying rates. Four: who does it work for? Logistic regression. The notation at the bottom is used on every slide: mu is revenue per customer, theta is the chance of buying, m is spend per buyer, and mu equals theta times m. Only the two tests in question one are confirmatory, fixed before we looked at outcomes.");

// ================= 5 · coin flip =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 4 · Why we can say “caused”", "A coin flip makes the groups equal", "Sahil");
lines(s, ["Chance decided who got which email. Nothing else did.", "So the groups differ in one thing only: the email."]);
rows(s, [{ lab: "Target", f: "Δ = μ_{T} − μ_{C}", t: "The effect of the email on revenue per customer." },
  { lab: "Estimate", f: "Δ̂ = X̄_{T} − X̄_{C}", t: "Difference of averages. Unbiased because assignment was random." },
  { lab: "Check", f: "T = (X̄_{T} − X̄_{C}) / SE", t: [G("On 10 comparisons made before the email: largest "), B(`|T| = ${R.max_abs_balance_t.toFixed(2)}`), G(". All inside ±1.96.")] }], { y: 2.0, rh: 0.78 });
visual(s, { clip: "n_rand", alt: "A coin is flipped for each customer, who drops into one of three boxes", cap: "Each customer is flipped into a box; the boxes end up with the same mix" });
found(s, "The groups matched before the email. So any later difference was caused by the email.");
note(s, "Sahil", "Why can we say the email caused the difference? If the shop had emailed only its best customers, they would buy more anyway. Here a coin decided. The coin does not know who is rich or loyal, so every kind of customer is spread evenly over the three boxes. Watch the animation: after 64,000 flips the boxes hold the same mix. We checked this on the real data: ten comparisons on things known before the email, and the largest T statistic is 0.89, well inside plus or minus 1.96. Any differences in outcomes afterwards were caused by the email, not by pre-existing differences between the groups.");

// ================= 6 · Q1 method =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 5 · Question 1 · Method", "Is our gap bigger than luck can make?", "Zimo");
lines(s, ["Two groups never match exactly, even with no email.", "Assume no effect. How surprising is our gap?"]);
rows(s, [{ lab: "Hypotheses", f: "H_{0}: μ_{T} = μ_{C}    H_{1}: μ_{T} ≠ μ_{C}", t: "Two-sided, α = 0.05, fixed in advance." },
  { lab: "Statistic", f: "T = (X̄_{T} − X̄_{C}) / √(S_{T}^{2}/n_{T} + S_{C}^{2}/n_{C})", fs: 12.5, t: [G(`Men's email: ${wM.diff.toFixed(2)} / ${wM.se.toFixed(3)} = `), B(wM.t.toFixed(2)), G(" standard errors.")] },
  { lab: "p-value", f: "p = 2 [1 − Φ(|T|)]", t: [B("1.2 × 10⁻⁷"), G(": 1 in 9 million if no effect.")] },
  { lab: "95% CI", f: "Δ̂ ± 1.96 · SE", t: [B(`[${usd(wM.ci95[0])}, ${usd(wM.ci95[1])}]`), G(". Zero is not inside.")] }], { y: 1.92, rh: 0.63 });
visual(s, { clip: "n_shuffle", alt: "Shuffling the group labels 2,000 times and recording the gap", cap: "Shuffle the labels 2,000 times: the gaps luck makes (bars), and ours (blue line)" });
found(s, "In 10,000 shuffles of the labels, not one produced a gap as large as the real one.");
note(s, "Zimo", "Question one. Two groups never match exactly, so is 77 cents bigger than luck? The animation shows the idea with no formula: mix both groups, deal them out again at random, and record the gap. Luck produces the pile around zero. The real gap, the blue line, is far outside it. The formula does the same thing: the gap divided by its standard error is T equals 5.30. We keep the two variances separate because the email arm has more big spenders. The p-value is 1.2 times ten to the minus seven: the chance of such a gap if the email did nothing. It is not the chance that the email does nothing.");

// ================= 7 · Q1 result =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 5 · Question 1 · Result and assumptions", "Yes: both emails brought in more money", "Zimo");
big(s, 0.5, 1.3, 2.1, "+" + usd(wM.diff), `Men's email, per customer\nT = ${wM.t.toFixed(2)}, p = 1.2 × 10⁻⁷`, K.men);
big(s, 2.7, 1.3, 2.1, "+" + usd(wW.diff), `Women's email, per customer\nT = ${wW.t.toFixed(2)}, p = ${wW.p.toFixed(4)}`, K.women);
rows(s, [{ lab: "Independent", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G("Yes: the groups were formed by random assignment.")] },
  { lab: "CLT", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G("Checked on our data: a 95% interval covers the truth "), B(`${Math.round(100 * R.foundations.coverage["20000"])}%`), G(` of the time (${Math.round(100 * R.foundations.coverage["200"])}% at n = 200).`)] },
  { lab: "Equal var.", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G(`Not needed: the SE is unpooled. Bootstrap SE ${bM.diff.se_boot.toFixed(3)} = formula SE ${bM.welch_se.toFixed(3)}.`)] }], { y: 2.42, rh: 0.66 });
visual(s, { shot: "bell", h: 1.75, alt: "Bell curve under no effect with our two test statistics far in the right tail" });
visual(s, { shot: "ci", y: 3.12, h: 1.04, alt: "Revenue lift of each email with 95% confidence intervals", cap: "Top: our T values if there were no effect. Bottom: the lift with 95% intervals" });
found(s, `We reject H0 for both emails: 95% intervals [${wM.ci95[0].toFixed(2)}, ${wM.ci95[1].toFixed(2)}] and [${wW.ci95[0].toFixed(2)}, ${wW.ci95[1].toFixed(2)}] both exclude $0.`);
note(s, "Zimo", "The result: the men's email adds 77 cents per customer and the women's adds 42 cents. Both intervals exclude zero, so we reject the null for both. Now the assumptions. Independence holds by randomization. The central limit theorem is the one to worry about because spend is 99 percent zeros, so we tested it on our own data: at our sample size a 95 percent interval covers the truth 94 percent of the time, but at n equals 200 only 60 percent. And the bootstrap standard error matches the formula. Equal variances are not needed because we did not pool.");

// ================= 8 · Type I =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 6 · A check on ourselves", "Can we trust the test? Type I error", "Zimo");
lines(s, ["Ask many questions and one will look real by luck.", "We show it on customers who got no email at all."]);
rows(s, [{ lab: "Per test", f: "α = P(reject H_{0} | H_{0} true)", t: [G("5% by design. Measured on our data: "), B(pc(MT.per_test_rate)), G(".")] },
  { lab: "Any of k", f: "1 − (1 − α)^{k}", t: [G("64% if independent. Ours: "), B(`${Math.round(100 * MT.fwer)}% measured`), G(".")] },
  { lab: "Bonferroni", f: "test each at α / k", t: [G("Brings it to "), B(pc(MT.bonferroni_fwer)), G(". Our two tests pass α/2 = 0.025.")] },
  { lab: "Power", f: "1 − β", t: "At least a 96% chance to catch a real effect." }], { y: 1.92, rh: 0.63 });
visual(s, { clip: "n_alarms", alt: "P-values of 20 tests on a random split of the no-email group", cap: "20 questions on a split where nothing happened: dots left of the line are false alarms" });
found(s, `We fixed two hypotheses in advance. Men's vs women's revenue (p = ${wMW.p.toFixed(2)}) was not planned, so we do not claim it.`, "THE RULE WE FOLLOWED");
note(s, "Zimo", "Before more results, how we avoid fooling ourselves. A Type one error is a false alarm: rejecting a true null. We took only the no-email customers and split them at random, so nothing is real. One test raises a false alarm 4.8 percent of the time, as designed. But twenty questions on the same split give at least one false alarm 47 percent of the time. The formula says 64 percent for independent tests; ours share customers, so they are correlated and the number is lower. Bonferroni brings it down to 3 percent. So we fixed two hypotheses in advance, and we do not claim the unplanned men's versus women's revenue result.");

// ================= 9 · Q2 method =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 7 · Question 2 · Method", "More buyers, or bigger orders?", "Sreekar");
lines(s, ["Revenue is a rectangle: buyers wide, dollars per buyer tall.", "Send the email and see which side grows."]);
rows(s, [{ lab: "Identity", f: "μ_{T}/μ_{C} = (θ_{T}/θ_{C}) × (m_{T}/m_{C})", t: `Men's email: ${bM.revenue_ratio.obs.toFixed(2)} = ${bM.buyer_ratio.obs.toFixed(2)} × ${bM.basket_ratio.obs.toFixed(2)}.` },
  { lab: "Resample", f: "X*_{T}, X*_{C}  drawn with replacement", t: "Redraw each arm from itself, at its own size." },
  { lab: "Repeat", f: "b = 1, …, B = 10,000", t: "Recompute the ratios: 10,000 answers each." },
  { lab: "Interval", f: "[q_{0.025}, q_{0.975}]", t: "Middle 95% of the answers. No formula needed." }], { y: 1.92, rh: 0.63 });
visual(s, { clip: "n_area", alt: "Revenue as a rectangle that gets wider when the email is sent", cap: "Area = revenue per customer. The dashed box is “no email”" });
found(s, `With the men's email the rectangle gets ${bM.buyer_ratio.obs.toFixed(2)} times wider and ${bM.basket_ratio.obs.toFixed(2)} times taller.`);
note(s, "Sreekar", "Question two: where does the extra revenue come from? Revenue per customer is the chance of buying times the spend per buyer, so picture it as a rectangle. Send the email and it gets much wider but not taller. To put intervals on those two stretches we use the bootstrap, because a ratio of ratios has no simple standard error formula and buyers' spend is skewed. We redraw each arm from itself with replacement, keeping the arm sizes, recompute the ratios, and repeat ten thousand times. The middle 95 percent of the answers is the interval.");

// ================= 10 · Q2 result =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 7 · Question 2 · Result and checks", "More buyers. Spend per buyer looks similar", "Sreekar");
big(s, 0.5, 1.3, 2.1, "×" + bM.buyer_ratio.obs.toFixed(2), `Buyers, men's email\n95% ${iv(bM.buyer_ratio)} · women's ×${bW.buyer_ratio.obs.toFixed(2)}`, K.men);
big(s, 2.7, 1.3, 2.1, "×" + bM.basket_ratio.obs.toFixed(2), `Spend per buyer, men's email\n95% ${iv(bM.basket_ratio)} · women's ×${bW.basket_ratio.obs.toFixed(2)}`, K.ink);
rows(s, [{ lab: "Valid?", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G(`Arms are random samples, and bootstrap SE ${bM.diff.se_boot.toFixed(3)} = formula SE ${bM.welch_se.toFixed(3)}.`)] },
  { lab: "Same buyers?", t: [{ text: "✗ ", options: { color: K.bad, bold: true } }, G("No: the email brings in new buyers, so this ratio describes; it is not causal.")] },
  { lab: "Big orders?", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G(`Without the 10 largest orders the lift is still ${usd(R.spend_robustness["Mens E-Mail"]["drop top 10 each"])} (was ${usd(wM.diff)}).`)] }], { y: 2.42, rh: 0.66 });
visual(s, { clip: "n_boot", alt: "Bootstrap distributions of the revenue, buyer and spend-per-buyer ratios", cap: "2,000 resamples: buyers far right of 1, spend per buyer on 1" });
found(s, "The gain comes from more buyers. Spend per buyer “looks similar”: a change of ±20% is not ruled out.");
note(s, "Sreekar", "The result: with the men's email 2.19 times as many customers bought, and the interval is far above one. Spend per buyer is 1.00 times, with an interval from 0.82 to 1.21. We are careful with the wording. We say it looks similar, not that it is the same, for two reasons: the interval still allows a 20 percent change, and the buyers in the two arms are different people, because the email brings in buyers who would not have bought otherwise. Finally, it is not a few huge orders: dropping the ten largest in every arm leaves the lift at 74 cents.");

// ================= 11 · Q3 =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 8 · Question 3", "Which email is better? The men's email", "Feipeng Liu");
lines(s, ["Start with no opinion about each buying rate θ.", "Each customer we see sharpens the picture."]);
rows(s, [{ lab: "Prior", f: "θ ~ Beta(1, 1)", t: "Flat: every rate equally plausible before the data." },
  { lab: "Posterior", f: "θ | x ~ Beta(1 + x, 1 + n − x)", t: `Add buyers, non-buyers. Men's: Beta(${post("Mens E-Mail").a.toFixed(0)}, ${post("Mens E-Mail").b.toFixed(0)}).` },
  { lab: "Compare", f: "P(θ_{M} > θ_{W} | data)", t: [B("0.9999"), G(", from 400,000 Monte Carlo draws.")] },
  { lab: "Checks", t: [{ text: "✓ ", options: { color: K.ok, bold: true } }, G("Four priors give 0.9998 to 0.9999. The z test agrees: p = 0.0002.")] }], { y: 1.92, rh: 0.63 });
visual(s, { clip: "n_post", alt: "Posterior curves of the buying rate for the three arms as data arrive", cap: "The posteriors as customers arrive: narrower, and further apart" });
found(s, "We are 99.99% sure the men's email converts better. This is a probability about θ given the data, unlike a p-value.");
note(s, "Feipeng Liu", "Question three: which email converts better? We use Bayesian updating. Theta is the true buying rate. We start with a flat prior, Beta one one. The data are binomial, so the posterior is again a Beta: add the buyers to the first parameter and the non-buyers to the second. For the men's email that is Beta 268, 21041. Then we draw four hundred thousand values from each posterior and count how often the men's is larger: 0.9999. The animation shows the curves getting narrower and separating as customers arrive. They look Gaussian at the end only because n is large; they are still Beta. And the prior does not drive the result: four priors give the same answer.");

// ================= 12 · Q4 =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 9 · Question 4", "Who does it work for? Logistic regression", "Shounak");
lines(s, ["Buy or not is yes/no, so we model the chance of yes.", "A straight line could predict a chance below 0%."]);
rows(s, [{ lab: "Model", f: "log( p / (1 − p) ) = x^{⊤}β", t: "Email, past purchases, recency, log spend, channel." },
  { lab: "Fit", f: "β ← β + (X^{⊤}WX)^{−1} X^{⊤}(y − p)", fs: 12.5, t: `Newton–Raphson, coded by hand: ${LG.iterations} steps.` },
  { lab: "Reading", f: "e^{β} = odds ratio", t: `Recency ${rec.odds_ratio.toFixed(2)}: −6% odds per extra month.` },
  { lab: "Honest", t: [{ text: "! ", options: { color: K.gold, bold: true } }, G(`AIC ${LG.aic["no interactions"].toFixed(1)} → ${LG.aic["with interactions"].toFixed(1)} with email × group (tiny). Held-out AUC ${HO.auc_model.toFixed(2)}.`)] }], { y: 1.92, rh: 0.63 });
visual(s, { shot: "groups", alt: "Predicted buying rate by past purchases and email, with intervals and raw rates", cap: "Bars: model. Lines: 95% intervals. Diamonds: raw rates in the data" });
found(s, "Men's email about doubles buying in every group. The group differences are a hint, not proof.");
note(s, "Shounak", "Question four: for whom does each email work? The outcome is buy or not, so we model the log-odds as a linear function of the inputs. A straight line would give some customers a negative chance of buying; we checked, 1.4 percent of them. We fit by maximum likelihood using Newton-Raphson that we coded ourselves; it converged in ten steps. The chart shows the men's email roughly doubles buying in every group, while the women's email barely moves men's-only buyers. But we are honest about two things: adding the email by group terms improves AIC only from 6454.8 to 6453.2, so group differences are suggestive, and on held-out customers the model has AUC 0.64, so it explains who responds but does not predict individuals.");

// ================= 13 · second methods =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Why these methods", "Each question, answered a second way", "Shounak");
dtable(s, [[TH("Question"), TH("Our method"), TH("We also ran"), TH("What happened")],
  [TW("1 · More money?"), { text: "Two-sample test, unequal variances" }, { text: "Pooled t, permutation test, Mann–Whitney" }, { text: "All reject. Permutation needs no CLT: same p-value" }],
  [TW("2 · How?"), { text: "Bootstrap percentile intervals" }, { text: "Delta-method formula" }, { text: "Intervals agree to within 0.04" }],
  [TW("3 · Which email?"), { text: "Beta–Binomial posterior" }, { text: "Two-proportion z, Fisher exact, χ²" }, { text: "z = 3.71, p = 0.0002: same conclusion" }],
  [TW("4 · For whom?"), { text: "Logistic regression" }, { text: "Probit; straight line on 0/1" }, { text: "Probit: same predictions. Line: 1.4% negative chances" }]],
  { x: 0.5, y: 1.3, w: 9, colW: [1.6, 2.2, 2.4, 2.8], fontSize: 12, objectName: "second methods" });
T(s, "Why we kept ours: the test targets mean dollars and gives an interval; the bootstrap needs no formula; the posterior is the probability a manager asks for; logistic coefficients read as odds ratios.", { x: 0.5, y: 3.95, w: 9, h: 0.5, fontSize: 12, color: K.ink2 });
found(s, "No conclusion depends on the choice of method.");
note(s, "Shounak", "The professor asked us to explain our choice of methods, so for every question we ran the alternatives. For question one, the pooled t test, a permutation test and Mann-Whitney all reject, and the permutation test, which needs no central limit theorem, gives the same p-value. For question two a delta-method formula gives the same intervals as the bootstrap. For question three the classical z test agrees with the Bayesian answer. For question four probit gives the same predictions as logistic, and the straight-line model gives negative probabilities. So no conclusion depends on the method.");

// ================= 14 · conclusion =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Step 10 · Interpretation and limits", "Send the men's email: it brings in more buyers", "Shounak");
[["WHAT WE CONCLUDE", K.ok, [`Both emails raise revenue: +${usd(wM.diff)} and +${usd(wW.diff)} per customer`, `The gain is more buyers (×${bM.buyer_ratio.obs.toFixed(2)}, ×${bW.buyer_ratio.obs.toFixed(2)}), not bigger orders`, "The men's email converts best: P = 0.9999", "Women's email works mainly on women's-wear buyers"]],
 ["WHY WE BELIEVE IT", K.men, ["Randomized, and balanced on ten checks", "CLT verified three ways", "Two hypotheses fixed in advance; both pass Bonferroni", "Same answer from other methods and four priors", "Still there without the largest orders"]],
 ["WHAT WE CANNOT SAY", K.gold, ["Two weeks only: no long-run effect", "Revenue, not profit: no cost data", "Spend capped at $499; only 578 buyers", "Group differences are a hint, not proof", "One retailer, 2008"]]].forEach(([h, c, items], i) => { const x = 0.5 + i * 3.05;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.3, w: 2.9, h: 3.0, fill: { color: K.panel }, line: { color: K.line, width: 0.75 }, objectName: h.toLowerCase() });
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.3, w: 2.9, h: 0.05, fill: { color: c }, line: { color: c }, objectName: "accent " + i });
  T(s, h, { x: x + 0.18, y: 1.48, w: 2.55, h: 0.22, fontSize: 9.5, bold: true, color: c, charSpacing: 2 });
  T(s, items.map((t, k) => ({ text: t, options: { bullet: { indent: 10 }, breakLine: k < items.length - 1 } })), { x: x + 0.18, y: 1.8, w: 2.55, h: 2.4, fontSize: 12, color: K.ink, paraSpaceAfter: 5 }); });
found(s, "Next: follow customers longer, record costs, and confirm the group differences in a new, pre-registered experiment.", "WHAT WE WOULD DO NEXT");
note(s, "Shounak", "To conclude. Both emails raise revenue, with intervals well away from zero, and because of randomization this is causal. The gain comes from more buyers, not bigger orders. The men's email converts best. We believe it because the design is randomized and balanced, the assumptions were checked on our data, the two main tests were fixed in advance, and other methods agree. What we cannot say: we only see two weeks, we measure revenue and not profit, spend is capped, and the differences between customer groups are a hint. Our advice is to send the men's email, and to confirm the group result in a new experiment.");

// ================= 15 · questions =================
s = pres.addSlide({ masterName: "MAIN", sectionTitle: "Talk" });
head(s, "Thank you", "Questions? Everything can be re-run", "All");
[["The story, live", "The ten steps of this talk, with every picture live. Press P to present from it.", STORY, "hillstrom-email-experiment"],
 ["The analysis", "Our Python, one step at a time: the code we ran and exactly what it printed.", STORY + "analysis.html", "…/analysis.html"],
 ["Run the real code", "Both analyses and the unit tests run in the browser (Code Lab). The concrete report is on the same site.", MAIN + "lab.html", "asda-final-project/lab.html"]].forEach(([h, t, u, lab], i) => { const x = 0.5 + i * 3.05;
  s.addShape(pres.shapes.RECTANGLE, { x, y: 1.3, w: 2.9, h: 2.5, fill: { color: K.panel }, line: { color: K.line, width: 0.75 }, objectName: h });
  T(s, h, { x: x + 0.2, y: 1.5, w: 2.5, h: 0.6, fontSize: 17, bold: true, fontFace: THEME.headFontFace });
  T(s, t, { x: x + 0.2, y: 2.15, w: 2.5, h: 1.0, fontSize: 12.5, color: K.ink2 });
  T(s, [{ text: "Open " + lab, options: { hyperlink: { url: u }, color: K.men, bold: true } }], { x: x + 0.2, y: 3.3, w: 2.5, h: 0.3, fontSize: 11.5 }); });
T(s, "sahiljangra12.github.io/hillstrom-email-experiment", { x: 0.5, y: 4.0, w: 9, h: 0.3, fontSize: 15, bold: true, color: K.ink, hyperlink: { url: STORY } });
found(s, "Fixed random seed, statistics written from the formulas, unit tests against SciPy and scikit-learn.", "REPRODUCIBLE");
note(s, "All", "Thank you. Everything is on the website: the story with live pictures, the analysis page with our code and its output, and the Code Lab that runs our Python in the browser. If asked about a method, open the matching step on the site and click More detail: it has the formula, the assumption checks, the annotated code and the other methods we compared.");

// ---------- write ----------
const { execFileSync } = require("child_process");
pres.writeFile({ fileName: OUT }).then(async () => { await applyTheme(OUT, THEME);
  try { console.log(execFileSync("python3", [path.join(__dirname, "add_motion.py"), OUT]).toString().trim()); } catch (e) { console.log("add_motion skipped:", e.message.split("\n")[0]); }
  console.log("wrote", OUT); });
