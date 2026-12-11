// ILUMI · Motion 3D de aniversário — template
// Direção: "luz". Ambiente esmeralda profundo, feixes de luz, anéis dourados em órbita,
// nome em 3D letra a letra e tipografia moderna (Inter Display). A arte do Canva é só
// inspiração: mesmos textos, mesma ordem (abertura → nome → foto → desejos → assinatura).
// Entre um aniversariante e outro mudam apenas NOME e FOTO (config.json ou ?nome=&foto=).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TTFLoader } from 'three/addons/loaders/TTFLoader.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// ───────────────────────────── constantes fixas
const W = 1080, H = 1920, FPS = 30, DURATION = 23; // mesma duração da referência (e da trilha)
const FOV = 30;
const D = (H / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const C = { deep: '#02120a', emerald: '#0b4a24', brand: '#169446' };
// linha do tempo (s)
const T = { intro: 0, s1: 2.6, s2: 8.6, s3: 14.6, end: 19.6 };

// ───────────────────────────── utilidades
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const prog = (t, a, d) => clamp01((t - a) / d);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeOutExpo = (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const easeInExpo = (x) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10));
const lerp = (a, b, k) => a + (b - a) * k;
const deg = THREE.MathUtils.degToRad;
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// design px (x da esquerda, y do topo) → mundo, compensando a profundidade
function at(x, y, z = 0) { const s = (D - z) / D; return new THREE.Vector3((x - W / 2) * s, (H / 2 - y) * s, z); }
const depthScale = (z) => (D - z) / D;
function keyed(t, keys) { // [[tempo, número ou array], ...] com easeInOut entre chaves
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, a] = keys[i], [t1, b] = keys[i + 1];
    if (t <= t1) { const k = easeInOut((t - t0) / (t1 - t0)); return Array.isArray(a) ? a.map((v, j) => lerp(v, b[j], k)) : lerp(a, b, k); }
  }
  return keys[keys.length - 1][1];
}

export async function createEngine(A) {
// fontes (embutidas): registradas via FontFace, sem depender de URLs
for (const [w, buf] of [[600, A.inter600], [700, A.inter700], [800, A.inter800], [900, A.inter900]])
  document.fonts.add(await new FontFace('Inter Display', buf, { weight: String(w) }).load());
document.fonts.add(await new FontFace('Open Sans', A.openSans600, { weight: '600' }).load());
let NOME = 'NOME';
// ───────────────────────────── renderer
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H);
renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, W / H, 10, 14000);
camera.position.set(0, 0, D);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0xfff3dc, 0x0b5a26, 1.0));
const key = new THREE.DirectionalLight(0xfff0d6, 2.8); key.position.set(-700, 900, 1500); scene.add(key);
const rim = new THREE.DirectionalLight(0x7dffb0, 1.6); rim.position.set(900, -200, -700); scene.add(rim);

// ───────────────────────────── materiais
const goldMetal = (o = {}) => new THREE.MeshPhysicalMaterial({
  color: 0xf3c867, metalness: 1, roughness: 0.18, clearcoat: 0.6, clearcoatRoughness: 0.12,
  emissive: 0x6e4a0c, emissiveIntensity: 0.4, envMapIntensity: 1.4, transparent: true, ...o,
});
const canvasTex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const fxVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;

// ───────────────────────────── fundo: esmeralda com brilho que respira + linhas diagonais (eco da arte)
const bgMat = new THREE.ShaderMaterial({
  uniforms: {
    time: { value: 0 }, deep: { value: new THREE.Color(C.deep) }, emerald: { value: new THREE.Color(C.emerald) },
    brand: { value: new THREE.Color(C.brand) }, glowPos: { value: new THREE.Vector2(0.5, 0.55) }, fade: { value: 0 },
  },
  vertexShader: fxVert,
  fragmentShader: /* glsl */`
    uniform float time, fade; uniform vec3 deep, emerald, brand; uniform vec2 glowPos; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    void main(){
      vec2 p = vUv * vec2(1.0, 1.7778);
      vec2 g = glowPos * vec2(1.0, 1.7778);
      float d = length(p - g);
      vec3 c = mix(emerald, deep, smoothstep(0.0, 1.15, d));
      c += brand * 0.22 * exp(-d * d * 5.0);
      float n = noise(p * 2.2 + vec2(time * 0.05, -time * 0.03)) * 0.6 + noise(p * 5.0 - time * 0.04) * 0.4;
      c *= 0.9 + 0.22 * n;
      // linhas diagonais finas no alto à direita, com um brilho que corre por elas
      float s = (vUv.x + (1.0 - vUv.y) * 0.5625) * 46.0;
      float ln = smoothstep(0.06, 0.0, abs(fract(s) - 0.5) - 0.44);
      float band = smoothstep(0.45, 0.8, vUv.x + vUv.y * 0.35) * smoothstep(1.45, 1.1, vUv.x + vUv.y * 0.35);
      float run = 0.5 + 0.5 * sin(s * 0.35 - time * 1.6);
      c += brand * ln * band * (0.12 + 0.18 * run);
      gl_FragColor = vec4(c * fade, 1.0);
    }`,
  depthWrite: false,
});
const BG_Z = -1600;
const bg = new THREE.Mesh(new THREE.PlaneGeometry(W * depthScale(BG_Z) * 1.15, H * depthScale(BG_Z) * 1.15), bgMat);
bg.position.z = BG_Z; bg.renderOrder = -10; scene.add(bg);

