import { h, store, toast, stat, card, pageHead, empty, segmented, field, lineChart, barList, dataTable, loadJson, download, toCsv, createApp, formats, countUp } from "./kit.js";
import { chargesStage, forestStage } from "./scenes.js";
import { charge, contributions, survival, encodePassenger, parseCsv } from "./models.js";

const [ins, titanic, stock] = await Promise.all(["insurance.json", "titanic.json", "stock.json"].map(loadJson));
const money = formats.money;
const pct = (v) => (100 * v).toFixed(1) + "%";
const CLASS = { 1: "First", 2: "Second", 3: "Third" }, PORT = { 0: "Southampton", 1: "Cherbourg", 2: "Queenstown" };
const passengers = parseCsv(await (await fetch("titanic.csv")).text()).map((r) => {
  const p = { Pclass: +r.Pclass, Sex: r.Sex === "female" ? 1 : 0, Age: r.Age === "" ? "" : +r.Age, SibSp: +r.SibSp, Parch: +r.Parch, Fare: +r.Fare, Embarked: { S: 0, C: 1, Q: 2 }[r.Embarked] ?? 0 };
  return { id: +r.PassengerId, name: r.Name, survived: +r.Survived, cabin: r.Cabin, input: p, p: survival(titanic, encodePassenger(titanic, p)) };
});

let live = [];
const keep = (c) => (live.push(c), c);
const done = () => () => (live.forEach((c) => c.dispose()), (live = []));
const table = (head, rows) => h("div", { class: "scroll" }, h("table", null, h("thead", null, h("tr", null, head.map((c, i) => h("th", { class: i ? "num" : null }, c)))), h("tbody", null, rows.map((r, k) => h("tr", { style: `--i:${k}` }, r.map((c, i) => h("td", { class: i ? "num" : null }, c)))))));
const control = (tag, attrs, options) => h(tag, attrs, options?.map(([v, t]) => h("option", { value: v }, t)));

function overview(root) {
  const el = h("div", null);
  const scenarios = store.get("baseline.scenarios", []);
  root.append(
    pageHead("Overview", "Three models and what each one has to beat.", h("a", { class: "btn primary", href: "#/insurance" }, "New estimate")),
    h("div", { class: "stats" }, stat("Insurance R²", ins.results.interaction.r2, "dec3", `baseline ${ins.results.age.r2.toFixed(3)}`), stat("Titanic accuracy", 100 * titanic.test_accuracy, "pct1", `baseline ${pct(titanic.baseline)}`), stat("Forecast RMSE", stock.model_rmse_15, "dec2", `baseline ${stock.naive_rmse_15.toFixed(2)}`), stat("Saved scenarios", scenarios.length)),
    h("div", { class: "g-side" },
      card("Charges in three dimensions", h("p", { class: "muted" }, "Hover a point for the person behind it."), el),
      card("Status", h("ul", { class: "list" },
        h("li", null, h("a", { href: "#/insurance" }, "Premium model"), h("span", { class: "pos" }, "Beats baseline")),
        h("li", null, h("a", { href: "#/passengers" }, "Survival model"), h("span", { class: "pos" }, "Beats baseline")),
        h("li", null, h("a", { href: "#/forecast" }, "Price forecast"), h("span", { class: "neg" }, "Loses to baseline"))))));
  keep(chargesStage(el, ins, { spin: 0.06 }));
  return done();
}

