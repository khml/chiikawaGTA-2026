import * as T from "three";
import { course } from "./course.ts";
import { box, combine, oval, part } from "./models.mjs";

const cream = 0xfff3cd, red = 0xff5046, dark = 0x292949;

function sky() {
  const dome = new T.SphereGeometry(430, 32, 20);
  const material = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false,
    vertexShader: `
      varying vec3 dir;
      void main() {
        dir = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.);
      }`,
    fragmentShader: `
      varying vec3 dir;
      void main() {
        vec3 d = normalize(dir);
        vec3 col = mix(vec3(1.,.755,.62), vec3(.46,.82,.99), smoothstep(.02,.32,d.y));
        col = mix(col, vec3(.11,.49,.97), smoothstep(.25,.88,d.y));
        float dist = distance(d,normalize(vec3(.87,.22,-.51)));
        col += vec3(.57,.33,.07)*exp(-dist*5.);
        col = mix(col, vec3(1.,.98,.75), 1.-smoothstep(.105,.108,dist));
        gl_FragColor = vec4(col,1.);
      }`,
  });
  return new T.Mesh(dome, material);
}

function roadway(root) {
  const { half, length } = course;
  const count = Math.ceil(length / 1.35);
  function ribbon(start, end, height, color) {
    const points = [], faces = [];
    for (let i = 0; i <= count; i++) {
      const s = length * i / count;
      for (const d of [start, end]) {
        const p = course.at(s, d);
        points.push(p.x, height, p.z);
      }
      const k = i * 2;
      if (i < count && (typeof color !== "function" || color(i))) {
        faces.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    g.setIndex(faces);
    g.computeVertexNormals();
    return part(root, g, typeof color === "function" ? cream : color, 0, 0, 0);
  }
  ribbon(-14.2, 14.2, -0.08, 0xffd676);
  ribbon(-12, 12, -0.045, 0x86cb73);
  ribbon(-8, 8, -0.03, 0x62be72);
  ribbon(-half, half, 0, 0x555572);
  ribbon(-0.066, 0.066, 0.008, (i) => i % 5 < 2);
  for (const edge of [-1, 1]) {
    const band = (a, b, y, color) => ribbon(edge < 0 ? -b : a, edge < 0 ? -a : b, y, color);
    band(half - 0.35, half - 0.2, 0.006, cream);
    band(half, half + 0.75, 0, red);
    band(half, half + 0.75, 0.007, (i) => i % 4 < 2);
    for (let i = 0; i < length; i += 3.5) {
      const p = course.at(i, 12.65 * edge);
      box(root, i % 14 < 7 ? 0xff6356 : cream, p.x, 0.22, p.z, 0.48, 0.6, 3.65, p.heading);
    }
  }

  const grid = new T.Group();
  for (let i = 0; i < 22; i++) {
    for (let j = 0; j < 2; j++) box(grid, (i + j) % 2 ? cream : dark,
      (i - 10.5) * 0.5, 0.013, (j - 0.5) * 0.5, 0.5, 0.008, 0.5);
  }
  for (const side of [-1, 1]) {
    box(grid, dark, side * 6.45, 3.08, 0, 0.58, 6.35, 0.63);
    box(grid, red, side * 6.45, 1, 0, 0.82, 2.15, 0.91);
    for (let i = 0; i < 3; i++) {
      box(grid, cream, side * 6.45, 2.5 + i * 0.43, 0, 0.605, 0.2, 0.65);
      box(grid, cream, side * 2, 0.012, -2.6 - i * 5, 2.4, 0.01, 0.12);
    }
  }
  box(grid, dark, 0, 5.92, 0, 13.9, 1.26, 0.68);
  box(grid, 0xffbc2e, 0, 5.22, 0, 14, 0.18, 0.75);
  for (let i = 0; i < 34; i++) {
    for (let j = 0; j < 2; j++) {
      if ((i + j) % 2) box(grid, cream, (i - 16.5) * 0.394, 5.74 + j * 0.39, 0, 0.395, 0.395, 0.7);
    }
  }
  const start = course.at(course.start);
  grid.position.set(start.x, 0, start.z);
  grid.rotation.y = start.heading;
  root.add(grid);
}

function palm(root, x, z, size, angle) {
  const tree = new T.Group();
  part(tree, new T.CylinderGeometry(0.155, 0.29, 4.45, 8), 0xae6443, 0.34, 2.09, 0, 0, 0, -0.17);
  for (let i = 0; i < 9; i++) {
    const leaf = new T.Group();
    leaf.rotation.y = Math.PI * 2 * i / 9;
    const c = [0x00a66f, 0x36bd64, 0x81ce48][i % 3];
    const tilt = i % 2 ? 0.52 : 0.19;
    oval(leaf, c, 0, tilt * 1.25, 0.94, 0.57, 0.14, 1.28, 6).rotation.x = -tilt;
    oval(leaf, c, 0, tilt * 2 - 0.28, 2.25, 0.39, 0.1, 0.91, 6).rotation.x = 0.45;
    leaf.position.set(0.7, 4.2, 0);
    tree.add(leaf);
  }
  oval(tree, 0x9d533c, 0.41, 3.96, 0.17, 0.28, 0.29, 0.26, 7);
  tree.position.set(x, -0.04, z);
  tree.scale.setScalar(size);
  tree.rotation.y = angle;
  root.add(tree);
}

function lighthouse(root, x, z) {
  oval(root, 0xd58c60, x, -2, z, 12, 5, 10);
  oval(root, 0x81cd67, x, -0.3, z, 10, 4, 8);
  for (let i = 0; i < 5; i++) {
    part(root, new T.CylinderGeometry(2.6 - 0.19 * i, 2.79 - 0.19 * i, 3, 16),
      i % 2 ? red : cream, x, 4.5 + i * 3, z);
  }
  part(root, new T.CylinderGeometry(2.57, 2.2, 0.67, 16), dark, x, 18.1, z);
  part(root, new T.CylinderGeometry(1.45, 1.45, 2.1, 10), 0xffca51, x, 19.4, z);
  part(root, new T.ConeGeometry(2.31, 2.45, 12), red, x, 21.57, z);
  box(root, dark, x, 22.88, z, 0.19, 1.85, 0.19);
}

export function addCoast(scene) {
  const land = new T.Group();
  scene.add(sky(), new T.HemisphereLight(0xfff8ff, 0xbc90df, 1.95));
  const sun = new T.DirectionalLight(0xffefd3, 2.36);
  sun.position.set(-35, 72, 38);
  scene.add(sun);
  scene.fog = new T.FogExp2(0xffdacc, 0.008);
  roadway(land);
  box(land, 0x16c2cb, 20, -1.2, 0, 660, 0.5, 660);
  lighthouse(land, 26, -29);
  lighthouse(land, -25, 57);
  for (let i = 0; i < 37; i++) {
    const a = 2 * Math.PI * i / 37;
    const x = Math.sin(a), z = Math.cos(a);
    const h = 9 + 8 * Math.cos(3 * a) + 6 * Math.sin(i * 1.93);
    oval(land, i % 2 ? 0x6877be : 0x8676b6, x * 122 + 20, -5, z * 150, 25, h + 11, 37, 7);
    if (i % 3 === 0) {
      for (let j = -1; j <= 1; j++) {
        oval(land, 0xffefdf, x * 97 + 20 + z * j * 9, 25 + 7 * Math.sin(i) - Math.abs(j) * 2,
          z * 94 - x * j * 9, 10, 6 - Math.abs(j) * 2, 10);
      }
    }
  }
  for (let i = 0; i < 400; i++) {
    const x = (i * 81.61) % 178 - 65, z = (i * 53.19) % 218 - 109;
    box(land, i % 2 ? 0xffe6b9 : 0x8bf7ee, x, -0.92, z, 1 + i % 5, 0.022, 0.22, 0.08);
  }
  for (let i = 0; i < 35; i++) {
    const side = i % 2 ? 1 : -1;
    const s = i * course.length / 35;
    const tree = course.at(s, side * (13.6 + 0.5 * Math.sin(i)));
    palm(land, tree.x, tree.z, 1.07 + 0.35 * Math.cos(i * 4.7), i * 2.3);
    for (let j = 0; j < 3; j++) {
      const p = course.at(s + 2 * j, 13.83 * side);
      oval(land, j % 2 ? 0x20ac6f : 0x78d454, p.x, 0, p.z, 1.91, 0.92 + Math.cos(i + j) * 0.56, 1.69, 7);
    }
    const pole = course.at(s + 6, side * 12.65);
    box(land, dark, pole.x, 1.89, pole.z, 0.085, 3.8, 0.085);
    box(land, i % 3 ? 0x04bcce : 0xff6b29, pole.x, 2.88, pole.z, 0.94, 2.13, 0.07, pole.heading + side);
    box(land, cream, pole.x, 3.51, pole.z, 0.96, 0.26, 0.09, pole.heading + side);
  }
  scene.add(combine(land));
}
