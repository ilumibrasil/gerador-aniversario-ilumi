// Gerador de vídeo de aniversário ILUMI: tudo roda no navegador (Three.js + WebCodecs + mp4-muxer).
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { createEngine } from './engine.js';
import inter600 from '../assets/inter-SemiBold.woff2';
import inter700 from '../assets/inter-Bold.woff2';
import inter800 from '../assets/inter-ExtraBold.woff2';
import inter900 from '../assets/inter-Black.woff2';
import interBlack3d from '../assets/inter-Black-3d.otf';
import openSans600 from '../assets/open-sans-latin-600-normal.woff2';
import logo from '../assets/logo-ilumi-branco.png';
import trilha from '../assets/trilha-animada.wav';

const $ = (id) => document.getElementById(id);
const buf = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const CAPA_T = 12, NOME_T = 6.2;

const state = { name: '', img: null, focus: { x: 0.5, y: 0.45 }, zoom: 1, nameAdj: { scale: 1, dx: 0, dy: 0 }, t: CAPA_T, busy: false, video: null, file: '' };
let E, audio, raf = 0, playing = null;

function placeholder() {
  const c = document.createElement('canvas'); c.width = c.height = 600; const g = c.getContext('2d');
  const gr = g.createRadialGradient(300, 260, 40, 300, 300, 420); gr.addColorStop(0, '#2b6b45'); gr.addColorStop(1, '#0b2a18');
  g.fillStyle = gr; g.fillRect(0, 0, 600, 600);
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath(); g.arc(300, 240, 105, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(300, 560, 210, 180, 0, Math.PI, 0); g.fill();
  return c;
}

// ───────── prévia
function draw() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => E.renderAt(state.t)); }
function show(t) { stopPlay(); state.t = t; draw(); $('cena-foto').setAttribute('aria-pressed', t === CAPA_T); $('cena-nome').setAttribute('aria-pressed', t === NOME_T); }
function stopPlay() {
  if (!playing) return; playing.src.stop(); playing.ctx.close(); playing = null; $('play').textContent = 'Assistir prévia com som';
}
async function play() {
  if (playing) { stopPlay(); show(state.t); return; }
  const ctx = new AudioContext({ sampleRate: audio.rate });
  const b = ctx.createBuffer(2, audio.ch[0].length, audio.rate); b.copyToChannel(audio.ch[0], 0); b.copyToChannel(audio.ch[1], 1);
  const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination);
  await ctx.resume(); const t0 = ctx.currentTime + 0.05; src.start(t0);
  playing = { ctx, src }; $('play').textContent = 'Parar prévia';
  src.onended = () => { if (playing && playing.src === src) { stopPlay(); show(CAPA_T); } };
  const loop = () => { if (!playing || playing.src !== src) return; E.renderAt(Math.max(0, Math.min(E.DURATION, ctx.currentTime - t0))); requestAnimationFrame(loop); };
  loop();
}

// ───────── foto
function loadPhoto(file) {
  if (!file || !file.type.startsWith('image/')) return msg('Escolha um arquivo de imagem (JPG ou PNG).', true);
  const img = new Image();
  img.onload = () => {
    const max = 2400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src);
    state.img = c; E.setPhoto(c);
    // retrato vertical: rosto costuma ficar no terço de cima
    const a = c.width / c.height;
    state.focus = { x: 0.5, y: a < 0.9 ? 0.38 : 0.45 }; state.zoom = 1; $('zoom').value = 1;
    frame(); show(CAPA_T);
    $('foto-nome').textContent = `${file.name} · ${img.naturalWidth}×${img.naturalHeight}`;
    $('drop').classList.add('ok');
    const small = Math.min(img.naturalWidth, img.naturalHeight) < 500;
    $('aviso-foto').hidden = !small;
    $('ajuste').hidden = false; refresh();
  };
  img.onerror = () => msg('Não consegui abrir essa imagem. Tente salvar como JPG.', true);
  img.src = URL.createObjectURL(file);
}
function clampFocus() {
  const r = E.photoRect(state.img || { width: 1, height: 1 }, { x: 0.5, y: 0.5 }, state.zoom);
  state.focus.x = Math.min(1 - r.z / 2, Math.max(r.z / 2, state.focus.x));
  state.focus.y = Math.min(1 - r.w / 2, Math.max(r.w / 2, state.focus.y));
}
function frame() { clampFocus(); E.setFraming(state.focus, state.zoom); $('zoom-v').textContent = `${state.zoom.toFixed(2)}×`; if (state.t !== CAPA_T) show(CAPA_T); else draw(); }