function insurance(root) {
  const saved = () => store.get("baseline.scenarios", []);
  const inputs = {
    age: control("input", { type: "number", min: 18, max: 64, value: 35 }), bmi: control("input", { type: "number", min: 15, max: 54, step: 0.1, value: 27.5 }), children: control("input", { type: "number", min: 0, max: 5, value: 1 }),
    sex: control("select", {}, [["female", "Female"], ["male", "Male"]]), smoker: control("select", {}, [["no", "No"], ["yes", "Yes"]]), region: control("select", {}, ["northeast", "northwest", "southeast", "southwest"].map((r) => [r, r])),
  };
  const read = () => {
    for (const k of ["age", "bmi", "children"]) if (!inputs[k].checkValidity() || inputs[k].value === "") return null;
    return { age: +inputs.age.value, bmi: +inputs.bmi.value, children: +inputs.children.value, sex: inputs.sex.value, smoker: inputs.smoker.value, region: inputs.region.value };
  };
  const big = h("p", { class: "big", "aria-live": "polite" }), note = h("p", { class: "muted" }), why = h("div", null), history = h("div", null), el = h("div", null);
  const name = h("input", { type: "text", placeholder: "Scenario name", "aria-label": "Scenario name" });
  let ctl, last = 0;
  function update() {
    const p = read();
    if (!p) {
      big.textContent = "–";
      note.textContent = "Stay inside the range of the data: age 18 to 64, BMI 15 to 54, up to 5 children.";
      return why.replaceChildren();
    }
    const value = Math.max(0, charge(ins, p));
    countUp(big, value, money);
    last = value;
    const same = ins.points.filter((x) => x[3] === (p.smoker === "yes" ? 1 : 0) && Math.abs(x[0] - p.age) <= 5);
    note.textContent = `Per year, typically within ${money(ins.results.interaction.mae)}. ${same.length ? `Median charge of ${same.length} similar people in the data: ${money(same.map((x) => x[2]).sort((a, b) => a - b)[Math.floor(same.length / 2)])}.` : ""}`;
    const parts = contributions(ins, p).filter((c) => c.name !== "Base" && Math.abs(c.value) >= 1);
    why.replaceChildren(barList(parts.map((c) => ({ name: c.name, value: Math.abs(c.value), raw: c.value, color: c.value < 0 ? "var(--pos)" : "var(--neg)" })), { format: () => "" }));
    why.querySelectorAll(".bar-value").forEach((n, i) => (n.textContent = (parts[i].value < 0 ? "−" : "+") + money(Math.abs(parts[i].value))));
    why.append(h("p", { class: "muted" }, `Starting point of the formula: ${ins.intercept < 0 ? "−" : ""}${money(Math.abs(ins.intercept))}.`));
    ctl?.setPerson(p);
  }
  function drawHistory() {
    const list = saved();
    history.replaceChildren(list.length ? h("div", null, table(["Scenario", "Age", "BMI", "Smoker", "Per year", ""], list.map((s) => [s.name, s.age, s.bmi, s.smoker, money(s.value),
      h("button", { type: "button", "aria-label": "Delete " + s.name, onclick: () => (store.set("baseline.scenarios", saved().filter((x) => x.id !== s.id)), drawHistory()) }, "Delete")])),
      h("div", { class: "row", style: "margin-top:12px" }, h("button", { type: "button", onclick: () => download("scenarios.csv", toCsv([["name", "age", "bmi", "children", "sex", "smoker", "region", "per_year"], ...list.map((s) => [s.name, s.age, s.bmi, s.children, s.sex, s.smoker, s.region, Math.round(s.value)])])) }, "Export CSV")))
      : empty("No saved scenarios", "Change the details above and save a few to compare them side by side."));
  }
  const save = h("button", { type: "button", class: "primary", onclick: () => {
    const p = read();
    if (!p) return toast("Fix the highlighted values first.");
    store.set("baseline.scenarios", [{ id: Date.now().toString(36), name: name.value.trim() || `Age ${p.age}, ${p.smoker === "yes" ? "smoker" : "non-smoker"}`, ...p, value: Math.max(0, charge(ins, p)) }, ...saved()].slice(0, 30));
    name.value = "";
    drawHistory();
    toast("Scenario saved on this device");
  } }, "Save scenario");
  const form = h("form", { onsubmit: (e) => e.preventDefault(), oninput: update }, h("div", { class: "fields" }, field("Age", inputs.age), field("BMI", inputs.bmi), field("Children", inputs.children), field("Sex", inputs.sex), field("Smoker", inputs.smoker), field("Region", inputs.region)));
  root.append(
    pageHead("Premium estimator", "A linear regression with a smoking and BMI interaction, fitted on 1,070 records."),
    h("div", { class: "g-side" },
      card("Where you land", h("div", { class: "row between", style: "margin-bottom:12px" }, h("p", { class: "muted" }, "The white marker is you."), segmented([["full", "Full model"], ["age", "Age only"], ["none", "Points"]], "full", (v) => ctl.setMode(v), "Model surface")), el),
      card("Your details", form, big, note, h("div", { class: "row", style: "margin-top:12px" }, name, save))),
    h("div", { class: "g2" }, card("What drives the figure", why), card("Held-out scores", table(["Features", "R²", "Typical error"], Object.values(ins.results).map((r) => [r.label, r.r2.toFixed(3), money(r.mae)])), h("p", { class: "muted" }, "Illustration only, not an insurance quote."))),
    card("Saved scenarios", history));
  ctl = keep(chargesStage(el, ins, { dist: 19 }));
  update();
  drawHistory();
  return done();
}

