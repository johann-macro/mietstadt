// 3D-Karte (WebGL, three.js): stilisiert, low-poly, mit Instancing.
// Gleiche Aufgaben wie der 2,5D-Renderer: Stadt zeigen, Ebenenfarben, Auswahl, Baustellen, Marker.
import * as THREE from 'three';
import { Building, City, Ground, idx } from '../city/types';
import { makeNoise } from '../city/rng';
import { MapStyle } from '../render/renderer';
import { FLOOR, LEVEL, Part, PartKind, buildingParts, shade } from './buildings3d';
import { paintGround } from './groundTexture';

export interface Cam3 { tx: number; tz: number; dist: number; yaw: number; pitch: number }

export const CAM_LIMITS = { minDist: 5, maxDist: 95, minPitch: 0.42, maxPitch: 1.25 };
export const defaultCam = (): Cam3 => ({ tx: 33, tz: 33, dist: 62, yaw: Math.PI / 4, pitch: 0.78 });

const WATER_Y = -0.07;
const MARGIN = 96; // Umland rund um die Karte
const SKY_TOP = 0x9fc0dc, HAZE = 0xcfdbe2;

// ---------- Vorbereitung (einmal je Stadt, von beiden Karten geteilt) ----------
interface Prepared {
  city: City;
  terrain: THREE.BufferGeometry;
  ground: HTMLCanvasElement;
  groundWash: HTMLCanvasElement;
  parts: { b: number; base: number; p: Part }[];
  trees: Float32Array; // x, y, z, scale, kind, colorVar
  outerTrees: Float32Array;
  heightAt: (x: number, z: number) => number;
}
const cache = new WeakMap<City, Prepared>();

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export async function prepareWorld(city: City, progress?: (f: number, text: string) => void): Promise<Prepared> {
  const hit = cache.get(city);
  if (hit) return hit;
  const n = city.n;
  progress?.(0.05, 'Gelände formen');
  await tick();
  const isWater = (g: number) => g === Ground.Sea || g === Ground.River;
  const tileH = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(n - 1, x)), cy = Math.max(0, Math.min(n - 1, y));
    const i = idx(cx, cy, n);
    const g = city.ground[i];
    if (isWater(g) && !city.bridge[i]) return g === Ground.Sea ? -0.34 : -0.28;
    if (isWater(g)) return -0.28;
    return city.height[i] * LEVEL;
  };
  // Höhe an beliebiger Stelle innerhalb der Karte (Gitter mit halben Kacheln)
  const innerH = (x: number, z: number) => {
    // Kachelmitte -> Kachelhöhe; Kanten/Ecken -> Mittel der angrenzenden Kacheln
    const fx = x - Math.floor(x), fz = z - Math.floor(z);
    const tx = Math.floor(x), tz = Math.floor(z);
    if (Math.abs(fx - 0.5) < 1e-6 && Math.abs(fz - 0.5) < 1e-6) return tileH(tx, tz);
    const xs = Math.abs(fx) < 1e-6 ? [tx - 1, tx] : [tx];
    const zs = Math.abs(fz) < 1e-6 ? [tz - 1, tz] : [tz];
    let s = 0, c = 0;
    for (const a of xs) for (const b of zs) { s += tileH(a, b); c++; }
    return s / c;
  };
  const hills = makeNoise(city.seed + 11, 9);
  const hills2 = makeNoise(city.seed + 12, 3.5);
  const forestN = makeNoise(city.seed + 13, 5);
  const fieldN = makeNoise(city.seed + 14, 2);
  const outerH = (x: number, z: number) => {
    const cx = Math.max(0, Math.min(n, x)), cz = Math.max(0, Math.min(n, z));
    const d = Math.hypot(x - cx, z - cz);
    const tx = Math.max(0, Math.min(n - 1, Math.floor(cx === n ? n - 1 : cx))), tz = Math.max(0, Math.min(n - 1, Math.floor(cz === n ? n - 1 : cz)));
    const g = city.ground[idx(tx, tz, n)];
    const base = innerH(cx, cz);
    if (g === Ground.Sea) return Math.min(base, -0.34) - Math.min(1.2, d * 0.03);
    if (g === Ground.River) return -0.28 - Math.min(0.2, d * 0.01);
    // Küstennähe: Gelände zur See hin flach halten
    const coast = z > n * 0.8 ? Math.max(0, 1 - (z - n * 0.8) / (n * 0.2 + 6)) : 1;
    const rise = (1 - Math.exp(-d / 18)) * (0.5 + 3.2 * hills(x / 6 + 30, z / 6 + 30) + 0.8 * hills2(x / 6, z / 6)) * coast;
    return base + rise;
  };
  const heightAt = (x: number, z: number) => (x >= 0 && z >= 0 && x <= n && z <= n ? innerH(Math.round(x * 2) / 2, Math.round(z * 2) / 2) : outerH(x, z));

  // Achsen: außen 2er-Schritte, innen halbe Kacheln -> rechteckiges Gitter ohne Lücken
  const axis: number[] = [];
  for (let v = -MARGIN; v < 0; v += 3) axis.push(v);
  for (let v = 0; v <= n; v += 0.5) axis.push(v);
  for (let v = n + 3; v <= n + MARGIN; v += 3) axis.push(v);
  const A = axis.length;
  const pos = new Float32Array(A * A * 3), uv = new Float32Array(A * A * 2), col = new Float32Array(A * A * 3);
  const tmp = new THREE.Color();
  for (let j = 0; j < A; j++) for (let i = 0; i < A; i++) {
    const x = axis[i], z = axis[j], k = j * A + i;
    const inside = x >= 0 && z >= 0 && x <= n && z <= n;
    const h = inside ? innerH(x, z) : outerH(x, z);
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    uv[k * 2] = Math.max(0, Math.min(1, x / n)); uv[k * 2 + 1] = 1 - Math.max(0, Math.min(1, z / n));
    {
      const d = Math.hypot(x - Math.max(0, Math.min(n, x)), z - Math.max(0, Math.min(n, z)));
      const f = forestN(x / 4 + 50, z / 4 + 50);
      if (h < WATER_Y + 0.02) tmp.setHex(0x6f8a7a);
      else if (h < WATER_Y + 0.12) tmp.setHex(0xd8c99a);
      else if (f > 0.47 || d > 40) tmp.setHex(0x557d3f).offsetHSL(0, 0, (f - 0.5) * 0.08);
      else if (d < 26 && fieldN(x / 2, z / 2) > 0.5) tmp.setHex([0xc4bf78, 0xaeb56a, 0x9fbf62, 0xcfc28a][Math.floor(fieldN(x / 1.3 + 9, z / 1.3) * 4) % 4]);
      else tmp.setHex(0x86ad5a).offsetHSL(0, 0, (f - 0.5) * 0.06);
      tmp.convertSRGBToLinear();
    }
    col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
  }
  const inner: number[] = [], outer: number[] = [];
  for (let j = 0; j < A - 1; j++) for (let i = 0; i < A - 1; i++) {
    const a = j * A + i, b = a + 1, c = a + A, d = c + 1;
    const cx = (axis[i] + axis[i + 1]) / 2, cz = (axis[j] + axis[j + 1]) / 2;
    const list = cx > 0 && cz > 0 && cx < n && cz < n ? inner : outer;
    list.push(a, c, b, b, c, d);
  }
  const terrain = new THREE.BufferGeometry();
  terrain.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrain.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  terrain.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrain.setIndex([...inner, ...outer]);
  terrain.addGroup(0, inner.length, 0);
  terrain.addGroup(inner.length, outer.length, 1);
  terrain.computeVertexNormals();

  progress?.(0.25, 'Straßen und Flächen zeichnen');
  await tick();
  const ground = paintGround(city, false);
  await tick();
  const groundWash = paintGround(city, true);

  progress?.(0.5, 'Gebäude zusammensetzen');
  await tick();
  const parts: Prepared['parts'] = [];
  for (const b of city.buildings) {
    const base = tileH(b.x, b.y);
    for (const p of buildingParts(b)) parts.push({ b: b.id, base, p });
  }

  progress?.(0.65, 'Bäume pflanzen');
  await tick();
  const tr: number[] = [];
  city.trees.forEach((t, k) => {
    const h = tileH(Math.floor(t.x), Math.floor(t.y));
    tr.push(t.x, h, t.y, 0.75 * t.s, t.kind, (k * 0.618) % 1);
  });
  const ot: number[] = [];
  let seed = 7;
  const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let z = -MARGIN + 1; z < n + MARGIN - 1; z += 1.1) for (let x = -MARGIN + 1; x < n + MARGIN - 1; x += 1.1) {
    if (x > -0.5 && z > -0.5 && x < n + 0.5 && z < n + 0.5) continue;
    const px = x + (R() - 0.5) * 0.9, pz = z + (R() - 0.5) * 0.9;
    const d = Math.hypot(px - Math.max(0, Math.min(n, px)), pz - Math.max(0, Math.min(n, pz)));
    if (d > 55 || d < 1) continue;
    const f = forestN(px / 4 + 50, pz / 4 + 50);
    const dense = f > 0.47 || d > 40;
    if (!dense && R() > 0.04) continue;
    const h = outerH(px, pz);
    if (h < WATER_Y + 0.15) continue;
    if (d > 30 && R() < 0.5) continue;
    ot.push(px, h, pz, 0.8 + R() * 0.7, R() < 0.55 ? 1 : 0, R());
  }
  progress?.(0.8, 'Grafik vorbereiten');
  await tick();
  const prep: Prepared = { city, terrain, ground, groundWash, parts, trees: new Float32Array(tr), outerTrees: new Float32Array(ot), heightAt };
  cache.set(city, prep);
  return prep;
}

