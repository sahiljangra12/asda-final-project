/* Presentation-day layer, shared by email.html, concrete.html and index.html.
   - adds an "In simple words" box, key-word chips with plain definitions, and the speaker to every screen
   - Present mode: one screen at a time, full screen, speaker + talk timer in the corner
   - ?talk=1 in the URL shows a "Start presentation" button (full screen needs a click) */
"use strict";
const TEAM = ["Sahil", "Zimo", "Feipeng Liu", "Sreekar", "Shounak"];
const TALK_LIMIT = 12 * 60, TALK_TARGET = 8 * 60;   // 12 min slot incl. Q&A; aim to finish talking by 8:00

/* Plain-English definitions, shown when a word chip is hovered or tapped */
const GLOSS = {
  "randomized": "A coin flip decided who got which email. So the groups are alike, and any later difference is caused by the email.",
  "control group": "The customers who got no email. We compare everyone else against them.",
  "average": "Add up everyone's spending and divide by the number of people.",
  "p-value": "If the email truly did nothing, how often would we see a gap this big by pure luck? Tiny p-value = very unlikely to be luck.",
  "test statistic": "How many standard errors apart the two group averages are. Far from 0 = unlikely to be luck.",
  "Type I error": "A false alarm: concluding there is an effect when there is none. At the usual 5% bar it happens 1 time in 20 by design.",
  "logistic regression": "A model that turns a customer's profile into a chance (0-100%) of doing something, here buying.",
  "multiple testing": "Asking many questions of the same data. Each has a 5% false-alarm chance, so together false alarms become likely.",
  "odds ratio": "How many times the odds of buying are multiplied by one feature. 2 = twice the odds, 1 = no change.",
  "maximum likelihood": "Choose the model numbers that make the data we actually saw as likely as possible.",
  "nonlinear regression": "Fitting a curved equation chosen from science (here Abrams' law) to the data, instead of a straight line.",
  "parameter": "One of the numbers inside an equation that the data have to pin down, like the water effect k.",
  "spline": "A flexible curve made of smoothly joined pieces, so the data can choose the shape.",
  "GAM": "Generalized additive model: one flexible curve per input, added together.",
  "smoothing": "A penalty on wiggles. More smoothing = a calmer curve; chosen by cross-validation.",
  "confidence interval": "A range that very likely contains the true value. Narrow range = we know it precisely.",
  "false alarm": "A result that looks real but is only luck.",
  "bootstrap": "Re-create the experiment thousands of times by re-drawing customers from our own data, to see how much the answer wobbles.",
  "ratio": "How many times bigger: 2× means double, 1× means no change.",
  "prior": "What we believe before seeing the data. We tried a neutral one and a sceptical one.",
  "posterior": "What we believe after seeing the data: the prior updated by the evidence.",
  "Bayesian": "A way of doing statistics that updates beliefs with evidence and gives answers as probabilities, like '99.99% sure'.",
  "probability": "How sure we are, from 0% (impossible) to 100% (certain).",
  "subgroup": "A slice of customers, here by what they bought last year.",
  "exploratory": "Interesting, but not planned in advance, so treat it as a lead, not proof.",
  "causal": "The email caused the change, not just appeared alongside it.",
  "unit test": "A small automatic check that a function gives the right answer.",
  "binder": "The glue powder: cement plus slag plus fly ash.",
  "water / binder ratio": "Kilos of water per kilo of binder. Higher = runnier paste = weaker concrete.",
  "MPa": "Megapascals, the unit of strength: how much pressure the cylinder takes before it crushes.",
  "regression": "Fit the best line (or curve) through the data to predict one thing from others.",
  "R²": "Share of the differences in strength that the model explains. 83% means most of it.",
  "standard error": "How much an estimate would wobble if we repeated the study. Effect ÷ standard error = how many 'wobbles' away from zero.",
  "log scale": "Measuring in multiples instead of plus/minus: 10 → 20 is the same step as 20 → 40.",
  "residual": "The model's mistake for one cylinder: actual minus predicted.",
  "Cook's distance": "How much the whole fit would change if we removed one cylinder. Small for all = no single point controls the result.",
  "training set": "The recipes the model is allowed to learn from.",
  "test set": "Recipes hidden away and used only once, at the end, to grade the model honestly.",
  "cross-validation": "Practice exams: hide one tenth of the training recipes, fit on the rest, check, and repeat ten times.",
  "AIC / BIC": "Scores that reward a good fit but charge a penalty for every extra term, so complicated models must earn their place.",
  "overfitting": "Memorising the data you saw instead of learning the pattern, so new data is predicted badly.",
  "typical miss": "On average, how far off the prediction is, in percent.",
  "lasso": "A regression with a budget: it shrinks weak inputs and drops useless ones to exactly zero.",
  "ridge": "A regression that shrinks all inputs a bit to keep them stable; it never drops any.",
  "slag / fly ash": "Leftovers from steel making and coal power stations, used to replace part of the cement.",
  "Bernoulli": "A single yes/no event with a fixed chance θ, like one customer buying or not.",
  "Binomial": "The number of yeses in n independent yes/no tries with the same chance. Mean nθ.",
  "Poisson": "The count of rare events. When θ is tiny and n is huge, the Binomial becomes Poisson.",
  "Geometric": "How many tries until the first yes. On average 1/θ.",
  "normal curve": "The bell curve. Sums of many small random pieces end up bell-shaped (Central Limit Theorem).",
  "conditional probability": "A chance given that something else happened, like P(buy | visited).",
  "Bayes' rule": "Turns P(A given B) into P(B given A): here, from 'chance of buying given the email' to 'chance a buyer got that email'.",
  "independent": "Knowing one thing tells you nothing about the other.",
  "law of large numbers": "Averages of more and more data settle down to the true average.",
  "Markov / Chebyshev": "Worst-case limits on how often a value can be far out, using only the average (and spread).",
  "coverage": "How often a '95%' interval really contains the truth when the study is repeated.",
  "one- vs two-sided": "Testing 'better' only, or 'different in either direction'. Switching after seeing the data is cheating.",
  "method of moments": "Pick the model numbers so the model's average and spread match the data's.",
  "Cramér–Rao": "The best precision any fair (unbiased) estimate can reach. Ours reaches it.",
  "Fisher information": "How much one observation tells us about the unknown number. More information = smaller error.",
  "power": "The chance a study detects an effect that is really there. 1 − power is the Type II error (a miss).",
  "Type II error": "A miss: the effect is real but the test does not detect it.",
  "MAP": "The single most believable value after combining the data with the prior.",
  "Bayes factor": "How many times better one model explains the data than another.",
  "association": "Two things move together in the data, which is not the same as one causing the other.",
};