function passengersView(root) {
  const who = h("select", { "aria-label": "Outcome" }, [["", "All outcomes"], ["1", "Survived"], ["0", "Died"], ["miss", "Model got wrong"]].map(([v, t]) => h("option", { value: v }, t)));
  const cls = h("select", { "aria-label": "Class" }, [["", "All classes"], ["1", "First"], ["2", "Second"], ["3", "Third"]].map(([v, t]) => h("option", { value: v }, t)));
  const t = dataTable({
    cols: [
      { label: "Name", get: (r) => r.name, render: (r) => h("a", { href: "#/passenger/" + r.id }, r.name) },
      { label: "Class", get: (r) => r.input.Pclass, num: true },
      { label: "Age", get: (r) => (r.input.Age === "" ? -1 : r.input.Age), num: true, render: (r) => (r.input.Age === "" ? "unknown" : String(r.input.Age)) },
      { label: "Model estimate", get: (r) => r.p, num: true, render: (r) => Math.round(r.p * 100) + "%" },
      { label: "Outcome", get: (r) => (r.survived ? "Survived" : "Died"), cls: (r) => (r.survived ? "pos" : "neg") },
    ],
    rows: passengers, csvName: "passengers.csv", searchLabel: "Search by name", onRow: (r) => (location.hash = "#/passenger/" + r.id),
    filters: [{ control: who, test: (r) => !who.value || (who.value === "miss" ? (r.p >= 0.5) !== !!r.survived : r.survived === +who.value) }, { control: cls, test: (r) => !cls.value || r.input.Pclass === +cls.value }],
  });
  who.onchange = cls.onchange = () => t.redraw();
  const [[tn, fp], [fn, tp]] = titanic.confusion;
  root.append(pageHead("Passengers", "The model's estimate next to what happened. Most rows were used to train it, so judge accuracy by the held-out table below.", h("a", { class: "btn primary", href: "#/forest" }, "Walk the forest")),
    card(null, t),
    h("div", { class: "g3" },
      card("Held-out confusion matrix", table(["", "Predicted died", "Survived"], [["Died", tn, fp], ["Survived", fn, tp]]), h("p", { class: "muted" }, `${titanic.n_test} passengers the model never saw.`)),
      card("Survival by group", barList([...titanic.by_sex.map((r) => ({ name: r.group === "female" ? "Women" : "Men", value: r.rate })), ...titanic.by_class.map((r) => ({ name: CLASS[r.group] + " class", value: r.rate }))], { max: 1, format: pct })),
      card("What the trees use", barList(Object.entries(titanic.importance).sort((a, b) => b[1] - a[1]).map(([name, value]) => ({ name, value })), { format: pct }))));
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
    ["Age", make("input", "Age", { type: "number", min: 0, max: 80, placeholder: "unknown" })],
    ["Siblings or spouse", make("input", "SibSp", { type: "number", min: 0, max: 8 })],
    ["Parents or children", make("input", "Parch", { type: "number", min: 0, max: 6 })],
    ["Fare (pounds)", make("input", "Fare", { type: "number", min: 0, max: 513, step: 0.01 })],
    ["Boarded at", make("select", "Embarked", {}, Object.entries(PORT))],
  ];
  const form = h("form", { onsubmit: (e) => e.preventDefault(), oninput: () => onChange(Object.fromEntries(items.map(([, c]) => [c.dataset.key, c.value]))) }, h("div", { class: "fields" }, items.map(([l, c]) => field(l, c))));
  return form;
}
function verdict() {
  const big = h("p", { class: "big", "aria-live": "polite" }), meter = h("i"), node = h("div", null, big, h("div", { class: "meter" }, meter), h("p", { class: "muted" }, "Average vote of 100 trees."));
  return { node, set: (p) => ((big.textContent = `${Math.round(p * 100)}% to survive`), (meter.style.width = p * 100 + "%")) };
}

