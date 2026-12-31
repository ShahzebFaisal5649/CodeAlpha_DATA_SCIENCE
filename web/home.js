import { h, loadJson, reveal } from "./kit.js";
import { chargesStage } from "./scenes.js";

const [ins, titanic, stock] = await Promise.all(["insurance.json", "titanic.json", "stock.json"].map(loadJson));
const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
const pct = (v) => (100 * v).toFixed(1) + "%";

chargesStage(document.getElementById("hero"), ins, { sway: 0.2, yaw: 0.35, pitch: 0.4, dist: 24.5, fit: 1.5 });
const tour = chargesStage(document.getElementById("tour"), ins, { mode: "none", dist: 24, props: false, fit: 1.5 });
const views = [
  ["none", { yaw: 0.5, pitch: 0.42, dist: 24 }],
  ["age", { yaw: 0.05, pitch: 0.2, dist: 23 }],
  ["full", { yaw: -0.25, pitch: 0.3, dist: 23 }],
  ["full", { yaw: 0.85, pitch: 0.7, dist: 25 }],
];

const row = (name, ours, rivalName, rival, verdict, tone) =>
  h("tr", null, h("td", null, name), h("td", { "data-label": "The model" }, h("strong", null, ours)), h("td", { "data-label": rivalName }, h("strong", null, rival)), h("td", null, h("span", { class: "tag " + tone }, verdict)));
document.getElementById("figures").append(
  row("Insurance charges, share of variation explained (R²)", ins.results.interaction.r2.toFixed(3), "Using age alone", ins.results.age.r2.toFixed(3), "Clear win", "pos"),
  row("Titanic survival, passengers called correctly", pct(titanic.test_accuracy), "Women survive, men do not", pct(titanic.rule_accuracy), "Narrow win, may be chance", "warn"),
  row("Next-day AAPL price, typical error in dollars", stock.model_rmse.toFixed(2), "Yesterday's price", stock.naive_rmse.toFixed(2), "Loses", "neg"));
document.getElementById("figNote").textContent = `Held-out rows: ${ins.n_test} insurance records (average miss ${money(ins.results.interaction.mae)}) and ${titanic.n_test} passengers. Guessing that everyone died scores ${pct(titanic.baseline)}. The price figures cover ${stock.actual.length} test days of new data, AAPL closes from ${stock.first.slice(0, 4)} to ${stock.last.slice(0, 4)}, downloaded ${stock.downloaded}.`;

reveal(document);
const steps = [...document.querySelectorAll(".step")];
const io = new IntersectionObserver(
  (entries) =>
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      steps.forEach((s) => s.classList.toggle("on", s === e.target));
      const [mode, view] = views[steps.indexOf(e.target)];
      tour.setMode(mode);
      tour.flyTo(view);
    }),
  { rootMargin: "-55% 0px -35% 0px" }
);
steps.forEach((s) => io.observe(s));
steps[0].classList.add("on");
