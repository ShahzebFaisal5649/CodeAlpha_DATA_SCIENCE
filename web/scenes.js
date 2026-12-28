import { createStage } from "./scene.js";
import { charge, forestVotes } from "./models.js";

const WARM = 0xee8a4e, COOL = 0x4cc39a;
const X = (age) => ((age - 41) / 23) * 4.8, Z = (bmi) => -((bmi - 34.5) / 19) * 3.6, Y = (c) => (Math.max(0, c) / 64000) * 6.2;
const money = (v) => "$" + Math.round(v).toLocaleString("en-US");

function label(THREE, text, pos, scale = 2.3) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#e6efea";
  g.font = "600 30px system-ui";
  g.textAlign = "center";
  g.fillText(text, 128, 42);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
  s.position.set(...pos);
  s.scale.set(scale, scale / 4, 1);
  s.renderOrder = 10;
  return s;
}

// Policyholders as points; model predictions as surfaces; optional marker for one person.
export function chargesStage(el, ins, { mode = "full", person = null, ...opts } = {}) {
  let surface = mode, who = person, paint = () => {}, mark = () => {};
  const ctl = createStage(el, (THREE, scene, camera, host) => {
    const grid = new THREE.GridHelper(11, 11, 0x45605a, 0x263a32);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.16, 9), new THREE.MeshStandardMaterial({ color: 0x182922, roughness: 0.9 }));
    floor.position.y = -0.1;
    floor.receiveShadow = true;
    scene.add(floor, grid);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 6.2, 8), new THREE.MeshStandardMaterial({ color: 0x9fb8ac }));
    post.position.set(-5.1, 3.1, 4);
    scene.add(post, label(THREE, "$64,000", [-5.1, 6.55, 4]), label(THREE, "Age 18", [-4.6, 0.1, 4.9]), label(THREE, "Age 64", [4.6, 0.1, 4.9]), label(THREE, "BMI 16", [6.3, 0.1, 3.6]), label(THREE, "BMI 53", [6.3, 0.1, -3.6]));
    const pts = new THREE.InstancedMesh(new THREE.SphereGeometry(0.078, 12, 9), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1 }), ins.points.length);
    pts.castShadow = true;
    const m = new THREE.Matrix4(), color = new THREE.Color();
    ins.points.forEach((p, i) => pts.setColorAt(i, color.setHex(p[3] ? WARM : COOL)));
    scene.add(pts);
    let grow = 0;
    const lay = (k) => {
      ins.points.forEach(([age, bmi, c], i) => {
        const t = Math.max(0, Math.min(1, k * 1.8 - (age - 18) / 60));
        pts.setMatrixAt(i, m.makeTranslation(X(age), Y(c) * (1 - Math.pow(1 - t, 3)), Z(bmi)));
      });
      pts.instanceMatrix.needsUpdate = true;
      pts.computeBoundingSphere();
    };
    lay(0);
    const sheets = new THREE.Group();
    scene.add(sheets);
    const sheet = (fn, hex) => {
      const g = new THREE.PlaneGeometry(1, 1, 46, 74), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const age = 18 + (p.getX(i) + 0.5) * 46, bmi = 16 + (p.getY(i) + 0.5) * 37;
        p.setXYZ(i, X(age), Y(fn(age, bmi)), Z(bmi));
      }
      g.computeVertexNormals();
      sheets.add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.42, roughness: 0.25, clearcoat: 0.6, depthWrite: false })));
    };
    const n = ins.points.length, ma = ins.points.reduce((s, p) => s + p[0], 0) / n, mc = ins.points.reduce((s, p) => s + p[2], 0) / n;
    const slope = ins.points.reduce((s, p) => s + (p[0] - ma) * (p[2] - mc), 0) / ins.points.reduce((s, p) => s + (p[0] - ma) ** 2, 0);
    let rise = 1;
    paint = () => {
      sheets.children.forEach((c) => (c.geometry.dispose(), c.material.dispose()));
      sheets.clear();
      if (surface === "age") sheet((age) => mc + slope * (age - ma), 0xdfe8e3);
      if (surface === "full") {
        const base = { children: 1, sex: "female", region: "northeast" };
        sheet((age, bmi) => charge(ins, { ...base, age, bmi, smoker: "no" }), COOL);
        sheet((age, bmi) => charge(ins, { ...base, age, bmi, smoker: "yes" }), WARM);
      }
      rise = 0;
      host.invalidate();
    };
    const marker = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x6a7a72, roughness: 0.2 }));
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 8), new THREE.MeshStandardMaterial({ color: 0xffffff }));
    marker.add(ball, pin);
    marker.visible = false;
    scene.add(marker);
    const goal = new THREE.Vector3();
    mark = () => {
      if (!who) return;
      marker.visible = true;
      goal.set(X(who.age), Y(charge(ins, who)), Z(who.bmi));
      host.invalidate();
    };
    paint();
    mark();
    if (who) marker.position.copy(goal);
    return {
      pickables: () => [pts],
      describe: (hit) => {
        const [age, bmi, c, smoker] = ins.points[hit.instanceId];
        return `Age ${age}, BMI ${bmi.toFixed(1)}\n${smoker ? "Smoker" : "Non-smoker"}\n${money(c)} per year`;
      },
      tick: (dt, elapsed, still) => {
        let moving = false;
        if (grow < 1) (grow = still ? 1 : Math.min(1, grow + dt / 1.8)), lay(grow), (moving = true);
        if (rise < 1) {
          rise = still ? 1 : Math.min(1, rise + dt / 0.9);
          sheets.scale.y = 1 - Math.pow(1 - rise, 3);
          moving = true;
        }
        if (marker.visible && marker.position.distanceTo(goal) > 0.002) {
          marker.position.lerp(goal, still ? 1 : Math.min(1, dt * 7));
          pin.scale.y = marker.position.y || 0.001;
          pin.position.y = -marker.position.y / 2;
          moving = true;
        }
        return moving;
      },
    };
  }, { dist: 20, pitch: 0.36, yaw: 0.5, fit: 1.5, target: [0, 2.2, 0], shadows: true, label: "Insurance charges by age and BMI", ...opts });
  ctl.setMode = (v) => ((surface = v), paint());
  ctl.setPerson = (p) => ((who = p), mark());
  return ctl;
}

