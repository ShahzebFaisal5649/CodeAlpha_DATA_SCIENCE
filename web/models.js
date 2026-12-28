// The trained models, evaluated in the browser.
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
export function charge(ins, p) {
  return contributions(ins, p).reduce((s, c) => s + c.value, 0);
}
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
export function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", quoted = false;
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
  if (cell || row.length) row.push(cell), rows.push(row);
  const [head, ...body] = rows;
  return body.filter((r) => r.length === head.length).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
