// The trained models, evaluated in the browser. Pure functions: tests/models.test.mjs runs them in Node.
export function forestVotes(titanic, x) {
  return titanic.trees.map(([feat, thr, left, right, val]) => {
    let n = 0;
    const path = [0];
    while (left[n] !== -1) path.push((n = Math.fround(x[feat[n]]) <= thr[n] ? left[n] : right[n]));
    return { p: val[n], path };
  });
}
export const survival = (titanic, x) => forestVotes(titanic, x).reduce((s, t) => s + t.p, 0) / titanic.trees.length;
export function encodePassenger(titanic, p) {
  return titanic.features.map((name, i) => (p[name] === "" || p[name] == null ? titanic.medians[i] : +p[name]));
}
// Splits one estimate into a starting rate plus the change each feature caused along every tree's path.
// base + sum(values) equals survival(x).
export function survivalContributions(titanic, x) {
  const values = titanic.features.map(() => 0), n = titanic.trees.length;
  let base = 0;
  forestVotes(titanic, x).forEach(({ path }, t) => {
    const [feat, , , , val] = titanic.trees[t];
    base += val[0] / n;
    for (let i = 1; i < path.length; i++) values[feat[path[i - 1]]] += (val[path[i]] - val[path[i - 1]]) / n;
  });
  return { base, values };
}

export const REGIONS = ["northeast", "northwest", "southeast", "southwest"];
export function contributions(ins, p) {
  const c = ins.coef, smoker = p.smoker === "yes" ? 1 : 0;
  return [
    { name: "Base", value: ins.intercept },
    { name: "Age", value: c.age * p.age },
    { name: "BMI", value: c.bmi * p.bmi },
    { name: "Children", value: c.children * p.children },
    { name: "Sex", value: p.sex === "male" ? c.male : 0 },
    { name: "Region", value: c[p.region] || 0 },
    { name: "Smoking", value: c.smoker * smoker },
    { name: "Smoking with BMI 30+", value: c.smoker_obese * smoker * (p.bmi >= 30) },
  ];
}
export const charge = (ins, p) => contributions(ins, p).reduce((s, c) => s + c.value, 0);
export const premium = (ins, p) => Math.max(0, charge(ins, p));
// How the estimate would move if one thing were different. Model arithmetic, not medical or pricing advice.
export function whatIf(ins, p) {
  const now = premium(ins, p), out = [];
  const add = (label, change) => out.push({ label, change, delta: premium(ins, { ...p, ...change }) - now });
  if (p.smoker === "yes") add("Not smoking", { smoker: "no" });
  else add("Smoking", { smoker: "yes" });
  if (p.bmi >= 30) add("BMI of 29.9", { bmi: 29.9 });
  if (p.bmi - 3 >= 15) add("BMI 3 points lower", { bmi: +(p.bmi - 3).toFixed(2) });
  if (p.age + 5 <= 64) add("5 years older", { age: p.age + 5 });
  if (p.children < 5) add("One more child covered", { children: p.children + 1 });
  return out;
}
export const median = (list) => {
  const s = [...list].sort((a, b) => a - b), m = s.length >> 1;
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : NaN;
};
export const pointPerson = ([age, bmi, actual, smoker, sex, children, region]) => ({ age, bmi, children, sex, region, smoker: smoker ? "yes" : "no", actual });

// ---------- evaluation
export function confusionAt(scores, truth, threshold) {
  let tp = 0, fp = 0, tn = 0, fn = 0;
  scores.forEach((s, i) => (s >= threshold ? (truth[i] ? tp++ : fp++) : truth[i] ? fn++ : tn++));
  const div = (a, b) => (b ? a / b : 0);
  return { tp, fp, tn, fn, accuracy: div(tp + tn, scores.length), precision: div(tp, tp + fp), recall: div(tp, tp + fn), falseAlarm: div(fp, fp + tn) };
}
export function roc(scores, truth) {
  const points = [...new Set([Infinity, ...scores.slice().sort((a, b) => b - a), -Infinity])].map((t) => {
    const c = confusionAt(scores, truth, t);
    return [c.falseAlarm, c.recall];
  });
  const auc = points.reduce((s, [x, y], i) => (i ? s + ((x - points[i - 1][0]) * (y + points[i - 1][1])) / 2 : s), 0);
  return { points, auc };
}
export function calibration(scores, truth, bins = 5) {
  return Array.from({ length: bins }, (_, b) => {
    const idx = scores.map((s, i) => i).filter((i) => Math.min(bins - 1, Math.floor(scores[i] * bins)) === b);
    const mean = (f) => (idx.length ? idx.reduce((s, i) => s + f(i), 0) / idx.length : 0);
    return { from: b / bins, to: (b + 1) / bins, n: idx.length, predicted: mean((i) => scores[i]), observed: mean((i) => truth[i]) };
  });
}
export function regressionScores(actual, predicted) {
  const n = actual.length, mean = actual.reduce((s, v) => s + v, 0) / n;
  const sse = actual.reduce((s, v, i) => s + (v - predicted[i]) ** 2, 0), sst = actual.reduce((s, v) => s + (v - mean) ** 2, 0);
  return { n, mae: actual.reduce((s, v, i) => s + Math.abs(v - predicted[i]), 0) / n, rmse: Math.sqrt(sse / n), r2: sst ? 1 - sse / sst : NaN };
}
// Simple forecasting rules scored on the same test days as the LSTM.
// stock.history holds the five closes before the first test day, so every rule covers every day.
export function forecastBench(stock) {
  const { history, model } = stock;
  const actual = [...history, ...stock.actual], from = history.length;
  const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length;
  const rules = [
    ["Yesterday's price", (i) => actual[i - 1]],
    ["Yesterday plus yesterday's move", (i) => 2 * actual[i - 1] - actual[i - 2]],
    ["3-day average", (i) => mean(actual.slice(i - 3, i))],
    ["5-day average", (i) => mean(actual.slice(i - 5, i))],
    ["LSTM", (i) => model[i - from]],
  ];
  const days = actual.map((_, i) => i).slice(from);
  return { days: days.length, rows: rules.map(([name, f]) => ({ name, ...regressionScores(days.map((i) => actual[i]), days.map(f)) })).sort((a, b) => a.rmse - b.rmse) };
}

