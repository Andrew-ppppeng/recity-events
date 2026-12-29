import { groups } from "./data";
import {
  useRef,
  useState,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  type CSSProperties,
} from "react";
import * as T from "three";
import { Minus, Plus, Scan, Navigation2, Pause, Play } from "lucide-react";
import { buildScene, type MapData } from "./scene";
import { point, type Activity, type City } from "./data";
import { symbols } from "./symbols";

const clamp = (n: number, l: number, h: number) => Math.max(l, Math.min(h, n));
function overview(city: City, w: number, h: number) {
  const dali = city === "dl";
  return {
    x: dali ? -2600 : 0,
    z: dali ? -9700 : -1510,
    yaw: dali ? 0.192 : 0.2,
    tilt: 0.71,
    scale: Math.min(
      w / (dali ? 20400 : w < 640 ? 14800 : 21200),
      dali ? Math.max(0.007, (h - 160) / 28800) : h / 14800,
    ),
  };
}
type View = ReturnType<typeof overview>;
function project(v: View, x: number, z: number) {
  const c = Math.cos(v.yaw),
    s = Math.sin(v.yaw);
  return [
    ((x - v.x) * c - (z - v.z) * s) * v.scale,
    ((x - v.x) * s + (z - v.z) * c) * v.scale * v.tilt,
  ];
}
function delta(v: View, x: number, y: number) {
  const c = Math.cos(v.yaw),
    s = Math.sin(v.yaw);
  return [
    (x * c + (y / v.tilt) * s) / v.scale,
    (-x * s + (y / v.tilt) * c) / v.scale,
  ];
}
// Inside the old town, east of Bo'ai Road and south of Yu'er Road.
const oldTown = [-3000, -5260] as const;
const labels: Record<City, [string, number, number][]> = {
  bj: [
    ["故宫", -390, 2090],
    ["国贸", 5200, 2740],
    ["天坛", 1000, 5520],
    ["奥林匹克公园", -560, -6420],
    ["朝阳公园", 6500, -1720],
    ["海淀区", -7390, -3410],
    ["西城区", -3300, 1720],
    ["东城区", 2050, 760],
    ["朝阳区", 8800, 540],
  ],
  dl: [
    ["银桥", -6959, -12237],
    ["喜洲", -6077, -22689],
    ["周城", -8654, -27728],
    ["湾桥", -6914, -16619],
    ["洱 海", 3650, -3120],
    ["苍 山", -8900, -4300],
    ["大理古城", ...oldTown],
    ["崇圣寺三塔", -4600, -5750],
    ["下关", 1830, 8430],
    ["才村", -140, -6510],
    ["海东镇", 6376, -7470],
    ["双廊", 177, -29536],
  ],
};
function mapController(
  el: HTMLDivElement,
  city: City,
  fail: () => void,
  setGrid: (size: number) => void,
  onBlankTap: () => boolean,
) {
  const canvas = el.querySelector<HTMLCanvasElement>(".world")!,
    traffic = el.querySelector<HTMLCanvasElement>(".traffic")!,
    ctx = traffic.getContext("2d")!,
    ratio = Math.min(devicePixelRatio, 1.6),
    back = el.querySelector("img")!;
  let w = el.clientWidth,
    h = el.clientHeight,
    v = overview(city, w, h),
    goal = { ...v },
    auto = true;
  let renderer: T.WebGLRenderer | undefined,
    world: ReturnType<typeof buildScene> | undefined;
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 110000);
  const controller = new AbortController(),
    signal = controller.signal;
  let flatMode = false;
  function fit() {
    const view = overview(city, w, h);
    if (flatMode) {
      if (city === "dl") view.scale *= view.tilt;
      view.tilt = 1;
    }
    return view;
  }
  let elapsed = 0,
    frame = 0,
    dirty = true,
    last = -Infinity,
    stopped = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const invalidate = () => {
    dirty = true;
  };
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    fetch("/events/" + city + ".json", { signal })
      .then((r) => r.json())
      .then((data: MapData) => {
        if (signal.aborted) return;
        world = buildScene(city, data);

        invalidate();
      })
      .catch(() => {
        if (!signal.aborted) fail();
      });
  } catch {
    fail();
  }
  const resize = new ResizeObserver(() => {
    w = el.clientWidth;
    h = el.clientHeight;
    if (!w || !h) return;
    renderer?.setSize(w, h, false);
    traffic.width = Math.round(w * ratio);
    traffic.height = Math.round(h * ratio);
    if (auto) goal = fit();
    invalidate();
  });
  resize.observe(el);
  function zoom(f: number, x = 0, y = 0) {
    auto = false;
    const old = delta(goal, x, y);
    goal.scale = clamp(goal.scale * f, overview(city, w, h).scale * 0.77, 0.33);
    const n = delta(goal, x, y);
    goal.x += old[0] - n[0];
    goal.z += old[1] - n[1];
  }
  function home() {
    auto = true;
    goal = fit();
  }
  function focus(e: Activity) {
    const [x, z] = point(e);
    auto = false;
    goal = {
      ...goal,
      x,
      z,
      scale: Math.max(
        goal.scale,
        Math.min(0.16, Math.max(0.115, h / 6500, w / 4800)),
      ),
    };
  }
  function at(e: MouseEvent) {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left - w / 2, e.clientY - r.top - h / 2] as const;
  }
  const opts = { signal };
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      zoom(Math.exp(-clamp(e.deltaY, -210, 210) * 0.0019), ...at(e));
    },
    { signal, passive: false },
  );
  canvas.addEventListener("contextmenu", (e) => e.preventDefault(), opts);
  canvas.addEventListener("dblclick", (e) => zoom(1.8, ...at(e)), opts);
  const pointers = new Map<number, PointerEvent>();
  let tap: PointerEvent | undefined;
  const withinTap = (e: PointerEvent) =>
    tap?.pointerId === e.pointerId &&
    Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) <= 6;
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      tap =
        pointers.size === 1 && e.button === 0 && e.isPrimary ? e : undefined;
    },
    opts,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (withinTap(e) && onBlankTap()) {
        // A tap can also dismiss a card midway through its focus animation.
        auto = false;
        goal = { ...v };
      }
    },
    opts,
  );
  canvas.addEventListener(
    "lostpointercapture",
    (e) => {
      pointers.delete(e.pointerId);
      if (tap?.pointerId === e.pointerId) tap = undefined;
    },
    opts,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const prev = pointers.get(e.pointerId);
      if (!prev) return;
      if (!withinTap(e)) tap = undefined;
      pointers.set(e.pointerId, e);
      auto = false;
      if (pointers.size === 2) {
        const other = [...pointers.values()].find(
          (p) => p.pointerId !== e.pointerId,
        )!;
        const dist = (a: PointerEvent) =>
          Math.max(
            1,
            Math.hypot(a.clientX - other.clientX, a.clientY - other.clientY),
          );
        zoom(dist(e) / dist(prev));
        return;
      }
      const dx = e.clientX - prev.clientX,
        dy = e.clientY - prev.clientY;
      if (e.buttons === 2) goal.yaw -= dx * 0.006;
      else {
        const [x, z] = delta(goal, dx, dy);
        goal.x -= x;
        goal.z -= z;
      }
    },
    opts,
  );
  const compass = el.querySelector<HTMLElement>(".needle")!;
  // Separate text layer keeps road names legible at any zoom, even without WebGL.
  type Road = [number, number, number, number, number, string];
  let roads: Road[] = [];
  const roadLayer = el.querySelector<HTMLElement>(".roads")!;
  const roadNodes: HTMLSpanElement[] = [];
  fetch("/events/" + city + "-roads.json", { signal })
    .then((r) => r.json())
    .then((rows: Road[]) => {
      if (!signal.aborted) {
        roads = rows;
        invalidate();
      }
    })
    .catch(() => {});
  function labelRoads(taken: number[][], small: boolean) {
    const placed: number[][] = [],
      names = new Set<string>();
    const limit = clamp(Math.round((w * h) / (small ? 29000 : 47000)), 4, 30);
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw);
    const maxRank = v.scale < 0.032 ? 3 : v.scale < 0.064 ? 4 : 5;
    for (const [rank, length, rx, rz, angle, title] of roads) {
      if (rank > maxRank || placed.length >= limit) break;
      const x = ((rx - v.x) * c - (rz - v.z) * s) * v.scale + w / 2;
      if (x < 14 || x > w - 14) continue;
      const y = ((rx - v.x) * s + (rz - v.z) * c) * v.scale * v.tilt + h / 2;
      if (y < (small ? 80 : 100) || y > h - 45) continue;
      const key = title.replace(
        /([东西南北][二三四五]环)[东西南北中]路$/,
        "$1",
      );
      if (names.has(key) || title.includes("辅路")) continue;
      const dir = angle + v.yaw,
        dx = Math.cos(dir),
        dy = Math.sin(dir) * v.tilt;
      const len = title.length * (small ? 11 : 12) + 6;
      if (
        length * v.scale * Math.hypot(dx, dy) <
        len * (rank <= 2 && city === "dl" ? 0.21 : rank <= 2 ? 0.38 : 0.67)
      )
        continue;
      // Keep text upright along north-south roads.
      const vertical = Math.abs(dy) > Math.abs(dx) * 1.42;
      const theta = Math.atan(dy / (dx || 1e-9));
      const rot = vertical ? theta - (Math.sign(theta) * Math.PI) / 2 : theta;
      const halfW =
        (Math.abs(Math.cos(theta)) * len + Math.abs(Math.sin(theta)) * 16) / 2 +
        4;
      const halfH =
        (Math.abs(Math.sin(theta)) * len + Math.abs(Math.cos(theta)) * 16) / 2 +
        4;
      if (
        x - halfW < 6 ||
        x + halfW > w - 6 ||
        y - halfH < (small ? 66 : 84) ||
        y + halfH > h - 46 ||
        (x + halfW > w - 76 && y + halfH > h - 293) ||
        (x - halfW < (city === "dl" ? 230 : 104) && y + halfH > h - 101)
      )
        continue;
      if (
        taken.some(
          ([a, b, r, height = r]) =>
            Math.abs(x - a) < r + halfW + 2 &&
            Math.abs(y - b) < Math.min(28, height) + halfH + 3,
        )
      )
        continue;
      if (
        placed.some(
          ([a, b, hw, hh]) =>
            Math.abs(x - a) < hw + halfW + (small ? 24 : 46) &&
            Math.abs(y - b) < hh + halfH + (small ? 20 : 35),
        )
      )
        continue;
      let node = roadNodes[placed.length];
      if (!node) {
        node = document.createElement("span");
        roadLayer.append(node);
        roadNodes.push(node);
      }
      if (node.textContent !== title) node.textContent = title;
      node.hidden = false;
      node.style.writingMode = vertical ? "vertical-rl" : "horizontal-tb";
      node.style.transform =
        "translate3d(" +
        x +
        "px," +
        y +
        "px,0) translate(-50%,-50%) rotate(" +
        rot +
        "rad)";
      placed.push([x, y, halfW, halfH]);
      names.add(key);
    }
    for (let i = placed.length; i < roadNodes.length; i++)
      roadNodes[i].hidden = true;
  }
  let prevGrid = -1;
  function layout() {
    // Keep clusters roughly a finger-width apart, regardless of screen size.
    const grid =
      v.scale < 0.105
        ? Math.ceil((w < 640 ? 85 : 119) / (v.scale * 250)) * 250
        : 0;
    const ruler = el.querySelector<HTMLElement>(".ruler")!;
    const unit =
      [5000, 2000, 1000, 500, 250, 100].find((n) => n * v.scale < 82) ?? 100;
    ruler.style.width = unit * v.scale + "px";
    ruler.textContent = unit >= 1000 ? unit / 1000 + " km" : unit + " m";
    if (grid !== prevGrid) {
      prevGrid = grid;
      setGrid(grid);
    }
    const taken: number[][] = [];
    const stems = new Map<string, HTMLElement>();
    for (const s of el.querySelectorAll<HTMLElement>("[data-stem]")) {
      stems.set(s.dataset.stem!, s);
      s.style.visibility = "hidden";
    }
    const small = matchMedia(
      "(max-width:760px), (max-width:960px) and (orientation:portrait)",
    ).matches;
    const nodes = [...el.querySelectorAll<HTMLElement>("[data-x]")];
    if (city === "dl" && !el.querySelector(".selected-pin")) {
      const priority = (p: HTMLElement) =>
        p.classList.contains("hot") ? 0 : p.classList.contains("town") ? 1 : 2;
      nodes.sort((a, b) => priority(a) - priority(b));
    }
    for (const p of nodes) {
      const [a, b] = project(v, Number(p.dataset.x), Number(p.dataset.z));
      const x = a + w / 2,
        y = b + h / 2;
      const landmark = p.classList.contains("district");
      let ok = false;
      const r = landmark
        ? Math.max(
            p.classList.contains("town") ? 29 : 20,
            (p.textContent?.length ?? 0) * 7,
          )
        : small
          ? 19
          : 24;
      const dy = landmark
        ? 0
        : p.classList.contains("selected-pin")
          ? 36
          : small
            ? 24
            : 31;
      const positions = [[0, 0]];
      if (!landmark && city === "dl" && y < 80 + dy) {
        const offset = 84 + dy - y;
        positions.push([0, offset], [-56, offset], [56, offset]);
      }
      if (landmark && p.classList.contains("town"))
        positions.push([0, 23], [0, -23]);
      if (!landmark)
        for (const k of grid && !p.classList.contains("hot")
          ? [1]
          : [1, 2, 3]) {
          const d = k * (2 * r + 4);
          positions.push(
            [d, 0],
            [-d, 0],
            [0, -d],
            [0, d],
            [d, -d],
            [-d, -d],
            [d, d],
            [-d, d],
          );
          if (k > 1)
            positions.push(
              [d, -d / k],
              [-d, d / k],
              [-d, -d / k],
              [d, d / k],
              [d / k, -d],
              [-d / k, d],
              [d / k, d],
              [-d / k, -d],
            );
        }
      if (x >= -10 && x < w + 10 && y > 0 && y < h + 15)
        for (const [ox, oy] of positions) {
          const px = x + ox,
            py = y - dy + oy;
          if (
            px < r ||
            px > w - r - (landmark ? 0 : 8) ||
            py < (small ? 79 : 100) ||
            py > h - (small ? 64 : 42) ||
            (px > w - (small ? 70 : 92) && py > h - (small ? 308 : 303)) ||
            (px < (city === "dl" ? 246 : small ? 0 : 118) && py > h - 109)
          )
            continue;
          if (
            taken.some(
              ([x0, y0, r0]) =>
                Math.abs(px - x0) < r + r0 &&
                Math.abs(py - y0) < (landmark ? 38 : 2 * r + 2),
            )
          )
            continue;
          if (p.classList.contains("selected-pin")) {
            taken.push([px, py - 55, 70]);
          }
          taken.push([px, py, r, landmark ? 14 : r]);
          p.style.transform = "translate3d(" + px + "px," + py + "px,0)";
          if (!landmark) {
            const stem = stems.get(p.dataset.key!)!;
            stem.style.left = px + "px";
            stem.style.top = py + "px";
            stem.style.visibility = "visible";
            p.style.setProperty("--tip", clamp(px, 111, w - 111) - px + "px");
            stem.style.height = Math.hypot(ox, dy - oy) + "px";
            stem.style.transform = "rotate(" + Math.atan2(ox, dy - oy) + "rad)";
          }
          ok = true;
          break;
        }
      p.style.visibility = ok ? "visible" : "hidden";
    }
    compass.style.transform = "rotate(" + v.yaw + "rad)";
    labelRoads(taken, small);
    const s = v.scale * (city === "dl" ? 52500 : 34000);
    back.style.transform =
      "translate(-50%,-50%) scaleY(" +
      v.tilt +
      ") rotate(" +
      v.yaw +
      "rad) translate(" +
      ((city === "dl" ? -2000 : 0) - v.x) * v.scale +
      "px," +
      ((city === "dl" ? -9000 : 0) - v.z) * v.scale +
      "px) scale(" +
      s / 4096 +
      ")";
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tick(t: number) {
    frame = requestAnimationFrame(tick);
    if (!w || !h) return;
    const edge = (city === "dl" ? 26250 : 17000) - 300;
    const halfWidth = Math.min(10600, w / (2 * goal.scale)),
      halfHeight = Math.min(12100, h / (2 * goal.scale * goal.tilt));
    goal.x =
      (city === "dl" ? -2000 : 0) +
      clamp(
        goal.x + (city === "dl" ? 2000 : 0),
        halfWidth - edge,
        edge - halfWidth,
      );
    goal.z =
      (city === "dl" ? -9000 : 0) +
      clamp(
        goal.z + (city === "dl" ? 9000 : 0),
        halfHeight - edge,
        edge - halfHeight,
      );
    let moving = false;
    for (const k of Object.keys(goal) as (keyof View)[]) {
      const diff = goal[k] - v[k];
      if (!diff) continue;
      v[k] =
        Math.abs(diff) < (k === "x" || k === "z" ? 0.65 : 0.00005) || reduce
          ? goal[k]
          : v[k] + diff * 0.21;
      moving = true;
    }
    if (moving || dirty) layout();
    if (world && (moving || dirty || (!stopped && t - last > 65))) {
      if (!stopped) elapsed += Math.min(t - last, 120);
      last = t;
      ctx.resetTransform();
      ctx.clearRect(0, 0, traffic.width, traffic.height);
      ctx.translate((w * ratio) / 2, (h * ratio) / 2);
      ctx.scale(v.scale * ratio, v.scale * ratio * v.tilt);
      ctx.rotate(v.yaw);
      ctx.translate(-v.x, -v.z);
      ctx.lineCap = "round";
      world.traffic(ctx, elapsed);
    }
    if (world && renderer && (moving || dirty)) {
      const dx = w / 2 / v.scale,
        dy = h / 2 / v.scale,
        d = 48000 * Math.sqrt(1 - v.tilt * v.tilt);
      Object.assign(cam, { left: -dx, right: dx, top: dy, bottom: -dy });
      cam.position.set(
        v.x + d * Math.sin(v.yaw),
        48000 * v.tilt,
        v.z + d * Math.cos(v.yaw),
      );
      cam.up.set(-Math.sin(v.yaw), 0, -Math.cos(v.yaw));
      cam.lookAt(v.x, 0, v.z);
      cam.updateProjectionMatrix();
      renderer.render(world.scene, cam);
      last = t;
    }
    dirty = false;
  }
  frame = requestAnimationFrame(tick);
  return {
    home,
    focus,
    zoom,
    invalidate,
    north() {
      goal.yaw = 0;
      auto = false;
    },
    flat(on: boolean) {
      flatMode = on;
      if (auto) goal = fit();
      else goal.tilt = on ? 1 : 0.71;
    },
    pause(on: boolean) {
      stopped = on;
    },
    dispose() {
      controller.abort();
      roadLayer.replaceChildren();
      resize.disconnect();
      cancelAnimationFrame(frame);
      world?.dispose();
      renderer?.dispose();
      renderer?.forceContextLoss();
    },
  };
}
export function EventMap({
  city,
  items,
  active,
  hover,
  select,
  group,
  dismissCards,
  onHome,
  isolated,
  reset,
}: {
  city: City;
  items: Activity[];
  active?: Activity;
  hover: string;
  select: (e: Activity) => void;
  isolated: boolean;
  group: (events: Activity[]) => void;
  dismissCards: () => void;
  onHome: () => void;
  reset: number;
}) {
  const ref = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof mapController> | null>(null);
  const [grid, setGrid] = useState(0);
  const [flat, setFlat] = useState(false),
    [fallback, setFallback] = useState(false),
    [pause, setPause] = useState(
      matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  const keepViewOnDismiss = useRef(false);
  const onBlankTap = useEffectEvent(() => {
    keepViewOnDismiss.current = !!active || isolated;
    dismissCards();
    return keepViewOnDismiss.current;
  });
  useLayoutEffect(() => {
    const m = mapController(
      ref.current!,
      city,
      () => setFallback(true),
      setGrid,
      onBlankTap,
    );
    engine.current = m;
    return m.dispose;
  }, [city]);
  useEffect(() => {
    const keepView = keepViewOnDismiss.current;
    keepViewOnDismiss.current = false;
    if (active) engine.current?.focus(active);
    else if (isolated && items[0]) engine.current?.focus(items[0]);
    else if (!keepView) engine.current?.home();
  }, [active, reset, isolated]);
  useLayoutEffect(
    () => engine.current?.invalidate(),
    [items, hover, grid, active],
  );
  const ordered = [...items].sort(
    (a, b) =>
      Number(b === active) - Number(a === active) ||
      Number(b.id === hover) - Number(a.id === hover),
  );
  const pins = isolated
    ? ordered.map((e) => [e])
    : groups(ordered, items.length > (city === "bj" ? 30 : 78) ? grid : 0);
  if (active && !isolated && pins[0]?.[0] === active && pins[0].length > 1) {
    const [, ...rest] = pins[0];
    pins.splice(0, 1, [active], rest);
  }
  return (
    <div
      ref={ref}
      className="map"
      style={
        {
          "--atlas": "url(/events/" + city + ".webp)",
        } as CSSProperties
      }
    >
      <img aria-hidden src={"/events/" + city + ".webp"} alt="" />
      <canvas className="traffic" aria-hidden="true" />
      <canvas
        className="world"
        aria-label="活动地图，拖动平移，滚轮缩放，右键旋转"
      />
      {pins.map(([e]) => (
        <i
          key={"stem" + e.id}
          data-stem={e.id}
          style={{ "--c": symbols[e.kind].color } as CSSProperties}
        />
      ))}
      {pins.map((members) => {
        const e = members[0],
          count = members.length;
        const label =
          count > 1 && e !== active && hover !== e.id
            ? e.venue + "附近 · " + count + " 项活动"
            : e.title;
        const [x, z] = point(e),
          { Icon, color } = symbols[e.kind];
        return (
          <button
            aria-label={label}
            key={e.id}
            data-key={e.id}
            data-x={x}
            data-z={z}
            style={{ "--c": color } as CSSProperties}
            className={
              "marker " +
              (e === active ? "selected-pin " : "") +
              (e === active || hover === e.id ? "hot" : "")
            }
            onClick={() => (count > 1 ? group(members) : select(e))}
          >
            <span>
              <Icon size={20} />
            </span>
            {count > 1 && <small>{count}</small>}
            <b>{label}</b>
          </button>
        );
      })}
      {labels[city].map(([name, x, z]) => (
        <div
          className={
            city === "dl" && ["银桥", "喜洲", "周城"].includes(name)
              ? "district town"
              : "district"
          }
          key={name}
          data-x={x}
          data-z={z}
        >
          {name}
        </div>
      ))}
      <div className="roads" aria-hidden="true" />
      <div className="ruler" aria-hidden="true" />
      <div className="tools">
        <button title="恢复正北" onClick={() => engine.current?.north()}>
          <span className="needle">
            <Navigation2 size={21} fill="currentColor" />
          </span>
        </button>
        <div>
          <button title="放大地图" onClick={() => engine.current?.zoom(1.4)}>
            <Plus />
          </button>
          <button title="缩小地图" onClick={() => engine.current?.zoom(0.71)}>
            <Minus />
          </button>
        </div>
        <div>
          <button
            title="切换俯视和立体视角"
            onClick={() => {
              engine.current?.flat(!flat);
              setFlat(!flat);
            }}
          >
            {flat ? "3D" : "2D"}
          </button>
          <button
            title="全城视角"
            onClick={() => {
              engine.current?.home();
              onHome();
            }}
          >
            <Scan />
          </button>
        </div>
      </div>
      <div className="attribution">
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{" "}
        ·{" "}
        <a href="https://openmaptiles.org/" target="_blank" rel="noreferrer">
          OpenMapTiles
        </a>{" "}
        ·{" "}
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap
        </a>
      </div>
      {!fallback ? (
        <button
          className="motion"
          title={pause ? "启动车流" : "暂停车流"}
          onClick={() => {
            engine.current?.pause(!pause);
            setPause(!pause);
          }}
        >
          {pause ? <Play /> : <Pause />}车流
        </button>
      ) : (
        <small className="motion">平面地图</small>
      )}
    </div>
  );
}