/* One entry per screen: who speaks, minutes to spend, one plain sentence, words to define */
const SCREENS = {
  email: {
    s1: ["Sahil", .75, "A shop emailed its old customers. We check: did the email bring in money, how, which email is better, and for whom.", ["randomized", "control group"]],
    s2: ["Sahil", .75, "A coin flip picked who got which email, so the three groups were alike. Any differences in outcomes afterwards were caused by the email, not by pre-existing differences between the groups.", ["randomized", "causal", "average"]],
    s3: ["Zimo", 1, "Customers who got an email spent more on average. The gap is far too big to be luck.", ["average", "test statistic", "p-value", "confidence interval"]],
    s4: ["Zimo", .75, "Ask enough questions of the same data and some look 'significant' by pure luck. So we fixed our two questions before looking at the data.", ["Type I error", "false alarm", "multiple testing", "p-value"]],
    s5: ["Sreekar", 1.5, "The email makes more people buy. Spending per buyer looks similar with and without the email. So the extra money comes mainly from extra buyers.", ["ratio", "bootstrap", "confidence interval"]],
    s6: ["Feipeng Liu", 1, "We start with no opinion and update it as each customer's choice comes in. The men's email ends up ahead, almost certainly.", ["Bayesian", "prior", "posterior", "probability"]],
    s7: ["Shounak", 1, "A model turns a customer's profile into a chance of buying. The men's email raises it for everyone; the women's email does little for men's-wear buyers.", ["logistic regression", "odds ratio", "maximum likelihood"]],
    s8: ["Shounak", .75, "Three different methods agree and our starting belief does not change the answer. Advice: send the men's email.", ["causal", "bootstrap", "prior"]],
    s9: ["Shounak", .5, "Every number comes from our code, which runs live with automatic checks. The deep dive shows the probability underneath, ready for questions.", ["unit test"]],
  },
  foundations: {
    s1: ["Sahil", 0, "Each customer is a yes/no coin flip with a small chance of buying. Count the buyers in a group and you get a Binomial, which looks like a Poisson for rare events and like a bell curve for big groups.", ["Bernoulli", "Binomial", "Poisson", "Geometric", "normal curve"]],
    s2: ["Zimo", 0, "To buy you first have to visit. The email gets more people to visit. Flipping it around with Bayes' rule: almost half of all buyers had the men's email.", ["conditional probability", "Bayes' rule", "independent"]],
    s3: ["Zimo", 0, "Spending is wild (mostly $0, a few $499), but the running average still settles down. Simple worst-case limits hold, but loosely.", ["law of large numbers", "Markov / Chebyshev"]],
    s4: ["Sreekar", 0, "A '95% interval' only works if the sample is big enough. With small samples of skewed spend it misses too often; with our 21,000 per group it is fine.", ["confidence interval", "coverage", "one- vs two-sided"]],
    s5: ["Sreekar", 0, "Fitting a curve to basket sizes: maximum likelihood beats matching averages. Resampling the real baskets is safer than trusting the curve.", ["method of moments", "maximum likelihood", "bootstrap"]],
    s6: ["Feipeng Liu", 0, "Our estimate of the buying rate is as precise as any fair method can be. The store had more than enough customers to detect the effects.", ["Fisher information", "Cramér–Rao", "power", "Type II error"]],
    s7: ["Shounak", 0, "With little data, a sensible prior stops silly answers like 'nobody will ever buy'. Comparing models the Bayesian way shows the prior matters.", ["prior", "posterior", "MAP", "Bayes factor"]],
    s8: ["Shounak", 0, "One experiment uses the whole toolkit: model, estimate, decide.", ["probability"]],
  },
  concrete: {
    s1: [null, 0, "We test whether a 100-year-old rule, 'less water makes stronger concrete', written as one equation, still predicts strength today.", ["binder", "water / binder ratio"]],
    s2: [null, 0, "Each dot is one concrete cylinder crushed in a lab. Runnier mixes (to the right) are weaker.", ["MPa", "binder", "water / binder ratio"]],
    s3: [null, 0, "One equation with 8 numbers, built from engineering knowledge, explains most of the strength. Each extra 0.1 of water costs about a quarter of it.", ["nonlinear regression", "parameter", "R²"]],
    s4: [null, 0, "We check the model's mistakes. A straight line on raw strength makes impossible predictions; the equation's mistakes look like random noise.", ["residual", "log scale", "Cook's distance"]],
    s5: [null, 0, "Swapping cement for slag makes concrete harden more slowly, but it catches up within a year. With fly ash the model predicts lower strength at every age we observed.", ["slag / fly ash", "parameter", "association"]],
    s6: [null, 0, "A flexible model that can bend any way draws the same water curve as the 1918 law. It also shows concrete keeps hardening longer than the law says.", ["spline", "GAM", "smoothing"]],
    s7: [null, 0, "Like a fair exam: we hide some recipes, learn from the rest, and grade every model only on the hidden ones.", ["training set", "test set", "cross-validation"]],
    s8: [null, 0, "The 8-number law is nearly as accurate as a 44-term black box, and a person can understand it.", ["typical miss", "overfitting", "AIC / BIC"]],
    s9: [null, 0, "A method that throws away useless inputs keeps the water ratio first: the data find the old rule by themselves.", ["lasso", "ridge"]],
    s10: [null, 0, "Why you can believe this, and what it cannot tell us.", ["test set", "association"]],
    s11: [null, 0, "Everything can be checked: the code runs live in the browser.", ["unit test"]],
  },
};