// ---------- Geometrien ----------
function unitBox() { return new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); }
function prism(ridgeHalf: number) {
  // Grundfläche -0.5..0.5 (x,z), First in x-Richtung bei y=1, z=0; ridgeHalf=0.5 -> Satteldach, kleiner -> Walmdach
  const r = ridgeHalf;
  const v = [
    // Dachflächen vorne/hinten
    -0.5, 0, 0.5, 0.5, 0, 0.5, r, 1, 0, -0.5, 0, 0.5, r, 1, 0, -r, 1, 0,
    0.5, 0, -0.5, -0.5, 0, -0.5, -r, 1, 0, 0.5, 0, -0.5, -r, 1, 0, r, 1, 0,
    // Giebel/Walm seitlich
    0.5, 0, 0.5, 0.5, 0, -0.5, r, 1, 0,
    -0.5, 0, -0.5, -0.5, 0, 0.5, -r, 1, 0,
    // Boden
    -0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
function spire() { return new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0); }

// Fensterraster im Shader: Lambert-Material mit Zusatz
function windowMaterial(): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const uniforms = { uWinAmt: { value: 1 } };
  (m as any).userData.uniforms = uniforms;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWinAmt = uniforms.uWinAmt;
    sh.vertexShader = 'attribute vec4 aWin;\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying vec4 vWin;\nvarying float vWH;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vWP = vec3((position.x + 0.5) * sc.x, position.y * sc.y - aWin.z, (position.z + 0.5) * sc.z);
      vWH = sc.y - aWin.z;
      vWN = normal; vWin = aWin;`);
    sh.fragmentShader = 'uniform float uWinAmt;\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying vec4 vWin;\nvarying float vWH;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        float st = vWin.x;
        if (st > 0.5 && abs(vWN.y) < 0.5 && vWP.y > 0.0 && vWP.y < vWH - 0.015) {
          float u = abs(vWN.x) > 0.5 ? vWP.z : vWP.x;
          float fh = max(0.04, vWin.y);
          float fl = floor(vWP.y / fh);
          float fy = fract(vWP.y / fh);
          float m = 0.0;
          float col = 0.0;
          if (st < 1.5) { // Lochfassade
            float cu = u / 0.13; col = floor(cu);
            m = step(0.3, fract(cu)) * step(fract(cu), 0.72) * step(0.32, fy) * step(fy, 0.78);
          } else if (st < 2.5) { // Fensterbänder
            float cu = u / 0.09; col = floor(cu);
            m = step(0.3, fy) * step(fy, 0.8) * step(0.1, fract(cu));
          } else if (st < 3.5) { // Glasfassade
            float cu = u / 0.07; col = floor(cu);
            m = 0.85 * (1.0 - step(fy, 0.08)) * step(0.08, fract(cu));
          } else if (st < 4.5) { // Plattenbau
            float cu = u / 0.16; col = floor(cu);
            m = step(0.22, fract(cu)) * step(fract(cu), 0.62) * step(0.3, fy) * step(fy, 0.75);
            float joint = (1.0 - step(0.03, fy)) + (1.0 - step(0.02, fract(cu)));
            diffuseColor.rgb *= 1.0 - 0.12 * min(1.0, joint);
          } else { // Ladenzone
            float cu = u / 0.22; col = floor(cu);
            m = step(0.12, fract(cu)) * step(fract(cu), 0.88) * step(0.12, fy) * step(fy, 0.82);
          }
          float hsh = fract(sin(dot(vec2(col, fl) + vWin.w * 13.0, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 glass = mix(vec3(0.16, 0.2, 0.25), vec3(0.42, 0.5, 0.56), hsh * 0.8);
          if (st > 2.5 && st < 3.5) glass = mix(diffuseColor.rgb * 0.55, vec3(0.5, 0.6, 0.68), 0.35 + 0.25 * hsh);
          diffuseColor.rgb = mix(diffuseColor.rgb, glass, m * uWinAmt);
        }
      }`);
  };
  m.customProgramCacheKey = () => 'win1';
  return m;
}

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const ROT90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
const NOROT = new THREE.Quaternion();