// Every tree of the forest, grown from its real structure, with the passenger's route lit.
export function forestStage(el, titanic, x, { onTree, ...opts } = {}) {
  let route = () => {};
  const ctl = createStage(el, (THREE, scene, camera, host) => {
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(12.6, 12.6, 0.3, 72), new THREE.MeshStandardMaterial({ color: 0x1b2e26, roughness: 0.95 }));
    ground.position.y = -0.18;
    ground.receiveShadow = true;
    scene.add(ground);
    const trees = titanic.trees.map((t, index) => {
      const [, , left, right] = t;
      const col = index % 10, rowI = Math.floor(index / 10);
      const origin = new THREE.Vector3((col - 4.5) * 1.85 + (rowI % 2) * 0.45, 0, (rowI - 4.5) * 1.75);
      const nodes = [];
      const walk = (n, pos, spread, angle, depth) => {
        nodes[n] = pos;
        if (left[n] === -1) return;
        for (const [child, side] of [[left[n], -1], [right[n], 1]]) {
          const next = pos.clone().add(new THREE.Vector3(Math.cos(angle) * spread * side, 0.38 - depth * 0.012, Math.sin(angle) * spread * side));
          walk(child, next, spread * 0.62, angle + 1.9, depth + 1);
        }
      };
      walk(0, origin.clone().setY(0.5), 0.42, index * 0.7, 0);
      return { origin, nodes, data: t };
    });
    // branches
    const edges = [];
    trees.forEach((tree, ti) => {
      const [, , left, right] = tree.data;
      edges.push({ a: tree.origin, b: tree.nodes[0], ti, n: 0, w: 0.035 });
      tree.nodes.forEach((pos, n) => {
        if (left[n] === -1) return;
        for (const c of [left[n], right[n]]) edges.push({ a: pos, b: tree.nodes[c], ti, n: c, w: 0.014 });
      });
    });
    const branch = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), edges.length);
    const leaves = [];
    trees.forEach((tree, ti) => tree.nodes.forEach((pos, n) => tree.data[2][n] === -1 && leaves.push({ pos, p: tree.data[4][n], ti, n })));
    const leaf = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 0), new THREE.MeshStandardMaterial({ roughness: 0.5, flatShading: true }), leaves.length);
    leaf.castShadow = true;
    scene.add(branch, leaf);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
    let votes = [], grow = 0, active = -1;
    const lay = (k) => {
      edges.forEach((e, i) => {
        const t = Math.max(0, Math.min(1, k * 2 - (e.ti % 10) * 0.05 - Math.floor(e.ti / 10) * 0.05));
        const dir = v.subVectors(e.b, e.a), len = dir.length();
        q.setFromUnitVectors(up, dir.normalize());
        const lit = votes[e.ti]?.path.includes(e.n);
        const w = e.w * (lit ? 1.9 : 1);
        branch.setMatrixAt(i, m.compose(e.a.clone().lerp(e.b, t / 2), q, s.set(w, Math.max(0.001, len * t), w)));
      });
      leaves.forEach((l, i) => {
        const t = Math.max(0, Math.min(1, k * 2 - 0.6 - (l.ti % 10) * 0.04));
        const lit = votes[l.ti] && votes[l.ti].path[votes[l.ti].path.length - 1] === l.n;
        const size = t * (lit ? 2.5 : 0.8) * (l.ti === active ? 1.5 : 1);
        leaf.setMatrixAt(i, m.compose(l.pos, q.identity(), s.set(size, size, size)));
      });
      branch.instanceMatrix.needsUpdate = leaf.instanceMatrix.needsUpdate = true;
      leaf.computeBoundingSphere();
    };
    route = (input) => {
      votes = forestVotes(titanic, input);
      edges.forEach((e, i) => branch.setColorAt(i, color.setHex(votes[e.ti].path.includes(e.n) ? 0xf4efe2 : 0x4d6a5d)));
      leaves.forEach((l, i) => {
        const lit = votes[l.ti].path[votes[l.ti].path.length - 1] === l.n;
        color.setHex(l.p >= 0.5 ? COOL : WARM);
        if (!lit) color.multiplyScalar(0.3);
        leaf.setColorAt(i, color);
      });
      branch.instanceColor.needsUpdate = leaf.instanceColor.needsUpdate = true;
      lay(grow);
      host.invalidate();
    };
    route(x);
    return {
      pickables: () => [leaf],
      describe: (hit) => {
        const l = leaves[hit.instanceId], vote = votes[l.ti];
        return `Tree ${l.ti + 1}\nThis passenger's vote: ${Math.round(vote.p * 100)}% survive\nThis leaf: ${Math.round(l.p * 100)}% survived`;
      },
      click: onTree && ((hit) => {
        const l = leaves[hit.instanceId];
        active = l.ti;
        lay(grow);
        onTree(l.ti, votes[l.ti]);
        const o = trees[l.ti].origin;
        ctl.flyTo({ target: [o.x, 1.2, o.z], dist: 7, pitch: 0.35 });
      }),
      tick: (dt, elapsed, still) => {
        if (grow >= 1) return false;
        grow = still ? 1 : Math.min(1, grow + dt / 2.4);
        lay(grow);
        return true;
      },
    };
  }, { dist: 26, pitch: 0.5, yaw: 0.35, fit: 1.4, target: [0, 0.8, 0], shadows: true, label: "The hundred trees of the random forest", ...opts });
  ctl.route = (input) => route(input);
  ctl.reset = () => ctl.flyTo({ target: [0, 0.8, 0], dist: 26, pitch: 0.5 });
  return ctl;
}
