import { h, store, toast, stat, card, pageHead, empty, segmented, field, lineChart, barList, dataTable, loadJson, download, toCsv, createApp, formats, countUp, icon } from "./kit.js";
import { chargesStage, forestStage } from "./scenes.js";
import { charge, premium, contributions, whatIf, median, pointPerson, survival, survivalContributions, forestVotes, encodePassenger, parseCsv, confusionAt, roc, calibration, regressionScores, forecastBench, scoreBatch, SCHEMAS, REGIONS } from "./models.js";
import { mark } from "./mark.js";

const [ins, titanic, stock] = await Promise.all(["insurance.json", "titanic.json", "stock.json"].map(loadJson));
const money = formats.money;
const signed = (v) => (v < 0 ? "−" : "+") + money(Math.abs(v));
const pct = (v) => (100 * v).toFixed(1) + "%";
const points = (v) => (v < 0 ? "−" : "+") + Math.abs(100 * v).toFixed(1) + " pts";
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const CLASS = { 1: "First", 2: "Second", 3: "Third" }, PORT = { 0: "Southampton", 1: "Cherbourg", 2: "Queenstown" };
const FEATURE = { Pclass: "Ticket class", Sex: "Sex", Age: "Age", SibSp: "Siblings or spouse", Parch: "Parents or children", Fare: "Fare", Embarked: "Port" };
const held = new Set(titanic.test_index), insHeld = new Set(ins.test_index);
const passengers = parseCsv(await (await fetch("titanic.csv")).text()).map((r, i) => {
  const p = { Pclass: +r.Pclass, Sex: r.Sex === "female" ? 1 : 0, Age: r.Age === "" ? "" : +r.Age, SibSp: +r.SibSp, Parch: +r.Parch, Fare: +r.Fare, Embarked: { S: 0, C: 1, Q: 2 }[r.Embarked] ?? "" };
  return { id: +r.PassengerId, name: r.Name, survived: +r.Survived, cabin: r.Cabin, input: p, held: held.has(i), p: survival(titanic, encodePassenger(titanic, p)) };
});
const people = ins.points.map((row, i) => {
  const person = pointPerson(row);
  return { ...person, id: i + 1, held: insHeld.has(i), estimate: premium(ins, person) };
});
const testPeople = people.filter((p) => p.held), testPassengers = passengers.filter((p) => p.held);

let live = [];
const keep = (c) => (live.push(c), c);
const done = () => () => (live.forEach((c) => c.dispose()), (live = []));
const table = (head, rows) => h("div", { class: "scroll" }, h("table", null, h("thead", null, h("tr", null, head.map((c, i) => h("th", { class: i ? "num" : null }, c)))), h("tbody", null, rows.map((r, k) => h("tr", { style: `--i:${k}` }, r.map((c, i) => h("td", { class: i ? "num" : null }, c)))))));
const control = (tag, attrs, options) => h(tag, attrs, options?.map(([v, t]) => h("option", { value: v }, t)));
const muted = (...t) => h("p", { class: "muted" }, ...t);
const signedBars = (rows, format, good) => {
  const list = barList(rows.map((r) => ({ name: r.name, value: Math.abs(r.value), color: (r.value > 0) === good ? "var(--accent)" : "var(--ink)" })), { format: () => "" });
  list.querySelectorAll(".bar-value").forEach((n, i) => (n.textContent = format(rows[i].value)));
  return list;
};
async function copyLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    toast("Link copied");
  } catch {
    toast("Copy the address from the browser bar.");
  }
}

function overview(root) {
  const el = h("div", null);
  root.append(
    pageHead("Overview", "Three models, and the simplest thing each one has to beat.", h("a", { class: "btn primary", href: "#/insurance" }, "New estimate")),
    h("div", { class: "stats" },
      stat("Insurance R², held out", ins.results.interaction.r2, "dec3", `age alone ${ins.results.age.r2.toFixed(3)}`),
      stat("Titanic accuracy, held out", 100 * titanic.test_accuracy, "pct1", `women-only rule ${pct(titanic.rule_accuracy)}`),
      stat("Forecast error (RMSE)", stock.model_rmse, "dec2", `yesterday's price ${stock.naive_rmse.toFixed(2)}`),
      stat("Saved scenarios", store.get("baseline.scenarios", []).length, "int", "on this device")),
    h("div", { class: "g-side" },
      card("Every policyholder, pinned", muted("One bead per person. Emerald: non-smoker. Graphite: smoker. Hover a bead to read it."), el),
      card("Verdicts", h("ul", { class: "list" },
        h("li", null, h("a", { href: "#/insurance" }, "Premium regression"), h("span", { class: "tag pos" }, "Beats its baseline")),
        h("li", null, h("a", { href: "#/evaluate" }, "Survival forest"), h("span", { class: "tag warn" }, "Narrow win")),
        h("li", null, h("a", { href: "#/forecast" }, "Price forecast"), h("span", { class: "tag neg" }, "Loses"))),
        muted(`The forest is ${points(titanic.test_accuracy - titanic.rule_accuracy)} ahead of "women survive, men do not". On ${titanic.n_test} passengers the 95% range of that lead runs from ${points(titanic.gain_over_rule_ci[0])} to ${points(titanic.gain_over_rule_ci[1])}, so it may be chance.`),
        h("a", { class: "btn", href: "#/evaluate" }, "Open the evaluation lab"))));
  keep(chargesStage(el, ins, { sway: 0.22, dist: 24 }));
  return done();
}