interface Slot { mesh: PartKind; i: number; color: number; roof: boolean; base: Part; y: number }

export class CityScene3D {
  canvas: HTMLCanvasElement;
  city: City;
  cam: Cam3;
  style: MapStyle = {};
  hover: number | null = null;
  viewW = 1;
  viewH = 1;
  onAfterDraw?: () => void;
  private prep: Prepared;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(38, 1, 0.3, 600);
  private sun: THREE.DirectionalLight;
  private meshes: Record<PartKind, THREE.InstancedMesh>;
  private slots: Slot[][] = []; // je Gebäude
  private pickRef: Record<string, Int32Array> = {};
  private groundMat: THREE.MeshLambertMaterial;
  private texNormal: THREE.CanvasTexture;
  private texWash: THREE.CanvasTexture;
  private winMat: THREE.MeshLambertMaterial;
  private sites: THREE.InstancedMesh;
  private markers: THREE.InstancedMesh;
  private parcels: THREE.InstancedMesh;
  private selBox: THREE.LineSegments;
  private hovBox: THREE.LineSegments;
  private dirty = true;
  private raf = 0;
  private ray = new THREE.Raycaster();
  private lastSiteT = 0;
  private quality = 2; // 2 = voll, 1 = ohne Schatten, 0 = zusätzlich ohne Umlandbäume und mit kleinerer Auflösung
  private frameTimes: number[] = [];
  private outerTrees!: THREE.Object3D;