// feixes de luz vindos do alto
function beamTexture() {
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 512;
  const g = cv.getContext('2d');
  const v = g.createLinearGradient(0, 0, 0, 512); v.addColorStop(0, 'rgba(255,255,255,1)'); v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v; g.fillRect(0, 0, 128, 512);
  g.globalCompositeOperation = 'destination-in';
  const h = g.createLinearGradient(0, 0, 128, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(0.5, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = h; g.fillRect(0, 0, 128, 512);
  return canvasTex(cv);
}
const beamTex = beamTexture();
const beams = [[-260, -14, 0xffe7b0, 0.10], [120, 6, 0xd9ffe4, 0.08], [420, 18, 0xffe7b0, 0.07]].map(([x, r, col, a], i) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(380, 2600), new THREE.MeshBasicMaterial({
    map: beamTex, color: col, transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.geometry.translate(0, -1300, 0);
  m.position.copy(at(540 + x, -200, -600)); m.rotation.z = deg(r); m.renderOrder = -8; scene.add(m);
  return { m, base: a, r, ph: i * 1.9 };
});

// partículas douradas em profundidade (bokeh)
const dustGeo = new THREE.BufferGeometry();
{
  const r = rng(9), pos = [], sz = [], sd = [];
  for (let i = 0; i < 140; i++) { pos.push((r() - 0.5) * 1700, (r() - 0.5) * 2600, -900 + r() * 1500); sz.push(2 + r() * 7); sd.push(r()); }
  dustGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  dustGeo.setAttribute('size', new THREE.Float32BufferAttribute(sz, 1));
  dustGeo.setAttribute('seed', new THREE.Float32BufferAttribute(sd, 1));
}
const dustMat = new THREE.ShaderMaterial({
  uniforms: { time: { value: 0 }, fade: { value: 0 } },
  vertexShader: /* glsl */`
    attribute float size, seed; uniform float time; varying float vA, vSoft;
    void main(){
      vec3 p = position; p.y = mod(p.y + time * (10.0 + seed * 22.0) + 1300.0, 2600.0) - 1300.0;
      p.x += sin(time * 0.35 + seed * 30.0) * 24.0;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      vSoft = clamp(abs(-mv.z - ${D.toFixed(1)}) / 800.0, 0.0, 1.0);
      vA = (0.45 + 0.35 * sin(time * 1.4 + seed * 50.0)) * (1.0 - 0.55 * vSoft);
      gl_PointSize = size * (1.0 + vSoft * 4.0) * (${D.toFixed(1)} / -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    uniform float fade; varying float vA, vSoft;
    void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; float a = 1.0 - smoothstep(mix(0.25, 0.0, vSoft), 1.0, d);
      gl_FragColor = vec4(vec3(1.0, 0.85, 0.5) * 1.6, a * vA * fade * 0.55); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
});
const dust = new THREE.Points(dustGeo, dustMat); dust.renderOrder = 40; scene.add(dust);

// ───────────────────────────── texto em plano, com revelação "sobe pela máscara"
const textFrag = /* glsl */`
  uniform sampler2D map; uniform float opacity, shift, sheen, sheenAmt; uniform vec3 sheenColor; varying vec2 vUv;
  void main(){
    vec2 uv = vec2(vUv.x, vUv.y + shift);
    if (uv.y < 0.0 || uv.y > 1.0) discard;
    vec4 c = texture2D(map, uv);
    float d = (vUv.x + (vUv.y - 0.5) * 0.3) - sheen;
    float band = exp(-d * d / 0.004) * sheenAmt;
    c.rgb = mix(c.rgb, sheenColor, clamp(band, 0.0, 1.0) * 0.7) + sheenColor * band * 0.9 * c.a;
    gl_FragColor = vec4(c.rgb, c.a * opacity);
  }`;
function textMat(tex) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, opacity: { value: 0 }, shift: { value: 1 }, sheen: { value: -2 }, sheenAmt: { value: 0 }, sheenColor: { value: new THREE.Color(0xfff1c8) } },
    vertexShader: fxVert, fragmentShader: textFrag, transparent: true, depthWrite: false, depthTest: false,
  });
}
// style: { weight, size, spacing (em), fill: branco | 'gold', maxW, family }
function textPlane(str, style, x, y, z = 60) {
  const S = 2, m = document.createElement('canvas').getContext('2d');
  let size = style.size;
  const sp = style.spacing || 0;
  const font = (sz) => `${style.weight} ${sz}px "${style.family || 'Inter Display'}"`;
  const measure = (sz) => { m.font = font(sz); m.letterSpacing = `${sp * sz}px`; return m.measureText(str).width - sp * sz; };
  let w = measure(size);
  if (style.maxW && w > style.maxW) { size *= style.maxW / w; w = measure(size); }
  const padX = 30, padTop = size * 0.42, padBot = size * 0.3;
  const capH = size * 0.73, h = padTop + capH + padBot;
  const cv = document.createElement('canvas'); cv.width = Math.ceil((w + padX * 2) * S); cv.height = Math.ceil(h * S);
  const g = cv.getContext('2d'); g.scale(S, S);
  g.font = font(size); g.letterSpacing = `${sp * size}px`; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  if (style.fill === 'gold') {
    const gr = g.createLinearGradient(0, padTop, 0, padTop + capH);
    gr.addColorStop(0, '#fbe7a8'); gr.addColorStop(0.5, '#e9c063'); gr.addColorStop(1, '#c08f2f'); g.fillStyle = gr;
  } else g.fillStyle = style.fill || '#fff';
  g.shadowColor = 'rgba(0,25,10,0.5)'; g.shadowBlur = size * 0.25; g.shadowOffsetY = size * 0.06;
  g.fillText(str, padX, padTop + capH);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), textMat(canvasTex(cv)));
  const s = depthScale(z);
  mesh.scale.set((w + padX * 2) * s, h * s, 1);
  const p = at(x, y - capH / 2 - padTop + h / 2, z); // y = centro das maiúsculas
  mesh.position.copy(p); mesh.renderOrder = 30; mesh.visible = false; scene.add(mesh);
  return { mesh, base: p.clone(), w, size };
}
// entra subindo pela máscara em [a, a+d]; sai subindo em [b, b+d2]
function animLine(L, t, a, b, d = 0.9, d2 = 0.6, sheenAt = null) {
  const pin = easeOutExpo(prog(t, a, d)), pout = easeInExpo(prog(t, b, d2));
  const u = L.mesh.material.uniforms;
  u.shift.value = (1 - pin) * -1.0 + pout * 1.0;
  u.opacity.value = pin * (1 - pout);
  L.mesh.visible = u.opacity.value > 0.001;
  L.mesh.position.z = L.base.z + 40 * pout;
  if (sheenAt !== null) {
    const ps = prog(t, sheenAt, 1.2);
    u.sheen.value = lerp(-0.3, 1.4, easeInOut(ps)); u.sheenAmt.value = ps > 0 && ps < 1 ? 0.8 : 0;
  }
}

// ───────────────────────────── logo oficial (PNG branco) + assinatura
const logoImg = new Image(); logoImg.src = URL.createObjectURL(new Blob([A.logo], { type: 'image/png' })); await logoImg.decode();
const logoTex = new THREE.Texture(logoImg); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 8; logoTex.needsUpdate = true;
const LOGO_AR = logoImg.width / logoImg.height;
const logoMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: logoTex }, opacity: { value: 0 }, wipe: { value: 1 }, sheen: { value: -2 }, sheenAmt: { value: 0 } },
  vertexShader: fxVert,
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform float opacity, wipe, sheen, sheenAmt; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(map, vUv);
      float a = smoothstep(wipe, wipe - 0.08, vUv.x);
      float d = (vUv.x + (vUv.y - 0.5) * 0.25) - sheen;
      float band = exp(-d * d / 0.003) * sheenAmt;
      c.rgb = mix(c.rgb, vec3(1.0, 0.86, 0.52), clamp(band, 0.0, 1.0) * 0.8) + vec3(1.0, 0.9, 0.6) * band * c.a * 0.8;
      gl_FragColor = vec4(c.rgb, c.a * a * opacity);
    }`,
  transparent: true, depthWrite: false, depthTest: false,
});
const logo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), logoMat); logo.renderOrder = 35; scene.add(logo);
const tagline = textPlane('A marca do lar brasileiro', { weight: 600, size: 50, family: 'Open Sans', spacing: 0.01 }, 540, 1050, 40);

// ───────────────────────────── anéis dourados em órbita (assinatura visual do vídeo)
const ringGroup = new THREE.Group(); scene.add(ringGroup);
const ringMat = goldMetal({ emissiveIntensity: 0.55 });
const rings = [[1.0, 3.2, 0], [1.08, 1.8, 1], [1.16, 1.2, 2]].map(([r, tube, i]) => {
  const m = new THREE.Mesh(new THREE.TorusGeometry(r, tube / 400, 12, 220), ringMat);
  const holder = new THREE.Group(); holder.add(m); ringGroup.add(holder);
  return { m, holder, i };
});
const glintTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.2, 'rgba(255,230,170,0.6)'); gr.addColorStop(1, 'rgba(255,200,100,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return canvasTex(cv); })();
rings.forEach((r) => { // ponto de luz que corre sobre cada anel
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glintTex, color: new THREE.Color(2.2, 1.9, 1.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(0.09); r.m.add(s); r.glint = s;
});
function animRings(t) {
  // [tempo, [x, y, z, raio, abertura (1 = órbita inclinada, 0 = halo achatado), opacidade]]
  const [x, y, z, R, open, op] = keyed(t, [
    [0.4, [540, 960, -300, 120, 1, 0]], [2.2, [540, 960, -260, 560, 0.85, 1]],
    [3.4, [540, 860, -380, 610, 0, 0.75]], [7.9, [540, 860, -380, 630, 0, 0.75]],
    [9.4, [540, 720, 10, 418, 1, 1]], [14.0, [540, 720, 10, 418, 1, 1]],
    [15.4, [540, 950, -500, 620, 0, 0.6]], [19.2, [540, 950, -500, 640, 0, 0.6]],
    [20.6, [540, 940, -200, 580, 0, 1]], [23, [540, 940, -200, 600, 0, 1]],
  ]);
  ringGroup.position.copy(at(x, y, z));
  ringGroup.scale.setScalar(R * depthScale(z));
  ringMat.opacity = op * easeOut(prog(t, 0.4, 1.0));
  ringGroup.visible = ringMat.opacity > 0.001;
  rings.forEach((r) => {
    const sp = [0.22, -0.31, 0.17][r.i];
    r.holder.rotation.set(deg([68, 76, 60][r.i]) * open + deg(5) * Math.sin(t * 0.5 + r.i),
      deg([25, -35, 70][r.i]) * open + t * sp * open + deg(6) * Math.sin(t * 0.4 + r.i * 2) * (1 - open), 0);
    r.m.rotation.z = t * (0.6 + r.i * 0.25) * (r.i % 2 ? -1 : 1);
    const a = t * (0.9 + r.i * 0.3) + r.i * 2;
    r.glint.position.set(Math.cos(a), Math.sin(a), 0);
    r.glint.material.opacity = ringMat.opacity * (0.7 + 0.3 * Math.sin(t * 3 + r.i));
  });
}

// ───────────────────────────── traço de luz (abertura) e filetes dourados
function streakTexture() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 64; const g = cv.getContext('2d');
  const h = g.createLinearGradient(0, 0, 1024, 0); h.addColorStop(0, 'rgba(255,220,150,0)'); h.addColorStop(0.75, 'rgba(255,236,190,0.9)'); h.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = h; g.fillRect(0, 0, 1024, 64);
  g.globalCompositeOperation = 'destination-in';
  const v = g.createLinearGradient(0, 0, 0, 64); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.5, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = v; g.fillRect(0, 0, 1024, 64); return canvasTex(cv);
}
const introStreak = new THREE.Mesh(new THREE.PlaneGeometry(900, 26), new THREE.MeshBasicMaterial({
  map: streakTexture(), color: new THREE.Color(2.6, 2.2, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0,
}));
introStreak.geometry.translate(-450, 0, 0); introStreak.renderOrder = 45; scene.add(introStreak);
const hair = (w) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.45, 0.8), transparent: true, opacity: 0, depthWrite: false }));
  m.renderOrder = 31; scene.add(m); return m;
};

