import { loadJson, stat } from "./kit.js";
import { landing } from "./landing.js";
import { chargesStage } from "./scenes.js";

const [ins, titanic, stock] = await Promise.all(["insurance.json", "titanic.json", "stock.json"].map(loadJson));
chargesStage(document.getElementById("hero"), ins, { spin: 0.07, shift: 0.25, dist: 24 });
const tour = chargesStage(document.getElementById("tour"), ins, { mode: "none", dist: 21 });
const views = [
  ["none", { yaw: 0.5, pitch: 0.36, dist: 21 }],
  ["age", { yaw: 0.1, pitch: 0.16, dist: 19 }],
  ["full", { yaw: -0.7, pitch: 0.34, dist: 19 }],
  ["full", { yaw: 0.9, pitch: 0.6, dist: 22 }],
];
document.getElementById("figures").append(
  stat("Insurance, R² on unseen rows", ins.results.interaction.r2, "dec3", `Age alone: ${ins.results.age.r2.toFixed(3)}`),
  stat("Titanic accuracy", 100 * titanic.test_accuracy, "pct1", `Guessing everyone died: ${(100 * titanic.baseline).toFixed(1)}%`),
  stat("LSTM error in dollars", stock.model_rmse_15, "dec2", `Yesterday's price: ${stock.naive_rmse_15.toFixed(2)}`)
);
document.getElementById("figNote").textContent = "Two models earn their place. The price forecaster does not, and the site says so.";
landing({
  onStep: (i) => {
    tour.setMode(views[i][0]);
    tour.flyTo(views[i][1]);
  },
});
