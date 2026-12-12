/* =========================================================
   INTRO 3D — objeto de partículas controlado pelo scroll
   Estados: 0 Esfera (público) → 1 Funil (alcance)
            → 2 Gráfico de barras (dados) → 3 Duplo chevron ▲ (escala)
   O progresso vem diretamente da posição do scroll na seção .intro,
   então subir a página "desmonta" a animação na ordem inversa.
   ========================================================= */
import * as THREE from "three";

const canvas = document.getElementById("intro-gl");
const section = document.querySelector(".intro");
if (canvas && section) init();

/* Testa num canvas descartável se o WebGL roda na GPU. Com
   failIfMajorPerformanceCaveat, o navegador recusa o contexto quando só
   conseguiria renderizar por software. Testar antes evita o erro que o
   Three.js escreveria no console ao falhar. */
function hasFastWebGL() {
  const probe = document.createElement("canvas");
  const opts = { failIfMajorPerformanceCaveat: true };
  const gl = probe.getContext("webgl2", opts) || probe.getContext("webgl", opts);
  if (!gl) return false;
  // segunda checagem: alguns ambientes (máquinas virtuais, flags do navegador)
  // usam um renderizador por software sem avisar pela opção acima
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext(); // libera o contexto de teste
  return !/swiftshader|llvmpipe|softpipe|basic render|software/i.test(name);
}

