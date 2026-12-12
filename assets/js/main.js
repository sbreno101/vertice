/* =========================================================
   VÉRTICE — interações
   Um único loop rAF para tudo que depende de scroll/mouse.
   ========================================================= */
(function () {
  "use strict";

  var doc = document.documentElement;
  var body = document.body;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };

  /* ---------- Entrada ---------- */
  requestAnimationFrame(function () {
    requestAnimationFrame(function () { body.classList.add("is-loaded"); });
  });

  var yearEl = $("#year");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- Estado global ---------- */
  var vh = window.innerHeight;
  var scrollY = window.scrollY;
  var lastScrollY = scrollY;
  var mouse = { x: window.innerWidth / 2, y: vh / 2, inside: false };
  var scrollDirty = true;
  var releaseFns = []; // chamadas quando o cursor sai da janela / a aba perde o foco

  window.addEventListener("resize", function () { vh = window.innerHeight; scrollDirty = true; });
  window.addEventListener("scroll", function () { scrollY = window.scrollY; scrollDirty = true; }, { passive: true });
  window.addEventListener("pointermove", function (e) {
    if (e.pointerType !== "mouse") return;
    // coordenadas presas à janela: evita valores extremos no último evento antes de sair
    mouse.x = clamp(e.clientX, 0, window.innerWidth);
    mouse.y = clamp(e.clientY, 0, window.innerHeight);
    if (!mouse.inside) { mouse.inside = true; onEnter(); }
  }, { passive: true });

  function release() {
    if (!mouse.inside) return;
    mouse.inside = false;
    releaseFns.forEach(function (fn) { fn(); });
  }
  document.addEventListener("mouseout", function (e) { if (!e.relatedTarget) release(); });
  doc.addEventListener("mouseleave", release);
  window.addEventListener("blur", release);

  // suavização independente da taxa de quadros
  var lastFrame = performance.now(), frameDt = 1 / 60;
  function ease(rate) { return 1 - Math.exp(-frameDt * rate); }

  /* ---------- Cursor ---------- */
  var cursor = $(".cursor");
  var ring = $(".cursor__ring");
  var dot = $(".cursor__dot");
  var ringPos = { x: mouse.x, y: mouse.y };

  function onEnter() {
    // ao voltar para a janela, o anel aparece já no lugar (sem "voar" pela tela)
    ringPos.x = mouse.x; ringPos.y = mouse.y;
    if (cursor) cursor.classList.remove("is-hidden");
  }

  if (finePointer && !reduceMotion && cursor) {
    doc.classList.add("has-cursor");
    var hoverSel = "a, button, summary, label, [data-tilt]";
    document.addEventListener("pointerover", function (e) {
      var t = e.target;
      cursor.classList.toggle("is-text", !!t.closest("input, textarea"));
      cursor.classList.toggle("is-hover", !!t.closest(hoverSel) && !t.closest("[data-tilt]"));
    });
    cursor.classList.add("is-hidden"); // só aparece depois do primeiro movimento real
    releaseFns.push(function () { cursor.classList.add("is-hidden"); cursor.classList.remove("is-hover", "is-text"); });
  }

  /* ---------- Botões magnéticos (movimento suavizado) ---------- */
  var magnets = (finePointer && !reduceMotion ? $$("[data-magnetic]") : []).map(function (el) {
    var m = { el: el, label: el.querySelector("span"), x: 0, y: 0, tx: 0, ty: 0, active: false };
    el.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      var r = el.getBoundingClientRect();
      // centro sem o deslocamento atual, para o alvo não "perseguir" a si mesmo
      m.tx = e.clientX - (r.left - m.x + r.width / 2);
      m.ty = e.clientY - (r.top - m.y + r.height / 2);
      m.active = true;
    });
    el.addEventListener("pointerleave", function () { m.tx = 0; m.ty = 0; });
    return m;
  });
  releaseFns.push(function () { magnets.forEach(function (m) { m.tx = 0; m.ty = 0; }); });
  function updateMagnets() {
    var k = ease(10);
    magnets.forEach(function (m) {
      if (!m.active) return;
      var gx = m.tx * 0.22, gy = m.ty * 0.3;
      m.x += (gx - m.x) * k; m.y += (gy - m.y) * k;
      if (m.tx === 0 && m.ty === 0 && Math.abs(m.x) < 0.05 && Math.abs(m.y) < 0.05) {
        m.x = m.y = 0; m.active = false;
        m.el.style.transform = ""; if (m.label) m.label.style.transform = "";
        return;
      }
      m.el.style.transform = "translate(" + m.x.toFixed(2) + "px," + m.y.toFixed(2) + "px)";
      if (m.label) m.label.style.transform = "translate(" + (m.x * 0.36).toFixed(2) + "px," + (m.y * 0.33).toFixed(2) + "px)";
    });
  }

  /* ---------- Navegação ---------- */
  var nav = $("#nav");
  var progress = $(".scroll-progress span");
  var navLinks = $$(".nav__links a");
  var sections = navLinks.map(function (a) { return $(a.getAttribute("href")); });

  var toggle = $(".nav__toggle");
  var menu = $("#mobile-menu");
  function setMenu(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
    if (open) {
      menu.hidden = false;
      requestAnimationFrame(function () { menu.classList.add("is-open"); });
      body.style.overflow = "hidden";
    } else {
      menu.classList.remove("is-open");
      body.style.overflow = "";
      setTimeout(function () { if (!menu.classList.contains("is-open")) menu.hidden = true; }, 400);
    }
  }
  if (toggle && menu) {
    toggle.addEventListener("click", function () { setMenu(toggle.getAttribute("aria-expanded") !== "true"); });
    $$("a", menu).forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !menu.hidden) setMenu(false); });
  }

  function updateNav() {
    var max = doc.scrollHeight - vh;
    if (progress) progress.style.transform = "scaleX(" + (max > 0 ? scrollY / max : 0) + ")";

    nav.classList.toggle("is-scrolled", scrollY > 40);
    var goingDown = scrollY > lastScrollY;
    if (Math.abs(scrollY - lastScrollY) > 4) {
      nav.classList.toggle("is-hidden", goingDown && scrollY > vh * 0.8 && !(menu && menu.classList.contains("is-open")));
      lastScrollY = scrollY;
    }

    var current = -1;
    sections.forEach(function (s, i) {
      if (s && s.getBoundingClientRect().top < vh * 0.4) current = i;
    });
    navLinks.forEach(function (a, i) { a.classList.toggle("is-active", i === current); });
  }

  /* ---------- Revelação no scroll ---------- */
  var revealEls = $$("[data-reveal]");
  // pequeno atraso escalonado entre irmãos revelados juntos
  revealEls.forEach(function (el) {
    var sibs = $$(":scope > [data-reveal]", el.parentElement);
    var idx = sibs.indexOf(el);
    if (idx > 0) el.style.setProperty("--d", Math.min(idx, 6) * 0.08 + "s");
  });
  if ("IntersectionObserver" in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add("is-in"); });
  }

  /* ---------- Manifesto: palavras acendem com o scroll ---------- */
  var words = [];
  var manifesto = $("[data-words]");
  if (manifesto) {
    var accentWords = ["multiplicado", "estratégia", "crescimento."];
    var text = manifesto.textContent.trim().replace(/\s+/g, " ");
    manifesto.setAttribute("aria-label", text);
    manifesto.textContent = "";
    text.split(" ").forEach(function (w, i, arr) {
      var s = document.createElement("span");
      s.className = "w" + (accentWords.indexOf(w) > -1 ? " w--accent" : "");
      s.setAttribute("aria-hidden", "true");
      s.textContent = w;
      manifesto.appendChild(s);
      if (i < arr.length - 1) manifesto.appendChild(document.createTextNode(" "));
      words.push(s);
    });
    if (reduceMotion) words.forEach(function (w) { w.classList.add("is-on"); });
  }
  function updateManifesto() {
    if (!manifesto || reduceMotion) return;
    var r = manifesto.getBoundingClientRect();
    var p = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
    var n = Math.round(p * words.length);
    for (var i = 0; i < words.length; i++) words[i].classList.toggle("is-on", i < n);
  }

  /* ---------- Contadores ---------- */
  function formatNum(v, dec) {
    return v.toLocaleString("pt-BR", { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function runCounter(el) {
    var end = parseFloat(el.getAttribute("data-count"));
    var dec = parseInt(el.getAttribute("data-decimals") || "0", 10);
    var pre = el.getAttribute("data-prefix") || "";
    var suf = el.getAttribute("data-suffix") || "";
    if (reduceMotion) { el.textContent = pre + formatNum(end, dec) + suf; return; }
    var t0 = performance.now(), dur = 1800;
    (function step(now) {
      var t = clamp((now - t0) / dur, 0, 1);
      var e = 1 - Math.pow(1 - t, 4);
      el.textContent = pre + formatNum(end * e, dec) + suf;
      if (t < 1) requestAnimationFrame(step);
    })(t0);
  }
  // os contadores do estado final da intro são disparados pelo scroll (ver updateIntro)
  var counters = $$("[data-count]").filter(function (c) { return !c.closest(".stage"); });
  if ("IntersectionObserver" in window) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { runCounter(en.target); cio.unobserve(en.target); }
      });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { cio.observe(c); });
  } else counters.forEach(runCounter);

  /* O gráfico de resultados vive em assets/js/chart.js */

  /* ---------- Método: etapa ativa + progresso ---------- */
  var steps = $$(".step");
  var methodCurrent = $(".method__current");
  var methodBar = $(".method__bar span");
  var stepsWrap = $(".steps");
  function updateMethod() {
    if (!steps.length) return;
    var active = 0;
    steps.forEach(function (s, i) { if (s.getBoundingClientRect().top < vh * 0.55) active = i; });
    steps.forEach(function (s, i) { s.classList.toggle("is-active", i === active); });
    if (methodCurrent) methodCurrent.textContent = steps[active].getAttribute("data-step");
    if (methodBar && stepsWrap) {
      var r = stepsWrap.getBoundingClientRect();
      var p = clamp((vh * 0.55 - r.top) / r.height, 0, 1);
      methodBar.style.transform = "scaleX(" + p + ")";
    }
  }

  /* ---------- Parallax ---------- */
  var parallax = reduceMotion ? [] : $$("[data-speed]").map(function (el) {
    return { el: el, speed: parseFloat(el.getAttribute("data-speed")) || 0 };
  });
  function updateParallax() {
    parallax.forEach(function (p) {
      var r = p.el.parentElement.getBoundingClientRect();
      var center = r.top + r.height / 2 - vh / 2;
      p.el.style.transform = "translate3d(0," + (center * p.speed).toFixed(1) + "px,0)";
    });
  }

  /* ---------- Intro: estados controlados pelo scroll ----------
     Mesma regra de progresso usada pela cena 3D (intro3d.js). */
  var intro = $(".intro");
  var stages = $$(".stage");
  var hudSteps = $$(".hud__steps span");
  var hudBar = $(".hud__bar");
  var cue = $(".intro__cue");
  var finalCounters = $$(".stage [data-count]");
  var finalCountersDone = false;
  var smoothstep = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function updateIntro() {
    if (!intro) return;
    var r = intro.getBoundingClientRect();
    if (r.bottom < 0) return;
    var p = clamp(-r.top / (r.height - vh), 0, 1);
    var q = clamp((p - 0.03) / 0.88, 0, 1);
    var t = q * 3;
    var i = Math.min(Math.floor(t), 2);
    var s = i + smoothstep(0.18, 0.82, t - i);

    stages.forEach(function (el, k) {
      var d = s - k;
      var o = clamp(1 - Math.abs(d) * 2.4, 0, 1);
      el.style.setProperty("--o", o.toFixed(3));
      el.style.setProperty("--y", (reduceMotion ? 0 : -d * 70).toFixed(1) + "px");
      var visible = o > 0.5;
      el.classList.toggle("is-active", visible);
      // inert tira a etapa invisível do Tab e dos leitores de tela;
      // só mexe no atributo quando o estado muda, não a cada quadro
      if (el.hasAttribute("inert") === visible) el.toggleAttribute("inert", !visible);
    });
    var active = Math.round(s);
    hudSteps.forEach(function (h, k) { h.classList.toggle("is-active", k === active); });
    if (hudBar) hudBar.style.setProperty("--p", p.toFixed(3));
    if (cue) cue.style.setProperty("--cue", clamp(1 - p * 14, 0, 1).toFixed(2));

    if (!finalCountersDone && s > 2.6) { finalCountersDone = true; finalCounters.forEach(runCounter); }
  }

  /* ---------- Painel do estado 2: inclinação com o mouse ---------- */
  var heroPanel = $("[data-hero-tilt]");
  var tilt = { x: 0, y: 0 };
  function updateHeroTilt() {
    if (!heroPanel || !finePointer || reduceMotion || !intro || scrollY > intro.offsetHeight) return;
    // fora da janela o alvo é o centro: o painel volta devagar à posição neutra
    var tx = mouse.inside ? (mouse.x / window.innerWidth - 0.5) * 2 : 0;
    var ty = mouse.inside ? (mouse.y / vh - 0.5) * 2 : 0;
    var k = ease(3.6);
    tilt.x += (tx - tilt.x) * k;
    tilt.y += (ty - tilt.y) * k;
    heroPanel.style.transform = "rotateY(" + (tilt.x * -14).toFixed(2) + "deg) rotateX(" + (tilt.y * 10).toFixed(2) + "deg) translate3d(" + (tilt.x * -12).toFixed(1) + "px," + (tilt.y * -8).toFixed(1) + "px,0)";
  }

  /* ---------- Cards com tilt + spotlight ----------
     O alvo é calculado pela área NÃO inclinada do card (offsetWidth/Height),
     então a própria rotação não muda a leitura do mouse — sem tremor nas bordas. */
  var tiltCards = (finePointer && !reduceMotion ? $$("[data-tilt]") : []).map(function (card) {
    var c = { el: card, rx: 0, ry: 0, trx: 0, try_: 0, active: false };
    function flatRect() {
      var p = card.offsetParent ? card.offsetParent.getBoundingClientRect() : { left: 0, top: 0 };
      return { left: p.left + card.offsetLeft, top: p.top + card.offsetTop, w: card.offsetWidth, h: card.offsetHeight };
    }
    card.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      var r = flatRect();
      var x = clamp((e.clientX - r.left) / r.w, 0, 1);
      var y = clamp((e.clientY - r.top) / r.h, 0, 1);
      card.style.setProperty("--mx", x * 100 + "%");
      card.style.setProperty("--my", y * 100 + "%");
      c.try_ = (x - 0.5) * 10; c.trx = (0.5 - y) * 8;
      if (!c.active) { c.active = true; card.style.transition = "border-color .4s, opacity 1.1s cubic-bezier(.2,.7,.1,1)"; }
    });
    card.addEventListener("pointerleave", function () { c.trx = 0; c.try_ = 0; });
    return c;
  });
  releaseFns.push(function () { tiltCards.forEach(function (c) { c.trx = 0; c.try_ = 0; }); });
  function updateTiltCards() {
    var k = ease(7);
    tiltCards.forEach(function (c) {
      if (!c.active) return;
      c.rx += (c.trx - c.rx) * k; c.ry += (c.try_ - c.ry) * k;
      if (c.trx === 0 && c.try_ === 0 && Math.abs(c.rx) < 0.02 && Math.abs(c.ry) < 0.02) {
        c.rx = c.ry = 0; c.active = false;
        c.el.style.transform = ""; c.el.style.transition = "";
        return;
      }
      c.el.style.transform = "rotateY(" + c.ry.toFixed(3) + "deg) rotateX(" + c.rx.toFixed(3) + "deg)";
    });
  }

  /* ---------- Contato: brilho segue o mouse ---------- */
  var contact = $(".contact");
  var glow = $(".contact__glow");
  var glowPos = { x: 30, y: 40 };
  function updateGlow() {
    // fora da janela o brilho apenas fica parado onde estava
    if (!contact || !glow || !finePointer || reduceMotion || !mouse.inside) return;
    var r = contact.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var tx = ((mouse.x - r.left) / r.width) * 100;
    var ty = ((mouse.y - r.top) / r.height) * 100;
    glowPos.x = lerp(glowPos.x, tx, 0.06);
    glowPos.y = lerp(glowPos.y, ty, 0.06);
    glow.style.setProperty("--gx", glowPos.x.toFixed(2) + "%");
    glow.style.setProperty("--gy", glowPos.y.toFixed(2) + "%");
  }

  /* ---------- Loop ---------- */
  function loop(now) {
    now = now || performance.now();
    frameDt = Math.min((now - lastFrame) / 1000, 0.1);
    lastFrame = now;
    if (cursor && doc.classList.contains("has-cursor") && mouse.inside) {
      var kr = ease(12);
      ringPos.x += (mouse.x - ringPos.x) * kr;
      ringPos.y += (mouse.y - ringPos.y) * kr;
      ring.style.transform = "translate3d(" + ringPos.x.toFixed(1) + "px," + ringPos.y.toFixed(1) + "px,0)";
      dot.style.transform = "translate3d(" + mouse.x + "px," + mouse.y + "px,0)";
    }
    if (scrollDirty) {
      scrollDirty = false;
      updateNav();
      updateManifesto();
      updateMethod();
      updateParallax();
      updateIntro();
    }
    updateHeroTilt();
    updateMagnets();
    updateTiltCards();
    updateGlow();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* ---------- Serviços (acordeão) ---------- */
  var services = $$(".service");
  services.forEach(function (s, i) {
    var btn = $(".service__head", s);
    btn.addEventListener("click", function () {
      var open = !s.classList.contains("is-open");
      services.forEach(function (o) {
        o.classList.remove("is-open");
        $(".service__head", o).setAttribute("aria-expanded", "false");
      });
      if (open) { s.classList.add("is-open"); btn.setAttribute("aria-expanded", "true"); }
    });
    if (i === 0) { s.classList.add("is-open"); btn.setAttribute("aria-expanded", "true"); }
  });

  /* ---------- FAQ: mantém apenas um aberto ---------- */
  var details = $$(".faq details");
  details.forEach(function (d) {
    d.addEventListener("toggle", function () {
      if (d.open) details.forEach(function (o) { if (o !== d) o.open = false; });
    });
  });

  /* ---------- Formulário ---------- */
  var form = $("#contact-form");
  if (form) {
    var status = $(".form__status", form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var ok = true;
      $$("input[required]", form).forEach(function (inp) {
        var valid = inp.value.trim() !== "" && (inp.type !== "email" || /\S+@\S+\.\S+/.test(inp.value));
        inp.closest(".field").classList.toggle("is-invalid", !valid);
        if (!valid) ok = false;
      });
      if (!ok) {
        status.textContent = "Preencha nome e um e-mail válido para continuar.";
        status.classList.add("is-error");
        return;
      }
      status.classList.remove("is-error");
      /* Integre aqui com seu backend, Formspree, RD Station, HubSpot, etc.
         Exemplo: fetch("https://formspree.io/f/SEU_ID", { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } }) */
      var btn = $("button[type=submit] span", form);
      btn.textContent = "Enviando…";
      setTimeout(function () {
        btn.textContent = "Solicitação enviada ✓";
        status.textContent = "Obrigado! Retorno em até 1 dia útil.";
        form.reset();
      }, 900);
    });
  }
})();