// ───────────────────────────── balões cromados (verde ILUMI, dourado, pérola)
function balloonGeometry() {
  const g = new THREE.SphereGeometry(1, 72, 54), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = y < 0 ? 1 - 0.22 * y * y : 1 + 0.03 * y;
    p.setXYZ(i, x * k, y * 1.15, z * k);
  }
  g.computeVertexNormals(); return g;
}
const balloonGeo = balloonGeometry(), knotGeo = new THREE.ConeGeometry(0.11, 0.15, 24);
const BMAT = {
  gold: goldMetal({ transparent: false, roughness: 0.14, emissiveIntensity: 0.3 }),
  green: new THREE.MeshPhysicalMaterial({ color: 0x1aa452, metalness: 0.95, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.08, emissive: 0x06381a, emissiveIntensity: 0.5, envMapIntensity: 1.5 }),
  pearl: new THREE.MeshPhysicalMaterial({ color: 0xc9c3b8, metalness: 0.25, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.1, iridescence: 0.35, iridescenceIOR: 1.3, envMapIntensity: 0.45 }),
};
const stringMat = new THREE.MeshBasicMaterial({ color: 0xf1ddb0, transparent: true, opacity: 0.55 });
function makeBalloon(kind, R, seed) {
  const r = rng(seed), g = new THREE.Group();
  const body = new THREE.Mesh(balloonGeo, BMAT[kind]); body.scale.setScalar(R); body.rotation.y = r() * 6;
  const knot = new THREE.Mesh(knotGeo, BMAT[kind]); knot.scale.setScalar(R); knot.position.y = -R * 1.2; knot.rotation.x = Math.PI;
  const pts = []; for (let i = 0; i <= 12; i++) pts.push(new THREE.Vector3(Math.sin(i * 0.7 + seed) * 10 * (i / 12), -R * 1.28 - i * 60, 0));
  const str = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 1.2, 5), stringMat);
  g.add(body, knot, str); scene.add(g);
  return { g, ph: r() * 6.28 };
}
// [tipo, raio, chaves [tempo, [x, y, z]]] — entram por baixo, emolduram cada cena e sobem para fora
const BALLOONS = [
  ['gold', 150, [[2.4, [130, 2300, 120]], [4.2, [120, 1500, 120]], [8.2, [90, 1380, 120]], [9.6, [-40, 300, 160]], [14.2, [-60, 260, 160]], [15.6, [-140, -500, 160]]]],
  ['green', 170, [[2.6, [960, 2400, -80]], [4.4, [960, 1300, -80]], [8.2, [980, 1200, -80]], [9.8, [1080, 420, -120]], [14.2, [1100, 380, -120]], [15.8, [1200, -600, -120]]]],
  ['pearl', 120, [[2.8, [880, 2300, 260]], [4.6, [900, 1640, 260]], [8.2, [920, 1600, 260]], [9.9, [1010, 1580, 300]], [14.2, [1020, 1560, 300]], [15.8, [1120, 2500, 300]]]],
  ['green', 110, [[2.9, [-60, 2200, -300]], [4.9, [20, 1050, -300]], [8.2, [10, 980, -300]], [10.0, [60, 1300, -360]], [14.2, [50, 1260, -360]], [15.9, [-120, 2400, -360]]]],
  ['gold', 95, [[3.0, [1000, 2200, -420]], [5.0, [760, 330, -420]], [8.2, [780, 300, -420]], [9.7, [860, 140, -520]], [14.2, [880, 120, -520]], [15.9, [980, -500, -520]]]],
].map(([kind, R, keys], i) => ({ ...makeBalloon(kind, R, 31 + i * 7), keys }));
function animBalloons(t) {
  BALLOONS.forEach((b) => {
    const [x, y, z] = keyed(t, b.keys);
    b.g.position.copy(at(x + 8 * Math.sin(t * 0.7 + b.ph), y + 12 * Math.sin(t * 1.0 + b.ph), z));
    b.g.scale.setScalar(depthScale(z));
    b.g.rotation.z = deg(4) * Math.sin(t * 0.8 + b.ph); b.g.rotation.y = t * 0.15 + b.ph;
    b.g.visible = t > b.keys[0][0] - 0.1 && t < b.keys[b.keys.length - 1][0] + 0.1;
  });
}

