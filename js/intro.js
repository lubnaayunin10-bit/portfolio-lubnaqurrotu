/* =====================================================================
   INTRO + WAITING PAGE
   First visit in a browser tab -> the 3D island intro (Three.js):
     gold ring draws itself, the floating island rises, the dino waits.
     Drag to spin around, click/Enter to start: the dino hops, the camera
     flies into the library door and the portfolio appears.
   Refresh (same tab) -> a 5-second waiting page with the dino walking.
   URL tricks for testing: ?intro forces the 3D intro, ?wait the waiting page.
   Skip button / Esc / click skips. If WebGL or Three.js fails, the site just opens.
   ===================================================================== */
(() => {
  const root = document.documentElement;
  const intro = document.getElementById('intro');
  const wait = document.getElementById('wait');
  const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
  const AUTO_MS = 15000;   // 3D intro: start by itself after this long if nobody clicks (0 = never)
  const WAIT_MS = 5000;    // waiting page length

  function arrive() {
    document.body.classList.remove('lock');
    document.body.classList.add('arrived');
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }

  const wantWait = wait && !root.classList.contains('no-wait');
  const wantIntro = intro && !root.classList.contains('no-intro');
  if (wantWait) runWait();
  if (wantIntro) runIntro(); else intro?.remove();
  if (!wantWait && !wantIntro) wait?.remove();      // (kept otherwise: it is the fallback if 3D can't load)

  /* ---------------- waiting page (dino walking, 5 s) ---------------- */
  function runWait() {
    document.body.classList.add('lock');
    wait.style.setProperty('--ms', WAIT_MS + 'ms');
    const pct = wait.querySelector('.w-pct'), t0 = performance.now();
    let over = false;
    (function tick() {
      if (over) return;
      const k = Math.min(1, (performance.now() - t0) / WAIT_MS);
      pct.textContent = Math.round(k * 100) + '%';
      if (k < 1) requestAnimationFrame(tick); else end();
    })();
    function end() {
      if (over) return; over = true;
      wait.classList.add('out'); arrive();
      setTimeout(() => wait.remove(), 600);
    }
    wait.addEventListener('click', end);
    addEventListener('keydown', e => { if (e.key === 'Escape' || e.key === 'Enter') end(); }, { once: true });
  }

  /* ---------------- 3D island intro ---------------- */
  function runIntro() {
  document.body.classList.add('lock');
  let done = false, ready = false, world = null, autoT = null;
  const failsafe = setTimeout(() => { if (!world) fallback(); }, 9000);
  // no internet / no WebGL: show the walking-dino waiting page instead
  function fallback() {
    if (done) return; done = true;
    clearTimeout(failsafe);
    intro.remove();
    if (wait) { root.classList.remove('no-wait'); runWait(); } else arrive();
  }

  let finished = false;
  function finish() {
    if (finished) return; finished = true;
    intro.classList.add('out'); arrive();
    setTimeout(() => { world?.dispose(); intro.remove(); }, 650);
  }
  function enter(skip) {
    if (done) return;
    if (!skip && !ready) return;              // ignore clicks while the island is still appearing
    done = true;
    clearTimeout(failsafe); clearTimeout(autoT);
    try { sessionStorage.setItem('introSeen', '1'); } catch (e) {}
    intro.classList.add('started');
    if (skip || !world) return finish();
    setTimeout(finish, 4000);                 // never leave anyone stuck, whatever happens
    world.start(
      (x, y) => { intro.style.setProperty('--dx', x + 'px'); intro.style.setProperty('--dy', y + 'px'); intro.classList.add('go'); },
      finish
    );
  }

  intro.querySelector('[data-intro="skip"]').addEventListener('click', e => { e.stopPropagation(); enter(true); });
  intro.addEventListener('click', () => { if (world?.consumeDrag()) return; enter(false); });
  addEventListener('keydown', function onKey(e) {
    if (done) return removeEventListener('keydown', onKey);
    if (e.key === 'Escape') enter(true);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(false); }
  });

  const canvas = intro.querySelector('canvas');
  import(THREE_URL)
    .then(THREE => {
      world = build(THREE, canvas, () => {
        ready = true;
        intro.classList.add('ready');
        if (AUTO_MS) autoT = setTimeout(() => enter(false), AUTO_MS);
      });
      intro.classList.add('built');
      setTimeout(() => { if (!ready) { ready = true; intro.classList.add('ready'); } }, 9000);
    })
    .catch(err => { console.warn('3D intro unavailable, showing the waiting page:', err); fallback(); });
  }

  /* ================================================================= */
  function build(THREE, canvas, onReady) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    const BG = 0x061a12;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(BG);
    scene.fog = new THREE.Fog(BG, 18, 45);
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 120);

    /* ---------- lights ---------- */
    scene.add(new THREE.HemisphereLight(0xcdeedd, 0x1c3a1e, 1.25));
    const sun = new THREE.DirectionalLight(0xffe0b0, 2.4);
    sun.position.set(5, 10, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 30 });
    sun.shadow.normalBias = 0.03;
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun);

    /* ---------- helpers ---------- */
    const M = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.85, ...extra });
    const glow = (color, intensity = 2) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity, flatShading: true });
    function add(parent, geo, mat, x = 0, y = 0, z = 0) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    function canvasTex(size, draw) {
      const c = document.createElement('canvas'); c.width = c.height = size;
      draw(c.getContext('2d'), size);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      return t;
    }
    const easeOutBack = t => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
    const easeInOut = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const clamp01 = t => Math.min(1, Math.max(0, t));

    /* ---------- floor: grid of little crosses (like Bruno's) ---------- */
    const crossTex = canvasTex(128, (g, s) => {
      g.strokeStyle = 'rgba(110,225,150,.18)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
      g.strokeStyle = 'rgba(120,235,160,.95)'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(54, 54); g.lineTo(74, 74); g.moveTo(74, 54); g.lineTo(54, 74); g.stroke();
    });
    crossTex.wrapS = crossTex.wrapT = THREE.RepeatWrapping;
    crossTex.repeat.set(55, 55);
    crossTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(110, 110),
      new THREE.MeshBasicMaterial({ map: crossTex, transparent: true, opacity: .5, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    // soft shadow of the floating island
    const blobTex = canvasTex(128, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0 }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.01;
    scene.add(blob);
    // real shadow of the island on the floor
    const shadowFloor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShadowMaterial({ opacity: 0.35 }));
    shadowFloor.rotation.x = -Math.PI / 2; shadowFloor.position.y = 0.005; shadowFloor.receiveShadow = true;
    scene.add(shadowFloor);

    /* ---------- glowing gold ring (draws itself = loading bar) ---------- */
    const R = 4.3;
    const ring = new THREE.Group();
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02;
    scene.add(ring);
    const ringLayers = [[0.03, 0xfff4d6, 1], [0.1, 0xf5c04a, .5], [0.3, 0xf5c04a, .16], [0.75, 0xd4961c, .06]].map(([w, color, opacity]) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
        color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
      m.userData.w = w; ring.add(m); return m;
    });
    function setRing(t) {
      ringLayers.forEach(m => {
        m.geometry.dispose();
        m.geometry = new THREE.RingGeometry(R - m.userData.w, R + m.userData.w, 160, 1, Math.PI * 0.62, Math.max(0.0001, t) * Math.PI * 2);
      });
    }
    setRing(0);

    /* ---------- the island ---------- */
    const island = new THREE.Group();
    island.scale.setScalar(0.001);
    scene.add(island);
    const TOP = 0.35; // height of the grass surface

    // rocky underside + sand rim + grass
    add(island, new THREE.ConeGeometry(2.95, 2.3, 9), M(0x6b4a2c), 0, -1.15, 0).rotation.x = Math.PI;
    add(island, new THREE.ConeGeometry(1.6, 1.4, 7), M(0x5a3d24), 0.9, -1.7, 0.6).rotation.set(Math.PI, 0, 0.25);
    add(island, new THREE.CylinderGeometry(3.15, 3.0, 0.22, 9), M(0xd8b66a), 0, 0.03, 0);
    add(island, new THREE.CylinderGeometry(2.85, 2.95, 0.3, 9), M(0x3f9a4f), 0, 0.2, 0);

    // the ancient library (temple) with a glowing door
    const temple = new THREE.Group(); temple.position.set(0, TOP, -1.2); island.add(temple);
    add(temple, new THREE.BoxGeometry(1.75, 0.18, 1.35), M(0x8d7b58), 0, 0.09, 0);
    add(temple, new THREE.BoxGeometry(1.45, 0.14, 1.1), M(0x9c8962), 0, 0.25, 0);
    add(temple, new THREE.BoxGeometry(1.15, 0.85, 0.8), M(0xb59b6a), 0, 0.74, -0.08);
    for (const x of [-0.55, 0.55]) add(temple, new THREE.CylinderGeometry(0.07, 0.085, 0.85, 6), M(0xe0cfa0), x, 0.74, 0.42);
    add(temple, new THREE.BoxGeometry(1.4, 0.12, 1.0), M(0xcbb27a), 0, 1.22, 0);
    const roof = add(temple, new THREE.ConeGeometry(1.02, 0.55, 4), M(0x8a4a2a), 0, 1.55, 0);
    roof.rotation.y = Math.PI / 4; roof.scale.z = 0.78;
    const door = add(temple, new THREE.BoxGeometry(0.36, 0.56, 0.05), glow(0xffc95a, 2.4), 0, 0.6, 0.33);
    door.castShadow = false;
    const doorLight = new THREE.PointLight(0xffb347, 4, 3.5, 1.6); doorLight.position.set(0, 0.6, 0.8); temple.add(doorLight);
    // vines on the temple
    for (const [x, h] of [[-0.6, .55], [0.62, .4]]) add(temple, new THREE.BoxGeometry(0.07, h, 0.07), M(0x2f8a3e), x, 1.0 - h / 2, 0.47);

    // little volcano with lava + smoke
    const volcano = new THREE.Group(); volcano.position.set(-1.95, TOP, -0.95); island.add(volcano);
    add(volcano, new THREE.CylinderGeometry(0.24, 0.8, 1.15, 7), M(0x4f4137), 0, 0.57, 0);
    add(volcano, new THREE.CylinderGeometry(0.2, 0.2, 0.04, 7), glow(0xff6a1a, 3), 0, 1.15, 0).castShadow = false;
    const lavaLight = new THREE.PointLight(0xff6a1a, 2.5, 2.5, 1.5); lavaLight.position.set(0, 1.4, 0); volcano.add(lavaLight);
    const puffs = Array.from({ length: 4 }, (_, i) => {
      const p = add(volcano, new THREE.IcosahedronGeometry(0.13, 0), M(0x8e9a92, { transparent: true, opacity: 0 }), 0, 1.2, 0);
      p.castShadow = false; p.userData.o = i / 4; return p;
    });

    // palm trees
    const palms = [];
    function palm(x, z, h, lean, rot) {
      const g = new THREE.Group(); g.position.set(x, TOP, z); g.rotation.y = rot; island.add(g);
      const n = 5; let px = 0, py = 0;
      for (let i = 0; i < n; i++) {
        const s = add(g, new THREE.CylinderGeometry(0.07 - i * 0.006, 0.09 - i * 0.006, h / n + 0.02, 6), M(0x7a5532), px, py + h / n / 2, 0);
        s.rotation.z = -lean * (0.4 + i * 0.15);
        px += Math.sin(lean * (0.4 + i * 0.15)) * h / n; py += h / n * 0.98;
      }
      const top = new THREE.Group(); top.position.set(px, py, 0); g.add(top);
      for (let i = 0; i < 7; i++) {
        const pivot = new THREE.Group(); pivot.rotation.y = i / 7 * Math.PI * 2 + 0.3; top.add(pivot);
        const geo = new THREE.BoxGeometry(0.85, 0.04, 0.24); geo.translate(0.42, 0, 0);
        const leaf = add(pivot, geo, M(i % 2 ? 0x2f9a45 : 0x3cb257)); leaf.rotation.z = -0.45 - (i % 3) * 0.12;
      }
      for (let i = 0; i < 3; i++) add(top, new THREE.SphereGeometry(0.07, 6, 5), M(0x5a3a1c), Math.cos(i * 2.1) * 0.09, -0.08, Math.sin(i * 2.1) * 0.09);
      palms.push(top);
    }
    palm(2.05, 0.35, 1.7, 0.28, 0.2);
    palm(-2.15, 0.75, 1.45, 0.3, 2.9);
    palm(1.45, -1.85, 1.3, 0.22, 1.2);

    // lamp post (the cosy light from Bruno's scene)
    const lamp = new THREE.Group(); lamp.position.set(1.35, TOP, 1.15); island.add(lamp);
    add(lamp, new THREE.BoxGeometry(0.2, 0.1, 0.2), M(0x2c2f2c), 0, 0.05, 0);
    add(lamp, new THREE.CylinderGeometry(0.04, 0.05, 1.05, 6), M(0x2c2f2c), 0, 0.57, 0);
    add(lamp, new THREE.BoxGeometry(0.22, 0.26, 0.22), glow(0xffb03a, 2.6), 0, 1.2, 0).castShadow = false;
    add(lamp, new THREE.ConeGeometry(0.2, 0.16, 4), M(0x2c2f2c), 0, 1.41, 0).rotation.y = Math.PI / 4;
    const lampLight = new THREE.PointLight(0xffa640, 5, 4.5, 1.4); lampLight.position.set(0, 1.2, 0); lamp.add(lampLight);

    // bushes, rocks, a stack of books
    for (const [x, z, r, c] of [[-1.1, 1.65, .32, 0x2c8a40], [-0.6, 1.95, .22, 0x3aa552], [2.3, -0.5, .3, 0x2c8a40], [-2.45, -0.05, .27, 0x3aa552], [0.85, -2.2, .25, 0x2c8a40], [-1.0, -2.0, .3, 0x3aa552]])
      add(island, new THREE.IcosahedronGeometry(r, 0), M(c), x, TOP + r * 0.6, z);
    for (const [x, z, r] of [[-0.25, 2.35, .17], [2.5, 0.95, .2], [-1.75, 1.95, .14]])
      add(island, new THREE.DodecahedronGeometry(r, 0), M(0x8a8f8a), x, TOP + r * 0.5, z).rotation.set(x, z, 0);
    const books = new THREE.Group(); books.position.set(-0.85, TOP, 0.85); books.rotation.y = 0.5; island.add(books);
    [[0x9c2f2f, .42], [0x1d6b5a, .38], [0xd4961c, .34]].forEach(([c, w], i) => {
      add(books, new THREE.BoxGeometry(w, 0.09, 0.3), M(c), 0, 0.05 + i * 0.09, 0).rotation.y = (i - 1) * 0.25;
    });

    /* ---------- the dino mascot (same look as the hero dino: soft, glossy, green -> lavender) ---------- */
    const DS = 0.62;                                   // dino size on the island
    const dinoMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.3 });
    const eyeMat = new THREE.MeshPhysicalMaterial({ color: 0x1c2550, roughness: 0.2, clearcoat: 1 });
    // a "rounded box": sphere pushed towards a cube (superellipsoid) -> the soft blocky emoji look
    function softBox(w, h, d, p = 0.42) {
      const g = new THREE.SphereGeometry(1, 48, 36), a = g.attributes.position;
      const f = v => Math.sign(v) * Math.pow(Math.abs(v), p);
      for (let i = 0; i < a.count; i++) a.setXYZ(i, f(a.getX(i)) * w / 2, f(a.getY(i)) * h / 2, f(a.getZ(i)) * d / 2);
      g.computeVertexNormals();
      return g;
    }
    const ball = new THREE.SphereGeometry(1, 40, 30);
    function part(parent, geo, pos, rot = [0, 0, 0], scl = [1, 1, 1], mat = dinoMat) {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...pos); m.rotation.set(...rot); m.scale.set(...scl);
      m.castShadow = m.receiveShadow = true;
      parent.add(m); return m;
    }
    // the dino is modelled facing -x; rotation.y turns it towards the camera
    const dino = new THREE.Group(); dino.position.set(0.4, TOP, 0.85); dino.rotation.y = 1.0; dino.scale.setScalar(DS); island.add(dino);
    const body = new THREE.Group(); dino.add(body);
    part(body, ball, [0.05, 1.0, 0], [0, 0, 0.2], [0.62, 0.6, 0.52]);                     // belly
    part(body, softBox(0.75, 1.05, 0.6, 0.5), [-0.5, 1.5, 0], [0, 0, -0.25]);              // neck
    for (const z of [-0.29, 0.29]) part(body, new THREE.ConeGeometry(0.12, 0.38, 24), [-0.82, 1.22, z], [0, 0, 2.5]); // little arms
    const head = new THREE.Group(); head.position.set(-0.45, 1.85, 0); body.add(head);
    part(head, softBox(1.25, 0.78, 0.66), [-0.28, 0.28, 0], [0, 0, 0.05]);
    const eyes = [-0.31, 0.31].map(z => part(head, new THREE.CapsuleGeometry(0.045, 0.15, 6, 12), [-0.12, 0.5, z], [0, 0, 1.05], [1, 1, 1], eyeMat));
    const tail = new THREE.Group(); tail.position.set(0.35, 0.95, 0); body.add(tail);
    const tailCurve = new THREE.CatmullRomCurve3([[0.35, 0.95], [0.85, 0.8], [1.25, 0.95], [1.45, 1.35], [1.42, 1.78]].map(([x, y]) => new THREE.Vector3(x - 0.35, y - 0.95, 0)));
    for (let i = 0, n = 24; i < n; i++) {
      const u = i / (n - 1), q = tailCurve.getPoint(u), r = 0.44 * (1 - u) + 0.07 * u;
      part(tail, ball, [q.x, q.y, q.z], [0, 0, 0], [r, r, r * 0.95]);
    }
    const legs = [[-0.25, 0.85, 0.22, 0.3], [0.3, 0.8, -0.22, 0.38]].map(([x, y, z, r]) => {
      const leg = new THREE.Group(); leg.position.set(x, y, z); dino.add(leg);
      part(leg, ball, [0, -0.05, 0], [0, 0, 0], [r, r * 1.2, r * 0.9]);                     // thigh
      part(leg, new THREE.CapsuleGeometry(0.14, 0.42, 8, 16), [-0.04, -0.45, 0]);           // shin
      part(leg, softBox(0.44, 0.17, 0.3, 0.5), [-0.12, 0.085 - y, 0]); // foot (on the ground)
      return leg;
    });
    // bake the green -> mint -> lavender gradient into the vertices (by height)
    dino.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(dino.matrixWorld).invert(), tmp = new THREE.Vector3(), rel = new THREE.Matrix4();
    const cTop = new THREE.Color(0x52f0a4), cMid = new THREE.Color(0x35d488), cLow = new THREE.Color(0x7f8cf2), col = new THREE.Color();
    dino.traverse(m => {
      if (!m.isMesh || m.material !== dinoMat) return;
      const g = m.geometry = m.geometry.clone(), a = g.attributes.position, colors = new Float32Array(a.count * 3);
      rel.multiplyMatrices(inv, m.matrixWorld);
      for (let i = 0; i < a.count; i++) {
        tmp.fromBufferAttribute(a, i).applyMatrix4(rel);
        const t = THREE.MathUtils.clamp(tmp.y / 2.5, 0, 1);
        if (t > 0.45) col.copy(cMid).lerp(cTop, (t - 0.45) / 0.55); else col.copy(cLow).lerp(cMid, Math.pow(t / 0.45, 0.8));
        col.toArray(colors, i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    });

    /* ---------- fireflies ---------- */
    const N = 46, ff = new Float32Array(N * 3), seed = [];
    for (let i = 0; i < N; i++) {
      const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 5;
      seed.push([Math.cos(a) * r, 0.4 + Math.random() * 3, Math.sin(a) * r, Math.random() * 10]);
    }
    const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ff, 3));
    const dotTex = canvasTex(64, (g, s) => {
      const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      r.addColorStop(0, 'rgba(255,240,180,1)'); r.addColorStop(.3, 'rgba(255,220,120,.6)'); r.addColorStop(1, 'rgba(255,220,120,0)');
      g.fillStyle = r; g.fillRect(0, 0, s, s);
    });
    const fireflies = new THREE.Points(ffGeo, new THREE.PointsMaterial({ size: 0.22, map: dotTex, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    scene.add(fireflies);

    /* ---------- camera framing ---------- */
    const target = new THREE.Vector3(0, 1.1, 0);
    let dist = 13;
    function resize() {
      const w = innerWidth, h = innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      dist = Math.max(12.5, 5.2 / (halfH * camera.aspect));      // keep the whole ring in view on phones
      scene.fog.near = dist + 3; scene.fog.far = dist + 32;
      camera.updateProjectionMatrix();
    }
    resize(); addEventListener('resize', resize);
    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
    // drag to spin around the island
    let drag = null, dragged = false, azDrag = 0, azDragS = 0;
    canvas.addEventListener('pointerdown', e => { drag = { x: e.clientX, az: azDrag }; dragged = false; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (Math.abs(dx) > 6) dragged = true;
      azDrag = drag.az - dx / innerWidth * 4;
    });
    const endDrag = () => { drag = null; };
    canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);

    /* ---------- animation ---------- */
    const clock = new THREE.Clock();
    const LOAD = 3.2, POP = 1.6;         // seconds: ring drawing (slow camera orbit), island rising up
    let readyFired = false, ringDone = false, start = null, raf = 0;
    const doorWorld = new THREE.Vector3(), camFrom = new THREE.Vector3(), lookFrom = new THREE.Vector3(), look = new THREE.Vector3();

    function frame() {
      raf = requestAnimationFrame(frame);
      const t = clock.getElapsedTime();
      mouse.sx += (mouse.x - mouse.sx) * 0.05; mouse.sy += (mouse.y - mouse.sy) * 0.05;

      // 1) ring draws, 2) island pops up and floats
      const load = clamp01(t / LOAD);
      if (!ringDone) { setRing(easeInOut(load)); ringDone = load >= 1; }
      const pop = clamp01((t - LOAD) / POP);
      const s = Math.max(0.001, easeOutBack(pop));
      island.scale.setScalar(s);
      island.position.y = 1.05 + Math.sin(t * 1.1) * 0.08 - 1.8 * (1 - easeInOut(pop));
      island.rotation.y = Math.sin(t * 0.25) * 0.06;
      blob.material.opacity = 0.55 * pop * (1 - Math.sin(t * 1.1) * 0.12);
      fireflies.material.opacity = pop;
      if (pop >= 1 && !readyFired) { readyFired = true; onReady(); }

      // living details
      body.position.y = Math.sin(t * 2.2) * 0.025;
      body.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
      tail.rotation.y = Math.sin(t * 1.6) * 0.35;
      head.rotation.y += ((-mouse.sx * 0.8) - head.rotation.y) * 0.08;
      head.rotation.z += ((mouse.sy * 0.3) - head.rotation.z) * 0.08;
      const blink = (t % 3.6) < 0.12 ? 0.1 : 1;
      eyes.forEach(e => e.scale.x = e.scale.z = blink);
      palms.forEach((p, i) => p.rotation.z = Math.sin(t * 1.3 + i) * 0.06);
      puffs.forEach(p => {
        const k = (t * 0.35 + p.userData.o) % 1;
        p.position.set(Math.sin(k * 6 + p.userData.o * 9) * 0.12, 1.25 + k * 1.3, k * 0.2);
        p.scale.setScalar(0.6 + k * 1.8);
        p.material.opacity = Math.sin(k * Math.PI) * 0.75;
      });
      lampLight.intensity = 5 + Math.sin(t * 9) * 0.25 + Math.sin(t * 23) * 0.15;
      doorLight.intensity = 4 + Math.sin(t * 2) * 0.8;
      for (let i = 0; i < N; i++) {
        const [x, y, z, o] = seed[i];
        ff[i * 3] = x + Math.sin(t * 0.5 + o) * 0.4;
        ff[i * 3 + 1] = y + Math.sin(t * 0.8 + o * 2) * 0.3;
        ff[i * 3 + 2] = z + Math.cos(t * 0.45 + o) * 0.4;
      }
      ffGeo.attributes.position.needsUpdate = true;

      // camera: swoops in while loading, then follows the mouse a little
      // camera: a slow half-orbit while the ring draws, then a gentle idle sway (+ mouse, + drag)
      const swoop = 1 - easeInOut(clamp01(t / (LOAD + POP + 0.6)));
      azDragS += (azDrag - azDragS) * 0.1;
      const az = azDragS + mouse.sx * 0.35 + swoop * 2.6 + Math.sin(t * 0.18) * 0.3 * (1 - swoop);
      const el = 0.55 - mouse.sy * 0.12 + swoop * 0.45;
      const d = dist * (1 + swoop * 0.6);
      const camPos = new THREE.Vector3(Math.sin(az) * Math.cos(el) * d, Math.sin(el) * d + target.y, Math.cos(az) * Math.cos(el) * d);

      if (start) {
        // after "click to start": hop, then fly into the library door
        const k = t - start.t;
        const hop = clamp01(k / 0.7);
        dino.position.y = TOP + Math.sin(hop * Math.PI) * 0.55;
        dino.scale.set(DS * (1 + Math.sin(hop * Math.PI * 2) * 0.06), DS * (1 - Math.sin(hop * Math.PI * 2) * 0.06), DS);
        legs.forEach((l, i) => l.rotation.z = Math.sin(hop * Math.PI) * (i ? 0.5 : -0.5));
        const fly = easeInOut(clamp01((k - 0.45) / 1.5));
        door.getWorldPosition(doorWorld);
        const end = doorWorld.clone().add(new THREE.Vector3(0, 0.1, 0.9));
        camera.position.lerpVectors(camFrom, end, fly);
        look.lerpVectors(lookFrom, doorWorld, fly);
        camera.lookAt(look);
        if (k > 1.25 && !start.portal) {
          start.portal = true;
          const p = doorWorld.clone().project(camera);
          start.onPortal((p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight);
        }
        if (k > 2.35 && !start.ended) { start.ended = true; start.onDone(); }
      } else {
        camera.position.copy(camPos);
        camera.lookAt(target);
      }
      renderer.render(scene, camera);
    }
    frame();

    return {
      consumeDrag() { const d = dragged; dragged = false; return d; },
      start(onPortal, onDone) {
        camFrom.copy(camera.position); lookFrom.copy(target);
        start = { t: clock.getElapsedTime(), onPortal, onDone };
      },
      dispose() {
        cancelAnimationFrame(raf);
        removeEventListener('resize', resize);
        renderer.dispose();
      }
    };
  }
})();