const DEFAULTS = { age: 35, bmi: 27.5, children: 1, sex: "female", smoker: "no", region: "northeast" };
const KEYS = Object.keys(DEFAULTS);
function insurance(root, params) {
  const saved = () => store.get("baseline.scenarios", []);
  // a shared link carries the six values; anything out of range falls back to the default
  const start = { ...DEFAULTS };
  KEYS.forEach((k, i) => {
    const raw = params[i];
    if (raw === undefined) return;
    try {
      start[k] = SCHEMAS.insurance.fields[k](raw);
    } catch {}
  });
  const inputs = {
    age: control("input", { type: "number", min: 18, max: 64, step: 1, value: start.age }), bmi: control("input", { type: "number", min: 15, max: 54, step: "any", value: start.bmi }), children: control("input", { type: "number", min: 0, max: 5, step: 1, value: start.children }),
    sex: control("select", {}, [["female", "Female"], ["male", "Male"]]), smoker: control("select", {}, [["no", "No"], ["yes", "Yes"]]), region: control("select", {}, REGIONS.map((r) => [r, cap(r)])),
  };
  for (const k of ["sex", "smoker", "region"]) inputs[k].value = start[k];
  const read = () => {
    for (const k of ["age", "bmi", "children"]) if (inputs[k].value === "" || !inputs[k].checkValidity()) return null;
    return { age: +inputs.age.value, bmi: +inputs.bmi.value, children: +inputs.children.value, sex: inputs.sex.value, smoker: inputs.smoker.value, region: inputs.region.value };
  };
  const big = h("p", { class: "big", "aria-live": "polite" }), note = muted(), why = h("div", null), moves = h("div", null), history = h("div", null), report = h("div", { class: "report" }), el = h("div", null);
  const name = h("input", { type: "text", placeholder: "Scenario name", "aria-label": "Scenario name", maxlength: 60 });
  let ctl;
  function set(values) {
    for (const k of KEYS) if (k in values) inputs[k].value = values[k];
    update(true);
  }
  function update(write) {
    const p = read();
    actions.forEach((b) => (b.disabled = !p));
    if (!p) {
      big.countRun = (big.countRun || 0) + 1;
      big.textContent = "–";
      note.textContent = "Stay inside the range of the data: age 18 to 64, BMI 15 to 54, 0 to 5 children, whole numbers for age and children.";
      why.replaceChildren();
      moves.replaceChildren();
      report.replaceChildren();
      drawHistory(null);
      return;
    }
    const value = premium(ins, p);
    countUp(big, value, money);
    const similar = people.filter((x) => x.smoker === p.smoker && Math.abs(x.age - p.age) <= 5);
    const typical = `Average miss on held-out people: ${money(ins.results.interaction.mae)}.`;
    const neighbours = similar.length ? `Median actual charge of ${similar.length} people within five years of age with the same smoking status: ${money(median(similar.map((x) => x.actual)))}.` : "";
    note.textContent = `Per year. ${typical} ${neighbours}`;
    const parts = contributions(ins, p).filter((c) => c.name !== "Base" && Math.abs(c.value) >= 1);
    why.replaceChildren(signedBars(parts, signed, false), muted(`Added to the formula's starting point of ${ins.intercept < 0 ? "−" : ""}${money(Math.abs(ins.intercept))}.`));
    if (charge(ins, p) < 0) why.append(muted("The formula goes below zero here, so the estimate is shown as $0."));
    moves.replaceChildren(h("ul", { class: "list" }, whatIf(ins, p).map((w) => h("li", null, h("span", null, w.label), h("span", { class: "num" }, signed(w.delta)), h("button", { type: "button", onclick: () => set(w.change), "aria-label": "Apply: " + w.label }, "Apply")))),
      muted("This is how the fitted formula responds, not a promise about any real policy or a health effect."));
    report.replaceChildren(h("h1", null, "Baseline premium report"), muted(new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })),
      h("h2", null, money(value) + " per year"), table(["Input", "Value"], KEYS.map((k) => [cap(k), String(p[k])])), h("h2", null, "What makes up the figure"),
      table(["Term", "Amount"], contributions(ins, p).map((c) => [c.name, signed(c.value)])), h("h2", null, "How far to trust it"),
      h("p", null, `Ordinary least squares fitted on ${ins.n_train} records and tested on ${ins.n_test} others: R² ${ins.results.interaction.r2.toFixed(3)}, average miss ${money(ins.results.interaction.mae)}. ${neighbours}`),
      h("p", null, "An illustration from a public US sample with no dates or plan details. Not a quote and not advice."));
    ctl?.setPerson(p);
    if (write) window.history.replaceState(null, "", "#/insurance/" + KEYS.map((k) => p[k]).join("/"));
    drawHistory(value);
  }
  function drawHistory(current) {
    const list = saved();
    history.replaceChildren(list.length ? h("div", null, table(["Scenario", "Age", "BMI", "Smoker", "Per year", "Against current", ""], list.map((s) => [s.name, s.age, s.bmi, s.smoker, money(s.value), current === null ? "–" : signed(s.value - current),
      h("span", { class: "row tight" },
        h("button", { type: "button", "aria-label": "Load " + s.name, onclick: () => (set(s), scrollTo({ top: 0, behavior: "smooth" })) }, "Load"),
        h("button", { type: "button", "aria-label": "Delete " + s.name, onclick: () => (store.set("baseline.scenarios", saved().filter((x) => x.id !== s.id)), update()) }, "Delete"))])),
      h("div", { class: "row", style: "margin-top:12px" }, h("button", { type: "button", onclick: () => download("scenarios.csv", toCsv([["name", ...KEYS, "per_year"], ...list.map((s) => [s.name, ...KEYS.map((k) => s[k]), Math.round(s.value)])])) }, "Export CSV")))
      : empty("No saved scenarios", "Change the details above and save a few to compare them side by side."));
  }
  const save = h("button", { type: "button", class: "primary", onclick: () => {
    const p = read();
    if (!p) return;
    const ok = store.set("baseline.scenarios", [{ id: Date.now().toString(36), name: name.value.trim() || `Age ${p.age}, ${p.smoker === "yes" ? "smoker" : "non-smoker"}`, ...p, value: premium(ins, p) }, ...saved()].slice(0, 30));
    if (!ok) return;
    name.value = "";
    update();
    toast("Scenario saved on this device");
  } }, "Save scenario");
  const share = h("button", { type: "button", onclick: () => (update(true), copyLink()) }, "Copy link");
  const print = h("button", { type: "button", onclick: () => window.print() }, "Print report");
  const actions = [save, share, print];
  const form = h("form", { onsubmit: (e) => e.preventDefault(), oninput: () => update(true) }, h("div", { class: "fields" }, field("Age", inputs.age), field("BMI", inputs.bmi), field("Children", inputs.children), field("Sex", inputs.sex), field("Smoker", inputs.smoker), field("Region", inputs.region)));
  root.append(
    pageHead("Premium estimator", `A linear regression with a smoking and BMI term, fitted on ${ins.n_train.toLocaleString("en-US")} records.`, share, print),
    h("div", { class: "g-side" },
      card("Where you land", h("div", { class: "row between", style: "margin-bottom:12px" }, muted("The brass marker is you."), segmented([["full", "Full model"], ["age", "Age only"], ["none", "Data only"]], "full", (v) => ctl.setMode(v), "Model surface")), el),
      card("Your details", form, big, note, h("div", { class: "row", style: "margin-top:12px" }, name, save))),
    h("div", { class: "g2" }, card("What drives the figure", why), card("What would change it", moves)),
    card("Saved scenarios", history), report);
  ctl = keep(chargesStage(el, ins, { dist: 23 }));
  update();
  return done();
}

