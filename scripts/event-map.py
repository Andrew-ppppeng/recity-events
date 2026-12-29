"""Bake the two OpenFreeMap extracts to offline street textures and scenery seeds."""

from pathlib import Path
import json, random, math, re
from PIL import Image, ImageDraw
import numpy as np
from scipy.ndimage import distance_transform_edt

out = Path("public/events")
out.mkdir(exist_ok=True)


def road_names(lines, cx, cz, span):
    # Sample the named centre lines, discarding sharp bends and duplicate tiles.
    candidates = {}
    for title, category, path in lines:
        if (
            len(path) < 2
            or not re.search(r"[路道街线环速桥巷]$", title)
            or len(title) > 11
        ):
            continue
        rank = (
            1
            if re.search(
                "长安街|[二三四五]环|大丽线|环海[东西]路|大凤路|苍山大道", title
            )
            else {
                "motorway": 2,
                "trunk": 2,
                "primary": 3,
                "secondary": 4,
                "tertiary": 5,
            }[category]
        )
        coords = np.asarray(path)
        dist = np.r_[0, np.cumsum(np.hypot(*np.diff(coords, axis=0).T))]
        length = dist[-1]
        if length < 115:
            continue
        for off in range(max(1, round(length / 440))):
            mid = (off + 0.5) * length / max(1, round(length / 440))
            x, z = [round(np.interp(mid, dist, axis)) for axis in coords.T]
            if max(abs(x - cx), abs(z - cz)) > span / 2 - 60:
                continue
            for radius in [950, 460, 225, 95, 50]:
                start, end = max(0, mid - radius), min(length, mid + radius)
                a, b = np.array(
                    [np.interp([start, end], dist, axis) for axis in coords.T]
                ).T
                dx, dz = b - a
                size = math.hypot(dx, dz)
                if (
                    size < 0.97 * (end - start)
                    or abs(dx * (z - a[1]) - dz * (x - a[0]))
                    > max(16, size * 0.044) * size
                ):
                    continue
                key = title, round(x / 245), round(z / 245)
                row = (rank, round(size), x, z, round(math.atan2(dz, dx), 3), title)
                if key not in candidates or candidates[key][1] < size:
                    candidates[key] = row
                break
    return sorted(candidates.values(), key=lambda r: (r[0], -r[1], r[5], r[2], r[3]))


