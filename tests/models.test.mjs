// The browser models must agree with the scikit-learn models that produced the published figures.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as m from "../web/models.js";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");
const ins = JSON.parse(read("../web/insurance.json"));
const titanic = JSON.parse(read("../web/titanic.json"));
const stock = JSON.parse(read("../web/stock.json"));
const fixtures = JSON.parse(read("fixtures.json"));
const passengers = m.parseCsv(read("../web/titanic.csv"));
const encode = (r) => m.encodePassenger(titanic, { Pclass: +r.Pclass, Sex: r.Sex === "female" ? 1 : 0, Age: r.Age, SibSp: +r.SibSp, Parch: +r.Parch, Fare: +r.Fare, Embarked: { S: 0, C: 1, Q: 2 }[r.Embarked] ?? "" });
const close = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test("premium formula matches scikit-learn on every held-out row", () => {
  assert.equal(fixtures.insurance.length, ins.n_test);
  for (const { row, pred } of fixtures.insurance) close(m.charge(ins, row), pred, 1e-6);
});

test("forest matches scikit-learn on all 891 passengers", () => {
  assert.equal(passengers.length, fixtures.titanic.length);
  passengers.forEach((r, i) => close(m.survival(titanic, encode(r)), fixtures.titanic[i], 2e-5));
});

test("published held-out figures follow from the shipped rows", () => {
  const people = ins.test_index.map((i) => m.pointPerson(ins.points[i]));
  const s = m.regressionScores(people.map((p) => p.actual), people.map((p) => m.charge(ins, p)));
  close(s.r2, ins.results.interaction.r2, 1e-5);
  close(s.mae, ins.results.interaction.mae, 0.01);
  const test = titanic.test_index.map((i) => passengers[i]);
  const c = m.confusionAt(test.map((r) => m.survival(titanic, encode(r))), test.map((r) => +r.Survived), 0.5);
  assert.deepEqual([[c.tn, c.fp], [c.fn, c.tp]], titanic.confusion);
  close(c.accuracy, titanic.test_accuracy, 1e-9);
  close(test.filter((r) => (r.Sex === "female") === (r.Survived === "1")).length / test.length, titanic.rule_accuracy, 1e-9);
});

test("per-feature contributions add up to the estimate", () => {
  for (const r of passengers.slice(0, 60)) {
    const x = encode(r), c = m.survivalContributions(titanic, x);
    close(c.base + c.values.reduce((a, b) => a + b, 0), m.survival(titanic, x), 1e-9);
  }
});

test("what-if deltas are differences of the same formula", () => {
  const p = { age: 40, bmi: 33, children: 2, sex: "male", smoker: "yes", region: "southeast" };
  for (const w of m.whatIf(ins, p)) close(w.delta, m.premium(ins, { ...p, ...w.change }) - m.premium(ins, p), 1e-9);
  assert.ok(m.whatIf(ins, p).find((w) => w.label === "Not smoking").delta < -20000);
  assert.ok(!m.whatIf(ins, { ...p, age: 64, children: 5 }).some((w) => /older|child/.test(w.label)));
});

test("ROC and calibration behave at the edges", () => {
  close(m.roc([0.9, 0.8, 0.2, 0.1], [1, 1, 0, 0]).auc, 1, 1e-12);
  close(m.roc([0.5, 0.5], [1, 0]).auc, 0.5, 1e-12);
  assert.equal(m.calibration([1], [1]).at(-1).n, 1);
});

test("batch scoring accepts good rows and names bad ones by line", () => {
  const r = m.scoreBatch("insurance", ins, "\uFEFFAge,Sex,BMI,Children,Smoker,Region,charges\r\n30,Female,25,0,NO,Northeast,4000\r\n17,female,25,0,no,northeast,1\n40,male,30,1.5,no,southwest,1\n50,male,31,2,yes,southeast,40000\nshort,row\n");
  assert.equal(r.rows.length, 2);
  assert.deepEqual(r.errors.map((e) => e.line), [3, 4, 6]);
  assert.equal(r.metrics.n, 2);
  assert.match(m.scoreBatch("titanic", titanic, "Pclass,Sex\n1,male").error, /Missing columns: Age/);
  assert.match(m.scoreBatch("insurance", ins, "").error, /header/);
  const t = m.scoreBatch("titanic", titanic, 'Pclass,Sex,Age,SibSp,Parch,Fare,Embarked,Name\n3,male,,0,0,7.9,,"Doe, John"');
  assert.equal(t.rows.length, 1);
  assert.equal(t.rows[0].cells[7], "Doe, John");
  for (const kind of ["insurance", "titanic"]) assert.equal(m.scoreBatch(kind, kind === "insurance" ? ins : titanic, m.SCHEMAS[kind].example).errors.length, 0);
});

test("forecast bench agrees with the notebook's figures", () => {
  const bench = m.forecastBench(stock);
  assert.equal(bench.days, stock.actual.length);
  assert.equal(stock.model.length, stock.actual.length);
  assert.equal(stock.dates.length, stock.actual.length);
  const row = (name) => bench.rows.find((r) => r.name === name);
  close(row("LSTM").rmse, stock.model_rmse, 1e-3);
  close(row("Yesterday's price").rmse, stock.naive_rmse, 1e-3);
});