function records(root) {
  const smoker = control("select", { "aria-label": "Smoking" }, [["", "Smokers and non-smokers"], ["yes", "Smokers"], ["no", "Non-smokers"]]);
  const set = control("select", { "aria-label": "Data set" }, [["", "All records"], ["test", "Held out only"], ["train", "Used for fitting"]]);
  const open = (r) => (location.hash = "#/insurance/" + KEYS.map((k) => r[k]).join("/"));
  const t = dataTable({
    cols: [
      { label: "Record", get: (r) => r.id, num: true, render: (r) => h("a", { href: "#/insurance/" + KEYS.map((k) => r[k]).join("/") }, "#" + r.id) },
      { label: "Age", get: (r) => r.age, num: true },
      { label: "BMI", get: (r) => r.bmi, num: true },
      { label: "Children", get: (r) => r.children, num: true },
      { label: "Sex", get: (r) => r.sex },
      { label: "Smoker", get: (r) => r.smoker },
      { label: "Region", get: (r) => r.region },
      { label: "Actual", get: (r) => r.actual, num: true, render: (r) => money(r.actual) },
      { label: "Model", get: (r) => r.estimate, num: true, render: (r) => money(r.estimate) },
      { label: "Miss", get: (r) => r.estimate - r.actual, num: true, render: (r) => signed(r.estimate - r.actual) },
      { label: "Set", get: (r) => (r.held ? "Held out" : "Fitting") },
    ],
    rows: people, csvName: "insurance-records.csv", searchLabel: "Search region, sex or age", onRow: open, sort: { i: 9, dir: 1 },
    filters: [{ control: smoker, test: (r) => !smoker.value || r.smoker === smoker.value }, { control: set, test: (r) => !set.value || r.held === (set.value === "test") }],
  });
  smoker.onchange = set.onchange = () => t.redraw();
  root.append(pageHead("Insurance records", "Every row in the data with the model's estimate beside it, largest under-estimates first. Open a row to load it into the estimator."), card(null, t));
}

function passengersView(root) {
  const who = control("select", { "aria-label": "Outcome" }, [["", "All outcomes"], ["1", "Survived"], ["0", "Died"], ["miss", "Model got it wrong"]]);
  const cls = control("select", { "aria-label": "Class" }, [["", "All classes"], ["1", "First"], ["2", "Second"], ["3", "Third"]]);
  const set = control("select", { "aria-label": "Data set" }, [["", "All passengers"], ["test", "Held out only"]]);
  const t = dataTable({
    cols: [
      { label: "Name", get: (r) => r.name, render: (r) => h("a", { href: "#/passenger/" + r.id }, r.name) },
      { label: "Class", get: (r) => r.input.Pclass, num: true },
      { label: "Age", get: (r) => (r.input.Age === "" ? -1 : r.input.Age), num: true, render: (r) => (r.input.Age === "" ? "unknown" : String(r.input.Age)) },
      { label: "Model estimate", get: (r) => r.p, num: true, render: (r) => Math.round(r.p * 100) + "%" },
      { label: "Outcome", get: (r) => (r.survived ? "Survived" : "Died"), cls: (r) => (r.survived ? "pos" : "neg") },
      { label: "Set", get: (r) => (r.held ? "Held out" : "Training") },
    ],
    rows: passengers, csvName: "passengers.csv", searchLabel: "Search by name", onRow: (r) => (location.hash = "#/passenger/" + r.id),
    filters: [{ control: who, test: (r) => !who.value || (who.value === "miss" ? (r.p >= 0.5) !== !!r.survived : r.survived === +who.value) }, { control: cls, test: (r) => !cls.value || r.input.Pclass === +cls.value }, { control: set, test: (r) => !set.value || r.held }],
  });
  who.onchange = cls.onchange = set.onchange = () => t.redraw();
  root.append(pageHead("Passengers", "The model's estimate next to what happened. Four in five rows were used to train it, so judge accuracy on the held-out rows.", h("a", { class: "btn primary", href: "#/forest" }, "Walk the forest")),
    card(null, t),
    h("div", { class: "g2" },
      card("Survival by group, all passengers", barList([...titanic.by_sex.map((r) => ({ name: r.group === "female" ? "Women" : "Men", value: r.rate })), ...titanic.by_class.map((r) => ({ name: CLASS[r.group] + " class", value: r.rate }))], { max: 1, format: pct })),
      card("What the trees lean on", barList(Object.entries(titanic.importance).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name: FEATURE[name], value })), { format: pct }))));
}

