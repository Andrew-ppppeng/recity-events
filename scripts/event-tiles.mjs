import { VectorTile, classifyRings } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import fs from "node:fs";
fs.mkdirSync(".cache", { recursive: true });
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const get = async (url) =>
  (
    await promisify(execFile)(
      "curl",
      ["-fsSL", "--compressed", "--max-time", "16", "--retry", "3", url],
      { encoding: "buffer", maxBuffer: 16000000 },
    )
  ).stdout;
const pattern = JSON.parse(
  fs.existsSync(".cache/planet.json")
    ? fs.readFileSync(".cache/planet.json")
    : await get("https://tiles.openfreemap.org/planet"),
).tiles[0];
for (const [city, lon, lat] of [
  ["bj", 116.395, 39.926],
  ["dl", 100.191, 25.65],
]) {
  const n = 4096,
    r = (lat * Math.PI) / 180,
    k = (40075.01669 * Math.cos(r)) / n,
    tx = ((lon + 180) / 360) * n,
    ty = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n;
  const radius = city === "dl" ? 28.25 : 17,
    north = city === "dl" ? 35.25 : 17,
    south = city === "dl" ? 17.25 : 17;
  const out = { names: [], places: [] },
    tasks = [];
  for (let x = Math.floor(tx - radius / k); x <= tx + radius / k; x++)
    for (let y = Math.floor(ty - north / k); y <= ty + south / k; y++)
      tasks.push([x, y]);
  async function run() {
    while (tasks.length) {
      const [x, y] = tasks.shift(),
        file = ".cache/atlas-" + x + "-" + y + ".pbf";
      if (!fs.existsSync(file)) {
        const raw = await get(
          pattern.replace("{z}", 12).replace("{x}", x).replace("{y}", y),
        );
        new VectorTile(new PbfReader(raw));
        fs.writeFileSync(file, raw);
      }
      const { layers } = new VectorTile(new PbfReader(fs.readFileSync(file)));
      for (const name of [
        "landcover",
        "landuse",
        "water",
        "waterway",
        "transportation",
        "transportation_name",
        "place",
      ]) {
        const layer = layers[name];
        for (let i = 0; i < (layer?.length || 0); i++) {
          const f = layer.feature(i),
            p = f.properties,
            s = p.class,
            a = f.extent;
          const g = f.loadGeometry();
          const geom =
            f.type === 3 ? classifyRings(g).map((poly) => poly[0]) : g;
          for (const ring of geom) {
            const path = ring.map((pt) => [
              Math.round((x - tx + pt.x / a) * k * 1000),
              Math.round((y - ty + pt.y / a) * k * 1000),
            ]);
            if (p.brunnel === "tunnel") continue;
            if (name === "place") {
              if (p.name) out.places.push([p.name, ...path[0]]);
              continue;
            }
            if (name === "transportation_name") {
              if (
                f.type === 2 &&
                p.name &&
                [
                  "motorway",
                  "trunk",
                  "primary",
                  "secondary",
                  "tertiary",
                ].includes(s)
              )
                out.names.push([p.name, s, path]);
              continue;
            }
            (out[name + "-" + s] ??= []).push(path);
          }
        }
      }
    }
  }
  await Promise.all([run(), run(), run()]);
  fs.writeFileSync(".cache/" + city + "-atlas.json", JSON.stringify(out));
  console.log(
    city,
    Object.entries(out)
      .map(([key, v]) => key + " " + v.length)
      .join(", "),
  );
}