const PAGE = /concrete/.test(location.pathname) ? "concrete" : /foundations/.test(location.pathname) ? "foundations" : /email/.test(location.pathname) ? "email" : "home";

/* ---------- word chips with tap/hover definitions ---------- */
function chip(w) { return `<button type="button" class="gw" data-w="${esc(w)}">${esc(w)}</button>`; }
const defBox = document.createElement("div"); defBox.className = "gdef"; document.body.appendChild(defBox);
let openChip = null;
function showDef(b) { if (openChip && openChip !== b) openChip.classList.remove("open"); openChip = b;
  if (!b) { defBox.classList.remove("show"); return; } b.classList.add("open");
  defBox.innerHTML = `<b>${esc(b.dataset.w)}</b>${esc(GLOSS[b.dataset.w] || "")}`; defBox.classList.add("show");
  const r = b.getBoundingClientRect(), w = defBox.offsetWidth, h = defBox.offsetHeight;
  defBox.style.left = clamp(r.left, 10, innerWidth - w - 10) + "px"; defBox.style.top = (r.top - h - 10 > 10 ? r.top - h - 10 : r.bottom + 10) + "px"; }
const hoverable = matchMedia("(hover: hover)").matches;
document.addEventListener("click", e => { const b = e.target.closest(".gw"); showDef(b && b !== openChip ? b : null); });
if (hoverable) { document.addEventListener("mouseover", e => { const b = e.target.closest(".gw"); if (b && b !== openChip) showDef(b); });
  document.addEventListener("mouseout", e => { const b = e.target.closest(".gw"); if (b && !b.contains(e.relatedTarget)) showDef(null); }); }
addEventListener("scroll", () => openChip && showDef(null), { passive: true });