function passengerForm(start, onChange) {
  const make = (tag, key, attrs, options) => {
    const c = control(tag, attrs, options);
    c.value = start[key];
    c.dataset.key = key;
    return c;
  };
  const items = [
    ["Ticket class", make("select", "Pclass", {}, [[1, "First"], [2, "Second"], [3, "Third"]])],
    ["Sex", make("select", "Sex", {}, [[0, "Male"], [1, "Female"]])],
    ["Age", make("input", "Age", { type: "number", min: 0, max: 80, step: "any", placeholder: "unknown" })],
    ["Siblings or spouse", make("input", "SibSp", { type: "number", min: 0, max: 8, step: 1 })],
    ["Parents or children", make("input", "Parch", { type: "number", min: 0, max: 6, step: 1 })],
    ["Fare (pounds)", make("input", "Fare", { type: "number", min: 0, max: 513, step: "any" })],
    ["Boarded at", make("select", "Embarked", {}, [...Object.entries(PORT), ["", "Unknown"]])],
  ];
  const warn = h("p", { class: "muted warn-text", "aria-live": "polite" });
  const read = () => {
    const bad = items.find(([, c]) => c.validity && !c.validity.valid);
    warn.textContent = bad ? `${bad[0]} is outside the range in the data, so the estimate was not updated.` : "";
    if (!bad) onChange(Object.fromEntries(items.map(([, c]) => [c.dataset.key, c.value])));
  };
  const form = h("form", { onsubmit: (e) => e.preventDefault(), oninput: read }, h("div", { class: "fields" }, items.map(([l, c]) => field(l, c))), warn);
  form.fill = (values) => (items.forEach(([, c]) => (c.value = values[c.dataset.key])), read());
  return form;
}
function verdict() {
  const big = h("p", { class: "big", "aria-live": "polite" }), meter = h("i"), node = h("div", null, big, h("div", { class: "meter" }, meter), muted("Average vote of 100 trees."));
  return { node, set: (p) => ((big.textContent = `${Math.round(p * 100)}% to survive`), (meter.style.width = p * 100 + "%")) };
}

function passenger(root, [id]) {
  const r = passengers.find((x) => x.id === +id);
  if (!r) return void root.append(empty("Passenger not found", "No record with that number.", h("a", { class: "btn primary", href: "#/passengers" }, "All passengers")));
  const v = verdict(), el = h("div", null), why = h("div", null);
  let ctl;
  const explain = (x) => {
    const c = survivalContributions(titanic, x);
    why.replaceChildren(
      signedBars(titanic.features.map((f, i) => ({ name: FEATURE[f], value: c.values[i] })).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)), points, true),
      muted(`Start at ${pct(c.base)} (the average first node of the trees), add these, and you get ${pct(c.base + c.values.reduce((s, n) => s + n, 0))}. It describes this model, not cause and effect.`));
  };
  const apply = (p) => {
    const x = encodePassenger(titanic, p);
    v.set(survival(titanic, x));
    explain(x);
    ctl?.route(x);
  };
  const form = passengerForm(r.input, apply);
  apply(r.input);
  const gap = (o) => (r.input.Age === "" || o.input.Age === "" ? 30 : Math.abs(o.input.Age - r.input.Age)) + Math.abs(o.input.Fare - r.input.Fare) / 10 + Math.abs(o.input.SibSp + o.input.Parch - r.input.SibSp - r.input.Parch) * 3;
  const alike = passengers.filter((o) => o !== r && o.input.Sex === r.input.Sex && o.input.Pclass === r.input.Pclass).sort((a, b) => gap(a) - gap(b)).slice(0, 8);
  root.append(
    pageHead(r.name, `${CLASS[r.input.Pclass]} class, ${r.input.Age === "" ? "age unknown" : "age " + r.input.Age}${r.cabin ? ", cabin " + r.cabin : ""}. ${r.survived ? "Survived." : "Did not survive."} ${r.held ? "Held out from training." : "Used to train the model."}`, h("a", { class: "btn", href: "#/passengers" }, "All passengers")),
    h("div", { class: "g-side" }, card("Route through the forest", muted("Lit branches are the decisions for this person. Emerald leaves vote survive, graphite leaves vote die."), el), card("What if", form, v.node, h("button", { type: "button", onclick: () => form.fill(r.input) }, "Back to the real record"))),
    h("div", { class: "g2" }, card("Why this estimate", why),
      card("Most similar passengers", muted(`${alike.filter((o) => o.survived).length} of these ${alike.length} survived. Same sex and class, closest in age, fare and family.`), table(["Name", "Age", "Outcome"], alike.map((o) => [h("a", { href: "#/passenger/" + o.id }, o.name), o.input.Age === "" ? "unknown" : o.input.Age, o.survived ? "Survived" : "Died"])))));
  ctl = keep(forestStage(el, titanic, encodePassenger(titanic, r.input)));
  return done();
}