// ───────────────────────────── NOME em 3D, letra a letra
const fontData = Object.assign(new TTFLoader(), { reversed: true }).parse(A.interBlack3d);
const font = new Font(fontData);
const NAME_Y = 830, NAME_Z = 40, NAME_MAXW = 900, NAME_SIZE = 168;
const nameGroup = new THREE.Group(); scene.add(nameGroup);
const nameFront = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
const nameSide = goldMetal({ emissiveIntensity: 0.5 });
let letters = [];
const nameAdj = { scale: 1, dx: 0, dy: 0 };
function buildName(str) {
  NOME = (str || '').trim().toLocaleUpperCase('pt-BR') || 'NOME';
  for (const L of letters) { nameGroup.remove(L.pivot); L.pivot.children[0].geometry.dispose(); }
  letters = [];
  const scale = NAME_SIZE / font.data.resolution, track = NAME_SIZE * 0.02;
  let x = 0; const parts = [];
  for (const ch of NOME) {
    const glyph = font.data.glyphs[ch] || font.data.glyphs['?'];
    const adv = glyph.ha * scale;
    if (ch !== ' ') {
      const geo = new TextGeometry(font.data.glyphs[ch] ? ch : '?', { font, size: NAME_SIZE, depth: 34, curveSegments: 8, bevelEnabled: true, bevelThickness: 4, bevelSize: 2.6, bevelSegments: 3 });
      geo.computeBoundingBox(); const bb = geo.boundingBox, cx = (bb.min.x + bb.max.x) / 2;
      geo.translate(-cx, -NAME_SIZE * 0.36, -17);
      parts.push({ geo, x: x + cx });
    }
    x += adv + track;
  }
  const total = Math.max(1, x - track);
  parts.forEach((p, i) => {
    const pivot = new THREE.Group(); pivot.add(new THREE.Mesh(p.geo, [nameFront, nameSide]));
    pivot.position.set(p.x - total / 2, 0, 0);
    nameGroup.add(pivot); letters.push({ pivot, i });
  });
  // nome longo: reduz só o necessário para caber na largura máxima
  nameGroup.userData.fit = Math.min(1, NAME_MAXW / total);
  return nameGroup.userData.fit;
}
buildName('NOME');
function animName(t) {
  const a = T.s1 + 1.0, out = T.s2 - 0.55;
  nameGroup.position.copy(at(540 + nameAdj.dx, NAME_Y + nameAdj.dy, NAME_Z)); nameGroup.scale.setScalar(depthScale(NAME_Z) * nameGroup.userData.fit * nameAdj.scale);
  nameGroup.rotation.y = deg(7) * Math.sin((t - a) * 0.55);
  nameGroup.rotation.x = deg(3) * Math.sin((t - a) * 0.4 + 1);
  let vis = 0;
  letters.forEach((L) => {
    const pin = prog(t, a + L.i * 0.06, 1.1), pout = prog(t, out + L.i * 0.025, 0.55);
    const e = easeOutExpo(pin), o = easeInExpo(pout);
    L.pivot.position.z = -260 * (1 - e) + 220 * o;
    L.pivot.position.y = -70 * (1 - e) + 60 * o;
    L.pivot.rotation.x = deg(85) * (1 - e) - deg(50) * o;
    L.pivot.visible = pin > 0 && pout < 1;
    vis = Math.max(vis, easeOut(pin) * (1 - o));
  });
  nameFront.opacity = nameSide.opacity = vis;
  nameGroup.visible = vis > 0.001;
}