// arrastar a foto na prévia
{
  const cv = () => E.canvas; let drag = null;
  const onDown = (e) => {
    if (!state.img || state.busy) return;
    const r = cv().getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 1080, y = (e.clientY - r.top) / r.height * 1920;
    if (Math.hypot(x - 540, y - 720) > 420) return; // só dentro do círculo
    if (state.t !== CAPA_T) show(CAPA_T);
    drag = { x: e.clientX, y: e.clientY, f: { ...state.focus }, s: r.width / 1080 }; cv().setPointerCapture(e.pointerId); e.preventDefault();
  };
  const onMove = (e) => {
    if (!drag) return;
    const rect = E.photoRect(state.img, state.focus, state.zoom), px = 760 * drag.s; // diâmetro do círculo na tela
    state.focus.x = drag.f.x - (e.clientX - drag.x) / px * rect.z;
    state.focus.y = drag.f.y - (e.clientY - drag.y) / px * rect.w;
    frame();
  };
  document.addEventListener('pointerdown', (e) => { if (e.target === cv()) onDown(e); });
  document.addEventListener('pointermove', onMove);
  document.addEventListener('pointerup', () => { drag = null; });
  document.addEventListener('wheel', (e) => {
    if (e.target !== cv() || !state.img || state.busy) return; e.preventDefault();
    state.zoom = Math.min(3, Math.max(1, state.zoom * Math.exp(-e.deltaY * 0.0015))); $('zoom').value = state.zoom; frame();
  }, { passive: false });
}

// ───────── nome
let nameTimer = 0;
function setName(v) {
  state.name = v.replace(/\s+/g, ' ');
  clearTimeout(nameTimer);
  nameTimer = setTimeout(() => {
    const fit = E.setName(state.name);
    $('aviso-nome').hidden = fit > 0.72;
    show(NOME_T); refresh();
  }, 180);
}

function nameAdj() {
  const a = state.nameAdj; E.setNameAdj(a);
  $('ns-v').textContent = `${Math.round(a.scale * 100)}%`;
  $('ny-v').textContent = a.dy === 0 ? 'centro' : `${Math.abs(a.dy)} px ${a.dy < 0 ? 'acima' : 'abaixo'}`;
  $('nx-v').textContent = a.dx === 0 ? 'centro' : `${Math.abs(a.dx)} px à ${a.dx < 0 ? 'esquerda' : 'direita'}`;
  show(NOME_T);
}

// ───────── geração do MP4
function msg(text, err) { const m = $('status'); m.textContent = text; m.classList.toggle('err', !!err); }
function refresh() {
  const ok = state.name.trim().length > 0 && !!state.img;
  $('gerar').disabled = !ok || state.busy;
  $('gerar-dica').textContent = ok ? 'Leva cerca de 1 a 3 minutos. Deixe esta aba aberta.' : !state.img && !state.name.trim() ? 'Falta a foto e o nome.' : !state.img ? 'Falta a foto.' : 'Falta o nome.';
}
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'aniversariante';

async function pickVideo() {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640033'])
    for (const hw of ['prefer-hardware', 'no-preference', 'prefer-software']) {
      const cfg = { codec, width: 1080, height: 1920, bitrate: 12_000_000, framerate: 30, hardwareAcceleration: hw, avc: { format: 'avc' } };
      try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return cfg; } catch {}
    }
  return null;
}
async function pickAudio() {
  if (typeof AudioEncoder === 'undefined') return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
    const cfg = { codec, sampleRate: audio.rate, numberOfChannels: 2, bitrate: 192000 };
    try { if ((await AudioEncoder.isConfigSupported(cfg)).supported) return { cfg, mux }; } catch {}
  }
  return null;
}

