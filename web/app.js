import { mountStage } from "./stage.js";

const $ = (s) => document.querySelector(s);
const el = (tag, text) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
};
const row = (cells, tag = "td") => {
  const tr = el("tr");
  cells.forEach((c) => tr.append(el(tag, c)));
  return tr;
};
const money = (v) => "$" + Math.round(v).toLocaleString("en-US");
const pct = (v) => (100 * v).toFixed(1) + "%";

let titanic, ins, stock;
try {
  [titanic, ins, stock] = await Promise.all(
    ["titanic.json", "insurance.json", "stock.json"].map(async (f) => {
      const r = await fetch(f);
      if (!r.ok) throw new Error(f);
      return r.json();
    })
  );
} catch (e) {
  $("#summary").replaceChildren(row(["The result files could not be loaded. Serve this folder over HTTP and reload."]));
  throw e;
}

$("#summary").replaceChildren(
  row(["Task", "Measure", "Model", "Baseline"], "th"),
  row(["Insurance charges", "R² on held-out rows", ins.results.interaction.r2.toFixed(3), `${ins.results.age.r2.toFixed(3)} (age only)`]),
  row(["Titanic survival", "Accuracy on held-out rows", pct(titanic.test_accuracy), `${pct(titanic.baseline)} (everyone dies)`]),
  row(["Price forecast", "RMSE, lower is better", stock.model_rmse_15.toFixed(2), `${stock.naive_rmse_15.toFixed(2)} (yesterday's price)`])
);

// ---------- insurance
$("#regTable").replaceChildren(
  row(["Features", "R²", "Typical error (MAE)"], "th"),
  ...Object.entries(ins.results).map(([k, r]) => {
    const tr = row([r.label, r.r2.toFixed(3), money(r.mae)]);
    if (k === "interaction") tr.className = "best";
    return tr;
  })
);

const predict = (p) => {
  const c = ins.coef, smoker = p.smoker === "yes" ? 1 : 0;
  return ins.intercept + c.age * p.age + c.bmi * p.bmi + c.children * p.children + c.male * (p.sex === "male") +
    c.smoker * smoker + (c[p.region] || 0) + c.smoker_obese * smoker * (p.bmi >= 30);
};
function estimate() {
  const f = $("#estimator");
  if (!f.checkValidity()) {
    $("#charge").textContent = "–";
    $("#chargeNote").textContent = "Use values inside the range of the data: age 18 to 64, BMI 15 to 54, 0 to 5 children.";
    return;
  }
  const p = { age: +$("#age").value, bmi: +$("#bmi").value, children: +$("#children").value, sex: $("#sex").value, smoker: $("#smoker").value, region: $("#region").value };
  $("#charge").textContent = money(Math.max(0, predict(p)));
  $("#chargeNote").textContent = `Per year, give or take about ${money(ins.results.interaction.mae)} on average. Illustration only, not a quote.`;
}
$("#estimator").addEventListener("input", estimate);
$("#estimator").addEventListener("submit", (e) => e.preventDefault());
estimate();

// ---------- titanic
function forest(x) {
  let sum = 0;
  for (const [feat, thr, left, right, val] of titanic.trees) {
    let n = 0;
    while (left[n] !== -1) n = Math.fround(x[feat[n]]) <= thr[n] ? left[n] : right[n];
    sum += val[n];
  }
  return sum / titanic.trees.length;
}
function survive() {
  const x = titanic.features.map((name, i) => {
    const v = $("#" + name).value;
    return v === "" ? titanic.medians[i] : +v;
  });
  const p = forest(x);
  $("#surv").textContent = `${p >= 0.5 ? "Survives" : "Does not survive"} · ${Math.round(p * 100)}%`;
  $("#survBar").style.width = p * 100 + "%";
}
$("#passenger").addEventListener("input", survive);
$("#passenger").addEventListener("submit", (e) => e.preventDefault());
survive();
const [[tn, fp], [fn, tp]] = titanic.confusion;
$("#confusion").replaceChildren(
  row(["", "Predicted died", "Predicted survived"], "th"),
  row(["Actually died", tn, fp]),
  row(["Actually survived", fn, tp])
);
const bar = (name, v, max, text) => {
  const d = el("div");
  d.className = "bar";
  const track = el("span"), fill = el("i");
  fill.style.width = (100 * v) / max + "%";
  track.append(fill);
  d.append(el("span", name), track, el("span", text));
  return d;
};
const top = Math.max(...Object.values(titanic.importance));
$("#importance").append(...Object.entries(titanic.importance).sort((a, b) => b[1] - a[1]).map(([k, v]) => bar(k, v, top, pct(v))));
$("#rates").append(
  ...titanic.by_sex.map((r) => bar(r.group[0].toUpperCase() + r.group.slice(1), r.rate, 1, pct(r.rate))),
  ...titanic.by_class.map((r) => bar(["First", "Second", "Third"][r.group - 1] + " class", r.rate, 1, pct(r.rate)))
);