// ---------- CSV and batch scoring
export function csvRows(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push(cell), (cell = "");
    else if (ch === "\n") row.push(cell.replace(/\r$/, "")), rows.push(row), (row = []), (cell = "");
    else cell += ch;
  }
  if (cell || row.length) row.push(cell.replace(/\r$/, "")), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim() !== ""));
}
export function parseCsv(text) {
  const [head, ...body] = csvRows(text);
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const number = (min, max, whole) => (v) => {
  const n = Number(v);
  if (v === "" || !Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) throw `${whole ? "a whole number" : "a number"} from ${min} to ${max}`;
  return n;
};
const oneOf = (map) => (v) => {
  const k = String(v).toLowerCase();
  if (!(k in map)) throw "one of " + [...new Set(Object.keys(map))].join(", ");
  return map[k];
};
const optional = (check) => (v) => (v === "" ? "" : check(v));
const same = (list) => Object.fromEntries(list.map((v) => [v, v]));
export const SCHEMAS = {
  insurance: {
    label: "Insurance charges", target: "charges", max: 5000,
    fields: { age: number(18, 64, true), sex: oneOf(same(["female", "male"])), bmi: number(15, 54), children: number(0, 5, true), smoker: oneOf(same(["yes", "no"])), region: oneOf(same(REGIONS)) },
    example: "age,sex,bmi,children,smoker,region\n35,female,27.5,1,no,northeast\n52,male,33.1,2,yes,southwest\n23,female,22.9,0,no,southeast",
  },
  titanic: {
    label: "Titanic survival", target: "Survived", max: 5000,
    fields: { Pclass: number(1, 3, true), Sex: oneOf({ male: 0, female: 1, 0: 0, 1: 1 }), Age: optional(number(0, 80)), SibSp: number(0, 8, true), Parch: number(0, 6, true), Fare: number(0, 513), Embarked: optional(oneOf({ s: 0, c: 1, q: 2 })) },
    example: "Pclass,Sex,Age,SibSp,Parch,Fare,Embarked\n3,male,22,1,0,7.25,S\n1,female,38,1,0,71.28,C\n2,female,,0,0,13,Q",
  },
};
// Validates every row, scores the good ones and reports the rest by line number.
export function scoreBatch(kind, model, text) {
  const schema = SCHEMAS[kind], [head, ...body] = csvRows(text);
  if (!head || !body.length) return { error: "The file needs a header line and at least one row." };
  const names = head.map((h) => h.trim()), lower = names.map((n) => n.toLowerCase());
  const at = Object.fromEntries(Object.keys(schema.fields).map((f) => [f, lower.indexOf(f.toLowerCase())]));
  const missing = Object.keys(at).filter((f) => at[f] < 0);
  if (missing.length) return { error: `Missing column${missing.length > 1 ? "s" : ""}: ${missing.join(", ")}.` };
  if (body.length > schema.max) return { error: `Too many rows: ${body.length}. The limit is ${schema.max}.` };
  const target = lower.indexOf(schema.target.toLowerCase());
  const rows = [], errors = [], actual = [], predicted = [];
  body.forEach((cells, i) => {
    const line = i + 2, input = {};
    if (cells.length !== names.length) return errors.push({ line, message: `has ${cells.length} values, the header has ${names.length}` });
    for (const [field, check] of Object.entries(schema.fields)) {
      const raw = cells[at[field]].trim();
      try {
        input[field] = check(raw);
      } catch (need) {
        return errors.push({ line, message: `${field} is "${raw.slice(0, 30)}", needs ${need}` });
      }
    }
    const score = kind === "insurance" ? premium(model, input) : survival(model, encodePassenger(model, input));
    rows.push({ line, cells, score });
    const truth = target < 0 ? "" : cells[target].trim();
    if (truth !== "" && Number.isFinite(+truth) && (kind === "insurance" || truth === "0" || truth === "1")) actual.push(+truth), predicted.push(score);
  });
  let metrics = null;
  if (actual.length >= 2) metrics = kind === "insurance" ? regressionScores(actual, predicted) : { n: actual.length, ...confusionAt(predicted, actual, 0.5) };
  return { head: names, rows, errors, metrics };
}