  constructor(canvas: HTMLCanvasElement, prep: Prepared, cam?: Cam3) {
    this.canvas = canvas;
    this.prep = prep;
    this.city = prep.city;
    this.cam = cam ?? defaultCam();
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    const sc = this.scene;
    sc.background = skyTexture();
    sc.fog = new THREE.Fog(HAZE, 60, 260);

    // Licht: Himmel + warme Sonne (Schatten sparsam: eine Karte, 2048²)
    sc.add(new THREE.HemisphereLight(0xe6eef5, 0x6f7a5c, 1.55));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sc.add(sun, sun.target);
    this.sun = sun;

    // Gelände
    this.texNormal = canvasTex(prep.ground);
    this.texWash = canvasTex(prep.groundWash);
    this.groundMat = new THREE.MeshLambertMaterial({ map: this.texNormal });
    const outerMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const terrain = new THREE.Mesh(prep.terrain, [this.groundMat, outerMat]);
    terrain.receiveShadow = true;
    terrain.name = 'terrain';
    sc.add(terrain);
    // Wasser
    const water = new THREE.Mesh(new THREE.PlaneGeometry(city64(prep) + MARGIN * 2, city64(prep) + MARGIN * 2).rotateX(-Math.PI / 2),
      new THREE.MeshPhongMaterial({ color: 0x2f6c93, transparent: true, opacity: 0.9, shininess: 30, specular: 0x223344 }));
    water.position.set(this.city.n / 2, WATER_Y, this.city.n / 2);
    water.receiveShadow = true;
    sc.add(water);
    // Brücken
    sc.add(this.bridges());

    // Gebäude (Instancing je Grundkörper)
    this.winMat = windowMaterial();
    const roofMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const counts: Record<PartKind, number> = { body: 0, gable: 0, hip: 0, cap: 0, cone: 0, detail: 0 };
    for (const p of prep.parts) counts[p.p.kind]++;
    const geo: Record<PartKind, THREE.BufferGeometry> = { body: unitBox(), gable: prism(0.5), hip: prism(0.22), cap: unitBox(), cone: spire(), detail: unitBox() };
    const mk = (k: PartKind) => {
      const m = new THREE.InstancedMesh(geo[k], k === 'body' ? this.winMat : roofMat, Math.max(1, counts[k]));
      m.castShadow = true; m.receiveShadow = true;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.count = counts[k];
      m.name = k;
      sc.add(m);
      return m;
    };
    this.meshes = { body: mk('body'), gable: mk('gable'), hip: mk('hip'), cap: mk('cap'), cone: mk('cone'), detail: mk('detail') };
    const aWin = new Float32Array(Math.max(1, counts.body) * 4);
    const next: Record<PartKind, number> = { body: 0, gable: 0, hip: 0, cap: 0, cone: 0, detail: 0 };
    for (const k of Object.keys(counts) as PartKind[]) this.pickRef[k] = new Int32Array(Math.max(1, counts[k])).fill(-1);
    for (const { b, base, p } of prep.parts) {
      const i = next[p.kind]++;
      (this.slots[b] ??= []).push({ mesh: p.kind, i, color: p.color, roof: !!p.roof, base: p, y: base });
      this.pickRef[p.kind][i] = b;
      if (p.kind === 'body') {
        const sink = p.y0 === 0 ? 0.35 : 0;
        aWin[i * 4] = p.win ?? 0; aWin[i * 4 + 1] = p.fh ?? FLOOR; aWin[i * 4 + 2] = sink; aWin[i * 4 + 3] = (b * 0.37) % 1;
      }
    }
    this.meshes.body.geometry.setAttribute('aWin', new THREE.InstancedBufferAttribute(aWin, 4));
    for (const b of this.city.buildings) this.placeBuilding(b, true, null);
    this.finishMeshes();

    // Bäume
    sc.add(this.treeMesh(prep.trees, true));
    this.outerTrees = this.treeMesh(prep.outerTrees, false);
    sc.add(this.outerTrees);

    // Baustellen (Gerüst + Kran), Marker, Bauland-Flächen
    this.sites = new THREE.InstancedMesh(unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), 1200);
    this.sites.count = 0; this.sites.castShadow = true; this.sites.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sc.add(this.sites);
    const pin = new THREE.SphereGeometry(0.16, 12, 8).translate(0, 0.75, 0);
    const stem = new THREE.CylinderGeometry(0.02, 0.02, 0.6, 6).translate(0, 0.3, 0);
    this.markers = new THREE.InstancedMesh(mergeGeos([pin, stem]), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x222222 }), 64);
    this.markers.count = 0;
    sc.add(this.markers);
    this.parcels = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false }), 1200);
    this.parcels.count = 0;
    sc.add(this.parcels);
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
    this.selBox = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xe9a23b, depthTest: false, transparent: true }));
    this.hovBox = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.85 }));
    this.selBox.renderOrder = this.hovBox.renderOrder = 10;
    this.selBox.visible = this.hovBox.visible = false;
    sc.add(this.selBox, this.hovBox);

    this.updateCamera();
    const loop = (t: number) => {
      this.raf = requestAnimationFrame(loop);
      const hasSites = !!this.style.construction?.size;
      if (hasSites && t - this.lastSiteT > 66) { this.lastSiteT = t; this.layoutSites(t / 1000); this.dirty = true; }
      if (this.dirty) {
        this.dirty = false;
        const t0 = performance.now();
        this.render();
        this.measure(t0);
      }
    };
    this.raf = requestAnimationFrame(loop);
  }

  // ---- öffentliche Schnittstelle ----
  destroy() {
    cancelAnimationFrame(this.raf);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
  invalidate() { this.dirty = true; }
  resize() {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.viewW = w; this.viewH = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }
  render() {
    this.updateCamera();
    this.renderer.render(this.scene, this.camera);
    this.onAfterDraw?.();
  }
  compile() { this.updateCamera(); this.renderer.compile(this.scene, this.camera); this.render(); }

  setStyle(s: MapStyle) {
    const prev = this.style;
    this.style = s;
    const colorsChanged = prev.colorOf !== s.colorOf || prev.hidden !== s.hidden || prev.construction !== s.construction;
    if (prev.wash !== s.wash) this.groundMat.map = s.wash ? this.texWash : this.texNormal;
    (this.winMat.userData.uniforms as any).uWinAmt.value = s.colorOf ? 0.35 : 1;
    if (colorsChanged) {
      for (const b of this.city.buildings) {
        const hidden = !!s.hidden?.has(b.id) || s.construction?.has(b.id);
        const c = s.colorOf ? s.colorOf(b) : undefined;
        this.placeBuilding(b, !hidden, c === undefined ? undefined : c);
      }
      this.finishMeshes();
      this.layoutSites(performance.now() / 1000);
    }
    this.layoutParcels();
    this.layoutMarkers();
    this.layoutSelection();
    this.dirty = true;
  }

  // Bildschirm -> Strahl
  private rayAt(sx: number, sy: number) {
    const v = new THREE.Vector2((sx / this.viewW) * 2 - 1, -(sy / this.viewH) * 2 + 1);
    this.ray.setFromCamera(v, this.camera);
    return this.ray;
  }
  pick(sx: number, sy: number): number | null {
    this.updateCamera();
    const r = this.rayAt(sx, sy);
    const objs = [this.meshes.body, this.meshes.gable, this.meshes.hip, this.meshes.cone, this.meshes.cap];
    const hits = r.intersectObjects(objs, false);
    for (const h of hits) {
      if (h.instanceId === undefined) continue;
      const b = this.pickRef[h.object.name][h.instanceId];
      if (b >= 0) return b;
    }
    return null;
  }
  // Schnittpunkt mit dem Gelände (genähert: Ebene auf Höhe des Ziels, dann Gelände)
  groundAt(sx: number, sy: number): THREE.Vector3 | null {
    this.updateCamera();
    const r = this.rayAt(sx, sy);
    const t = this.scene.getObjectByName('terrain')!;
    const hit = r.intersectObject(t, false)[0];
    if (hit) return hit.point;
    const p = new THREE.Vector3();
    return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }
  planeAt(sx: number, sy: number, y: number): THREE.Vector3 | null {
    const r = this.rayAt(sx, sy);
    const p = new THREE.Vector3();
    return r.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null;
  }
  tileAt(sx: number, sy: number): [number, number] | null {
    const p = this.groundAt(sx, sy);
    if (!p) return null;
    const x = Math.floor(p.x), y = Math.floor(p.z);
    return x >= 0 && y >= 0 && x < this.city.n && y < this.city.n ? [x, y] : null;
  }
  // Verschieben: der Bodenpunkt unter dem Zeiger folgt dem Zeiger
  panScreen(x0: number, y0: number, x1: number, y1: number) {
    this.updateCamera();
    const y = this.prep.heightAt(this.cam.tx, this.cam.tz);
    const a = this.planeAt(x0, y0, y), b = this.planeAt(x1, y1, y);
    if (!a || !b) return;
    this.cam.tx += a.x - b.x; this.cam.tz += a.z - b.z;
    this.clampCam();
  }
  panKeys(dx: number, dy: number) {
    // dx/dy in Bildschirmrichtung, skaliert mit Abstand
    const s = this.cam.dist * 0.0016;
    const fx = Math.sin(this.cam.yaw), fz = Math.cos(this.cam.yaw);
    this.cam.tx += (-dx * fz - dy * fx) * s;
    this.cam.tz += (dx * fx - dy * fz) * s;
    this.clampCam();
  }
  zoomAt(sx: number, sy: number, factor: number) {
    this.updateCamera();
    const y = this.prep.heightAt(this.cam.tx, this.cam.tz);
    const before = this.planeAt(sx, sy, y);
    this.cam.dist = Math.max(CAM_LIMITS.minDist, Math.min(CAM_LIMITS.maxDist, this.cam.dist / factor));
    this.updateCamera();
    const after = this.planeAt(sx, sy, y);
    if (before && after) { this.cam.tx += before.x - after.x; this.cam.tz += before.z - after.z; }
    this.clampCam();
  }
  rotate(dYaw: number, dPitch: number) {
    this.cam.yaw += dYaw;
    this.cam.pitch = Math.max(CAM_LIMITS.minPitch, Math.min(CAM_LIMITS.maxPitch, this.cam.pitch + dPitch));
    this.dirty = true;
  }
  clampCam() {
    const n = this.city.n;
    this.cam.tx = Math.max(-4, Math.min(n + 4, this.cam.tx));
    this.cam.tz = Math.max(-4, Math.min(n + 4, this.cam.tz));
    this.cam.dist = Math.max(CAM_LIMITS.minDist, Math.min(CAM_LIMITS.maxDist, this.cam.dist));
    this.cam.pitch = Math.max(CAM_LIMITS.minPitch, Math.min(CAM_LIMITS.maxPitch, this.cam.pitch));
    this.dirty = true;
  }
  resetView() { Object.assign(this.cam, defaultCam()); this.dirty = true; }
  // Automatische Qualitätsstufe: wenn das Zeichnen dauerhaft zu langsam ist, Schatten und Details sparen.
  // Gemessen wird der Abstand zwischen zwei gezeichneten Bildern während der Bewegung.
  private lastFrame = 0;
  private measure(t0: number) {
    const gap = t0 - this.lastFrame;
    this.lastFrame = t0;
    if (gap > 200) return; // keine Bewegung, nur Einzelbild
    this.frameTimes.push(gap);
    if (this.frameTimes.length < 40) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes = [];
    if (avg > 34 && this.quality > 0) this.setQuality(this.quality - 1);
  }
  setQuality(q: number) {
    this.quality = q;
    this.renderer.shadowMap.enabled = q >= 2;
    this.sun.castShadow = q >= 2;
    this.outerTrees.visible = q >= 1;
    this.renderer.setPixelRatio(q >= 1 ? Math.min(2, window.devicePixelRatio || 1) : 1);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[]; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true)); });
    this.resize();
  }
  getQuality() { return this.quality; }
  stats() { const i = this.renderer.info; return { calls: i.render.calls, tris: i.render.triangles }; }

  // ---- intern ----
  private updateCamera() {
    const c = this.cam;
    const ty = Math.max(0, this.prep.heightAt(c.tx, c.tz));
    const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
    this.camera.position.set(c.tx + c.dist * cp * Math.sin(c.yaw), ty + c.dist * sp, c.tz + c.dist * cp * Math.cos(c.yaw));
    this.camera.lookAt(c.tx, ty, c.tz);
    this.camera.near = Math.max(0.2, c.dist * 0.05);
    this.camera.far = 420;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    const fog = this.scene.fog as THREE.Fog;
    fog.near = c.dist * 1.1 + 20; fog.far = c.dist * 2.6 + 150;
    // Sonne folgt dem Blickziel, Schattenbereich passt sich dem Zoom an
    const half = Math.max(10, Math.min(52, c.dist * 0.85));
    const sh = this.sun.shadow.camera as THREE.OrthographicCamera;
    if (sh.right !== half) { sh.left = -half; sh.right = half; sh.top = half; sh.bottom = -half; sh.near = 1; sh.far = 200; sh.updateProjectionMatrix(); }
    this.sun.target.position.set(c.tx, 0, c.tz);
    this.sun.position.set(c.tx - 40, 70, c.tz - 25);
    this.sun.target.updateMatrixWorld();
  }

  private placeBuilding(b: Building, visible: boolean, layerColor: string | null | undefined) {
    const slots = this.slots[b.id];
    if (!slots) return;
    const bx = b.x + b.ox, bz = b.y + b.oy;
    for (const s of slots) {
      const m = this.meshes[s.mesh], p = s.base;
      if (!visible) { tmpM.makeScale(0, 0, 0); m.setMatrixAt(s.i, tmpM); continue; }
      const sink = s.mesh === 'body' && p.y0 === 0 ? 0.35 : 0;
      const sx = p.x1 - p.x0, sz = p.z1 - p.z0, h = p.y1 - p.y0 + sink;
      tmpP.set(bx + (p.x0 + p.x1) / 2, s.y + p.y0 - sink, bz + (p.z0 + p.z1) / 2);
      if ((s.mesh === 'gable' || s.mesh === 'hip') && p.alongZ) { tmpQ.copy(ROT90); tmpS.set(sz, h, sx); }
      else if (s.mesh === 'hip' && sz > sx) { tmpQ.copy(ROT90); tmpS.set(sz, h, sx); }
      else { tmpQ.copy(NOROT); tmpS.set(sx, h, sz); }
      tmpM.compose(tmpP, tmpQ, tmpS);
      m.setMatrixAt(s.i, tmpM);
      // Farbe: Ebene oder natürlich
      if (layerColor === undefined) tmpC.setHex(s.color);
      else if (layerColor === null) tmpC.setHex(s.roof ? 0x9d9d98 : 0xb7b6b0);
      else { tmpC.set(layerColor); if (s.roof || s.mesh === 'detail') tmpC.multiplyScalar(0.82); }
      m.setColorAt(s.i, tmpC);
    }
  }
  private finishMeshes() {
    for (const m of Object.values(this.meshes)) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
      m.computeBoundingBox();
    }
  }

  private treeMesh(data: Float32Array, shadows: boolean) {
    const N = data.length / 6;
    const leaf = new THREE.IcosahedronGeometry(0.26, 0).translate(0, 0.42, 0);
    const trunk = new THREE.CylinderGeometry(0.03, 0.04, 0.22, 5).translate(0, 0.11, 0);
    const coneA = new THREE.ConeGeometry(0.2, 0.62, 6).translate(0, 0.45, 0);
    const deci = mergeGeos([leaf, trunk]);
    const coni = mergeGeos([coneA, trunk.clone()]);
    const group = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
    const idxs: number[][] = [[], []];
    for (let k = 0; k < N; k++) idxs[data[k * 6 + 4] === 1 ? 1 : 0].push(k);
    [deci, coni].forEach((g, kind) => {
      const list = idxs[kind];
      if (!list.length) return;
      const m = new THREE.InstancedMesh(g, mat, list.length);
      list.forEach((k, i) => {
        const s = data[k * 6 + 3], v = data[k * 6 + 5];
        tmpP.set(data[k * 6], data[k * 6 + 1] - 0.02, data[k * 6 + 2]);
        tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), v * 6.28);
        tmpS.set(s, s * (0.9 + v * 0.3), s);
        tmpM.compose(tmpP, tmpQ, tmpS);
        m.setMatrixAt(i, tmpM);
        const blossom = data[k * 6 + 4] === 2;
        tmpC.setHex(kind === 1 ? 0x3f6b3a : blossom ? 0xc9a0a6 : 0x5e8f3e).offsetHSL((v - 0.5) * 0.04, 0, (v - 0.5) * 0.12);
        m.setColorAt(i, tmpC);
      });
      m.castShadow = shadows; m.receiveShadow = shadows;
      m.computeBoundingSphere();
      group.add(m);
    });
    return group;
  }

  private bridges() {
    const c = this.city, n = c.n;
    const list: [number, number, boolean, boolean][] = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = idx(x, y, n);
      if (!c.bridge[i]) continue;
      const m = c.roadMask[i];
      const ew = (m & 2) || (m & 8) ? true : x + 1 < n && (c.ground[idx(x + 1, y, n)] === Ground.Rail || c.bridge[idx(x + 1, y, n)] && c.ground[idx(x + 1, y, n)] === c.ground[i]) || (x > 0 && c.bridge[idx(x - 1, y, n)] && c.ground[idx(x - 1, y, n)] === c.ground[i]);
      list.push([x, y, !!ew, c.ground[i] === Ground.Rail]);
    }
    const g = new THREE.Group();
    const deck = new THREE.InstancedMesh(unitBox(), new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, list.length * 3));
    let k = 0;
    for (const [x, y, ew, rail] of list) {
      const w = rail ? 0.5 : 0.72;
      const sx = ew ? 1.02 : w, sz = ew ? w : 1.02;
      tmpM.compose(tmpP.set(x + 0.5, 0.0, y + 0.5), NOROT, tmpS.set(sx, 0.06, sz)); deck.setMatrixAt(k, tmpM); deck.setColorAt(k++, tmpC.setHex(rail ? 0x7d776d : 0x5f6469));
      // Brüstungen
      for (const side of [-1, 1]) {
        const ox = ew ? 0 : side * (w / 2), oz = ew ? side * (w / 2) : 0;
        tmpM.compose(tmpP.set(x + 0.5 + ox, 0.06, y + 0.5 + oz), NOROT, tmpS.set(ew ? 1.02 : 0.03, 0.05, ew ? 0.03 : 1.02));
        deck.setMatrixAt(k, tmpM); deck.setColorAt(k++, tmpC.setHex(0xc9c5ba));
      }
    }
    deck.count = k;
    deck.castShadow = true; deck.receiveShadow = true;
    g.add(deck);
    return g;
  }

  private layoutSites(time: number) {
    const cons = this.style.construction;
    const m = this.sites;
    let k = 0;
    if (cons) for (const [id, prog] of cons) {
      const b = this.city.buildings[id];
      const parts = this.slots[id];
      if (!parts || k > m.instanceMatrix.count - 6) continue;
      const bx = b.x + b.ox, bz = b.y + b.oy, base = parts[0].y;
      let top = 0;
      for (const s of parts) if (s.mesh === 'body') top = Math.max(top, s.base.y1);
      const h = Math.max(0.04, top * Math.min(1, prog));
      // Rohbau
      for (const s of parts) {
        if (s.mesh !== 'body' || s.base.y0 > h) continue;
        const p = s.base, y1 = Math.min(p.y1, h);
        tmpM.compose(tmpP.set(bx + (p.x0 + p.x1) / 2, base + p.y0 - (p.y0 === 0 ? 0.3 : 0), bz + (p.z0 + p.z1) / 2), NOROT, tmpS.set(p.x1 - p.x0, y1 - p.y0 + (p.y0 === 0 ? 0.3 : 0), p.z1 - p.z0));
        m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(0xc9c4b9));
        if (k > m.instanceMatrix.count - 6) break;
      }
      // Kran: Mast, Ausleger (dreht sich langsam), Gegengewicht
      const mh = top + 0.45, cx = bx + b.w * 0.85, cz = bz + b.d * 0.15;
      tmpM.compose(tmpP.set(cx, base - 0.1, cz), NOROT, tmpS.set(0.05, mh + 0.1, 0.05)); m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(0xd89a2c));
      const ang = time * 0.25 + id;
      tmpQ.setFromAxisAngle(new THREE.Vector3(0, 1, 0), ang);
      const jl = 1.3;
      tmpM.compose(tmpP.set(cx - Math.cos(ang) * jl * 0.3, base + mh, cz + Math.sin(ang) * jl * 0.3), tmpQ, tmpS.set(jl, 0.04, 0.04)); m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(0xd89a2c));
      tmpM.compose(tmpP.set(cx + Math.cos(ang) * 0.32, base + mh - 0.05, cz - Math.sin(ang) * 0.32), tmpQ, tmpS.set(0.14, 0.08, 0.1)); m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(0x6b6b66));
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }

  private layoutParcels() {
    const st = this.style, m = this.parcels;
    let k = 0;
    if (st.showParcels) for (const p of this.city.parcels) {
      const s = st.parcelState?.(p.id) ?? 'free';
      const col = s === 'free' ? 0xf2efe2 : s === 'zoned' ? 0xe9a23b : s === 'building' ? 0xd9b25a : 0x8fb3c9;
      for (const t of p.tiles) {
        const x = t % this.city.n, y = Math.floor(t / this.city.n);
        if (k >= 1200) break;
        tmpM.compose(tmpP.set(x + 0.5, this.prep.heightAt(x + 0.5, y + 0.5) + 0.03, y + 0.5), NOROT, tmpS.set(1, 1, 1));
        m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(col));
      }
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  private layoutMarkers() {
    const ms = this.style.markers ?? [], m = this.markers;
    const COL: Record<string, number> = { lena: 0xe9a23b, apply: 0x56b4e9, reject: 0xd55e00, home: 0x009e73, move: 0xf0e442 };
    let k = 0;
    for (const mk of ms.slice(0, 64)) {
      const y = this.prep.heightAt(mk.x, mk.y);
      // auf Dachhöhe heben, wenn ein Gebäude dort steht
      const bid = this.city.tileBuilding[idx(Math.max(0, Math.min(this.city.n - 1, Math.floor(mk.x))), Math.max(0, Math.min(this.city.n - 1, Math.floor(mk.y))), this.city.n)];
      let top = 0;
      if (bid >= 0 && this.slots[bid]) for (const s of this.slots[bid]) top = Math.max(top, s.base.y1);
      const sc = mk.kind === 'lena' ? 1.4 : 1;
      tmpM.compose(tmpP.set(mk.x, y + top, mk.y), NOROT, tmpS.set(sc, sc, sc));
      m.setMatrixAt(k, tmpM); m.setColorAt(k++, tmpC.setHex(COL[mk.kind] ?? 0xffffff));
    }
    m.count = k;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  private boundsOf(id: number) {
    const b = this.city.buildings[id], slots = this.slots[id];
    if (!slots) return null;
    let x0 = 9, z0 = 9, x1 = -9, z1 = -9, y1 = 0;
    for (const s of slots) { x0 = Math.min(x0, s.base.x0); z0 = Math.min(z0, s.base.z0); x1 = Math.max(x1, s.base.x1); z1 = Math.max(z1, s.base.z1); y1 = Math.max(y1, s.base.y1); }
    return { x: b.x + b.ox + (x0 + x1) / 2, z: b.y + b.oy + (z0 + z1) / 2, w: x1 - x0 + 0.04, d: z1 - z0 + 0.04, y: slots[0].y, h: y1 + 0.02 };
  }
  private layoutSelection() {
    const put = (box: THREE.LineSegments, id: number | null | undefined) => {
      const bb = id === null || id === undefined ? null : this.boundsOf(id);
      box.visible = !!bb;
      if (bb) { box.position.set(bb.x, bb.y, bb.z); box.scale.set(bb.w, bb.h, bb.d); }
    };
    put(this.selBox, this.style.selected);
    put(this.hovBox, this.hover !== this.style.selected ? this.hover : null);
  }
  setHover(id: number | null) {
    if (id === this.hover) return;
    this.hover = id;
    this.layoutSelection();
    this.dirty = true;
  }
}

function city64(p: Prepared) { return p.city.n; }

function canvasTex(cv: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

function skyTexture() {
  const cv = document.createElement('canvas');
  cv.width = 2; cv.height = 256;
  const g = cv.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#' + SKY_TOP.toString(16));
  gr.addColorStop(0.6, '#' + HAZE.toString(16));
  gr.addColorStop(1, '#' + HAZE.toString(16));
  g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// einfache Zusammenführung (ohne addons), nicht-indizierte Geometrien
function mergeGeos(gs: THREE.BufferGeometry[]) {
  const parts = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0;
  for (const g of parts) n += g.getAttribute('position').count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) {
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    pos.set(g.getAttribute('position').array as Float32Array, o * 3);
    nor.set(g.getAttribute('normal').array as Float32Array, o * 3);
    o += g.getAttribute('position').count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

export { shade };