function init() {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const lowPower = matchMedia("(max-width: 720px)").matches;
  const debug = new URLSearchParams(location.search).has("debug");

  // Sem aceleração de GPU (driver bloqueado ou aceleração de hardware desligada),
  // o navegador desenha o WebGL no processador e a página inteira trava.
  // Nesse caso o 3D nem começa: o fundo em gradiente do CSS continua visível.
  if (!hasFastWebGL()) {
    if (debug) console.info("[intro3d] sem aceleração de GPU: 3D desativado, usando o fundo em CSS");
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, antialias: false, alpha: true, powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: true,
    });
  } catch (e) {
    return; // sem WebGL: o fundo em gradiente CSS continua visível
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowPower ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 9);

  /* ---------- RNG determinístico ---------- */
  let seed = 1337;
  const rand = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rr = (a, b) => a + (b - a) * rand();

  const N = lowPower ? 6000 : 12000;

  /* ---------- Formas ---------- */
  function shapeSphere() {
    const out = new Float32Array(N * 3);
    const surface = Math.floor(N * 0.74);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
      let x, y, z;
      if (i < surface) {
        const yy = 1 - (i / (surface - 1)) * 2;
        const r = Math.sqrt(1 - yy * yy);
        const th = golden * i;
        const R = 2.15 + rr(-0.03, 0.03);
        x = Math.cos(th) * r * R; y = yy * R; z = Math.sin(th) * r * R;
      } else {
        // núcleo luminoso + casca interna
        const core = rand() < 0.45;
        const R = core ? Math.pow(rand(), 2) * 0.7 : rr(0.9, 1.8);
        const u = rr(-1, 1), th = rr(0, Math.PI * 2), s = Math.sqrt(1 - u * u);
        x = s * Math.cos(th) * R; y = u * R; z = s * Math.sin(th) * R;
      }
      out.set([x, y, z], i * 3);
    }
    return out;
  }

  function funnelRadius(v) { return 0.16 + 2.45 * Math.pow(1 - v, 2.1); } // v: 0 topo → 1 base
  function shapeFunnel() {
    const out = new Float32Array(N * 3);
    const rings = 34;
    for (let i = 0; i < N; i++) {
      const k = rand();
      let x, y, z;
      if (k < 0.66) {
        // anéis do funil (camadas de filtragem)
        const ring = Math.floor(rand() * rings);
        const v = ring / (rings - 1) + rr(-0.004, 0.004);
        const r = funnelRadius(v);
        const th = rr(0, Math.PI * 2);
        y = 2.1 - v * 4.0; x = Math.cos(th) * r; z = Math.sin(th) * r;
      } else if (k < 0.82) {
        // fluxo interno descendo e saindo pela ponta
        const v = rr(0, 1.35);
        const r = funnelRadius(Math.min(v, 1)) * 0.35 * Math.sqrt(rand());
        const th = rr(0, Math.PI * 2);
        y = 2.1 - v * 4.0; x = Math.cos(th) * r; z = Math.sin(th) * r;
      } else {
        // partículas dispersas sendo atraídas ao topo
        const th = rr(0, Math.PI * 2), r = rr(1.2, 3.6);
        y = rr(2.3, 3.6); x = Math.cos(th) * r; z = Math.sin(th) * r;
      }
      out.set([x, y, z], i * 3);
    }
    return out;
  }

  function shapeBars() {
    const out = new Float32Array(N * 3);
    const cols = 7, rows = 3, w = 0.34, gap = 0.56, base = -1.7;
    const bars = [];
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const h = 0.35 + 3.0 * Math.pow(c / (cols - 1), 1.65) * (0.72 + 0.14 * r) + rr(0, 0.12);
      bars.push({ x: (c - (cols - 1) / 2) * gap, z: (r - (rows - 1) / 2) * gap, h });
    }
    const edges = [
      [[-1, 0, -1], [1, 0, -1]], [[-1, 0, 1], [1, 0, 1]], [[-1, 0, -1], [-1, 0, 1]], [[1, 0, -1], [1, 0, 1]],
      [[-1, 1, -1], [1, 1, -1]], [[-1, 1, 1], [1, 1, 1]], [[-1, 1, -1], [-1, 1, 1]], [[1, 1, -1], [1, 1, 1]],
      [[-1, 0, -1], [-1, 1, -1]], [[1, 0, -1], [1, 1, -1]], [[-1, 0, 1], [-1, 1, 1]], [[1, 0, 1], [1, 1, 1]],
    ];
    for (let i = 0; i < N; i++) {
      const k = rand();
      let x, y, z;
      if (k < 0.84) {
        const b = bars[Math.floor(rand() * bars.length)];
        let lx, ly, lz;
        if (rand() < 0.62) {
          // arestas — dão leitura "wireframe"
          const e = edges[Math.floor(rand() * edges.length)], t = rand();
          lx = e[0][0] + (e[1][0] - e[0][0]) * t;
          ly = e[0][1] + (e[1][1] - e[0][1]) * t;
          lz = e[0][2] + (e[1][2] - e[0][2]) * t;
        } else {
          // faces
          const f = Math.floor(rand() * 5);
          lx = rr(-1, 1); ly = rand(); lz = rr(-1, 1);
          if (f === 0) lx = -1; else if (f === 1) lx = 1; else if (f === 2) lz = -1; else if (f === 3) lz = 1; else ly = 1;
        }
        x = b.x + lx * w / 2; y = base + ly * b.h; z = b.z + lz * w / 2;
      } else if (k < 0.93) {
        // linha de tendência acima das barras
        const t = rand();
        x = (t - 0.5) * gap * (cols - 1) * 1.08;
        y = base + 0.75 + 3.05 * Math.pow(t, 1.65) + rr(-0.02, 0.02);
        z = -gap * 1.6;
      } else {
        // grade do piso
        const line = Math.floor(rand() * 9), t = rr(-1, 1);
        const along = rand() < 0.5;
        const p = (line / 8 - 0.5) * 4.6;
        x = along ? t * 2.3 : p; z = along ? p * 0.5 : t * 1.15;
        y = base - 0.02;
      }
      out.set([x, y, z], i * 3);
    }
    return out;
  }

  function chevronPoint(apexY, halfW, drop, thick, depth) {
    // um "traço" do chevron: segmento do ápice até uma das bases
    const side = rand() < 0.5 ? -1 : 1;
    const ax = 0, ay = apexY, bx = side * halfW, by = apexY - drop;
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    const nx = -dy / len, ny = dx / len; // normal no plano
    const t = rand();
    let s, d;
    if (rand() < 0.55) { s = rand() < 0.5 ? -0.5 : 0.5; d = rand() < 0.5 ? -0.5 : 0.5; if (rand() < 0.5) s = rr(-0.5, 0.5); else d = rr(-0.5, 0.5); }
    else { s = rr(-0.5, 0.5); d = rand() < 0.5 ? -0.5 : 0.5; }
    return [ax + dx * t + nx * s * thick, ay + dy * t + ny * s * thick, d * depth];
  }
  function shapeChevrons() {
    const out = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const k = rand();
      let p;
      if (k < 0.46) p = chevronPoint(2.05, 2.0, 1.9, 0.5, 0.5);
      else if (k < 0.84) p = chevronPoint(0.35, 2.0, 1.9, 0.5, 0.5);
      else {
        // órbita ao redor
        const th = rr(0, Math.PI * 2), r = 3.0 + rr(-0.05, 0.05);
        p = [Math.cos(th) * r, Math.sin(th) * r * 0.28 + 0.2, Math.sin(th) * r * 0.5];
      }
      out.set(p, i * 3);
    }
    return out;
  }

  const pos0 = shapeSphere(), pos1 = shapeFunnel(), pos2 = shapeBars(), pos3 = shapeChevrons();
  const rnd = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) rnd[i] = rand();
  // Embaralha a ordem das partículas (a mesma troca em todos os atributos):
  // cada partícula continua indo do mesmo ponto da esfera ao mesmo ponto do
  // funil etc., então o visual não muda. Mas, se a qualidade adaptativa
  // desenhar só o começo da lista, as partículas removidas ficam espalhadas
  // pelo objeto inteiro em vez de faltar um pedaço da esfera.
  shuffleTogether([pos0, pos1, pos2, pos3, rnd], N);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos0, 3));
  geo.setAttribute("aPos1", new THREE.BufferAttribute(pos1, 3));
  geo.setAttribute("aPos2", new THREE.BufferAttribute(pos2, 3));
  geo.setAttribute("aPos3", new THREE.BufferAttribute(pos3, 3));
  geo.setAttribute("aRand", new THREE.BufferAttribute(rnd, 3));

  function shuffleTogether(arrays, n) {
    let s = 9001; // semente própria: não altera a sequência de rand() usada nas formas
    const r = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      for (const a of arrays) {
        for (let k = 0; k < 3; k++) {
          const tmp = a[i * 3 + k]; a[i * 3 + k] = a[j * 3 + k]; a[j * 3 + k] = tmp;
        }
      }
    }
  }

  const uniforms = {
    uStage: { value: 0 },
    uTime: { value: 0 },
    uSize: { value: lowPower ? 38 : 34 },
    uPR: { value: renderer.getPixelRatio() },
    uMouse: { value: new THREE.Vector2(0, 0) },
    uPush: { value: 0 },
    uBoost: { value: 1 }, // compensa o brilho quando há menos partículas
    uAspect: { value: 1 },
    uColA: { value: [new THREE.Color(0.36, 0.9, 0.85), new THREE.Color(0.78, 1.0, 0.3), new THREE.Color(0.78, 1.0, 0.3), new THREE.Color(0.78, 1.0, 0.3)] },
    uColB: { value: [new THREE.Color(0.5, 0.44, 1.0), new THREE.Color(0.36, 0.9, 0.85), new THREE.Color(0.85, 0.92, 1.0), new THREE.Color(0.96, 1.0, 0.82)] },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aPos1;
      attribute vec3 aPos2;
      attribute vec3 aPos3;
      attribute vec3 aRand;
      uniform float uStage, uTime, uSize, uPR, uAspect;
      uniform vec2 uMouse;
      uniform float uPush;
      uniform float uBoost;
      uniform vec3 uColA[4];
      uniform vec3 uColB[4];
      varying vec3 vColor;
      varying float vAlpha;

      vec3 pickPos(int i) {
        if (i == 0) return position;
        if (i == 1) return aPos1;
        if (i == 2) return aPos2;
        return aPos3;
      }
      vec3 pickCol(int i, float t) {
        if (i == 0) return mix(uColA[0], uColB[0], t);
        if (i == 1) return mix(uColA[1], uColB[1], t);
        if (i == 2) return mix(uColA[2], uColB[2], t);
        return mix(uColA[3], uColB[3], t);
      }

      void main() {
        float s = clamp(uStage, 0.0, 3.0);
        int i0 = int(min(floor(s), 2.0));
        float f = s - float(i0);

        // cada partícula parte com um pequeno atraso => transição orgânica
        float delay = aRand.x * 0.4;
        float fp = clamp((f - delay) / 0.6, 0.0, 1.0);
        fp = fp * fp * (3.0 - 2.0 * fp);

        vec3 p = mix(pickPos(i0), pickPos(i0 + 1), fp);

        // turbulência no meio da transição + respiração em repouso
        float burst = sin(fp * 3.14159);
        vec3 n = vec3(
          sin(p.y * 1.7 + uTime * 0.9 + aRand.z * 6.28),
          sin(p.z * 1.9 + uTime * 0.7 + aRand.y * 6.28),
          sin(p.x * 1.5 + uTime * 0.8 + aRand.x * 6.28)
        );
        p += n * (burst * 0.7 + 0.022);

        vec4 mv = modelViewMatrix * vec4(p, 1.0);

        // o cursor afasta as partículas (em espaço de tela)
        vec4 clip = projectionMatrix * mv;
        vec2 ndc = clip.xy / clip.w;
        vec2 dir = (ndc - uMouse) * vec2(uAspect, 1.0);
        float d = length(dir);
        float push = smoothstep(0.32, 0.0, d) * uPush;
        mv.xy += normalize(dir + 1e-5) * push * 0.045 * -mv.z;

        gl_Position = projectionMatrix * mv;
        float size = uSize * (0.45 + aRand.y * 1.1) * (1.0 + burst * 0.5);
        gl_PointSize = size * uPR / -mv.z;

        vColor = pickCol(i0, aRand.y) * (1.0 - fp) + pickCol(i0 + 1, aRand.y) * fp;
        vColor += vec3(0.25, 0.3, 0.1) * push;
        vAlpha = (0.38 + 0.5 * aRand.z) * (1.0 + burst * 0.35) * uBoost;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        a *= a;
        gl_FragColor = vec4(vColor, a * vAlpha);
      }
    `,
  });

  const object = new THREE.Points(geo, material);
  const group = new THREE.Group();
  group.add(object);
  scene.add(group);

  /* ---------- Poeira de fundo (profundidade) ---------- */
  const DUST = lowPower ? 350 : 800;
  const dpos = new Float32Array(DUST * 3);
  for (let i = 0; i < DUST; i++) dpos.set([rr(-14, 14), rr(-10, 22), rr(-14, 1)], i * 3);
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dpos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.ShaderMaterial({
    uniforms: { uPR: uniforms.uPR, uTime: uniforms.uTime },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uPR, uTime;
      varying float vA;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.1 + position.y) * 0.3;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = 14.0 * uPR / -mv.z;
        vA = clamp(1.0 - (-mv.z - 6.0) / 18.0, 0.15, 1.0) * 0.35;
      }`,
    fragmentShader: `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.75, 0.82, 1.0), smoothstep(0.5, 0.0, d) * vA);
      }`,
  }));
  scene.add(dust);

  /* ---------- Coreografia por estado ----------
     [x, y, escala, inclinação X, rotação Y, câmera Z] */
  const DESKTOP = [
    [2.35, 0.15, 1.0, 0.18, 0.0, 9.0],
    [-2.45, -0.05, 0.92, 0.5, Math.PI * 0.55, 9.0],
    // estado 2 sobe e diminui para não encostar no painel de métricas (canto inferior direito)
    [2.05, 1.3, 0.74, 0.32, Math.PI * 2 - 0.5, 9.2],
    [0.0, 1.2, 0.62, 0.0, Math.PI * 2, 9.0],
  ];
  const MOBILE = [
    [0.0, 2.1, 0.4, 0.18, 0.0, 10.5], // mobile: esfera menor e no alto, acima do título
    [0.0, 1.25, 0.58, 0.5, Math.PI * 0.55, 10.5],
    [0.0, 1.3, 0.55, 0.32, Math.PI * 2 - 0.5, 10.5],
    [0.0, 1.75, 0.48, 0.0, Math.PI * 2, 10.5],
  ];
  let states = DESKTOP;

  function sample(s) {
    const i = Math.min(Math.floor(s), 2), f = s - i;
    const a = states[i], b = states[i + 1];
    const e = f * f * (3 - 2 * f);
    return a.map((v, k) => v + (b[k] - v) * e);
  }

  /* ---------- Progresso do scroll (mesma regra do main.js) ---------- */
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  function stageFromScroll() {
    const r = section.getBoundingClientRect();
    const total = r.height - window.innerHeight;
    const p = Math.min(1, Math.max(0, -r.top / total));
    const q = Math.min(1, Math.max(0, (p - 0.03) / 0.88)); // segura no início e no fim
    const t = q * 3;
    const i = Math.min(Math.floor(t), 2);
    return { p, s: i + smooth(0.18, 0.82, t - i) };
  }

  /* ---------- Mouse ---------- */
  // x/y: posição suavizada (-1..1) · tx/ty: alvo · push/tpush: força do "afastar partículas"
  const mouse = { x: 0, y: 0, tx: 0, ty: 0, push: 0, tpush: 0 };
  window.addEventListener("pointermove", (e) => {
    mouse.tx = Math.max(-1, Math.min(1, (e.clientX / window.innerWidth) * 2 - 1));
    mouse.ty = Math.max(-1, Math.min(1, -((e.clientY / window.innerHeight) * 2 - 1)));
    mouse.tpush = 1;
  }, { passive: true });
  window.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") release(); }, { passive: true });
  // Cursor saiu da janela (ou a aba perdeu o foco): volta suavemente ao centro,
  // sem saltos — o efeito de afastar partículas apenas se desvanece no lugar.
  const release = () => { mouse.tx = 0; mouse.ty = 0; mouse.tpush = 0; };
  document.addEventListener("mouseout", (e) => { if (!e.relatedTarget) release(); });
  document.documentElement.addEventListener("mouseleave", release);
  window.addEventListener("blur", release);
  document.addEventListener("pointercancel", release);

  /* ---------- Resize ---------- */
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.uAspect.value = w / h;
    states = w / h < 0.9 ? MOBILE : DESKTOP;
  }
  resize();
  window.addEventListener("resize", resize);

  /* ---------- Qualidade adaptativa ----------
     Mede o tempo médio dos quadros em janelas de ~1 s. Se o PC não passa de
     ~45 fps por duas janelas seguidas, desce um nível: primeiro a resolução
     do canvas, depois a quantidade de partículas. Só desce, nunca sobe
     (evita ficar alternando). Em PCs que aguentam, nada muda.
     Abra o site com ?debug no endereço para ver as mudanças no console. */
  const maxPR = renderer.getPixelRatio();
  const LEVELS = [
    { pr: maxPR, frac: 1 },
    { pr: Math.min(maxPR, 1.25), frac: 1 },
    { pr: Math.min(maxPR, 1), frac: 1 },
    { pr: Math.min(maxPR, 1), frac: 0.65 },
    { pr: Math.min(maxPR, 1), frac: 0.4 },
  ].filter((l, i, all) => i === 0 || l.pr !== all[i - 1].pr || l.frac !== all[i - 1].frac);
  const quality = { level: 0, warm: 0, sum: 0, n: 0, bad: 0 };

  function applyQuality(level) {
    const q = LEVELS[level];
    renderer.setPixelRatio(q.pr);
    uniforms.uPR.value = q.pr;
    resize();
    geo.setDrawRange(0, Math.round(N * q.frac));
    dustGeo.setDrawRange(0, Math.round(DUST * q.frac));
    uniforms.uBoost.value = Math.sqrt(1 / q.frac);
    if (debug) console.info(`[intro3d] qualidade ${level}/${LEVELS.length - 1}: resolução ${q.pr}x, ${Math.round(q.frac * 100)}% das partículas`);
  }

  function trackQuality(dt) {
    if (quality.level >= LEVELS.length - 1) return; // já está no mínimo
    if (dt > 0.25) return; // engasgo isolado (troca de aba, coleta de lixo): ignora
    quality.warm += dt;
    if (quality.warm < 1.5) return; // ignora o início, quando os shaders ainda compilam
    quality.sum += dt; quality.n++;
    if (quality.sum < 1) return;
    const avg = quality.sum / quality.n;
    quality.sum = quality.n = 0;
    if (debug) console.info(`[intro3d] média ${(1 / avg).toFixed(0)} fps no nível ${quality.level}`);
    quality.bad = avg > 1 / 45 ? quality.bad + 1 : 0;
    if (quality.bad >= 2) {
      quality.bad = 0;
      quality.warm = 1; // espera ~0,5 s o novo nível estabilizar antes de medir de novo
      applyQuality(++quality.level);
    }
  }

  /* ---------- Loop (só roda com a seção visível) ---------- */
  let current = stageFromScroll().s;
  let visible = true, running = false;
  const t0 = performance.now();
  let last = t0;

  function frame(now) {
    if (!visible || document.hidden) { running = false; return; }
    running = true;
    now = now || performance.now();
    const t = (now - t0) / 1000;
    const dt = Math.min((now - last) / 1000, 0.5);
    last = now;
    const { p, s } = stageFromScroll();
    // suavização independente da taxa de quadros (segue o scroll de perto)
    current = reduceMotion ? s : current + (s - current) * (1 - Math.exp(-dt * 5.5));

    const [x, y, sc, tilt, rotY, camZ] = sample(current);
    const idle = reduceMotion ? 0 : 1;

    const km = 1 - Math.exp(-dt * 3.5);
    mouse.x += (mouse.tx - mouse.x) * km;
    mouse.y += (mouse.ty - mouse.y) * km;
    mouse.push += (mouse.tpush - mouse.push) * (1 - Math.exp(-dt * 4));
    if (mouse.tpush > 0) { // posição do efeito de "afastar": só segue o cursor enquanto ele está na página
      mouse.px = mouse.px === undefined ? mouse.tx : mouse.px + (mouse.tx - mouse.px) * km;
      mouse.py = mouse.py === undefined ? mouse.ty : mouse.py + (mouse.ty - mouse.py) * km;
    }
    const mx = mouse.x, my = mouse.y;

    group.position.set(x, y, 0);
    group.scale.setScalar(sc);
    group.rotation.x = tilt + my * -0.18 + Math.sin(t * 0.3) * 0.04 * idle;
    group.rotation.y = rotY + mx * 0.4 + Math.sin(t * 0.22) * 0.18 * idle;
    group.rotation.z = Math.sin(t * 0.17) * 0.03 * idle;

    camera.position.z = camZ;
    camera.position.x = mx * 0.25;
    camera.position.y = my * 0.15;
    camera.lookAt(0, 0, 0);
    dust.position.y = -p * 9;

    uniforms.uStage.value = current;
    uniforms.uTime.value = idle ? t : 0;
    uniforms.uMouse.value.set(mouse.px || 0, mouse.py || 0);
    uniforms.uPush.value = mouse.push;

    renderer.render(scene, camera);
    trackQuality(dt);
    if (!canvas.classList.contains("is-ready")) canvas.classList.add("is-ready");
    requestAnimationFrame(frame);
  }
  const kick = () => { if (!running && visible && !document.hidden) { last = performance.now(); requestAnimationFrame(frame); } };

  new IntersectionObserver((entries) => { visible = entries[0].isIntersecting; kick(); }).observe(section);
  document.addEventListener("visibilitychange", kick);
  kick();
}
