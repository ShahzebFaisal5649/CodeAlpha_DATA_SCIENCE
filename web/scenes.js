// The two physical models on the walnut bench: a pin model of the insurance data and the wire forest.
import { createStage } from "./scene.js";
import { charge, forestVotes } from "./models.js";

export const EMERALD = 0x00875a, GRAPHITE = 0x33363d;
const X = (age) => ((age - 41) / 23) * 4.8, Z = (bmi) => -((bmi - 34.5) / 19) * 3.6, Y = (c) => (Math.max(0, c) / 64000) * 6.2;
const money = (v) => "$" + Math.round(v).toLocaleString("en-US");

function canvasTexture(THREE, w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
// Lettering printed flat on the base plate.
function print(THREE, text, width, x, z, turn = 0) {
  const tex = canvasTexture(THREE, 1024, 96, (g) => {
    g.fillStyle = "#2b2e33";
    g.font = "600 54px 'Spline Sans Mono', monospace";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 512, 50);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 0.094), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }));
  m.rotation.set(-Math.PI / 2, 0, turn);
  m.position.set(x, 0.006, z);
  return m;
}
function bench({ THREE, scene, shared }, width, depth, top) {
  const wood = new THREE.MeshStandardMaterial({ ...shared.wood, color: 0xb29a88 });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.7, depth), wood);
  slab.position.y = top - 0.35;
  slab.receiveShadow = true;
  scene.add(slab);
}
function plate({ THREE, scene, RoundedBoxGeometry }, w, d, h) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.09), new THREE.MeshPhysicalMaterial({ color: 0xe9eaec, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3 }));
  m.position.y = -h / 2;
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}
// Scales a scanned prop to a real-world size and stands it on the bench.
function prop({ THREE, scene, shared }, name, size, x, z, turn, top, lie = 0) {
  if (!shared.props[name]) return;
  const inner = shared.props[name].clone(true), obj = new THREE.Group();
  inner.rotation.x = lie;
  obj.add(inner);
  const box = new THREE.Box3().setFromObject(obj), dim = box.getSize(new THREE.Vector3());
  obj.scale.setScalar(size / Math.max(dim.x, dim.y, dim.z));
  obj.rotation.y = turn;
  const placed = new THREE.Box3().setFromObject(obj), c = placed.getCenter(new THREE.Vector3());
  obj.position.set(x - c.x, top - placed.min.y, z - c.z);
  obj.traverse((o) => o.isMesh && (o.castShadow = o.receiveShadow = true));
  scene.add(obj);
}
const brass = (THREE) => new THREE.MeshStandardMaterial({ color: 0xb8934f, metalness: 1, roughness: 0.28 });