function passenger(root, [id]) {
  const r = passengers.find((x) => x.id === +id);
  if (!r) return void root.append(empty("Passenger not found", "No record with that number.", h("a", { class: "btn primary", href: "#/passengers" }, "All passengers")));
  const v = verdict(), el = h("div", null);
  let ctl;
  const form = passengerForm(r.input, (p) => {
    const x = encodePassenger(titanic, p);
    v.set(survival(titanic, x));
    ctl.route(x);
  });
  v.set(r.p);
  root.append(
    pageHead(r.name, `${CLASS[r.input.Pclass]} class, ${r.input.Age === "" ? "age unknown" : "age " + r.input.Age}${r.cabin ? ", cabin " + r.cabin : ""}. ${r.survived ? "Survived." : "Did not survive."}`, h("a", { class: "btn", href: "#/passengers" }, "All passengers")),
    h("div", { class: "g-side" }, card("Route through the forest", h("p", { class: "muted" }, "Lit branches are the decisions for this person. Green leaves vote survive, orange vote die."), el), card("What if", form, v.node)));
  ctl = keep(forestStage(el, titanic, encodePassenger(titanic, r.input)));
  return done();
}

function forest(root) {
  const v = verdict(), el = h("div", null), detail = h("div", null);
  const start = { Pclass: 3, Sex: 0, Age: 22, SibSp: 1, Parch: 0, Fare: 7.25, Embarked: 0 };
  let x = encodePassenger(titanic, start), ctl;
  const form = passengerForm(start, (p) => {
    x = encodePassenger(titanic, p);
    v.set(survival(titanic, x));
    ctl.route(x);
  });
  v.set(survival(titanic, x));
  detail.append(h("p", { class: "muted" }, "Click a leaf to fly to a tree and read its decisions."));
  const readTree = (index, vote) => {
    const [feat, thr, left] = titanic.trees[index];
    const names = titanic.features;
    const steps = vote.path.slice(0, -1).map((n, i) => {
      const went = vote.path[i + 1] === left[n] ? "≤" : ">";
      return h("li", null, h("span", null, `${names[feat[n]]} ${went} ${+thr[n].toFixed(2)}`), h("span", { class: "muted" }, `yours: ${+x[feat[n]].toFixed(2)}`));
    });
    detail.replaceChildren(h("h3", null, `Tree ${index + 1}: ${Math.round(vote.p * 100)}% survive`), h("ul", { class: "list" }, steps), h("button", { type: "button", style: "margin-top:12px", onclick: () => ctl.reset() }, "Back to the whole forest"));
  };
  root.append(pageHead("The forest", "All 100 trees of the random forest, each drawn from its real splits."),
    card(null, el),
    h("div", { class: "g2" }, card("Passenger", form, v.node), card("Tree detail", detail)));
  ctl = keep(forestStage(el, titanic, x, { onTree: readTree }));
  return done();
}