// ---------- stock
$("#stockFigures").append(
  ...[["LSTM error (RMSE)", stock.model_rmse_15], ["Yesterday's price error", stock.naive_rmse_15], ["LSTM is worse by", stock.model_rmse_15 / stock.naive_rmse_15]].map(([k, v], i) => {
    const d = el("div");
    d.append(el("dt", k), el("dd", i < 2 ? "$" + v.toFixed(2) : v.toFixed(1) + " times"));
    return d;
  })
);
{
  const W = 900, H = 300, L = 46, B = 28, a = stock.actual, m = stock.model;
  const all = [...a, ...m], lo = Math.floor(Math.min(...all) - 2), hi = Math.ceil(Math.max(...all) + 2);
  const x = (i) => L + (i * (W - L - 26)) / (a.length - 1), y = (v) => 10 + ((hi - v) / (hi - lo)) * (H - B - 10);
  const path = (vals, off = 0) => vals.map((v, i) => `${i ? "L" : "M"}${x(i + off)},${y(v)}`).join("");
  let s = "";
  for (let v = Math.ceil(lo / 5) * 5; v <= hi; v += 5) s += `<line class="grid" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">$${v}</text>`;
  a.forEach((_, i) => i % 3 === 0 && (s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">day ${i + 1}</text>`));
  s += `<path d="${path(a)}" fill="none" stroke="var(--ink)" stroke-width="2.5"/><path d="${path(m)}" fill="none" stroke="var(--warm)" stroke-width="2.5"/><path d="${path(a.slice(0, -1), 1)}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 4"/>`;
  const svg = $("#stockChart");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.style.minWidth = "520px";
  svg.innerHTML = s;
}

// ---------- 3D
let mode = "full", paint = () => {};
document.querySelectorAll("[data-surface]").forEach((b) =>
  b.addEventListener("click", () => {
    mode = b.dataset.surface;
    document.querySelectorAll("[data-surface]").forEach((o) => o.setAttribute("aria-pressed", String(o === b)));
    paint();
    $("#stage").dispatchEvent(new Event("stage:refresh"));
  })
);
mountStage(
  $("#stage"),
  (THREE, scene) => {
    const X = (age) => ((age - 41) / 23) * 4.5, Z = (bmi) => -((bmi - 34.5) / 19) * 3.5, Y = (c) => (c / 64000) * 6;
    const frame = new THREE.LineBasicMaterial({ color: 0x7d938a });
    const line = (pts) => scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), frame));
    const grid = new THREE.GridHelper(10, 10, 0x4a6057, 0x2c3d36);
    scene.add(grid);
    line([[-4.8, 0, 3.8], [-4.8, 6, 3.8]]);
    const text = (t, pos) => {
      const c = document.createElement("canvas");
      c.width = 256;
      c.height = 64;
      const g = c.getContext("2d");
      g.fillStyle = "#e8efeb";
      g.font = "600 30px system-ui";
      g.textAlign = "center";
      g.fillText(t, 128, 42);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
      sp.position.set(...pos);
      sp.scale.set(2.2, 0.55, 1);
      scene.add(sp);
    };
    text("Age 18", [-4.4, 0, 4.4]);
    text("Age 64", [4.4, 0, 4.4]);
    text("BMI 16", [5.9, 0, 3.4]);
    text("BMI 53", [5.9, 0, -3.4]);
    text("$64,000", [-4.8, 6.4, 3.8]);

    const pts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshStandardMaterial({ roughness: 0.5 }), ins.points.length);
    const m = new THREE.Matrix4(), warm = new THREE.Color(0xe07a3c), cool = new THREE.Color(0x52b393);
    ins.points.forEach(([age, bmi, charge, smoker], i) => {
      pts.setMatrixAt(i, m.makeTranslation(X(age), Y(charge), Z(bmi)));
      pts.setColorAt(i, smoker ? warm : cool);
    });
    scene.add(pts);

    const sheets = new THREE.Group();
    scene.add(sheets);
    const sheet = (fn, color) => {
      const g = new THREE.PlaneGeometry(1, 1, 46, 74), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const age = 18 + (p.getX(i) + 0.5) * 46, bmi = 16 + (p.getY(i) + 0.5) * 37;
        p.setXYZ(i, X(age), Y(Math.max(0, fn(age, bmi))), Z(bmi));
      }
      g.computeVertexNormals();
      sheets.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.45, roughness: 0.8, depthWrite: false })));
    };
    // age-only line fitted on all points, for the flat comparison sheet
    const n = ins.points.length, ma = ins.points.reduce((s, p) => s + p[0], 0) / n, mc = ins.points.reduce((s, p) => s + p[2], 0) / n;
    const slope = ins.points.reduce((s, p) => s + (p[0] - ma) * (p[2] - mc), 0) / ins.points.reduce((s, p) => s + (p[0] - ma) ** 2, 0);
    paint = () => {
      sheets.children.forEach((c) => (c.geometry.dispose(), c.material.dispose()));
      sheets.clear();
      if (mode === "age") sheet((age) => mc + slope * (age - ma), 0xd9d9d9);
      if (mode === "full") {
        const base = { children: 1, sex: "female", region: "northeast" };
        sheet((age, bmi) => predict({ ...base, age, bmi, smoker: "no" }), 0x52b393);
        sheet((age, bmi) => predict({ ...base, age, bmi, smoker: "yes" }), 0xe07a3c);
      }
    };
    paint();
    return {
      pickables: () => [pts],
      describe: (hit) => {
        const [age, bmi, charge, smoker] = ins.points[hit.instanceId];
        return `Age ${age}, BMI ${bmi.toFixed(1)}\n${smoker ? "Smoker" : "Non-smoker"}\n${money(charge)} per year`;
      },
    };
  },
  { dist: 22, pitch: 0.38, yaw: 0.45, spin: 0.07, fit: 1.5, target: [0, 1.9, 0], ambient: 1.9, label: "Insurance charges by age and BMI" }
);
