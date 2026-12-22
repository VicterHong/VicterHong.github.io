import {
  BufferGeometry, CircleGeometry, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry,
  Mesh, Object3D, TorusGeometry, Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createSurfaces } from './materials.js';

const halfTurn = Math.PI;
const round = value => Math.sign(value) * Math.abs(value) ** .55;

function arc(reach, radius, thickness, depth, offset = 0) {
  const vertices = [];
  const indices = [];
  const coordinates = [];
  const steps = 88;
  const sides = 24;
  for (let along = 0; along <= steps; along++) {
    const angle = (along / steps * 2 - 1) * reach;
    const taper = 1 - .53 * Math.abs(angle / 1.68) ** 3;
    for (let edge = 0; edge <= sides; edge++) {
      const phase = edge / sides * 2 * halfTurn;
      const height = radius + thickness * round(Math.cos(phase));
      vertices.push(
        (1.67 + height) * Math.sin(angle),
        .31 + (1.77 + height) * Math.cos(angle),
        taper * (offset + depth * round(Math.sin(phase))),
      );
      coordinates.push(along / steps, edge / sides);
      if (!along || !edge) continue;
      const current = along * (sides + 1) + edge;
      const back = current - sides - 1;
      indices.push(back - 1, current, back, back - 1, current - 1, current);
    }
  }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  shape.setAttribute('uv', new Float32BufferAttribute(coordinates, 2));
  shape.setIndex(indices);
  shape.computeVertexNormals();
  return shape;
}

function turned(points) {
  return new LatheGeometry(points.map(pair => new Vector2(...pair)), 96).rotateX(halfTurn / 2);
}

function earpad() {
  const shape = turned([
    [.49, -.08], [.48, -.17], [.46, -.35], [.47, -.46], [.5, -.52],
    [.55, -.565], [.63, -.59], [.74, -.6], [.83, -.59], [.9, -.56],
    [.95, -.51], [.977, -.44], [.98, -.33], [.97, -.22], [.945, -.15],
    [.91, -.11], [.86, -.085], [.49, -.08],
  ]);
  const positions = shape.getAttribute('position');
  for (let index = 0; index < positions.count; index++) {
    const horizontal = positions.getX(index);
    const vertical = positions.getY(index);
    const angle = Math.atan2(vertical, horizontal);
    const fold = Math.cos(angle * 42 + 2 * Math.sin(angle * 7) + positions.getZ(index) * 2);
    const pinch = 1 - .018 * fold ** 8 * (1 + positions.getZ(index));
    positions.setXY(index, horizontal * pinch, vertical * pinch);
  }
  shape.computeVertexNormals();
  return shape;
}

function attach(parent, geometry, material, ...position) {
  const part = new Mesh(geometry, material);
  if (position.length) part.position.set(...position);
  parent.add(part);
  return part;
}

function marker(parent, ...position) {
  const point = new Object3D();
  point.position.set(...position);
  parent.add(point);
  return point;
}

function ring(parent, radius, tube, surface, depth) {
  return attach(parent, new TorusGeometry(radius, tube, 8, 88), surface, 0, 0, depth);
}

function buildBand(parent, surfaces) {
  const { metal, leather, trim, fabric, dark } = surfaces;
  attach(parent, arc(1.65, 0, .042, .28), metal);
  attach(parent, arc(1.29, .035, .068, .334), leather);
  attach(parent, arc(1.22, -.09, .118, .32), fabric);
  for (const side of [-1, 1]) {
    attach(parent, arc(1.29, .01, .013, .012, side * .334), trim);
    const hinge = new Group();
    hinge.position.set(side * 1.607, .794, 0);
    hinge.rotation.z = -side * 1.302;
    parent.add(hinge);
    attach(hinge, new RoundedBoxGeometry(.3, .22, .553, 3, .065), metal);
    attach(hinge, new RoundedBoxGeometry(.026, .224, .56, 2, .012), trim, side * .09, 0, 0);
    attach(hinge, new RoundedBoxGeometry(.085, .113, .365, 2, .025), dark, side * .16, 0, 0);
    attach(parent, new CylinderGeometry(.071, .071, .49, 32), trim, side * 1.668, .378, 0);
    attach(parent, new CylinderGeometry(.113, .106, .32, 32), metal, side * 1.666, .102, 0);
    attach(parent, new CylinderGeometry(.117, .117, .028, 32), dark, side * 1.666, .215, 0);
  }
}

