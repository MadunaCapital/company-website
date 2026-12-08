// Six rotating teasers of the research models. Visual only: generic shapes in the spirit of each model,
// with no axes, numbers or settings. three.js loads only when the section comes near the screen, and
// each scene renders only while it is visible. With reduced motion every scene draws one still frame.
const tiles = document.querySelectorAll("[data-model]");
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (tiles.length) {
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    near.disconnect();
    import("./assets/vendor/three.module.min.js").then(start).catch(() => {
      tiles.forEach((t) => t.classList.add("model-off"));
    });
  }, { rootMargin: "400px 0px" });
  tiles.forEach((t) => near.observe(t));
}

function start(THREE) {
  const PAPER = 0xe9eae4, INK = 0x262624, BLUE = 0x2b5b84, COPPER = 0xc05a2b;

  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const ramp = (stops, t) => {
    t = Math.max(0, Math.min(1, t)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t));
    return lerp(stops[i], stops[i + 1], t - i).map((v) => v / 255);
  };
  const VIRIDIS = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
  const MAGMA = [[28, 16, 68], [129, 37, 129], [229, 80, 100], [254, 194, 135], [252, 253, 191]];
  const RED = [179, 41, 41], WHITE = [242, 242, 237], BLUE3 = [43, 92, 153];
  const diverging = (v) => (v < 0 ? lerp(WHITE, RED, Math.min(1, -v)) : lerp(WHITE, BLUE3, Math.min(1, v))).map((x) => x / 255);

  function stage(el) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 4 / 3, 0.1, 500);
    camera.position.set(0, 40, 80);
    camera.lookAt(0, 0, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a84, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(-40, 90, 60);
    scene.add(key);
    const spin = new THREE.Group();
    scene.add(spin);
    const size = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    size();
    new ResizeObserver(size).observe(el);
    return { renderer, scene, camera, spin, key };
  }

  // a surface on a nx × ny grid; f(x, z, t) -> [height, colour]
  function surface(spin, nx, ny, w, d, f) {
    const g = new THREE.PlaneGeometry(w, d, nx - 1, ny - 1);
    g.rotateX(-Math.PI / 2);
    const n = g.attributes.position.count;
    g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }));
    const wire = new THREE.LineSegments(new THREE.WireframeGeometry(g), new THREE.LineBasicMaterial({ color: INK, transparent: true, opacity: 0.08 }));
    spin.add(mesh, wire);
    const base = Float32Array.from(g.attributes.position.array);
    const update = (t) => {
      const p = g.attributes.position, c = g.attributes.color;
      for (let k = 0; k < n; k++) {
        const x = base[k * 3] / (w / 2), z = base[k * 3 + 2] / (d / 2);
        const [h, col] = f(x, z, t);
        p.setY(k, h);
        c.setXYZ(k, col[0], col[1], col[2]);
      }
      p.needsUpdate = true;
      c.needsUpdate = true;
      g.computeVertexNormals();
      wire.geometry.dispose();
      wire.geometry = new THREE.WireframeGeometry(g);
    };
    return update;
  }

  // a faint floor so every surface sits on something
  function floor(spin, w, d, y) {
    const grid = new THREE.GridHelper(Math.max(w, d), 10, INK, INK);
    grid.material.transparent = true;
    grid.material.opacity = 0.12;
    grid.position.y = y;
    spin.add(grid);
  }

  const BUILD = {
    // Strategy 1: how long a gap stays open, across venues: survival curves that fall away with time
    lifetime(s) {
      floor(s.spin, 44, 30, -0.1);
      s.spin.position.y = -4;
      return surface(s.spin, 48, 24, 44, 30, (x, z, t) => {
        const rate = 0.9 + 0.7 * (0.5 + 0.5 * Math.sin(z * 2.6 + t * 0.6));
        const surv = Math.exp(-rate * (x + 1) * 1.4);
        return [surv * 11, ramp(VIRIDIS, surv)];
      });
    },
    // Pairs: rolling correlation over days × window, which flips sign part-way
    correlation(s) {
      floor(s.spin, 44, 30, -9);
      return surface(s.spin, 60, 22, 44, 30, (x, z, t) => {
        const flip = Math.tanh((x - 0.05 * Math.sin(t * 0.4)) * (6 - 3 * (z + 1) / 2));
        const v = -0.75 * flip + 0.12 * Math.sin(x * 9 + z * 3 + t);
        return [v * 8, diverging(v)];
      });
    },
    // Pairs: the spread pulled back to its mean, for every lookback
    spread(s) {
      floor(s.spin, 44, 30, -9);
      return surface(s.spin, 80, 18, 44, 30, (x, z, t) => {
        const k = 1 + (z + 1) * 0.8;
        const v = Math.sin(x * 7 * k - t * 0.9) * Math.exp(-0.25 * (x + 1)) + 0.25 * Math.sin(x * 23 + z * 4);
        const c = v > 0 ? lerp([242, 242, 237], [192, 90, 43], Math.min(1, v)) : lerp([242, 242, 237], [43, 92, 132], Math.min(1, -v));
        return [v * 6, c.map((q) => q / 255)];
      });
    },
    // Pairs: a landscape of settings and how each one would have done (illustrative)
    landscape(s) {
      floor(s.spin, 40, 40, -0.1);
      s.spin.position.y = -5;
      return surface(s.spin, 40, 40, 40, 40, (x, z, t) => {
        const v = Math.exp(-((x - 0.2) ** 2 + (z + 0.1) ** 2) * 3) + 0.45 * Math.exp(-((x + 0.55) ** 2 + (z - 0.5) ** 2) * 6) + 0.05 * Math.sin(x * 8 + t * 0.5) * Math.cos(z * 7);
        return [Math.max(0, v) * 14, ramp(MAGMA, v)];
      });
    },
    // Oil: a floating-roof tank; the roof rises and falls with the oil, and the shadow inside changes
    tank(s) {
      const R = 13, H = 12;
      const ground = new THREE.Mesh(new THREE.CircleGeometry(24, 64), new THREE.MeshStandardMaterial({ color: 0xcfd3c4, roughness: 1 }));
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      s.spin.add(ground);
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 64, 1, true), new THREE.MeshStandardMaterial({ color: 0xdde1e4, roughness: 0.6, side: THREE.DoubleSide }));
      wall.position.y = H / 2;
      wall.castShadow = true;
      wall.receiveShadow = true;
      s.spin.add(wall);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.35, 8, 64), new THREE.MeshStandardMaterial({ color: 0xa9aeb3 }));
      rim.rotation.x = Math.PI / 2;
      rim.position.y = H;
      s.spin.add(rim);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.3, R - 0.3, 0.6, 64), new THREE.MeshStandardMaterial({ color: 0xf1eee6, roughness: 0.5 }));
      roof.receiveShadow = true;
      s.spin.add(roof);
      s.renderer.shadowMap.enabled = true;
      s.key.castShadow = true;
      s.key.shadow.mapSize.set(1024, 1024);
      Object.assign(s.key.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 250 });
      s.key.position.set(-60, 55, 20);
      s.camera.position.set(0, 50, 66);
      s.camera.lookAt(0, 3, 0);
      return (t) => { roof.position.y = 1.2 + (H - 3) * (0.5 + 0.5 * Math.sin(t * 0.5)); };
    },
    // Oil: the globe, the satellite passing overhead and the storage hub it photographs
    globe(s) {
      const R = 16;
      s.spin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 48, 32), new THREE.MeshStandardMaterial({ color: 0xdfe3e6, roughness: 0.9 })));
      const grat = [];
      for (let la = -60; la <= 60; la += 30) {
        const r = (R + 0.05) * Math.cos(la * Math.PI / 180), y = (R + 0.05) * Math.sin(la * Math.PI / 180);
        for (let i = 0; i < 96; i++) { const a = i / 96 * Math.PI * 2, b = (i + 1) / 96 * Math.PI * 2; grat.push(r * Math.cos(a), y, r * Math.sin(a), r * Math.cos(b), y, r * Math.sin(b)); }
      }
      for (let lo = 0; lo < 180; lo += 30) {
        const c = Math.cos(lo * Math.PI / 180), sn = Math.sin(lo * Math.PI / 180);
        for (let i = 0; i < 96; i++) {
          const a = i / 96 * Math.PI * 2, b = (i + 1) / 96 * Math.PI * 2, r = R + 0.05;
          grat.push(r * Math.cos(a) * c, r * Math.sin(a), r * Math.cos(a) * sn, r * Math.cos(b) * c, r * Math.sin(b), r * Math.cos(b) * sn);
        }
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute("position", new THREE.Float32BufferAttribute(grat, 3));
      s.spin.add(new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ color: BLUE, transparent: true, opacity: 0.35 })));
      const lat = 35.955 * Math.PI / 180, lon = -96.75 * Math.PI / 180;
      const at = (r) => new THREE.Vector3(r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), -r * Math.cos(lat) * Math.sin(lon));
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshBasicMaterial({ color: COPPER }));
      pin.position.copy(at(R + 0.3));
      s.spin.add(pin);
      const ring = new THREE.Group();
      const orbit = new THREE.Mesh(new THREE.TorusGeometry(R + 6, 0.08, 6, 128), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.35 }));
      ring.add(orbit);
      const sat = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.4, 1.4), new THREE.MeshStandardMaterial({ color: INK }));
      ring.add(sat);
      ring.rotation.x = 1.25;
      ring.rotation.y = 0.5;
      s.spin.add(ring);
      s.camera.position.set(0, 16, 74);
      s.camera.lookAt(0, 0, 0);
      return (t) => { const a = t * 0.8; sat.position.set((R + 6) * Math.cos(a), (R + 6) * Math.sin(a), 0); };
    },
  };

  tiles.forEach((el) => {
    const make = BUILD[el.dataset.model];
    if (!make) return;
    const s = stage(el.querySelector(".model-view"));
    const update = make(s);
    s.spin.rotation.y = Math.random() * Math.PI * 2;
    let visible = false, last = 0, t = 3;
    const frame = (now) => {
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      t += dt;
      s.spin.rotation.y += dt * 0.25;
      update(t);
      s.renderer.render(s.scene, s.camera);
      requestAnimationFrame(frame);
    };
    if (reduce) {
      update(t);
      s.renderer.render(s.scene, s.camera);
      return;
    }
    new IntersectionObserver(([e]) => {
      const was = visible;
      visible = e.isIntersecting;
      if (visible && !was) { last = performance.now(); requestAnimationFrame(frame); }
    }).observe(el);
  });
}