async function generate() {
  if (state.busy) return;
  stopPlay();
  if (typeof VideoEncoder === 'undefined') return msg('Este navegador não consegue gerar vídeo. Use o Google Chrome ou o Microsoft Edge atualizados, de preferência no computador.', true);
  const vcfg = await pickVideo();
  if (!vcfg) return msg('Este navegador não tem codificador H.264. Use o Google Chrome ou o Microsoft Edge no computador.', true);
  const acfg = await pickAudio();
  if (!acfg) return msg('Este navegador não consegue gravar o som do vídeo. Use o Google Chrome ou o Microsoft Edge atualizados no computador.', true);
  state.busy = true; refresh(); document.body.classList.add('busy'); $('resultado').hidden = true;
  const total = Math.round(E.FPS * E.DURATION);
  try {
    const muxer = new Muxer({
      target: new ArrayBufferTarget(), fastStart: 'in-memory', firstTimestampBehavior: 'offset',
      video: { codec: 'avc', width: 1080, height: 1920, frameRate: E.FPS },
      ...(acfg ? { audio: { codec: acfg.mux, numberOfChannels: 2, sampleRate: audio.rate } } : {}),
    });
    let fail = null;
    const venc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => { fail = e; } });
    venc.configure(vcfg);
    // capa: tela da foto (12 s), usada como 1º quadro e embutida no arquivo
    E.renderAt(CAPA_T);
    const capa = await new Promise((r) => E.canvas.toBlob(r, 'image/jpeg', 0.92));
    const t0 = performance.now();
    for (let i = 0; i < total; i++) {
      if (fail) throw fail;
      if (i > 0) E.renderAt(i / E.FPS);
      const vf = new VideoFrame(E.canvas, { timestamp: Math.round(i * 1e6 / E.FPS), duration: Math.round(1e6 / E.FPS) });
      venc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
      while (venc.encodeQueueSize > 3) await new Promise((r) => setTimeout(r, 4));
      if (i % 6 === 0) {
        const p = (i + 1) / total, el = (performance.now() - t0) / 1000, rest = el / p - el;
        $('barra').style.width = `${(p * 92).toFixed(1)}%`;
        msg(`Gerando o vídeo… ${Math.round(p * 100)}%${i > 30 ? ` · falta cerca de ${rest > 60 ? Math.ceil(rest / 60) + ' min' : Math.ceil(rest) + ' s'}` : ''}`);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await venc.flush(); venc.close();
    if (acfg) {
      msg('Juntando a trilha…');
      const aenc = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: (e) => { fail = e; } });
      aenc.configure(acfg.cfg);
      const n = Math.round(audio.rate * E.DURATION), step = 4800;
      for (let s = 0; s < n; s += step) {
        const k = Math.min(step, n - s), d = new Float32Array(k * 2);
        d.set(audio.ch[0].subarray(s, s + k), 0); d.set(audio.ch[1].subarray(s, s + k), k);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: audio.rate, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(s * 1e6 / audio.rate), data: d });
        aenc.encode(ad); ad.close();
      }
      await aenc.flush(); aenc.close();
      if (fail) throw fail;
    }
    muxer.finalize();
    $('barra').style.width = '100%';
    const mp4 = withCover(new Uint8Array(muxer.target.buffer), new Uint8Array(await capa.arrayBuffer()));
    if (state.video) URL.revokeObjectURL(state.video);
    const blob = new Blob([mp4], { type: 'video/mp4' });
    state.video = URL.createObjectURL(blob); state.blob = blob; state.file = `aniversario-ilumi-${slug(state.name)}.mp4`;
    $('video').src = state.video; $('video').poster = URL.createObjectURL(capa);
    $('resultado').hidden = false;
    $('res-info').textContent = `${state.file} · ${(blob.size / 1048576).toFixed(1)} MB · 1080×1920 · ${E.DURATION} s`;
    msg(acfg && acfg.mux === 'opus' ? 'Pronto. Aviso: este navegador gravou o som em Opus; se o WhatsApp recusar, gere no Chrome ou Edge do computador.' : 'Pronto! Confira o vídeo e baixe.');
    $('resultado').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    console.error(e); msg(`Não deu certo: ${e && e.message ? e.message : e}. Tente de novo no Google Chrome ou Edge do computador.`, true);
  } finally {
    state.busy = false; document.body.classList.remove('busy'); refresh(); show(CAPA_T);
  }
}