function ear(parent, surfaces, side) {
  const { leather, metal, trim, speaker, dark, fabric, plate } = surfaces;
  const assembly = new Group();
  assembly.position.set(side * 1.26, -.9, 0);
  assembly.rotation.set(.035, side * halfTurn / 2, -side * .18, 'ZXY');
  assembly.scale.set(.87, 1.07, 1);
  parent.add(assembly);
  const pad = new Group();
  const driver = new Group();
  const cap = new Group();
  assembly.add(pad, driver, cap);

  attach(pad, earpad(), fabric);
  ring(pad, .976, .009, leather, -.362);
  ring(pad, .969, .008, leather, -.217);
  ring(pad, .483, .013, leather, -.179);
  ring(pad, .868, .056, leather, -.11);

  attach(driver, turned([[0, -.11], [.88, -.11], [.943, -.096], [.96, -.074], [.96, .008], [.93, .025], [0, .025]]), dark);
  attach(driver, new CircleGeometry(.82, 80), speaker, 0, 0, .027);
  attach(driver, new CircleGeometry(.66, 72).rotateY(halfTurn), speaker, 0, 0, -.111);
  ring(driver, .823, .025, trim, .028);
  ring(driver, .95, .014, trim, -.038);
  ring(driver, .46, .024, dark, .034);
  attach(driver, new CircleGeometry(.316, 64), dark, 0, 0, .03);
  ring(driver, .313, .017, trim, .035);

  attach(cap, turned([
    [0, .029], [.93, .029], [.98, .048], [1, .081], [1, .185], [.992, .225],
    [.972, .26], [.93, .303], [.86, .354], [.79, .388], [.731, .406], [0, .406],
  ]), metal);
  ring(cap, .999, .009, trim, .135);
  ring(cap, .758, .012, dark, .4);
  ring(cap, .736, .012, trim, .409);
  attach(cap, new CircleGeometry(.727, 96), plate, 0, 0, .414);
  attach(cap, new RoundedBoxGeometry(.312, .34, .19, 3, .074), metal, 0, .887, .233);

  const wheel = new Group();
  wheel.position.set(-.464 * side, .863, .16);
  wheel.rotation.z = .505 * side;
  cap.add(wheel);
  attach(wheel, new CylinderGeometry(.103, .108, .07, 44), dark);
  attach(wheel, new CylinderGeometry(.111, .111, .063, 48), trim, 0, .059, 0);
  attach(wheel, new CylinderGeometry(.09, .09, .01, 44), metal, 0, .093, 0);

  for (const angle of [-.73, .73]) {
    const port = attach(cap, new RoundedBoxGeometry(.153, .048, .039, 3, .018), dark,
      Math.sin(angle) * .996, -Math.cos(angle) * .996, .178);
    port.rotation.z = angle;
  }

  return {
    pad: marker(pad, 0, -.45, -.49),
    driver: marker(driver, 0, .62, 0),
    cap: marker(cap, 0, -.43, .411),
    separate(value) {
      assembly.position.x = side * (1.26 + .24 * value);
      pad.position.z = -.58 * value;
      driver.position.z = .32 * value;
      cap.position.z = 1.15 * value;
      cap.rotation.y = side * -.29 * value;
      driver.rotation.y = side * -.45 * value;
    },
  };
}

export function buildHeadphones() {
  const surfaces = createSurfaces();
  const product = new Group();
  const band = new Group();
  product.add(band);
  buildBand(band, surfaces);
  const left = ear(product, surfaces, -1);
  const right = ear(product, surfaces, 1);
  const anchors = [marker(band, -.92, 1.78, .27), left.pad, right.driver, right.cap];
  return {
    product,
    anchors,
    update(spread, finish) {
      band.position.y = .62 * spread;
      left.separate(spread);
      right.separate(spread);
      surfaces.setFinish(finish);
    },
    dispose() {
      product.traverse(part => part.geometry?.dispose());
      surfaces.dispose();
    },
  };
}