// ───────────────────────────── FOTO: disco com borda dourada, giro 3D e reflexo de vidro
const PHOTO = { x: 540, y: 720, r: 380, z: 10 };
let photoTex = canvasTex(A.placeholder);
function photoRect(img, focus, zoom) { // "cover" no círculo, centrado no ponto de foco
  const a = img.width / img.height; let fw = a > 1 ? 1 / a : 1, fh = a > 1 ? 1 : a; fw /= zoom; fh /= zoom;
  return new THREE.Vector4(Math.min(1 - fw, Math.max(0, focus.x - fw / 2)), Math.min(1 - fh, Math.max(0, (1 - focus.y) - fh / 2)), fw, fh);
}
const photoMat = new THREE.ShaderMaterial({
  uniforms: { map: { value: photoTex }, rect: { value: photoRect(photoTex.image, { x: 0.5, y: 0.45 }, 1) },
    opacity: { value: 0 }, kb: { value: 1 }, glare: { value: -1 } },
  vertexShader: fxVert,
  fragmentShader: /* glsl */`
    uniform sampler2D map; uniform vec4 rect; uniform float opacity, kb, glare; varying vec2 vUv;
    void main(){
      vec2 c = vUv - 0.5; float r = length(c) * 2.0;
      float edge = 1.0 - smoothstep(0.995, 1.0, r);
      vec3 col = texture2D(map, rect.xy + (c / kb + 0.5) * rect.zw).rgb;
      col *= 1.0 - 0.25 * smoothstep(0.75, 1.0, r);
      float d = (vUv.x - vUv.y * 0.6) - glare;
      col += vec3(1.0, 0.95, 0.85) * exp(-d * d / 0.006) * 0.05;
      gl_FragColor = vec4(col, edge * opacity);
    }`,
  transparent: true, depthWrite: false,
});
const photo = new THREE.Group(); scene.add(photo);
const photoDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 180), photoMat); photoDisc.renderOrder = 20;
photoMat.depthTest = false; // os anéis orbitam por trás: nada cruza o rosto
const photoRim = new THREE.Mesh(new THREE.TorusGeometry(1.004, 0.012, 20, 240), goldMetal({ emissiveIntensity: 0.6 }));
const haloCv = document.createElement('canvas'); haloCv.width = haloCv.height = 256;
{ const g = haloCv.getContext('2d'), gr = g.createRadialGradient(128, 128, 70, 128, 128, 128);
  gr.addColorStop(0, 'rgba(60,230,120,0.55)'); gr.addColorStop(0.5, 'rgba(40,190,95,0.18)'); gr.addColorStop(1, 'rgba(30,160,80,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
const photoHalo = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), new THREE.MeshBasicMaterial({ map: canvasTex(haloCv), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
photoHalo.position.z = -0.4; photoHalo.renderOrder = 15;
photo.add(photoHalo, photoDisc, photoRim);
function animPhoto(t) {
  const a = T.s2 + 0.2, out = T.s3 - 0.6;
  const pin = prog(t, a, 1.6), pout = prog(t, out, 0.7);
  const e = easeOutExpo(pin), o = easeInExpo(pout);
  const z = PHOTO.z - 500 * (1 - e) + 300 * o;
  photo.position.copy(at(PHOTO.x, PHOTO.y, z));
  photo.scale.setScalar(PHOTO.r * depthScale(z) * (1 + 0.02 * prog(t, a + 1.5, 4)));
  photo.rotation.y = deg(-80) * (1 - e) + deg(3) * Math.sin(t * 0.6) + deg(30) * o;
  photo.rotation.x = deg(1.5) * Math.sin(t * 0.5 + 1);
  const v = easeOut(pin) * (1 - o);
  photoMat.uniforms.opacity.value = v; photoRim.material.opacity = v; photoHalo.material.opacity = v * (0.75 + 0.25 * Math.sin(t * 1.3));
  photoMat.uniforms.kb.value = 1 + 0.03 * prog(t, a, 6);
  photoMat.uniforms.glare.value = lerp(-0.9, 1.4, easeInOut(prog(t, a + 1.2, 1.6)));
  photo.visible = v > 0.001;
}

// ───────────────────────────── textos de cada cena (os mesmos da arte original)
const GOLD = { weight: 600, size: 40, spacing: 0.28, fill: 'gold' };
const S1 = {
  label: textPlane('HOJE É UM DIA ESPECIAL,', GOLD, 540, 650),
  l1: textPlane('PARABÉNS PELO SEU', { weight: 700, size: 64, spacing: 0.02 }, 540, 1010),
  l2: textPlane('ANIVERSÁRIO!', { weight: 800, size: 96, spacing: 0.01, fill: 'gold' }, 540, 1110),
};
const hairTop = hair(520), hairBot = hair(520);
const S2 = {
  l1: textPlane('OBRIGADO', { weight: 900, size: 132, spacing: 0.01 }, 540, 1255),
  l2: textPlane('POR FAZER PARTE DA', { weight: 700, size: 58, spacing: 0.04 }, 540, 1375),
  l3: textPlane('NOSSA EQUIPE!', { weight: 800, size: 74, spacing: 0.03, fill: 'gold' }, 540, 1468),
};
const S3 = {
  l1: textPlane('DESEJAMOS A VOCÊ', { weight: 700, size: 62, spacing: 0.03 }, 540, 690),
  l2: textPlane('UM ANO REPLETO DE', { weight: 700, size: 62, spacing: 0.03 }, 540, 782),
  l3: textPlane('CONQUISTAS', { weight: 900, size: 140, spacing: 0.0, fill: 'gold', maxW: 940 }, 540, 930),
  l4: textPlane('E FELICIDADES.', { weight: 900, size: 116, spacing: 0.0, maxW: 940 }, 540, 1080),
  l5: textPlane('APROVEITE SEU DIA!', { ...GOLD, size: 44 }, 540, 1215),
};

// ───────────────────────────── pós: bloom só no que passa de 1.0 (luzes), vinheta, grão, fade
const composer = new EffectComposer(renderer); composer.setPixelRatio(1); composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), 0.55, 0.6, 1.15));
const finish = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, seed: { value: 0 }, fade: { value: 0 } },
  vertexShader: fxVert,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float seed, fade; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p + seed, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      vec2 off = (vUv - 0.5) * 0.0016;
      vec4 c = texture2D(tDiffuse, vUv); c.r = texture2D(tDiffuse, vUv + off).r; c.b = texture2D(tDiffuse, vUv - off).b;
      vec2 q = (vUv - 0.5) * vec2(1.0, 1.3);
      c.rgb *= 1.0 - 0.35 * smoothstep(0.35, 0.95, length(q));
      c.rgb *= 1.0 + (hash(vUv * 1000.0) - 0.5) * 0.05;
      gl_FragColor = vec4(c.rgb * fade, 1.0);
    }`,
});
composer.addPass(finish); composer.addPass(new OutputPass());

// ───────────────────────────── quadro a quadro
function renderAt(t) {
  // câmera: entra de longe, deriva suave (parallax) e "respira" a cada troca de cena
  const intro = easeOut(prog(t, 0, 3));
  const cx = 18 * Math.sin(t * 2 * Math.PI / 10), cy = 12 * Math.sin(t * 2 * Math.PI / 12 + 1);
  const push = keyed(t, [[0, 260], [3, 0], [8.4, -40], [9.6, 30], [14.4, -30], [15.6, 40], [19.4, -20], [21, 20], [23, -30]]);
  camera.position.set(cx, cy, D + push);
  camera.lookAt(cx * 0.3, cy * 0.3, 0);
  camera.rotation.z += deg(0.4) * Math.sin(t * 0.37) * intro;
  key.position.set(lerp(-1000, 900, (Math.sin(t * 0.28) + 1) / 2), 900 + 250 * Math.sin(t * 0.5), 1500);

  bgMat.uniforms.time.value = t;
  bgMat.uniforms.fade.value = easeOut(prog(t, 0, 1.2));
  bgMat.uniforms.glowPos.value.set(0.5 + 0.08 * Math.sin(t * 0.25), keyed(t, [[0, 0.5], [3, 0.57], [8.6, 0.6], [10, 0.62], [14.6, 0.55], [19.6, 0.52]]));
  beams.forEach((b) => { b.m.material.opacity = b.base * easeOut(prog(t, 0.6, 2)) * (0.75 + 0.25 * Math.sin(t * 0.6 + b.ph)); b.m.rotation.z = deg(b.r + 3 * Math.sin(t * 0.3 + b.ph)); });
  dustMat.uniforms.time.value = t; dustMat.uniforms.fade.value = easeOut(prog(t, 0.3, 2));
  finish.uniforms.seed.value = (t * FPS) % 97;
  finish.uniforms.fade.value = easeOut(prog(t, 0, 0.6));

  // ABERTURA: traço de luz atravessa a tela e revela o logo
  {
    const p = prog(t, 0.35, 1.0);
    introStreak.position.copy(at(lerp(-80, 1180, easeInOut(p)), 960, 80));
    introStreak.material.opacity = Math.sin(Math.PI * p);
    introStreak.visible = p > 0 && p < 1;
  }
  {
    // logo: grande no centro (abertura) → assinatura no rodapé (cenas 1–3) → centro (encerramento)
    const [x, y, w, z] = keyed(t, [[0, [540, 960, 760, 120]], [2.3, [540, 960, 760, 120]], [3.3, [540, 1785, 250, 40]], [19.5, [540, 1785, 250, 40]], [20.3, [540, 900, 820, 60]]]); // pousa no centro quando a trilha diz "ILUMI" (20,2 s)
    const s = depthScale(z);
    logo.position.copy(at(x, y, z)); logo.scale.set(w * s, (w / LOGO_AR) * s, 1);
    logoMat.uniforms.opacity.value = 1;
    logoMat.uniforms.wipe.value = lerp(-0.1, 1.1, easeInOut(prog(t, 0.45, 1.0)));
    const s1 = prog(t, 1.4, 1.0), s2 = prog(t, 20.2, 1.0);
    const sp = s2 > 0 ? s2 : s1;
    logoMat.uniforms.sheen.value = lerp(-0.3, 1.4, easeInOut(sp)); logoMat.uniforms.sheenAmt.value = sp > 0 && sp < 1 ? 0.9 : 0;
    animLine(tagline, t, 21.1, 99, 0.9); // junto com "a marca do lar brasileiro" na trilha
  }
  animRings(t);
  animBalloons(t);

  // CENA 1 · nome
  animLine(S1.label, t, T.s1 + 0.6, T.s2 - 0.7);
  animName(t);
  animLine(S1.l1, t, T.s1 + 1.9, T.s2 - 0.6);
  animLine(S1.l2, t, T.s1 + 2.1, T.s2 - 0.55, 0.9, 0.6, T.s1 + 3.4);
  {
    const p = easeOutExpo(prog(t, T.s1 + 1.5, 1.2)), o = easeInExpo(prog(t, T.s2 - 0.6, 0.5));
    [[hairTop, 718], [hairBot, 935]].forEach(([h, y]) => {
      h.position.copy(at(540, y, 50)); h.scale.set(Math.max(p * (1 - o), 0.0001), 1, 1); h.material.opacity = 0.9 * p * (1 - o);
      h.visible = h.material.opacity > 0.001;
    });
  }

  // CENA 2 · foto
  animPhoto(t);
  animLine(S2.l1, t, T.s2 + 1.3, T.s3 - 0.7, 1.0, 0.6, T.s2 + 3.0);
  animLine(S2.l2, t, T.s2 + 1.6, T.s3 - 0.65);
  animLine(S2.l3, t, T.s2 + 1.8, T.s3 - 0.6, 0.9, 0.6, T.s2 + 3.3);

  // CENA 3 · desejos
  animLine(S3.l1, t, T.s3 + 0.4, T.end - 0.45);
  animLine(S3.l2, t, T.s3 + 0.6, T.end - 0.4);
  animLine(S3.l3, t, T.s3 + 0.9, T.end - 0.35, 1.0, 0.6, T.s3 + 2.3);
  animLine(S3.l4, t, T.s3 + 1.15, T.end - 0.3, 1.0, 0.6, T.s3 + 2.6);
  animLine(S3.l5, t, T.s3 + 1.6, T.end - 0.25);

  composer.render();
}

function setPhoto(src) { // src: canvas
  const old = photoTex; photoTex = canvasTex(src); photoMat.uniforms.map.value = photoTex; if (old !== photoTex) old.dispose();
}
function setFraming(focus, zoom) { photoMat.uniforms.rect.value.copy(photoRect(photoTex.image, focus, zoom)); }
return { W, H, FPS, DURATION, canvas: renderer.domElement, renderAt, setName: buildName, setNameAdj: (a) => Object.assign(nameAdj, a), setPhoto, setFraming,
  photoRect: (img, f, z) => photoRect(img, f, z) };
}
