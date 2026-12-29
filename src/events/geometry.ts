import * as T from "three";
import earcut from "earcut";

type Vertex = [number, number, number];

export function rect(x: number, z: number, width: number, depth: number) {
  const left = x - width / 2,
    right = x + width / 2;
  const top = z - depth / 2,
    bottom = z + depth / 2;
  return [left, top, right, top, right, bottom, left, bottom];
}

// Draw the static landmark faces in one mesh, using per-vertex colors.
export class Batch {
  private positions: number[] = [];
  private colors: number[] = [];
  private color = new T.Color();

  vertex([x, y, z]: Vertex, color: number) {
    this.positions.push(x, y, z);
    const { r, g, b } = this.color.setHex(color);
    this.colors.push(r, g, b);
  }

  private quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: number) {
    for (const v of [a, b, c, a, c, d]) this.vertex(v, color);
  }

  flat(p: number[], y: number, color: number) {
    const indices =
      p.length === 8 && p[0] === p[6] && p[1] === p[3]
        ? [0, 1, 2, 2, 3, 0]
        : earcut(p);
    for (const i of indices) this.vertex([p[2 * i], y, p[2 * i + 1]], color);
  }

  sides(p: number[], q: number[], y: number, h: number, color: number) {
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2)
      this.quad(
        [p[j], y, p[j + 1]],
        [p[i], y, p[i + 1]],
        [q[i], h, q[i + 1]],
        [q[j], h, q[j + 1]],
        color,
      );
  }

  box(
    x: number,
    z: number,
    w: number,
    d: number,
    y: number,
    h: number,
    color: number,
  ) {
    const p = rect(x, z, w, d);
    this.sides(p, p, y, h, color);
    this.flat(p, h, color);
  }

  strip(
    x: number,
    z: number,
    X: number,
    Z: number,
    y: number,
    w: number,
    color: number,
  ) {
    const length = Math.hypot(X - x, Z - z) || 1;
    const dx = ((Z - z) * w) / (2 * length);
    const dz = ((x - X) * w) / (2 * length);
    this.quad(
      [x - dx, y, z - dz],
      [X - dx, y, Z - dz],
      [X + dx, y, Z + dz],
      [x + dx, y, z + dz],
      color,
    );
  }

  mesh(material: T.Material) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute(
      "position",
      new T.Float32BufferAttribute(this.positions, 3),
    );
    geometry.setAttribute(
      "color",
      new T.Float32BufferAttribute(this.colors, 3),
    );
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}