function forest(root) {
  const v = verdict(), el = h("div", null), detail = h("div", null), spread = h("div", null);
  const start = { Pclass: 3, Sex: 0, Age: 22, SibSp: 1, Parch: 0, Fare: 7.25, Embarked: 0 };
  let x = encodePassenger(titanic, start), ctl, current = -1;
  const pick = control("input", { type: "number", min: 1, max: 100, step: 1, placeholder: "1 to 100" });
  const read = (index) => {
    const vote = forestVotes(titanic, x)[index];
    const [feat, thr, left] = titanic.trees[index];
    const steps = vote.path.slice(0, -1).map((n, i) => {
      const f = titanic.features[feat[n]], went = vote.path[i + 1] === left[n] ? "≤" : ">";
      return h("li", null, h("span", null, `${FEATURE[f]} ${went} ${+thr[n].toFixed(2)}`), h("span", { class: "muted" }, `yours: ${+x[feat[n]].toFixed(2)}`));
    });
    current = index;
    pick.value = index + 1;
    detail.replaceChildren(h("h3", null, `Tree ${index + 1}: ${Math.round(vote.p * 100)}% survive`), h("ul", { class: "list" }, steps), muted("Sex: 0 male, 1 female. Port: 0 Southampton, 1 Cherbourg, 2 Queenstown."),
      h("button", { type: "button", onclick: () => ((current = -1), (pick.value = ""), ctl.reset(), idle()) }, "Back to the whole forest"));
  };
  const idle = () => detail.replaceChildren(muted("Click a leaf, or type a tree number, to fly to that tree and read its decisions."));
  const show = (i) => (read(i), ctl.show(i));
  const summary = () => {
    const votes = forestVotes(titanic, x).map((t) => t.p), bins = [0, 0, 0, 0, 0];
    votes.forEach((p) => bins[Math.min(4, Math.floor(p * 5))]++);
    spread.replaceChildren(barList(bins.map((n, i) => ({ name: `${i * 20} to ${(i + 1) * 20}%`, value: n })), { max: 100, format: (n) => n + " trees" }), muted(`${votes.filter((p) => p >= 0.5).length} of 100 trees lean to survival.`));
  };
  const form = passengerForm(start, (p) => {
    x = encodePassenger(titanic, p);
    v.set(survival(titanic, x));
    ctl?.route(x);
    summary();
    if (current >= 0) read(current);
  });
  pick.onchange = () => {
    const n = +pick.value;
    if (Number.isInteger(n) && n >= 1 && n <= 100) show(n - 1);
    else toast("Tree numbers run from 1 to 100.");
  };
  v.set(survival(titanic, x));
  summary();
  idle();
  root.append(pageHead("The forest", "All 100 trees of the random forest, each built from its real splits."),
    card(null, el),
    h("div", { class: "g3" }, card("Passenger", form, v.node), card("How the trees voted", spread), card("Tree detail", field("Tree number", pick), detail)));
  ctl = keep(forestStage(el, titanic, x, { onTree: read }));
  return done();
}

