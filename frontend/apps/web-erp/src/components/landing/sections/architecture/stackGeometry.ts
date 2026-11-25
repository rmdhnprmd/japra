import { BufferAttribute, ExtrudeGeometry, Shape, ShapeGeometry } from "three";

/** Builds a chamfered octagonal-corner square 2D Shape centered at (0, 0). */
export function createChamferedRectShape(halfSize: number, chamfer: number): Shape {
  const s = halfSize;
  const c = Math.min(chamfer, s * 0.45);
  const shape = new Shape();
  shape.moveTo(-s + c, -s);
  shape.lineTo(s - c, -s);
  shape.lineTo(s, -s + c);
  shape.lineTo(s, s - c);
  shape.lineTo(s - c, s);
  shape.lineTo(-s + c, s);
  shape.lineTo(-s, s - c);
  shape.lineTo(-s, -s + c);
  shape.closePath();
  return shape;
}

/**
 * Creates a machined, beveled horizontal deck slab centered vertically around y = 0.
 * Top face rests at y = +thickness/2 + bevelThickness.
 */
export function createBeveledDeckGeometry(
  halfSize: number,
  chamfer: number,
  coreDepth: number,
  bevelThickness: number,
  bevelSize: number,
): ExtrudeGeometry {
  const shape = createChamferedRectShape(halfSize - bevelSize, chamfer);
  const geo = new ExtrudeGeometry(shape, {
    depth: coreDepth,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize,
    bevelThickness,
  });
  geo.rotateX(Math.PI / 2);
  geo.translate(0, coreDepth * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a flush horizontal chamfered top plate with normalized [0, 1] UVs
 * for crisp procedural Swiss blueprint surface textures.
 */
export function createDeckPlateGeometry(halfSize: number, chamfer: number): ShapeGeometry {
  const shape = createChamferedRectShape(halfSize, chamfer);
  const geo = new ShapeGeometry(shape, 1);
  const pos = geo.attributes.position as BufferAttribute;
  const uvs = new Float32Array(pos.count * 2);
  const span = halfSize * 2;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uvs[i * 2] = (x + halfSize) / span;
    uvs[i * 2 + 1] = (y + halfSize) / span;
  }

  geo.setAttribute("uv", new BufferAttribute(uvs, 2));
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

