// three.js stage: lazy, paused off screen, studio HDRI lighting, camera tweening, orbit and picking.
export const reducedMotion = () =>
  document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglOk() {
  try {
    return !!document.createElement("canvas").getContext("webgl2");
  } catch {
    return false;
  }
}

// Modules, the studio light probe, bench textures and props are fetched once and shared by all stages.
let libPromise, assetPromise;
const lib = () =>
  (libPromise ||= Promise.all([
    import("three"),
    import("three/addons/loaders/RGBELoader.js"),
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/geometries/RoundedBoxGeometry.js"),
  ]).then(([THREE, a, b, c]) => ({ THREE, RGBELoader: a.RGBELoader, GLTFLoader: b.GLTFLoader, RoundedBoxGeometry: c.RoundedBoxGeometry }))
    .catch((e) => {
      libPromise = null;
      throw e;
    }));

const PROPS = ["desk_lamp_arm_01", "magnifying_glass_01", "clipboard"];
function assets() {
  return (assetPromise ||= lib().then(async ({ THREE, RGBELoader, GLTFLoader }) => {
    const tex = new THREE.TextureLoader(), gltf = new GLTFLoader();
    const map = (file, color) => tex.loadAsync("assets/" + file).then((t) => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(3, 2);
      t.anisotropy = 8;
      if (color) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    });
    const [hdr, diff, nor, rough, ...props] = await Promise.all([
      new RGBELoader().loadAsync("assets/studio.hdr"),
      map("walnut_diff.jpg", true),
      map("walnut_nor.jpg"),
      map("walnut_rough.jpg"),
      ...PROPS.map((p) => gltf.loadAsync(`assets/${p}/${p}.gltf`).then((g) => g.scene).catch(() => null)),
    ]);
    hdr.mapping = THREE.EquirectangularReflectionMapping;
    return { hdr, wood: { map: diff, normalMap: nor, roughnessMap: rough }, props: Object.fromEntries(PROPS.map((p, i) => [p, props[i]])) };
  }).catch((e) => {
    assetPromise = null;
    throw e;
  }));
}