// ---------- evaluation
function plot({ points: list, x, y, xLabel, yLabel, diagonal, line }) {
  const W = 420, H = 320, L = 58, B = 40, T = 10, R = 14;
  const sx = (v) => L + ((v - x[0]) / (x[1] - x[0])) * (W - L - R), sy = (v) => H - B - ((v - y[0]) / (y[1] - y[0])) * (H - T - B);
  const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart plot", role: "img", "aria-label": `${yLabel} against ${xLabel}` });
  for (let i = 0; i <= 4; i++) {
    const vx = x[0] + ((x[1] - x[0]) * i) / 4, vy = y[0] + ((y[1] - y[0]) * i) / 4;
    const show = (v) => (x[1] > 100 ? "$" + Math.round(v / 1000) + "k" : Math.round(v * 100) + "%");
    svg.append(h("line", { class: "gridline", x1: L, x2: W - R, y1: sy(vy), y2: sy(vy) }), h("text", { x: L - 8, y: sy(vy) + 4, "text-anchor": "end" }, show(vy)), h("text", { x: sx(vx), y: H - B + 16, "text-anchor": "middle" }, show(vx)));
  }
  svg.append(h("text", { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle" }, xLabel), h("text", { transform: `translate(12 ${(T + H - B) / 2}) rotate(-90)`, "text-anchor": "middle" }, yLabel));
  if (diagonal) svg.append(h("line", { class: "diag", x1: sx(x[0]), y1: sy(y[0]), x2: sx(x[1]), y2: sy(y[1]) }));
  if (line) svg.append(h("path", { d: line.map(([a, b], i) => `${i ? "L" : "M"}${sx(a)},${sy(b)}`).join(""), class: "curve" }));
  for (const p of list) svg.append(h("circle", { cx: sx(p.x), cy: sy(p.y), r: p.r || 3, fill: p.color || "var(--accent)", class: "pt" }, p.title && h("title", null, p.title)));
  return svg;
}

function evaluate(root, [tab]) {
  const body = h("div", { class: "stack" });
  const survivalTab = () => {
    const scores = testPassengers.map((p) => p.p), truth = testPassengers.map((p) => p.survived);
    const curve = roc(scores, truth), out = h("div", null), marker = h("div", null);
    const slider = h("input", { type: "range", min: 5, max: 95, step: 1, value: 50 });
    const show = () => {
      const t = slider.value / 100, c = confusionAt(scores, truth, t);
      out.replaceChildren(
        h("p", null, `Call "survived" from `, h("strong", null, slider.value + "%"), " upward."),
        h("div", { class: "mini-stats" }, [["Accuracy", c.accuracy], ["Precision", c.precision], ["Recall", c.recall], ["False alarms", c.falseAlarm]].map(([l, v]) => h("div", null, h("span", null, l), h("strong", null, pct(v))))),
        table(["Held out", "Called died", "Called survived"], [["Did die", c.tn, c.fp], ["Did survive", c.fn, c.tp]]));
      marker.replaceChildren(plot({ x: [0, 1], y: [0, 1], xLabel: "False alarm rate", yLabel: "Recall", diagonal: true, line: curve.points, points: [{ x: c.falseAlarm, y: c.recall, r: 6, color: "var(--ink)" }] }));
    };
    slider.oninput = show;
    show();
    const bins = calibration(scores, truth);
    const groups = [["Women", (p) => p.input.Sex === 1], ["Men", (p) => p.input.Sex === 0], ["First class", (p) => p.input.Pclass === 1], ["Second class", (p) => p.input.Pclass === 2], ["Third class", (p) => p.input.Pclass === 3], ["Age unknown", (p) => p.input.Age === ""], ["Under 16", (p) => p.input.Age !== "" && p.input.Age < 16]];
    body.replaceChildren(
      h("div", { class: "g2" },
        card("Against the simple rules", table(["Method", "Accuracy", "Rows right"], [["Everyone died", titanic.baseline], ["Women survive, men do not", titanic.rule_accuracy], ["Random forest", titanic.test_accuracy]].map(([n, a]) => [n, pct(a), `${Math.round(a * titanic.n_test)} of ${titanic.n_test}`])),
          h("p", null, `The forest's 95% range is ${pct(titanic.accuracy_ci[0])} to ${pct(titanic.accuracy_ci[1])}. Its lead over the one-line rule is ${points(titanic.test_accuracy - titanic.rule_accuracy)}, with a 95% range of ${points(titanic.gain_over_rule_ci[0])} to ${points(titanic.gain_over_rule_ci[1])}.`),
          muted(`Five-fold cross-validation on the ${titanic.n_train} training rows: ${pct(titanic.cv_mean)} ± ${pct(titanic.cv_std)}. Ranges come from 4,000 bootstrap resamples of the held-out rows.`)),
        card("Move the decision line", field("Threshold", slider), out)),
      h("div", { class: "g2" },
        card("ROC curve", marker, muted(`Area under the curve ${curve.auc.toFixed(3)}. The dot is your threshold; the dashed line is guessing.`)),
        card("Are the percentages honest?", plot({ x: [0, 1], y: [0, 1], xLabel: "Model said", yLabel: "Actually survived", diagonal: true, points: bins.filter((b) => b.n).map((b) => ({ x: b.predicted, y: b.observed, r: 4 + Math.sqrt(b.n) / 2, title: `${b.n} passengers` })) }),
          table(["Estimate band", "Passengers", "Model said", "Survived"], bins.map((b) => [`${b.from * 100} to ${b.to * 100}%`, b.n, b.n ? pct(b.predicted) : "–", b.n ? pct(b.observed) : "–"])))),
      card("Where it does worse", table(["Group", "Held-out rows", "Forest right", "Women-only rule right"], groups.map(([n, f]) => {
        const g = testPassengers.filter(f), share = (fn) => (g.length ? pct(g.filter(fn).length / g.length) : "–");
        return [n, g.length, share((p) => (p.p >= 0.5) === !!p.survived), share((p) => p.input.Sex === p.survived)];
      })), muted("Small groups swing widely. Treat any row under 30 passengers as a hint only.")));
  };
  const premiumTab = () => {
    const top = 64000;
    const groups = [["Smokers, BMI 30+", (p) => p.smoker === "yes" && p.bmi >= 30], ["Smokers, BMI under 30", (p) => p.smoker === "yes" && p.bmi < 30], ["Non-smokers", (p) => p.smoker === "no"], ["Age under 30", (p) => p.age < 30], ["Age 50 and over", (p) => p.age >= 50], ...REGIONS.map((r) => [cap(r), (p) => p.region === r])];
    const worst = [...testPeople].sort((a, b) => Math.abs(b.estimate - b.actual) - Math.abs(a.estimate - a.actual)).slice(0, 6);
    body.replaceChildren(
      h("div", { class: "g2" },
        card("Four models on the same held-out rows", table(["Model", "R²", "95% range", "Average miss"], [["Average of all charges", ins.mean_baseline.r2.toFixed(3), "–", money(ins.mean_baseline.mae)], ...Object.values(ins.results).map((r) => [r.label, r.r2.toFixed(3), `${r.r2_ci[0].toFixed(2)} to ${r.r2_ci[1].toFixed(2)}`, money(r.mae)])]),
          muted(`${ins.n_train} rows for fitting, ${ins.n_test} held out. Five-fold cross-validation R² of the full model on the fitting rows: ${ins.results.interaction.cv_r2.toFixed(3)} ± ${ins.results.interaction.cv_r2_std.toFixed(3)}.`)),
        card("Predicted against actual", plot({ x: [0, top], y: [0, top], xLabel: "Actual charge", yLabel: "Model estimate", diagonal: true, points: testPeople.map((p) => ({ x: p.actual, y: p.estimate, r: 2.6, color: p.smoker === "yes" ? "var(--ink)" : "var(--accent)", title: `Record ${p.id}: actual ${money(p.actual)}, model ${money(p.estimate)}` })) }), muted("Emerald non-smokers, graphite smokers. On the dashed line the estimate is exact."))),
      h("div", { class: "g2" },
        card("Error by group", table(["Group", "Rows", "Average miss", "Leans"], groups.map(([n, f]) => {
          const g = testPeople.filter(f), s = regressionScores(g.map((p) => p.actual), g.map((p) => p.estimate)), lean = g.reduce((t, p) => t + p.estimate - p.actual, 0) / g.length;
          return [n, g.length, money(s.mae), signed(lean)];
        })), muted("\"Leans\" is the average of estimate minus actual: negative means the model guesses low.")),
        card("Largest misses", table(["Record", "Actual", "Model"], worst.map((p) => [h("a", { href: "#/insurance/" + KEYS.map((k) => p[k]).join("/") }, `#${p.id}, age ${p.age}, ${p.smoker === "yes" ? "smoker" : "non-smoker"}`), money(p.actual), money(p.estimate)])), muted("High charges among non-smokers are not explained by any column in this data."))));
  };
  const show = (v) => (v === "premium" ? premiumTab() : survivalTab());
  root.append(pageHead("Evaluation lab", "Scores on rows the models never saw, worked out in your browser from the data.", segmented([["survival", "Survival forest"], ["premium", "Premium model"]], tab === "premium" ? "premium" : "survival", (v) => (window.history.replaceState(null, "", "#/evaluate/" + v), show(v)), "Model")), body);
  show(tab);
}

function batch(root) {
  let kind = "insurance";
  const area = h("textarea", { rows: 8, spellcheck: "false", "aria-label": "CSV rows", id: "csv" });
  const file = h("input", { type: "file", accept: ".csv,text/csv", id: "file" });
  const help = muted(), out = h("div", { class: "stack" });
  const describe = () => {
    const s = SCHEMAS[kind];
    area.placeholder = s.example;
    help.textContent = `Columns needed: ${Object.keys(s.fields).join(", ")}. Add a ${s.target} column to have the results scored. Up to ${s.max.toLocaleString("en-US")} rows. The file stays in this browser.`;
  };
  const clear = () => out.replaceChildren();
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    if (f.size > 1e6) return toast("That file is over 1 MB.");
    area.value = await f.text();
    run();
  };
  function run() {
    clear();
    if (!area.value.trim()) return out.append(card(null, empty("Nothing to score", "Choose a file, paste rows, or load the example.")));
    const r = scoreBatch(kind, kind === "insurance" ? ins : titanic, area.value);
    if (r.error) return out.append(card(null, h("p", { class: "warn-text", role: "alert" }, r.error)));
    const label = kind === "insurance" ? "estimate_per_year" : "survival_chance";
    const format = (v) => (kind === "insurance" ? money(v) : pct(v));
    const m = r.metrics;
    out.append(card(`${r.rows.length} scored, ${r.errors.length} rejected`,
      m && h("div", { class: "mini-stats" }, (kind === "insurance" ? [["Rows with a real charge", m.n], ["Average miss", money(m.mae)], ["R²", Number.isFinite(m.r2) ? m.r2.toFixed(3) : "–"]] : [["Rows with a real outcome", m.n], ["Accuracy", pct(m.accuracy)], ["Precision", pct(m.precision)], ["Recall", pct(m.recall)]]).map(([l, v]) => h("div", null, h("span", null, l), h("strong", null, v)))),
      m && kind === "titanic" && muted("Rows that were used to train the forest will score better than new ones."),
      r.errors.length > 0 && h("ul", { class: "errors" }, r.errors.slice(0, 8).map((e) => h("li", null, `Line ${e.line}: ${e.message}`)), r.errors.length > 8 && h("li", null, `and ${r.errors.length - 8} more`)),
      r.rows.length > 0 && table(["Line", ...r.head, label], r.rows.slice(0, 25).map((row) => [row.line, ...row.cells, format(row.score)])),
      r.rows.length > 25 && muted(`Showing the first 25. The download has all ${r.rows.length}.`),
      r.rows.length > 0 && h("div", { class: "row" }, h("button", { type: "button", class: "primary", onclick: () => download(`${kind}-scored.csv`, toCsv([[...r.head, label], ...r.rows.map((row) => [...row.cells, kind === "insurance" ? row.score.toFixed(2) : row.score.toFixed(4)])])) }, icon("down"), "Download results"))));
  }
  describe();
  root.append(pageHead("Batch scoring", "Score a whole CSV at once. Each row is checked before it is scored.",
    segmented([["insurance", "Insurance charges"], ["titanic", "Titanic survival"]], kind, (v) => ((kind = v), (area.value = ""), (file.value = ""), describe(), clear()), "Model")),
    card("Your rows", help, h("div", { class: "row" }, field("CSV file", file), h("button", { type: "button", onclick: () => ((area.value = SCHEMAS[kind].example), run()) }, "Load example"), h("button", { type: "button", onclick: () => download(`${kind}-template.csv`, SCHEMAS[kind].example + "\n") }, "Download template")), area, h("div", { class: "row" }, h("button", { type: "button", class: "primary", onclick: run }, "Score rows"))),
    out);
}

function forecast(root) {
  const { actual, model, history, dates } = stock;
  const n = actual.length, naive = [history.at(-1), ...actual.slice(0, -1)];
  const bench = forecastBench(stock);
  const last = 20;
  const day = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const rows = dates.map((d, i) => [d, actual[i], model[i], naive[i]]);
  root.append(pageHead("Price forecast review", "A two-layer LSTM predicting the next AAPL close from the previous 100 days."),
    h("div", { class: "stats" }, stat("LSTM error (RMSE)", stock.model_rmse, "dec2", `dollars, ${n} test days`), stat("Yesterday's price error", stock.naive_rmse, "dec2", "dollars, same days"), stat("Times worse than naive", stock.model_rmse / stock.naive_rmse, "dec2", "from the two figures"), stat("Test days", n, "int", `${day(dates[0])} to ${day(dates.at(-1))}`)),
    card(`${n} test days`, h("div", { class: "legend" }, h("span", { class: "k ink" }, "Actual close"), h("span", { class: "k red" }, "LSTM"), h("span", { class: "k green" }, "Yesterday's price")),
      lineChart({ labels: dates.map((d) => d.slice(0, 7)), format: money, dots: false, series: [{ name: "Actual", color: "var(--ink)", values: actual }, { name: "LSTM", color: "var(--neg)", values: model }, { name: "Yesterday's price", color: "var(--accent)", values: naive, dash: true }] }),
      muted(`New data, not the first version's run: that price file is lost. These are AAPL daily closes (adjusted for splits and dividends) from ${day(stock.first)} to ${day(stock.last)}, downloaded on ${day(stock.downloaded)} from a public Kaggle dataset collected from Yahoo Finance. The network was trained on the first 70% of the days.`)),
    h("div", { class: "g2" },
      card("Baseline bench", table(["Rule", "RMSE", "Average miss"], bench.rows.map((r) => [r.name, r.rmse.toFixed(2), r.mae.toFixed(2)])), muted(`Every rule is scored on the same ${bench.days} test days.`)),
      card(`Last ${last} test days`, table(["Date", "Actual", "LSTM", "LSTM miss", "Naive miss"], rows.slice(-last).map(([d, a, m, v]) => [d, "$" + a.toFixed(2), "$" + m.toFixed(2), "$" + Math.abs(a - m).toFixed(2), "$" + Math.abs(a - v).toFixed(2)])),
        h("div", { class: "row" }, h("button", { type: "button", onclick: () => download("forecast-test-days.csv", toCsv([["date", "actual", "lstm", "yesterday"], ...rows])) }, icon("down"), `Download all ${n} days`)))),
    card("Why it lost", h("p", null, "Tomorrow's close is usually very near today's, so copying today's price is hard to beat. The network only sees past closes, and it was trained once on the earlier 70% of the period, then never updated. In this run 279 of the 377 test closes were above $215.21, the highest close it trained on, and on those days it guessed $2.75 low on average. This is one share, one run and one set of settings, so it does not rank forecasting methods in general.")));
}

function models(root) {
  root.append(pageHead("Model cards", "What each model is, how it was tested, and where it should not be used."),
    h("div", { class: "g3" },
      card("Premium regression", h("p", null, "Ordinary least squares on age, BMI, children, sex, smoking, region and a smoker with BMI 30+ term."), h("p", null, `Test R² ${ins.results.interaction.r2.toFixed(3)} on ${ins.n_test} held-out rows, average miss ${money(ins.results.interaction.mae)}.`), muted("A US sample without dates or plan details. Not for pricing anyone.")),
      card("Survival forest", h("p", null, "100 trees, depth 6, minimum 3 per leaf. Missing values are filled with medians from the training rows."), h("p", null, `Cross-validation ${pct(titanic.cv_mean)} ± ${pct(titanic.cv_std)}, test ${pct(titanic.test_accuracy)}. A women-only rule scores ${pct(titanic.rule_accuracy)}.`), muted("Describes one disaster in 1912. It does not generalise to anything else.")),
      card("Price LSTM", h("p", null, `Two LSTM layers of 50 units, trained for 10 epochs on ${stock.train_windows} windows.`), h("p", null, `RMSE ${stock.model_rmse.toFixed(2)} against ${stock.naive_rmse.toFixed(2)} naive on ${stock.actual.length} test days.`), muted("New 2021 to 2025 data; the first version's price file is lost. Do not trade on it."))),
    card("Reproduce the figures", h("p", null, "Run from the repository root. One script rebuilds the insurance and Titanic files; the price figures come from downloading the closes and running the Task 2 notebook."), h("pre", null, "pip install -r requirements.txt\npython scripts/build_data.py\npython scripts/get_prices.py\njupyter nbconvert --to notebook --execute --inplace CODEALPHA_TASK_2.ipynb\nnpm test")),
    card("Errors corrected from the first version", h("ul", null, ["Titanic preprocessing ran twice, leaving sex and port empty.", "Age was imputed using test rows.", "The insurance model was scored on its own training data and used age only.", "mean_squared_error was called without being imported.", "The price scaler saw test prices.", "No model was compared with a baseline."].map((t) => h("li", null, t)))));
}

createApp({
  name: "Baseline",
  prefix: "baseline",
  mark,
  nav: [
    { path: "overview", label: "Overview", icon: "home" },
    { group: "Insurance" },
    { path: "insurance", label: "Premium estimator", icon: "cube" },
    { path: "records", label: "Records", icon: "grid" },
    { group: "Titanic" },
    { path: "passengers", label: "Passengers", icon: "list" },
    { path: "forest", label: "The forest", icon: "layers" },
    { group: "Markets" },
    { path: "forecast", label: "Price forecast", icon: "chart" },
    { group: "Lab" },
    { path: "evaluate", label: "Evaluation", icon: "star" },
    { path: "batch", label: "Batch scoring", icon: "down" },
    { path: "models", label: "Model cards", icon: "info" },
  ],
  routes: { overview, insurance, records, passengers: passengersView, passenger, forest, forecast, evaluate, batch, models },
  search: () => passengers.map((r) => ({ label: r.name, hint: "Passenger", run: () => (location.hash = "#/passenger/" + r.id) })),
  notes: [
    { title: "The forecast loses to naive", text: `On ${stock.actual.length} test days, yesterday's price misses by less than the LSTM does.`, path: "forecast" },
    { title: "The forest's lead is narrow", text: `A women-only rule gets ${pct(titanic.rule_accuracy)} against the forest's ${pct(titanic.test_accuracy)}.`, path: "evaluate" },
    { title: "Estimates are not quotes", text: "The premium model is fitted on a small public sample.", path: "models" },
  ],
});