/* ---------- inject the simple-words box and speaker on each screen ---------- */
if (SCREENS[PAGE]) for (const [id, [who, , simple, words]] of Object.entries(SCREENS[PAGE])) {
  const sec = document.getElementById(id); if (!sec) continue;
  if (who) { sec.dataset.speaker = who; const k = $(".kicker", sec); if (k) k.insertAdjacentHTML("afterbegin", `<span class="spk">${esc(who)}</span>`); }
  const box = document.createElement("div"); box.className = "simple";
  box.innerHTML = `<p><b>In simple words</b>${esc(simple)}</p><div class="gws"><span>Words on this screen</span>${words.map(chip).join("")}</div>`;
  const det = $("details.math", sec), claim = $(".claim", sec) || $("h1", sec);
  const says = $$(".say", sec), lastSay = says[says.length - 1];
  if (det) det.before(box); else if (sec.id === "s1") { const pr = $(".proofs", sec); (pr || claim).after(box); } else (lastSay || claim).after(box);
}

/* ---------- talk timer + speaker in present mode ---------- */
if (PAGE !== "home") {
  const hud = document.createElement("div"); hud.className = "hud"; hud.innerHTML = `<span class="who"></span><span class="clock">0:00</span><button type="button" class="reset" title="Restart timer">↺</button>`; document.body.appendChild(hud);
  let t0 = null; const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  const tickHud = () => { const on = document.documentElement.classList.contains("present"); hud.classList.toggle("show", on);
    if (on && t0 === null) t0 = performance.now(); if (t0 !== null) { const s = (performance.now() - t0) / 1000; $(".clock", hud).textContent = `${mmss(s)} / ${mmss(TALK_LIMIT)}`; hud.dataset.state = s > TALK_LIMIT - 60 ? "over" : s > TALK_TARGET ? "qa" : ""; }
    const cur = $$("section[id^=s]").find(sct => { const r = sct.getBoundingClientRect(); return r.top < innerHeight * .5 && r.bottom > innerHeight * .5; });
    const cfg = cur && SCREENS[PAGE][cur.id]; $(".who", hud).textContent = cfg && cfg[0] ? (cfg[1] ? `${cfg[0]} · ~${mmss(cfg[1] * 60)}` : cfg[0]) : (cur ? cur.dataset.title : ""); };
  setInterval(tickHud, 500); $(".reset", hud).onclick = () => { t0 = performance.now(); };
  if (new URLSearchParams(location.search).has("talk")) {
    const ov = document.createElement("div"); ov.className = "startov";
    ov.innerHTML = `<div><p class="kicker">EN.553.413/613 Applied Statistics and Data Science I · Prof. Suryanarayana Maddu · Group 10</p><h2 class="claim" style="font-size:clamp(30px,4vw,52px)">${PAGE === "email" ? "Do marketing emails make money?" : PAGE === "foundations" ? "The probability under the experiment" : "What makes concrete strong?"}</h2><p class="say" style="margin:14px auto 0">${TEAM.join(" · ")}</p><button class="btn solid" type="button" style="margin-top:26px">Start · full screen</button><p class="note" style="margin-top:14px">→ / space: next screen · ←: back · Esc: leave full screen</p></div>`;
    document.body.appendChild(ov); $("button", ov).onclick = () => { ov.remove(); $(".present-btn").click(); t0 = performance.now(); scrollTo(0, 0); };
  }
}

/* ---------- home: run of show ---------- */
if (PAGE === "home") { const el = document.getElementById("runshow"); if (el) {
  const mm = m => `${Math.floor(m)}:${String(Math.round((m % 1) * 60)).padStart(2, "0")}`; let acc = 0;
  el.innerHTML = `<tr><th>#</th><th>Screen</th><th>Speaker</th><th>Time</th><th>In simple words</th></tr>` + Object.entries(SCREENS.email).map(([id, [who, m, simple]], i) => { acc += m;
    const title = { s1: "The question", s2: "A fair test", s3: "Both emails made money", s4: "No false alarms", s5: "More buyers; spend per buyer looks similar", s6: "Men's email wins more buyers", s7: "For whom? (logistic)", s8: "Why trust it", s9: "Under the hood" }[id];
    return `<tr><td>${i + 1}</td><td><a href="email.html#${id}">${title}</a></td><td><b>${who}</b></td><td>${mm(m)} <span class="note">(by ${mm(acc)})</span></td><td>${esc(simple)}</td></tr>`; }).join("") +
    `<tr><td></td><td colspan="2"><b>Questions</b></td><td>~4:00</td><td>Deep dive, Methods page, Code Lab and the concrete page are ready as backup.</td></tr>`; } }