export function createStage(el, build, opts = {}) {
  const ctl = { flyTo() {}, dispose() {}, api: null };
  el.classList.add("stage");
  const note = Object.assign(document.createElement("p"), { className: "stage-note", textContent: "Setting up the bench" });
  el.append(note);
  const still = () => {
    el.classList.add("no-webgl");
    if (opts.still) el.prepend(Object.assign(document.createElement("img"), { src: opts.still, alt: opts.label || "" }));
  };
  if (!webglOk()) {
    note.textContent = "This device cannot show 3D. All figures are listed on the page.";
    still();
    return ctl;
  }
  let started = false, visible = false, disposed = false, pendingFly = null;
  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !started) {
        started = true;
        start().catch((e) => {
          console.warn(e);
          note.textContent = "The 3D view could not be loaded. All figures are listed on the page.";
          el.querySelector("canvas")?.remove();
          still();
        });
      }
    },
    { rootMargin: "100px" }
  );
  io.observe(el);
  ctl.dispose = () => {
    disposed = true;
    io.disconnect();
  };
  ctl.flyTo = (v) => (pendingFly = v);

  async function start() {
    const [{ THREE, RoundedBoxGeometry }, shared] = await Promise.all([lib(), assets()]);
    if (disposed) return;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = opts.exposure ?? 0.92;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const canvas = renderer.domElement;
    if (!opts.passive) {
      canvas.tabIndex = 0;
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", (opts.label || "3D view") + ". Arrow keys rotate, plus and minus zoom.");
    } else canvas.setAttribute("aria-hidden", "true");
    el.prepend(canvas);
    const tip = Object.assign(document.createElement("div"), { className: "stage-tip", hidden: true });
    el.append(tip);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromEquirectangular(shared.hdr).texture;
    pmrem.dispose();
    scene.environment = env;
    scene.environmentIntensity = 0.85;
    scene.background = env;
    scene.backgroundBlurriness = 0.55;
    scene.backgroundIntensity = 0.95;
    const camera = new THREE.PerspectiveCamera(opts.fov || 30, 1, 0.5, 400);
    const view = { yaw: opts.yaw ?? 0.6, pitch: opts.pitch ?? 0.55, dist: opts.dist ?? 16, tx: 0, ty: 0, tz: 0 };
    [view.tx, view.ty, view.tz] = opts.target || [0, 0, 0];
    const sun = new THREE.DirectionalLight(0xfff1df, 1.7);
    sun.position.set(9, 16, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const reach = opts.reach || 11;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 60 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun);

    let dirty = true, shadows = true;
    const invalidate = () => (dirty = shadows = true);
    const api = build({ THREE, scene, camera, RoundedBoxGeometry, shared, invalidate }) || {};
    ctl.api = api;
    let tween = null;
    ctl.flyTo = (to, ms = 1100) => {
      const from = { ...view }, goal = { ...view, ...to };
      if (to.target) [goal.tx, goal.ty, goal.tz] = to.target;
      delete goal.target;
      if (reducedMotion()) {
        Object.assign(view, goal);
        dirty = true;
        return;
      }
      tween = { from, goal, t: 0, ms };
    };
    if (pendingFly) ctl.flyTo(pendingFly);

    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    let drag = null, touched = false, moved = 0;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      dirty = true;
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const hitAt = (e) => {
      if (!api.pickables) return null;
      const r = canvas.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      return ray.intersectObjects(api.pickables(), false)[0] || null;
    };
    const hover = (e) => {
      const hit = hitAt(e), text = hit && api.describe ? api.describe(hit) : null;
      tip.hidden = !text;
      canvas.style.cursor = hit && api.click ? "pointer" : "";
      if (text) {
        const r = canvas.getBoundingClientRect();
        tip.textContent = text;
        tip.style.left = clamp(e.clientX - r.left + 14, 8, Math.max(8, r.width - tip.offsetWidth - 8)) + "px";
        tip.style.top = clamp(e.clientY - r.top + 14, 8, Math.max(8, r.height - tip.offsetHeight - 8)) + "px";
      }
    };
    const rotate = (dx, dy) => {
      touched = true;
      tween = null;
      view.yaw -= dx;
      view.pitch = clamp(view.pitch + dy, 0.12, 1.4);
      dirty = true;
    };
    const zoom = (f) => {
      tween = null;
      view.dist = clamp(view.dist * f, (opts.dist ?? 16) * 0.3, (opts.dist ?? 16) * 1.6);
      dirty = true;
    };
    if (!opts.passive) {
      canvas.addEventListener("pointerdown", (e) => {
        drag = { x: e.clientX, y: e.clientY };
        moved = 0;
        canvas.setPointerCapture(e.pointerId);
        hover(e);
      });
      canvas.addEventListener("pointermove", (e) => {
        if (!drag) return hover(e);
        moved += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y);
        rotate((e.clientX - drag.x) * 0.008, (e.clientY - drag.y) * 0.006);
        drag = { x: e.clientX, y: e.clientY };
      });
      canvas.addEventListener("pointerup", (e) => {
        if (drag && moved < 6 && api.click) {
          const hit = hitAt(e);
          if (hit) api.click(hit);
        }
        drag = null;
      });
      canvas.addEventListener("pointercancel", () => (drag = null));
      canvas.addEventListener("pointerleave", () => (tip.hidden = true));
      canvas.addEventListener("keydown", (e) => {
        const k = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[e.key];
        if (k) rotate(...k);
        else if (e.key === "+" || e.key === "=") zoom(0.88);
        else if (e.key === "-") zoom(1.14);
        else return;
        e.preventDefault();
      });
      const zooms = document.createElement("div");
      zooms.className = "stage-zoom";
      for (const [label, f, name] of [["+", 0.85, "Zoom in"], ["−", 1.18, "Zoom out"]]) {
        const b = Object.assign(document.createElement("button"), { textContent: label, type: "button" });
        b.setAttribute("aria-label", name);
        b.onclick = () => zoom(f);
        zooms.append(b);
      }
      el.append(zooms);
    }

    let last = performance.now(), intro = reducedMotion() ? 1 : 0, elapsed = 0, shown = false;
    const place = () => {
      const narrow = Math.max(1, (opts.fit || 1.3) / camera.aspect);
      const ease = 1 - Math.pow(1 - intro, 3);
      const d = view.dist * narrow * (1 + (1 - ease) * 0.3), yaw = view.yaw - (1 - ease) * 0.5;
      camera.position.set(
        view.tx + d * Math.cos(view.pitch) * Math.sin(yaw),
        view.ty + d * Math.sin(view.pitch),
        view.tz + d * Math.cos(view.pitch) * Math.cos(yaw)
      );
      camera.lookAt(view.tx, view.ty, view.tz);
    };
    renderer.setAnimationLoop((now) => {
      if (disposed || !el.isConnected) {
        renderer.setAnimationLoop(null);
        ro.disconnect();
        io.disconnect();
        scene.traverse((o) => {
          o.geometry?.dispose();
          [].concat(o.material || []).forEach((m) => m.dispose());
        });
        env.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!visible || document.hidden) return;
      elapsed += dt;
      const calm = reducedMotion();
      if (intro < 1) {
        intro = Math.min(1, intro + dt / 1.6);
        dirty = true;
      }
      if (tween) {
        tween.t = Math.min(1, tween.t + (dt * 1000) / tween.ms);
        const k = tween.t < 0.5 ? 4 * tween.t ** 3 : 1 - Math.pow(-2 * tween.t + 2, 3) / 2;
        for (const key in view) view[key] = tween.from[key] + (tween.goal[key] - tween.from[key]) * k;
        if (tween.t === 1) tween = null;
        dirty = true;
      } else if (!calm && !drag && opts.sway && !touched) {
        // a slow swing about the starting angle, so the composition never turns side on
        view.yaw = (opts.yaw ?? 0.6) + Math.sin(elapsed * 0.16) * opts.sway;
        dirty = true;
      }
      if (api.tick?.(dt, elapsed, calm)) dirty = shadows = true;
      if (!dirty) return;
      dirty = false;
      place();
      renderer.shadowMap.needsUpdate = shadows;
      shadows = false;
      renderer.render(scene, camera);
      if (!shown) (shown = true), el.classList.add("ready");
    });
  }
  return ctl;
}