function forecast(root) {
  const { actual, model } = stock;
  const naive = [null, ...actual.slice(0, -1)];
  root.append(pageHead("Price forecast review", "A two-layer LSTM predicting the next AAPL close from the previous 100 days."),
    h("div", { class: "stats" }, stat("LSTM error (RMSE)", stock.model_rmse_15, "dec2", "dollars"), stat("Yesterday's price error", stock.naive_rmse_15, "dec2", "dollars"), stat("Times worse than naive", stock.model_rmse_15 / stock.naive_rmse_15, "dec2")),
    card("Sixteen test days", lineChart({ labels: actual.map((_, i) => i + 1), format: money, series: [{ name: "Actual", color: "var(--ink)", values: actual }, { name: "LSTM", color: "var(--neg)", values: model }, { name: "Yesterday's price", color: "var(--accent)", values: naive, dash: true }] }),
      h("p", { class: "muted" }, "Black is the actual close, orange the LSTM, dashed green yesterday's price. These are the recorded outputs of the original training run; the price file is not published, so it has not been re-run.")),
    card("Day by day", table(["Day", "Actual", "LSTM", "LSTM miss", "Naive miss"], actual.map((a, i) => [i + 1, "$" + a.toFixed(2), "$" + model[i].toFixed(2), "$" + Math.abs(a - model[i]).toFixed(2), i ? "$" + Math.abs(a - actual[i - 1]).toFixed(2) : "–"]))),
    card("Why it lost", h("p", null, "The network had 170 training windows and smooths its output around an older price level. Sixteen test days is also far too few to rank serious models. The corrected notebook fits the scaler on training data only, evaluates the whole test period and prints the naive error beside its own.")));
}

function models(root) {
  root.append(pageHead("Model cards", "What each model is, how it was tested, and where it should not be used."),
    h("div", { class: "g3" },
      card("Premium regression", h("p", null, "Ordinary least squares on age, BMI, children, sex, smoking, region and a smoker with BMI 30+ term."), h("p", null, `Test R² ${ins.results.interaction.r2.toFixed(3)} on ${ins.n_test} held-out rows.`), h("p", { class: "muted" }, "A US sample without dates or plan details. Not for pricing anyone.")),
      card("Survival forest", h("p", null, "100 trees, depth 6, minimum 3 per leaf. Imputation is fitted on training rows only."), h("p", null, `Cross-validation ${pct(titanic.cv_mean)} ± ${pct(titanic.cv_std)}, test ${pct(titanic.test_accuracy)}.`), h("p", { class: "muted" }, "Describes one disaster in 1912. It does not generalise to anything else.")),
      card("Price LSTM", h("p", null, "Two LSTM layers of 50 units, trained for 10 epochs on 170 windows."), h("p", null, `RMSE ${stock.model_rmse_15.toFixed(2)} against ${stock.naive_rmse_15.toFixed(2)} naive.`), h("p", { class: "muted" }, "Do not trade on it."))),
    card("Errors corrected", h("ul", null, ["Titanic preprocessing ran twice, leaving sex and port empty.", "Age was imputed using test rows.", "The insurance model was scored on its own training data and used age only.", "mean_squared_error was called without being imported.", "The price scaler saw test prices.", "No model was compared with a baseline."].map((t) => h("li", null, t)))));
}

createApp({
  name: "Baseline",
  prefix: "baseline",
  mark: () => h("svg", { viewBox: "0 0 32 32" }, h("rect", { width: 32, height: 32, rx: 6, fill: "#0f5c46" }), h("path", { d: "M6 23h20M8 19l6-6 4 3 6-8", stroke: "#fff", "stroke-width": 3, fill: "none" })),
  nav: [
    { path: "overview", label: "Overview", icon: "home" },
    { group: "Insurance" },
    { path: "insurance", label: "Premium estimator", icon: "cube" },
    { group: "Titanic" },
    { path: "passengers", label: "Passengers", icon: "list" },
    { path: "forest", label: "The forest", icon: "layers" },
    { group: "Markets" },
    { path: "forecast", label: "Price forecast", icon: "chart" },
    { group: "About" },
    { path: "models", label: "Model cards", icon: "info" },
  ],
  routes: { overview, insurance, passengers: passengersView, passenger, forest, forecast, models },
  search: () => passengers.map((r) => ({ label: r.name, hint: "Passenger", run: () => (location.hash = "#/passenger/" + r.id) })),
  notes: [
    { title: "The forecast loses to naive", text: "Yesterday's price is about three times more accurate than the LSTM.", path: "forecast" },
    { title: "Accuracy is measured on 179 rows", text: "Estimates on training passengers look better than the model really is.", path: "passengers" },
    { title: "Estimates are not quotes", text: "The premium model is fitted on a small public sample.", path: "models" },
  ],
});
