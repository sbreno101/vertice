/* =========================================================
   RESULTADOS — gráfico de crescimento gerado a partir de dados
   - a curva é "desenhada" conforme o scroll, com um ponto que
     percorre a linha e KPIs no cabeçalho atualizando ao vivo;
   - marcos (milestones) acendem quando a linha passa por eles;
   - mouse/toque: guia vertical que encaixa em cada mês + tooltip.
   Os números são ILUSTRATIVOS — troque pelos dados reais abaixo.
   ========================================================= */
(function () {
  "use strict";

  var root = document.getElementById("growth-chart");
  if (!root) return;

  /* ---------- Dados (R$ mil por mês) ---------- */
  var REV = [120, 135, 160, 205, 270, 360, 470, 600, 740, 880, 1010, 1100];
  var INV = [60, 62, 66, 72, 80, 90, 102, 115, 128, 142, 158, 172];
  var MILESTONES = [
    { m: 3, label: "Tracking + estrutura" },
    { m: 6, label: "Performance Max" },
    { m: 9, label: "Escala de verba" }
  ];
  var GRID = [0, 300, 600, 900, 1200];
  var AXIS_MONTHS = [1, 3, 6, 9, 12];

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var N = REV.length, W = 1000, H = 300, TOP = 18, BOT = 288, MAX = 1200;
  var STEP = W / (N - 1);
  var X = function (i) { return i * STEP; };
  var Y = function (v) { return BOT - (v / MAX) * (BOT - TOP); };
  var V = function (y) { return ((BOT - y) / (BOT - TOP)) * MAX; };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var $ = function (s) { return root.querySelector(s); };

  /* ---------- Curva monotônica (sem "ondas" falsas) ---------- */
  function curve(vals) {
    var ys = vals.map(Y), d = [], m = [], i;
    for (i = 0; i < N - 1; i++) d.push((ys[i + 1] - ys[i]) / STEP);
    m[0] = d[0]; m[N - 1] = d[N - 2];
    for (i = 1; i < N - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < N - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
    }
    var segs = [];
    for (i = 0; i < N - 1; i++) {
      var x0 = X(i), x1 = X(i + 1), h = STEP / 3;
      segs.push([x0, ys[i], x0 + h, ys[i] + m[i] * h, x1 - h, ys[i + 1] - m[i + 1] * h, x1, ys[i + 1]]);
    }
    return { ys: ys, m: m, segs: segs };
  }
  function f(n) { return n.toFixed(2); }
  function pathD(c) {
    var s = c.segs, out = "M" + f(s[0][0]) + " " + f(s[0][1]);
    s.forEach(function (g) { out += " C" + f(g[2]) + " " + f(g[3]) + " " + f(g[4]) + " " + f(g[5]) + " " + f(g[6]) + " " + f(g[7]); });
    return out;
  }
  function pathReverse(c) {
    var s = c.segs, out = "";
    for (var i = s.length - 1; i >= 0; i--) {
      var g = s[i];
      out += " C" + f(g[4]) + " " + f(g[5]) + " " + f(g[2]) + " " + f(g[3]) + " " + f(g[0]) + " " + f(g[1]);
    }
    return out;
  }
  function yAt(c, x) {
    x = clamp(x, 0, W);
    var k = Math.min(Math.floor(x / STEP), N - 2), t = (x - k * STEP) / STEP;
    var t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * c.ys[k] + (t3 - 2 * t2 + t) * STEP * c.m[k] +
           (-2 * t3 + 3 * t2) * c.ys[k + 1] + (t3 - t2) * STEP * c.m[k + 1];
  }

  var rev = curve(REV), inv = curve(INV);

  /* ---------- Montagem do SVG ---------- */
  var NS = "http://www.w3.org/2000/svg";
  var grid = $(".chart__grid");
  var yaxis = $(".chart__yaxis");
  var xaxis = root.querySelector(".chart__axis");
  GRID.forEach(function (v) {
    var line = document.createElementNS(NS, "line");
    line.setAttribute("x1", 0); line.setAttribute("x2", W);
    line.setAttribute("y1", Y(v)); line.setAttribute("y2", Y(v));
    grid.appendChild(line);
    var lab = document.createElement("span");
    lab.style.top = (Y(v) / H) * 100 + "%";
    lab.textContent = v === 0 ? "R$ 0" : v >= 1000 ? (v / 1000).toLocaleString("pt-BR") + " mi" : v + " mil";
    yaxis.appendChild(lab);
  });
  AXIS_MONTHS.forEach(function (mo) {
    var lab = document.createElement("span");
    lab.style.left = (X(mo - 1) / W) * 100 + "%";
    lab.textContent = "Mês " + mo;
    if (mo === 3 || mo === 9) lab.className = "is-minor"; // ocultos em telas pequenas
    xaxis.appendChild(lab);
  });

  var revD = pathD(rev), invD = pathD(inv);
  $(".chart__rev").setAttribute("d", revD);
  $(".chart__inv").setAttribute("d", invD);
  $(".chart__gap").setAttribute("d", revD + " L" + W + " " + f(inv.ys[N - 1]) + pathReverse(inv).replace(/^ C/, " C") + " Z");
  $(".chart__inv-area").setAttribute("d", invD + " L" + W + " " + H + " L0 " + H + " Z");

  var marksWrap = $(".chart__marks");
  var marks = MILESTONES.map(function (ms) {
    var el = document.createElement("div");
    el.className = "chart__mark";
    var x = X(ms.m - 1);
    el.style.left = (x / W) * 100 + "%";
    el.style.top = (yAt(rev, x) / H) * 100 + "%";
    el.innerHTML = "<i></i><span><b>Mês " + ms.m + "</b>" + ms.label + "</span>";
    marksWrap.appendChild(el);
    return { el: el, x: x };
  });

  /* ---------- Referências ---------- */
  var canvas = $(".chart__canvas");
  var clipRect = root.querySelector("#chartClipRect");
  var dot = $(".chart__dot"), pt = $(".chart__pt"), guide = $(".chart__guide"), tip = $(".chart__tip");
  var out = {
    rev: $('[data-chart="rev"]'), month: $('[data-chart="month"]'), roas: $('[data-chart="roas"]'),
    inv: $('[data-chart="inv"]'), growth: $('[data-chart="growth"]'),
    tMonth: $('[data-tip="month"]'), tRev: $('[data-tip="rev"]'), tInv: $('[data-tip="inv"]'), tRoas: $('[data-tip="roas"]')
  };
  var cache = new Map();
  function setText(el, txt) { if (el && cache.get(el) !== txt) { el.textContent = txt; cache.set(el, txt); } }
  function money(v) {
    return v >= 1000
      ? "R$ " + (v / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " mi"
      : "R$ " + Math.round(v) + " mil";
  }
  function x1(v) { return v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "x"; }

  /* ---------- Interação (mouse e toque) ---------- */
  var hovering = false, hoverX = 0;
  function pointer(e) {
    var r = canvas.getBoundingClientRect();
    var x = ((e.clientX - r.left) / r.width) * W;
    hoverX = Math.round(clamp(x, 0, W) / STEP) * STEP; // encaixa no mês mais próximo
    hovering = true;
    root.classList.add("is-hover");
  }
  canvas.addEventListener("pointermove", pointer);
  canvas.addEventListener("pointerdown", pointer);
  var returning = false; // após sair, o ponto desliza de volta em vez de saltar
  function leave() {
    if (!hovering) return;
    hovering = false; returning = true;
    root.classList.remove("is-hover");
  }
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("pointercancel", leave);
  document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) leave(); });
  window.addEventListener("blur", leave);

  /* ---------- Loop ---------- */
  var draw = reduceMotion ? W : 0, cur = 0, last = performance.now(), visible = false, running = false;

  function frame(now) {
    if (!visible) { running = false; return; }
    running = true;
    var dt = Math.min((now - last) / 1000, 0.5); last = now;
    var k = 1 - Math.exp(-dt * 6);

    // progresso do desenho controlado pelo scroll
    var vh = window.innerHeight, r = root.getBoundingClientRect();
    // começa quando o card entra na tela e termina quando o topo dele chega a ~15% da janela
    var p = clamp((vh * 0.9 - r.top) / (vh * 0.75), 0, 1);
    var target = reduceMotion ? W : (1 - Math.pow(1 - p, 2.2)) * W;
    draw = reduceMotion ? W : draw + (target - draw) * k;
    clipRect.setAttribute("width", (draw + 12).toFixed(1));

    // cursor: segue o desenho ou o mouse (apenas na parte já desenhada)
    var want = hovering ? Math.min(hoverX, draw) : draw;
    if (reduceMotion) cur = want;
    else if (hovering) cur += (want - cur) * (1 - Math.exp(-dt * 14));
    else if (returning) {
      cur += (want - cur) * (1 - Math.exp(-dt * 6));
      if (Math.abs(want - cur) < 0.5) returning = false;
    } else cur = want;
    var yr = yAt(rev, cur), yi = yAt(inv, cur);
    var left = (cur / W) * 100 + "%";

    dot.style.left = left; dot.style.top = (yr / H) * 100 + "%";
    pt.style.left = left; pt.style.top = (yi / H) * 100 + "%";
    guide.style.left = left;
    root.classList.toggle("is-drawn", draw > W - 4);
    root.classList.toggle("is-started", draw > 6);
    marks.forEach(function (mk) { mk.el.classList.toggle("is-on", draw >= mk.x - 1); });

    var vRev = V(yr), vInv = V(yi), month = Math.round(cur / STEP) + 1;
    setText(out.rev, money(vRev));
    setText(out.month, "mês " + month);
    setText(out.roas, x1(vRev / vInv));
    setText(out.inv, money(vInv));
    setText(out.growth, "+" + Math.round((vRev / REV[0] - 1) * 100).toLocaleString("pt-BR") + "%");

    if (hovering) {
      var i = Math.round(cur / STEP);
      setText(out.tMonth, "Mês " + (i + 1));
      setText(out.tRev, money(REV[i]));
      setText(out.tInv, money(INV[i]));
      setText(out.tRoas, x1(REV[i] / INV[i]));
      tip.style.left = left;
      tip.style.top = (yr / H) * 100 + "%";
      tip.classList.toggle("is-left", cur > W * 0.78);
      tip.classList.toggle("is-right", cur < W * 0.18);
      tip.classList.toggle("is-below", yr < H * 0.42);
    }
    requestAnimationFrame(frame);
  }

  new IntersectionObserver(function (entries) {
    visible = entries[0].isIntersecting;
    if (visible && !running) { last = performance.now(); requestAnimationFrame(frame); }
  }).observe(root);

  /* ---------- Mini barras dos cards de estatística ---------- */
  Array.prototype.forEach.call(document.querySelectorAll(".stat__bars[data-bars]"), function (wrap) {
    var vals = wrap.getAttribute("data-bars").split(",").map(Number);
    var max = Math.max.apply(null, vals);
    vals.forEach(function (v, i) {
      var b = document.createElement("span");
      b.style.setProperty("--h", Math.max(10, (v / max) * 100).toFixed(1) + "%");
      b.style.setProperty("--i", i);
      if (i === vals.length - 1) b.className = "is-last";
      wrap.appendChild(b);
    });
  });
})();
