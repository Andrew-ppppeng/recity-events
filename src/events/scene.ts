import * as T from "three";
import { Batch, rect } from "./geometry";
import type { City } from "./data";

export type MapData = {
  seeds: [number, number, number][];
  routes: [number, number, number, number][];
};

// Approximate the old town along 大凤路, 洪武路, 中和路 and 一塔路.
function inOldTown(x: number, z: number) {
  const dx = x + 2820,
    dz = z + 5340;
  return Math.abs(dx - 0.4 * dz) < 865 && Math.abs(dz + 0.43 * dx) < 890;
}

// Coordinates are metres. Silhouettes and heights are exaggerated at city scale.
export function buildScene(city: City, data: MapData) {
  const scene = new T.Scene(),
    dali = city === "dl";
  data.routes = data.routes.filter((route) =>
    route.every((v, i) =>
      dali ? Math.abs(v + (i % 2 ? 9000 : 2000)) < 26240 : Math.abs(v) < 16980,
    ),
  );
  let seed = 12;
  function rand() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  function pick(list: number[]) {
    return list[Math.floor(rand() * list.length)];
  }
  const mat = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const b = new Batch();
  const ellipse = (x: number, z: number, w: number, d: number, n = 24) =>
    Array.from({ length: n }, (_, i) => [
      x + (w * Math.cos((i * 2 * Math.PI) / n)) / 2,
      z + (d * Math.sin((i * 2 * Math.PI) / n)) / 2,
    ]).flat();
  function ring(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    h: number,
    r: number,
    c: number,
    n = 24,
  ) {
    const p = ellipse(x, z, w, d, n),
      q = ellipse(x, z, w * r, d * r, n);
    b.sides(p, q, y, h, c);
    b.flat(q, h, c);
  }
  function hall(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number = 0,
    roof = 0xf4a129,
  ) {
    b.box(x, z, w, d, y, y + 55, 0xf9e6bc);
    b.box(x, z, w * 0.81, d * 0.8, y + 55, y + 210, 0xc73f22);
    for (let i = -3; i <= 3; i++)
      b.box(
        x + i * w * 0.113,
        z + d * 0.405,
        w * 0.044,
        18,
        y + 64,
        y + 185,
        0x6e3025,
      );
    b.box(x, z, w * 0.94, d * 0.91, y + 180, y + 218, 0x198480);
    b.sides(
      rect(x, z, w * 1.14, d * 1.1),
      rect(x, z, w * 0.69, d * 0.17),
      y + 218,
      y + 353,
      roof,
    );
    b.box(x, z, w * 0.79, d * 0.18, y + 353, y + 378, 0xffcb58);
  }
  function pagoda(x: number, z: number, size: number, n: number) {
    for (let i = 0; i < n; i++) {
      const w = size * (1 - i * 0.052),
        y = i * size * 0.34;
      ring(x, z, w * 0.68, w * 0.68, y, y + size * 0.29, 0.97, 0xfff2d0, 8);
      ring(x, z, w, w, y + size * 0.29, y + size * 0.34, 0.81, 0xc1aa85, 8);
    }
    ring(
      x,
      z,
      size * 0.26,
      size * 0.26,
      n * size * 0.34,
      n * size * 0.34 + size * 0.63,
      0.02,
      0xe2a137,
      8,
    );
  }
  const base = new T.PlaneGeometry(dali ? 52500 : 34000, dali ? 52500 : 34000);
  const white = 0xfff4da;
  if (!dali) {
    // Palace courtyards and central axis.
    b.box(-375, 1100, 1390, 2010, 0, 35, 0xd9b980);
    for (const x of [-1050, 300]) b.box(x, 1100, 55, 2010, 35, 147, 0xc25034);
    for (const z of [110, 2090]) b.box(-375, z, 1390, 52, 35, 147, 0xbf4b31);
    for (const z of [350, 850, 1420, 2040]) hall(-375, z, 720, 353, 36);
    for (const x of [-880, 130])
      for (const z of [180, 610, 1030, 1470, 1920]) hall(x, z, 256, 242, 36);
    hall(-375, 1300, 502, 235, 408);
    // Temple of Heaven.
    for (let i = 0; i < 3; i++) {
      const y = i * 272,
        w = 910 - i * 167;
      ring(990, 4760, w, w, y, y + 75, 1, white);
      ring(990, 4760, w * 0.59, w * 0.59, y + 75, y + 218, 1, 0xd45539);
      ring(990, 4760, w * 0.93, w * 0.93, y + 218, y + 343, 0.48, 0x206496);
    }
    ring(990, 4760, 156, 156, 885, 1040, 0.05, 0xffb832);
    for (let i = 0; i < 6; i++)
      ring(
        -980,
        2520,
        910 - i * 108,
        640 - i * 72,
        i * 57,
        (i + 1) * 57,
        0.87,
        0xa1cad7,
      );
    // Stadium, aquatics centre and Guomao.
    ring(-530, -7250, 1070, 835, 0, 320, 1.1, 0xf5ece1);
    ring(-530, -7250, 834, 625, 320, 330, 0.87, 0xd17460);
    ring(-530, -7250, 606, 416, 330, 335, 1, 0x8bb963);
    b.box(-1590, -7220, 665, 640, 0, 292, 0x67ccf4);
    for (const [x, z, h, w] of [
      [5350, 1590, 1780, 436],
      [4550, 1500, 1220, 413],
      [4830, 2170, 950, 315],
      [5680, 2080, 825, 354],
    ]) {
      for (let i = 0; i < 12; i++) {
        const y = (i * h) / 12,
          a = w * (h > 1500 ? 0.78 + 0.23 * Math.pow(i / 6 - 1, 2) : 1);
        b.box(x, z, a, a, y, y + h / 12, 0x5393b4);
        b.box(x, z, a + 5, a + 5, y + h / 12 - 18, y + h / 12, 0xb8dce6);
      }
    }
  } else {
    for (let i = 0; i < 470; i++) {
      const x = rand() * 4700,
        z = rand() * 10600 - 8900;
      if (
        x < 600 - (z + 3800) * 0.23 ||
        x < 1890 + (z + 1300) * 0.41 ||
        x > 4700 + (z + 1600) * 0.39
      )
        continue;
      b.strip(
        x,
        z,
        x + 60 + rand() * 160,
        z - 20,
        3,
        9 + rand() * 18,
        0xafe7ea,
      );
    }
    // Cangshan ridgeline, tapering to the alluvial plain west of Erhai.
    const line = (i: number, j: number): [number, number, number] => {
      const z = j * 760,
        edge =
          -5050 +
          Math.max(z, -11500) * 0.39 +
          Math.min(0, z + 11500) * 0.1 +
          Math.sin(z * 0.00053) * 440;
      const amp = Math.max(0, 1 - Math.abs(i - 6) / 6);
      return [
        edge - i * 760 + 280 * Math.sin(i * 37 + j * 91),
        amp * (2700 + 810 * Math.cos(j * 4 + i * 85) + 275 * Math.sin(j * 7)),
        z + 220 * Math.cos(i * 2 + j * 4),
      ];
    };
    for (let j = -46; j <= 22; j++)
      for (let i = 0; i < 12; i++) {
        const a = line(i, j),
          c = line(i + 1, j + 1);
        for (const p of [line(i + 1, j), line(i, j + 1)]) {
          const h = (a[1] + p[1] + c[1]) / 3;
          const color =
            h > 2680
              ? 0xfffced
              : h > 2080
                ? 0xaac2ae
                : h > 1300
                  ? 0x689d83
                  : pick([0x75af77, 0x87be7b, 0x6eae74]);
          for (const v of [a, p, c]) b.vertex(v, color);
        }
      }
    pagoda(-4350, -6620, 372, 10);
    pagoda(-4790, -6290, 256, 7);
    pagoda(-3830, -6680, 265, 7);
    for (const [x, z] of [
      [1800, -2600],
      [2900, -5500],
      [4600, -7700],
      [3200, 850],
      [6060, -3700],
    ]) {
      ring(x, z, 377, 136, 0, 60, 0.93, 0xfff1dc);
      for (const v of [
        [x - 150, 67, z],
        [x, 67, z],
        [x, 440, z],
      ] as const)
        b.vertex([...v], 0xfffaf0);
      b.box(x, z, 21, 24, 51, 474, 0x85624a);
    }
  }
  // Individual crossing ribs, lit archways and the palace moat bridges.
  if (!dali) {
    for (let i = 0; i < 34; i++) {
      const a = (i * 2 * Math.PI) / 34;
      const x = -530 + Math.cos(a) * 578,
        z = -7250 + Math.sin(a) * 448;
      b.box(x, z, 22, 24, 35, 330, 0x9badb7);
    }
    for (let i = -2; i <= 2; i++) {
      const x = -375 + i * 152;
      b.box(x, 2200, 98, 246, 0, 48, 0xfdf0da);
      for (const side of [-45, 45])
        b.box(x + side, 2200, 8, 246, 48, 72, 0xfdf0da);
    }
  }
  const landmarks = b.mesh(mat);
  landmarks.castShadow = true;
  scene.add(landmarks);
  // Instance the neighbourhoods to keep the draw count independent of density.
  const box = new T.BoxGeometry(),
    leaf = new T.DodecahedronGeometry(0.5),
    ridge = new T.CylinderGeometry(0.18, 0.71, 1, 4);
  ridge.rotateY(Math.PI / 4);
  const instances = new Map<T.BufferGeometry, [T.Matrix4, T.Color][]>();
  function put(
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
  ) {
    // Omit decorations here so the seeded layout elsewhere stays unchanged.
    if (dali && inOldTown(x, z)) return;
    if (!instances.has(g)) instances.set(g, []);
    instances
      .get(g)!
      .push([
        new T.Matrix4().makeScale(w, h, d).setPosition(x, y + h / 2, z),
        new T.Color(color),
      ]);
  }
  function tree(x: number, z: number) {
    const s = 74 + rand() * 91;
    put(box, x, 0, z, 23, s * 0.54, 23, 0x936544);
    put(
      leaf,
      x,
      s * 0.25,
      z,
      s,
      s * 1.32,
      s,
      pick([0x318066, 0x65a35b, 0x9cbb53, 0x429376, 0xe4bc59, 0x70b659]),
    );
  }

  for (const [x, z, r] of data.seeds) {
    if (
      !dali &&
      ((Math.abs(x + 380) < 710 && Math.abs(z - 1100) < 1020) ||
        Math.hypot(x - 990, z - 4760) < 505)
    )
      continue;
    if (!r) {
      tree(x, z);
      if (rand() < 0.42) tree(x + 93, z - 80);
      continue;
    }
    const isCore = Math.hypot(x, z) < 3100;
    const size = r * 1.84,
      w = size * (0.85 + rand() * 0.44),
      d = size * (0.66 + rand() * 0.36);
    const tall =
      !dali &&
      !isCore &&
      rand() < (Math.hypot(x - 4950, z - 1580) < 1400 ? 0.55 : 0.058);
    const h = tall
      ? 260 + rand() * 420
      : 52 + rand() * (dali ? 77 : isCore ? 78 : 136);
    const c = tall
      ? pick([0x95bdd2, 0x7eb3c5, 0xb9cdd2])
      : pick([0xfff5dd, 0xfffbef, 0xffe6c2, 0xfff1d7, 0xf1d4ae]);
    put(box, x, 0, z, w, h, d, c);
    if (tall) {
      for (let j = 1; j <= 5; j++)
        put(box, x, (h * j) / 5, z, w + 4, 13, d + 4, 0xe8f6f7);
      put(box, x, h, z, w * 0.57, 34, d * 0.7, 0xb0c1c4);
    } else if (dali || rand() < 0.16) {
      put(
        ridge,
        x,
        h,
        z,
        w * 1.12,
        42,
        d * 1.12,
        dali
          ? pick([0x647778, 0x828786, 0x526b79])
          : pick([0xd87a51, 0xe9905e, 0xd2b791]),
      );
    } else {
      put(box, x, h, z, w + 6, 10, d + 6, 0xfff7e7);
      if (rand() < 0.55)
        put(box, x + w * 0.18, h + 10, z, w * 0.32, 16, d * 0.51, 0xd7d5ca);
    }
    if (rand() < 0.37) tree(x - 91, z + 76);
  }
  const facade = new T.MeshLambertMaterial({ flatShading: true });
  for (const [g, rows] of instances) {
    const m = new T.InstancedMesh(g, facade, rows.length);
    rows.forEach(([transform, color], i) => {
      m.setMatrixAt(i, transform);
      m.setColorAt(i, color);
    });
    m.castShadow = true;
    scene.add(m);
  }
  const sun = new T.DirectionalLight(0xfff5d9, 2.05);
  sun.position.set(-16100, 23500, 12400);
  if (dali) {
    sun.position.add(new T.Vector3(-2000, 0, -9000));
    sun.target.position.set(-2000, 0, -9000);
    scene.add(sun.target);
  }
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: dali ? -33000 : -18800,
    right: dali ? 33000 : 18800,
    top: dali ? 33000 : 18800,
    bottom: dali ? -33000 : -18800,
    near: 100,
    far: 60000,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00022;
  const shadows = new T.Mesh(
    base,
    new T.ShadowMaterial({ opacity: 0.22, color: 0x35394a }),
  );
  shadows.rotation.x = -Math.PI / 2;
  if (dali) shadows.position.set(-2000, 0, -9000);
  shadows.receiveShadow = true;
  scene.add(shadows);
  const sky = new T.HemisphereLight(0xfffcf4, 0xbac5e1, 1.85);
  scene.add(sun, sky);
  // Draw road traffic between the street texture and transparent 3D scene.
  // Only the small vehicles need refreshing while the camera is stationary.
  const routes = data.routes
    .map(([x, z, u, v], i) => {
      const dx = u - x,
        dz = v - z,
        len = Math.hypot(dx, dz);
      return {
        x,
        z,
        dx,
        dz,
        len,
        offset: (i * 0.31) % 1,
        color: pick([0xef6234, 0x478eb3, 0xf5aa28, 0x268875])
          .toString(16)
          .padStart(6, "0"),
      };
    })
    .filter((r) => r.len > 0);
  function traffic(ctx: CanvasRenderingContext2D, t: number) {
    if (dali) {
      // Ripples travel with the breeze, under the hulls.
      for (let i = 0; i < 56; i++) {
        const z = -6500 + ((i * 673) % 7600);
        const x = 2700 + z * 0.14 + ((i * 355) % 1800);
        ctx.fillStyle =
          "rgba(214,255,255," + (0.27 + 0.24 * Math.sin(t / 1100 + i)) + ")";
        ctx.fillRect(x + 40 * Math.sin(t / 1700 + i), z, 105, 11);
      }
    }
    for (const { x, z, dx, dz, len, offset, color } of routes) {
      const f = ((t * 0.05) / len + offset) % 1;
      const cx = x + dx * f,
        cz = z + dz * f;
      ctx.beginPath();
      ctx.strokeStyle = "#" + color;
      ctx.lineWidth = 32;
      ctx.moveTo(cx - (dx * 18) / len, cz - (dz * 18) / len);
      ctx.lineTo(cx + (dx * 18) / len, cz + (dz * 18) / len);
      ctx.stroke();
    }
  }
  return {
    scene,
    traffic,

    dispose() {
      sun.shadow.dispose();
      scene.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.geometry.dispose();
          o.material.dispose();
          if (o instanceof T.InstancedMesh) o.dispose();
        }
      });
    },
  };
}