// Policyholders as beads on steel pins; model predictions as acrylic sheets; a brass flag for one person.
export function chargesStage(el, ins, { mode = "full", person = null, props = true, ...opts } = {}) {
  let surface = mode, who = person, paint = () => {}, mark = () => {};
  const ctl = createStage(el, (kit) => {
    const { THREE, scene, invalidate } = kit;
    const TOP = -0.42;
    bench(kit, 34, 24, TOP);
    plate(kit, 11.6, 9.4, 0.42);
    scene.add(
      print(THREE, "AGE  18 → 64", 5.4, 0, 4.3),
      print(THREE, "BMI  16 → 53", 5.4, 5.45, 0, Math.PI / 2)
    );
    if (props) {
      prop(kit, "desk_lamp_arm_01", 6.4, -10, -3.4, 0.9, TOP);
      prop(kit, "clipboard", 4.6, -8, 3.2, 0.35, TOP);
      prop(kit, "magnifying_glass_01", 4, 7.6, 3.8, -0.55, TOP, -Math.PI / 2);
    }
    // the dollar scale: a brass post with engraved tags
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 6.5, 16), brass(THREE));
    post.position.set(-5.4, 3.25, 4.25);
    post.castShadow = true;
    scene.add(post);
    for (const value of [0, 16000, 32000, 48000, 64000]) {
      const tex = canvasTexture(THREE, 256, 80, (g) => {
        g.fillStyle = "#fcfcfd";
        g.fillRect(0, 0, 256, 80);
        g.fillStyle = "#2b2e33";
        g.font = "600 44px 'Spline Sans Mono', monospace";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(value ? "$" + value / 1000 + "k" : "$0", 128, 42);
      });
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, toneMapped: false }));
      tag.position.set(-6.25, Y(value) + 0.26, 4.25);
      tag.scale.set(1.55, 0.49, 1);
      scene.add(tag);
    }
    const n = ins.points.length;
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.082, 14, 10), new THREE.MeshPhysicalMaterial({ roughness: 0.22, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.15 }), n);
    const pins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 5), new THREE.MeshStandardMaterial({ color: 0xaeb4bb, metalness: 1, roughness: 0.35 }), n);
    beads.castShadow = pins.castShadow = true;
    const m = new THREE.Matrix4(), color = new THREE.Color(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3();
    ins.points.forEach((p, i) => beads.setColorAt(i, color.setHex(p[3] ? GRAPHITE : EMERALD)));
    scene.add(beads, pins);
    let grow = 0;
    const lay = (k) => {
      ins.points.forEach(([age, bmi, c], i) => {
        const t = Math.max(0, Math.min(1, k * 1.8 - (age - 18) / 60)), y = Y(c) * (1 - Math.pow(1 - t, 3)) + 0.082;
        beads.setMatrixAt(i, m.makeTranslation(X(age), y, Z(bmi)));
        pins.setMatrixAt(i, m.compose(v.set(X(age), y / 2, Z(bmi)), q, s.set(1, Math.max(0.001, y), 1)));
      });
      beads.instanceMatrix.needsUpdate = pins.instanceMatrix.needsUpdate = true;
      beads.computeBoundingSphere();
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
      sheets.add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.27, roughness: 0.08, clearcoat: 1, depthWrite: false })));
      // brass rods hold each corner of the sheet to the plate
      for (const age of [18, 64]) for (const bmi of [16, 53]) {
        const h = Math.max(0.02, Y(fn(age, bmi)));
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, h, 10), brass(THREE));
        rod.position.set(X(age), h / 2, Z(bmi));
        sheets.add(rod);
      }
    };
    const ma = ins.points.reduce((t, p) => t + p[0], 0) / n, mc = ins.points.reduce((t, p) => t + p[2], 0) / n;
    const slope = ins.points.reduce((t, p) => t + (p[0] - ma) * (p[2] - mc), 0) / ins.points.reduce((t, p) => t + (p[0] - ma) ** 2, 0);
    let rise = 1;
    paint = () => {
      sheets.children.forEach((c) => (c.geometry.dispose(), c.material.dispose()));
      sheets.clear();
      if (surface === "age") sheet((age) => mc + slope * (age - ma), 0x8d96a3);
      if (surface === "full") {
        const base = { children: 1, sex: "female", region: "northeast" };
        sheet((age, bmi) => charge(ins, { ...base, age, bmi, smoker: "no" }), EMERALD);
        sheet((age, bmi) => charge(ins, { ...base, age, bmi, smoker: "yes" }), 0x5b616c);
      }
      rise = 0;
      invalidate();
    };
    const marker = new THREE.Group();
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), new THREE.MeshStandardMaterial({ color: 0xffc45c, metalness: 1, roughness: 0.18 }));
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 12), brass(THREE));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.035, 12, 40), brass(THREE));
    ring.rotation.x = Math.PI / 2;
    ball.castShadow = pin.castShadow = true;
    marker.add(ball, pin, ring);
    marker.visible = false;
    scene.add(marker);
    const goal = new THREE.Vector3();
    const stem = () => {
      pin.scale.y = marker.position.y || 0.001;
      pin.position.y = -marker.position.y / 2;
      ring.position.y = 0.04 - marker.position.y;
    };
    mark = () => {
      marker.visible = !!who;
      if (who) goal.set(X(who.age), Y(charge(ins, who)), Z(who.bmi));
      invalidate();
    };
    paint();
    mark();
    if (who) marker.position.copy(goal), stem();
    return {
      pickables: () => [beads],
      describe: (hit) => {
        const [age, bmi, c, smoker] = ins.points[hit.instanceId];
        return `Age ${age}, BMI ${bmi.toFixed(1)}\n${smoker ? "Smoker" : "Non-smoker"}\n${money(c)} per year`;
      },
      tick: (dt, elapsed, calm) => {
        let moving = false;
        if (grow < 1) (grow = calm ? 1 : Math.min(1, grow + dt / 1.8)), lay(grow), (moving = true);
        if (rise < 1) {
          rise = calm ? 1 : Math.min(1, rise + dt / 0.9);
          sheets.scale.y = 1 - Math.pow(1 - rise, 3);
          moving = true;
        }
        if (marker.visible && marker.position.distanceTo(goal) > 0.002) {
          marker.position.lerp(goal, calm ? 1 : Math.min(1, dt * 7));
          stem();
          moving = true;
        }
        return moving;
      },
    };
  }, { dist: 25, pitch: 0.42, yaw: 0.45, fit: 1.55, target: [0, 1.9, 0], reach: 12, still: "assets/still-pins.jpg", label: "Insurance charges by age and BMI, one bead per policyholder", ...opts });
  ctl.setMode = (v) => ((surface = v), paint());
  ctl.setPerson = (p) => ((who = p), mark());
  return ctl;
}