def draw_city(city):
    data = json.loads(Path(f".cache/{city}-atlas.json").read_text(encoding="utf8"))
    dali = city == "dl"
    N = 4096
    span, cx, cz = (52500, -2000, -9000) if dali else (34000, 0, 0)
    scale = N / span
    rng = random.Random(47)
    color = {
        0: "#92c590" if dali else "#e0d6c3",
        1: "#ebdcca",
        2: "#85c183",
        3: "#459fc0",
        4: "#fff9e9",
        5: "#cebfa7",
        6: "#c5d78a",
        7: "#a2d88a",
        8: "#62ae82",
        9: "#f6e3bf",
    }
    im = Image.new("P", (N, N), 0)
    im.putpalette([int(c[i : i + 2], 16) for c in color.values() for i in (1, 3, 5)])
    d = ImageDraw.Draw(im)

    def paths(k):
        for line in data.get(k, []):
            yield [
                (round(N / 2 + (x - cx) * scale), round(N / 2 + (y - cz) * scale))
                for x, y in line
            ]

    def fill(keys, c):
        for key in keys.split():
            for p in paths(key):
                if len(p) > 2:
                    d.polygon(p, c)

    fill("landcover-farmland", 6)
    fill(
        "landuse-residential landuse-school landuse-commercial landuse-industrial landuse-hospital landuse-retail landuse-university",
        1,
    )
    fill("landcover-wood", 8 if dali else 2)
    fill("landcover-grass landuse-zoo landuse-pitch", 7)
    if not dali:
        for x, y, w, h in [
            (-380, 1060, 1440, 2020),
            (990, 4930, 1840, 1850),
            (6220, -2530, 2070, 2620),
            (-625, -7300, 1350, 1850),
        ]:
            d.rounded_rectangle(
                [
                    N / 2 + (x - w / 2) * scale,
                    N / 2 + (y - h / 2) * scale,
                    N / 2 + (x + w / 2) * scale,
                    N / 2 + (y + h / 2) * scale,
                ],
                20,
                7,
            )
    for key in ["waterway-canal", "waterway-river"]:
        for p in paths(key):
            d.line(p, 3, 9, joint="curve")
    fill("water-pond water-lake water-river", 3)
    routes = []
    widths = {
        "minor": 32,
        "tertiary": 51,
        "secondary": 72,
        "primary": 96,
        "trunk": 93,
        "motorway": 90,
    }
    for edge in [True, False]:
        for k, w in widths.items():
            for p in paths("transportation-" + k):
                if k == "minor" and not dali:
                    continue
                d.line(
                    p,
                    5 if edge else 4,
                    round(w * scale) + (3 if edge else 0),
                    joint="curve",
                )
                if not edge and w >= 70:
                    for a, b in zip(p, p[1:]):
                        if math.dist(a, b) > 26 and rng.random() < (
                            0.62 if dali else 0.17
                        ):
                            routes.append(
                                [
                                    round((v - N / 2) / scale) + offset
                                    for v, offset in zip((*a, *b), (cx, cz, cx, cz))
                                ]
                            )
    arr = np.asarray(im)
    # Keep buildings away from roads and water. Sizes are deliberately exaggerated.
    mask = (arr == 1) if dali else ((arr == 1) | (arr == 0))
    dist = distance_transform_edt(mask).astype("float32") / scale
    seeds = []
    for x in range(
        -27100 if dali else -15200, 23100 if dali else 15200, 195 if dali else 232
    ):
        for z in range(
            -34000 if dali else -15200, 16100 if dali else 15200, 195 if dali else 214
        ):
            u, v = x + rng.randint(-30, 30), z + rng.randint(-28, 28)
            i, j = round(N / 2 + (u - cx) * scale), round(N / 2 + (v - cz) * scale)
            c = int(arr[j, i])
            r = rng.random()
            if dali and c == 1 and dist[j, i] > 21:
                seeds.append([u, v, max(42, min(88, int(dist[j, i])))])
                continue
            if c in (3, 4, 5):
                continue
            if c in (2, 6, 7, 8) or (dali and c == 0):
                if r < (0.045 if dali and c != 7 else 0.72):
                    seeds.append([u, v, 0])
            elif dist[j, i] > 40 and r < 0.89:
                seeds.append([u, v, min(94, int(dist[j, i]))])
            elif r < 0.31:
                seeds.append([u, v, 0])
    # Bake shorelines, arterial roads and lane medians from the same vector paths.
    rgb = im.convert("RGB")
    coast = distance_transform_edt(arr == 3)
    for band, shade in [
        (90, "#4fb2c8"),
        (31, "#62c5cc"),
        (9, "#88d8d4"),
        (2, "#c0ede2"),
    ]:
        rgb.paste(shade, mask=Image.fromarray((coast > 0) & (coast <= band)))
    pen = ImageDraw.Draw(rgb)
    for k in ["primary", "trunk", "motorway"]:
        for points in paths("transportation-" + k):
            pen.line(points, "#ffdb96", 5 if dali else 7, joint="curve")
            pen.line(points, "#fff3cc", 1 if dali else 2, joint="curve")
    roads = road_names(data["names"], cx, cz, span)
    print(city, "roads", len(roads), len(set(r[-1] for r in roads)))
    (out / f"{city}-roads.json").write_text(
        json.dumps(roads, separators=(",", ":"), ensure_ascii=False), encoding="utf8"
    )
    rgb.save(out / f"{city}.webp", quality=90, method=5)
    im.resize((760, 760)).convert("RGB").save(f".cache/{city}.png")
    print(city, len(seeds), len(routes))
    (out / f"{city}.json").write_text(
        json.dumps(dict(seeds=seeds, routes=routes), separators=(",", ":"))
    )


for key in ["bj", "dl"]:
    draw_city(key)