// capa embutida (como o attached_pic do ffmpeg): moov/udta/meta/ilst/covr, corrigindo os offsets do mdat
function withCover(mp4, jpg) {
  const box = (type, ...parts) => {
    const len = 8 + parts.reduce((a, p) => a + p.length, 0), out = new Uint8Array(len), dv = new DataView(out.buffer);
    dv.setUint32(0, len); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    let o = 8; for (const p of parts) { out.set(p, o); o += p.length; } return out;
  };
  const u32 = (...v) => { const b = new Uint8Array(v.length * 4), dv = new DataView(b.buffer); v.forEach((x, i) => dv.setUint32(i * 4, x)); return b; };
  const ascii = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
  const udta = box('udta', box('meta', u32(0), box('hdlr', u32(0, 0), ascii('mdirappl'), u32(0, 0), new Uint8Array(1)), box('ilst', box('covr', box('data', u32(13, 0), jpg)))));
  const dv = new DataView(mp4.buffer, mp4.byteOffset, mp4.byteLength);
  const type = (o) => String.fromCharCode(mp4[o + 4], mp4[o + 5], mp4[o + 6], mp4[o + 7]);
  let o = 0, moov = -1;
  while (o < mp4.length) { const s = dv.getUint32(o); if (type(o) === 'moov') { moov = o; break; } o += s; }
  if (moov < 0) return mp4;
  const msize = dv.getUint32(moov), end = moov + msize, d = udta.length;
  // corrige stco/co64 (dados ficam depois do moov)
  const walk = (a, b) => {
    for (let p = a; p < b;) {
      const s = dv.getUint32(p), t = type(p);
      if (['trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(p + 8, p + s);
      else if (t === 'stco') { const n = dv.getUint32(p + 12); for (let i = 0; i < n; i++) dv.setUint32(p + 16 + i * 4, dv.getUint32(p + 16 + i * 4) + d); }
      else if (t === 'co64') { const n = dv.getUint32(p + 12); for (let i = 0; i < n; i++) { const q = p + 16 + i * 8; dv.setBigUint64(q, dv.getBigUint64(q) + BigInt(d)); } }
      p += s;
    }
  };
  walk(moov + 8, end);
  dv.setUint32(moov, msize + d);
  const out = new Uint8Array(mp4.length + d);
  out.set(mp4.subarray(0, end), 0); out.set(udta, end); out.set(mp4.subarray(end), end + d);
  return out;
}

async function download() {
  if (!state.blob) return;
  try {
    const dl = window.claude && window.claude.use ? await Promise.race([window.claude.use('downloads'), new Promise((r) => setTimeout(() => r(null), 4000))]) : null;
    if (dl) { await dl.save({ filename: state.file, data: state.blob }); msg('Vídeo salvo. Confira a pasta de downloads.'); return; }
  } catch (e) {
    if (e && e.code === 'declined') return msg('Download cancelado.');
    if (e && e.code && !['unavailable', 'not_granted', 'capability_disabled', 'capability_removed', 'host_unavailable'].includes(e.code)) return msg(`Não consegui salvar (${e.code}).`, true);
  }
  const a = document.createElement('a'); a.href = state.video; a.download = state.file; document.body.appendChild(a); a.click(); a.remove();
  msg('Se o download não começar, clique com o botão direito no vídeo e escolha "Salvar vídeo como".');
}

function parseWav(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); let o = 12, rate = 48000, chn = 2, bits = 16, data = null;
  while (o + 8 <= u8.length) {
    const id = String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]), sz = dv.getUint32(o + 4, true);
    if (id === 'fmt ') { chn = dv.getUint16(o + 10, true); rate = dv.getUint32(o + 12, true); bits = dv.getUint16(o + 22, true); }
    if (id === 'data') { data = [o + 8, sz]; break; }
    o += 8 + sz + (sz & 1);
  }
  const n = Math.floor(data[1] / (chn * bits / 8)), ch = [new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) ch[c][i] = dv.getInt16(data[0] + (i * chn + Math.min(c, chn - 1)) * 2, true) / 32768;
  return { rate, ch };
}

// ───────── início
(async () => {
  try {
    audio = parseWav(trilha);
    E = await createEngine({ inter600: buf(inter600), inter700: buf(inter700), inter800: buf(inter800), inter900: buf(inter900), interBlack3d: buf(interBlack3d), openSans600: buf(openSans600), logo, placeholder: placeholder() });
  } catch (e) {
    console.error(e); $('carregando').textContent = 'Não foi possível abrir o gerador neste navegador. Use o Google Chrome ou o Microsoft Edge atualizados.'; return;
  }
  E.canvas.id = 'tela'; E.canvas.setAttribute('aria-label', 'Prévia do vídeo; arraste a foto para enquadrar');
  $('palco').appendChild(E.canvas); $('carregando').remove();
  window.__ilumi = { E, state, generate, setName, withCover };
  $('arquivo').addEventListener('change', (e) => loadPhoto(e.target.files[0]));
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => loadPhoto(e.dataTransfer.files[0]));
  $('nome').addEventListener('input', (e) => setName(e.target.value));
  $('ns').addEventListener('input', (e) => { state.nameAdj.scale = Number(e.target.value); nameAdj(); });
  $('ny').addEventListener('input', (e) => { state.nameAdj.dy = Number(e.target.value); nameAdj(); });
  $('nx').addEventListener('input', (e) => { state.nameAdj.dx = Number(e.target.value); nameAdj(); });
  $('nome-reset').addEventListener('click', () => { state.nameAdj = { scale: 1, dx: 0, dy: 0 }; $('ns').value = 1; $('ny').value = 0; $('nx').value = 0; nameAdj(); });
  $('zoom').addEventListener('input', (e) => { state.zoom = Number(e.target.value); frame(); });
  $('centro').addEventListener('click', () => { state.focus = { x: 0.5, y: 0.45 }; state.zoom = 1; $('zoom').value = 1; frame(); });
  $('cena-foto').addEventListener('click', () => show(CAPA_T));
  $('cena-nome').addEventListener('click', () => show(NOME_T));
  $('play').addEventListener('click', play);
  $('gerar').addEventListener('click', generate);
  $('baixar').addEventListener('click', download);
  document.querySelectorAll('[data-mv]').forEach((b) => b.addEventListener('click', () => {
    const [dx, dy] = b.dataset.mv.split(',').map(Number); const r = E.photoRect(state.img, state.focus, state.zoom);
    state.focus.x += dx * r.z * 0.04; state.focus.y += dy * r.w * 0.04; frame();
  }));
  show(CAPA_T); refresh();
})();