// Every tree of the forest as a brass wire model, grown from its real splits, with one passenger's route lit.
export function forestStage(el, titanic, x, { onTree, ...opts } = {}) {
  let route = () => {};
  const ctl = createStage(el, (kit) => {
    const { THREE, scene, invalidate } = kit;
    bench(kit, 46, 38, -0.5);
    plate(kit, 20.6, 19, 0.5);
    const trees = titanic.trees.map((t, index) => {
      const [, , left, right] = t;
      const col = index % 10, row = Math.floor(index / 10);
      const origin = new THREE.Vector3((col - 4.5) * 1.9 + (row % 2) * 0.4 - 0.2, 0, (row - 4.5) * 1.78);
      const nodes = [];
      const walk = (node, pos, spread, angle, depth) => {
        nodes[node] = pos;
        if (left[node] === -1) return;
        for (const [child, side] of [[left[node], -1], [right[node], 1]]) {
          const next = pos.clone().add(new THREE.Vector3(Math.cos(angle) * spread * side, 0.4 - depth * 0.012, Math.sin(angle) * spread * side));
          walk(child, next, spread * 0.62, angle + 1.9, depth + 1);
        }
      };
      walk(0, origin.clone().setY(0.55), 0.42, index * 0.7, 0);
      return { origin, nodes, data: t };
    });
    const edges = [];
    trees.forEach((tree, ti) => {
      const [, , left, right] = tree.data;
      edges.push({ a: tree.origin, b: tree.nodes[0], ti, n: 0, w: 0.04 });
      tree.nodes.forEach((pos, node) => {
        if (left[node] === -1) return;
        for (const c of [left[node], right[node]]) edges.push({ a: pos, b: tree.nodes[c], ti, n: c, w: 0.015 });
      });
    });
    const branch = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.34 }), edges.length);
    const leaves = [];
    trees.forEach((tree, ti) => tree.nodes.forEach((pos, node) => tree.data[2][node] === -1 && leaves.push({ pos, p: tree.data[4][node], ti, n: node })));
    const leaf = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 }), leaves.length);
    const feet = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.2, 0.09, 20), brass(THREE), trees.length);
    const mat = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), s = new THREE.Vector3(), color = new THREE.Color();
    trees.forEach((t, i) => feet.setMatrixAt(i, mat.makeTranslation(t.origin.x, 0.045, t.origin.z)));
    leaf.castShadow = branch.castShadow = feet.castShadow = true;
    scene.add(branch, leaf, feet);
    let votes = [], grow = 0, active = -1;
    const endOf = (ti) => votes[ti].path[votes[ti].path.length - 1];
    const lay = (k) => {
      edges.forEach((e, i) => {
        const t = Math.max(0, Math.min(1, k * 2 - (e.ti % 10) * 0.05 - Math.floor(e.ti / 10) * 0.05));
        const dir = v.subVectors(e.b, e.a), len = dir.length();
        q.setFromUnitVectors(up, dir.normalize());
        const w = e.w * (votes[e.ti].path.includes(e.n) ? 1.9 : 1);
        branch.setMatrixAt(i, mat.compose(e.a.clone().lerp(e.b, t / 2), q, s.set(w, Math.max(0.001, len * t), w)));
      });
      leaves.forEach((l, i) => {
        const t = Math.max(0, Math.min(1, k * 2 - 0.6 - (l.ti % 10) * 0.04));
        const size = t * (endOf(l.ti) === l.n ? 2.3 : 0.75) * (l.ti === active ? 1.5 : 1);
        leaf.setMatrixAt(i, mat.compose(l.pos, q.identity(), s.set(size, size, size)));
      });
      branch.instanceMatrix.needsUpdate = leaf.instanceMatrix.needsUpdate = true;
      leaf.computeBoundingSphere();
    };
    route = (input) => {
      votes = forestVotes(titanic, input);
      edges.forEach((e, i) => branch.setColorAt(i, color.setHex(votes[e.ti].path.includes(e.n) ? 0xffcf7a : 0x8a7a5c)));
      leaves.forEach((l, i) => {
        color.setHex(l.p >= 0.5 ? EMERALD : GRAPHITE);
        if (endOf(l.ti) !== l.n) color.lerp(new THREE.Color(0xd5d8dc), 0.62);
        leaf.setColorAt(i, color);
      });
      branch.instanceColor.needsUpdate = leaf.instanceColor.needsUpdate = true;
      lay(grow);
      invalidate();
    };
    route(x);
    return {
      pickables: () => [leaf],
      describe: (hit) => {
        const l = leaves[hit.instanceId];
        return `Tree ${l.ti + 1}\nThis passenger's vote: ${Math.round(votes[l.ti].p * 100)}% survive\nThis leaf: ${Math.round(l.p * 100)}% survived`;
      },
      click: onTree && ((hit) => ctl.show(leaves[hit.instanceId].ti)),
      select: (ti) => {
        active = ti;
        lay(grow);
        invalidate();
        if (ti < 0) return;
        onTree?.(ti, votes[ti]);
        const o = trees[ti].origin;
        ctl.flyTo({ target: [o.x, 1.3, o.z], dist: 9, pitch: 0.42 });
      },
      tick: (dt, elapsed, calm) => {
        if (grow >= 1) return false;
        grow = calm ? 1 : Math.min(1, grow + dt / 2.4);
        lay(grow);
        return true;
      },
    };
  }, { dist: 35, pitch: 0.6, yaw: 0.3, fit: 1.4, target: [0, 0.4, 0], reach: 15, still: "assets/still-forest.jpg", label: "The hundred trees of the random forest", ...opts });
  ctl.route = (input) => route(input);
  ctl.show = (ti) => ctl.api?.select(ti);
  ctl.reset = () => {
    ctl.api?.select(-1);
    ctl.flyTo({ target: [0, 0.4, 0], dist: 35, pitch: 0.6 });
  };
  return ctl;
}
