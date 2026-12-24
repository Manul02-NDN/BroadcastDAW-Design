/*
 * BroadcastDAW v4.3 — Interactive LanVid-Style Studio UI
 * Features:
 *  1. LanVid UI Scale Pill (- 100% +) with Retina-crisp scaling
 *  2. Continuous horizontal 64-channel scrollable fader console (with wheel-to-horizontal scroll & viewport culling)
 *  3. Modular single-screen panel & channel-strip element customizer (with presets)
 *  4. Floating plugin & settings windows (EQ, Comp, Automix/FX, Master R128, System) with 1-click "Expand to Fullscreen"
 */
(() => {
  const BASE_NAMES = [
    "Ведучий 1", "Ведучий 2", "Гість 1", "Гість 2", "Гість 3", "Гість 4",
    "Вокал Lead", "Бек-вокал 1", "Бек-вокал 2", "Клавіші L", "Клавіші R", "Синтезатор",
    "Гітара Ел.", "Гітара Ак.", "Бас-гітара", "Бочка (Kick)", "Малий (Snare)", "Хай-хет",
    "Том 1", "Том 2", "Оверхед L", "Оверхед R", "Зал L", "Зал R",
    "Плейбек L", "Плейбек R", "Відео VTR L", "Відео VTR R", "Джингли L", "Джингли R",
    "Студія Б L", "Студія Б R"
  ];
  const STEM_NAMES = ["Drums", "Band", "Vocals", "Hosts", "Ambience", "SFX", "Playback", "Spare"];
  const AUX_NAMES = ["IEM Ведучий 1", "IEM Ведучий 2", "IEM Вокал", "IEM Клавіші", "IEM Барабани", "Монітор Сцена", "FX Send 1", "FX Send 2"];
  const MM_NAMES = ["N-1 Гість 1", "N-1 Гість 2", "N-1 Студія Б", "N-1 Виїзд 1", "N-1 Виїзд 2", "N-1 Коментатор", "N-1 Переклад", "N-1 Резерв"];
  const DCA_NAMES = ["DCA 1 Голоси", "DCA 2 Гості", "DCA 3 Гурт", "DCA 4 Ударні", "DCA 5 Вокал", "DCA 6 Плейбек", "DCA 7 Зал", "DCA 8 Ефекти"];

  const defaultBands = () => [
    { freq: 85, gain: -2.0, q: 0.7, dyn: false, dynRange: -4 },
    { freq: 180, gain: -1.5, q: 1.4, dyn: true, dynRange: -5 },
    { freq: 420, gain: 0.0, q: 1.2, dyn: false, dynRange: -4 },
    { freq: 1200, gain: 1.0, q: 1.0, dyn: false, dynRange: -4 },
    { freq: 3200, gain: 2.5, q: 1.5, dyn: false, dynRange: -4 },
    { freq: 6500, gain: -1.0, q: 2.2, dyn: true, dynRange: -6 },
    { freq: 10000, gain: 1.5, q: 0.8, dyn: false, dynRange: -3 },
    { freq: 16000, gain: 0.0, q: 0.7, dyn: false, dynRange: -3 },
  ];

  const CHANNEL_COUNT = 64;

  const state = {
    theme: "dark",
    uiScale: 1.0,
    tab: "mixer",
    mixerLayer: "channels",
    selectedCh: 0,
    selectedBand: 4,
    activeModal: null, // null | "dsp" | "comp" | "automix" | "master" | "system"
    onAir: false,
    onAirSec: 0,
    vsc: false,
    recording: false,
    cueMono: false,
    cueDim: false,
    cueDb: -6,
    pgmDb: 0,
    cleanDb: 0,
    pgmMute: false,
    cleanMute: false,
    pgmAfl: false,
    cleanAfl: false,
    masterBus: "pgm",
    targetLufs: -14.0,
    ceilingTp: -1.0,
    limDrive: 2.0,
    avDelayMs: 40,
    amxGroup: 0,
    dspClipboard: null,
    // Modular workspace customization
    panels: {
      masterDock: true,
      dockDsp: false,
      dockR128: false,
      dockFx: false,
      dockRec: false,
    },
    stripCfg: {
      trim: false,
      routing: true,
      plugins: true,
      gr: true,
      arm: true,
      width: "normal", // compact | normal | wide
    },
    channels: Array.from({ length: CHANNEL_COUNT }, (_, i) => ({
      id: i,
      name: i < BASE_NAMES.length ? BASE_NAMES[i] : `Стейджбокс ${i + 1}`,
      fader: i < 6 ? 0.0 : i < 24 ? -3.0 : -6.0,
      mute: false,
      pfl: false,
      arm: i < 32,
      pgm: true,
      clean: i >= 6,
      level: 0,
      peak: 0,
      grPct: 0,
      eqOn: true,
      sat: "clean",
      trim: 0,
      align: 0,
      polarity: false,
      failover: i < 2 ? "auto" : "off",
      dehum: false,
      denoise: i < 6,
      denoiseDb: 9,
      gate: i < 12,
      gateThr: -46,
      deess: i < 10,
      deessDb: 8,
      compOn: true,
      compMode: i < 10 ? "opto" : "vca",
      compThr: -18,
      compRatio: 3.5,
      riderOn: i < 6,
      bands: defaultBands(),
    })),
    busFaders: new Float32Array(32),
    busMutes: new Uint8Array(32),
    lufsHistory: Array.from({ length: 120 }, (_, i) => -14.8 + Math.sin(i * 0.14) * 1.1 + (Math.random() - 0.5) * 0.6),
    ducks: [
      { name: "DUCK 1 · Музика", key: "Ведучі 1–2", on: true, depth: -10 },
      { name: "DUCK 2 · Зал Ambience", key: "Голоси A", on: true, depth: -8 },
      { name: "DUCK 3 · Плейбек", key: "Гості 1–2", on: false, depth: -12 },
      { name: "DUCK 4 · SFX", key: "Ефірний мікрофон", on: false, depth: -6 },
    ],
    fx: [
      { name: "FX 1 · Vocal Lush Plate", on: true, paramLbl: "Decay RT60", val: 1.8, min: 0.4, max: 5.0, unit: "с", duck: true },
      { name: "FX 2 · Concert Hall", on: true, paramLbl: "Decay RT60", val: 2.4, min: 0.5, max: 6.0, unit: "с", duck: true },
      { name: "FX 3 · Ambience Room", on: false, paramLbl: "Size", val: 0.75, min: 0.3, max: 1.4, unit: "×", duck: false },
      { name: "FX 4 · Tap-Tempo Delay", on: true, paramLbl: "Темп BPM", val: 120, min: 60, max: 200, unit: "BPM", duck: true },
    ],
  };

  const $ = (id) => document.getElementById(id);

  let toastTimer = null;
  function toast(msg) {
    const el = $("toastMsg");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add("hidden"), 2000);
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  // ==================== 1. LANVID UI SCALE (- 100% +) ====================
  function setUiScale(nextScale, silent = false) {
    const clamped = Math.round(Math.min(1.4, Math.max(0.75, nextScale)) * 20) / 20;
    state.uiScale = clamped;
    $("scaleRoot").style.setProperty("--ui-scale", String(clamped));
    $("btnScaleReset").textContent = `${Math.round(clamped * 100)}%`;
    try { localStorage.setItem("bdaw_ui_scale", String(clamped)); } catch (_) {}
    if (!silent) toast(`Масштаб інтерфейсу: ${Math.round(clamped * 100)}%`);
  }

  // ==================== NAVIGATION & THEME ====================
  function setTab(tab) {
    state.tab = tab;
    $("mainNav").querySelectorAll(".nav-pill-btn").forEach((b) => {
      const act = b.dataset.tab === tab;
      b.classList.toggle("active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    document.querySelectorAll(".tab-view").forEach((v) => {
      v.classList.toggle("hidden", v.id !== `view-${tab}`);
    });
    if (tab === "dsp") {
      syncDspInspector();
      drawEqCanvas($("eqCanvas"));
    } else if (tab === "master") {
      drawLufsHistory();
    }
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
    $("iconSunMoon").innerHTML =
      state.theme === "dark"
        ? '<path d="M16.5 11.8A6.8 6.8 0 0 1 8.2 3.5a6.8 6.8 0 1 0 8.3 8.3z" />'
        : '<circle cx="10" cy="10" r="3.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />';
    drawEqCanvas($("eqCanvas"));
    drawLufsHistory();
  }

  // ==================== 2. CONTINUOUS SCROLLABLE MIXER + 3. MODULAR PANELS ====================
  const meterCanvases = new Map();
  const grBars = new Map();

  function applyModularLayout() {
    // Master Dock toggle
    $("panelMasterDock").classList.toggle("hidden", !state.panels.masterDock);
    $("mixerStage").classList.toggle("no-master", !state.panels.masterDock);

    // Bottom Dock cards
    const anyBottom = state.panels.dockDsp || state.panels.dockR128 || state.panels.dockFx || state.panels.dockRec;
    $("modularDock").classList.toggle("hidden", !anyBottom);
    $("panelDockDsp").classList.toggle("hidden", !state.panels.dockDsp);
    $("panelDockR128").classList.toggle("hidden", !state.panels.dockR128);
    $("panelDockFx").classList.toggle("hidden", !state.panels.dockFx);
    $("panelDockRec").classList.toggle("hidden", !state.panels.dockRec);

    // Sync customizer checkboxes
    document.querySelectorAll('[data-panel]').forEach((chk) => {
      chk.checked = !!state.panels[chk.dataset.panel];
    });
    document.querySelectorAll('[data-strip]').forEach((chk) => {
      chk.checked = !!state.stripCfg[chk.dataset.strip];
    });
    setSeg("stripWidthSelect", state.stripCfg.width);

    syncDockedDspAndFx();
  }

  function syncDockedDspAndFx() {
    const ch = state.channels[state.selectedCh];
    $("dockDspTitle").textContent = `DSP · ${String(ch.id + 1).padStart(2, "0")} ${ch.name}`;
    $("dockChkEq").checked = ch.eqOn;
    $("dockChkDenoise").checked = ch.denoise;
    $("dockChkGate").checked = ch.gate;
    $("dockChkComp").checked = ch.compOn;
    $("dockChkRider").checked = ch.riderOn;

    const fxWrap = $("dockFxPills");
    fxWrap.innerHTML = "";
    state.fx.forEach((f) => {
      const b = document.createElement("button");
      b.className = "toggle-chip" + (f.on ? " active" : "");
      b.textContent = f.name.split(" · ")[0] + (f.on ? " ON" : "");
      b.addEventListener("click", () => {
        f.on = !f.on;
        syncDockedDspAndFx();
        renderAutomixAndFx();
      });
      fxWrap.appendChild(b);
    });
  }

  function renderMixerStrips() {
    const wrap = $("mixerStrips");
    const prevScroll = wrap.scrollLeft;
    wrap.innerHTML = "";
    meterCanvases.clear();
    grBars.clear();

    $("scrollJumps").classList.toggle("hidden", state.mixerLayer !== "channels");

    if (state.mixerLayer === "channels") {
      const widthCls = `width-${state.stripCfg.width}`;
      state.channels.forEach((ch, idx) => {
        const strip = document.createElement("div");
        strip.className = `ch-strip ${widthCls}` + (state.selectedCh === idx ? " selected" : "");
        const dbStr = ch.fader <= -59 ? "-∞" : (ch.fader > 0 ? `+${ch.fader.toFixed(1)}` : ch.fader.toFixed(1));

        const trimHtml = state.stripCfg.trim
          ? `<div class="ch-trim-row"><span>Tr</span><input type="range" class="ch-trim-in" min="-24" max="36" step="1" value="${ch.trim}" /></div>`
          : "";
        const routingHtml = state.stripCfg.routing
          ? `<div class="ch-badges">
               <button class="mini-pill ${ch.pgm ? "on-blue" : ""}" data-act="pgm">PGM</button>
               <button class="mini-pill ${ch.clean ? "on-green" : ""}" data-act="clean">CLN</button>
             </div>`
          : "";
        const pluginsHtml = state.stripCfg.plugins
          ? `<div class="ch-badges">
               <button class="mini-pill ${ch.eqOn ? "on-blue" : ""}" data-act="eq" title="Відкрити вікно EQ">EQ</button>
               <button class="mini-pill ${ch.compOn ? "on-blue" : ""}" data-act="comp" title="Відкрити вікно Компресора">CMP</button>
             </div>`
          : "";
        const grHtml = state.stripCfg.gr
          ? `<div class="ch-gr-bar" title="Gain Reduction"><div class="ch-gr-fill"></div></div>`
          : "";
        const actionsCols = state.stripCfg.arm ? "repeat(3, 1fr)" : "1fr 1fr";
        const armBtnHtml = state.stripCfg.arm
          ? `<button class="tiny-btn ${ch.arm ? "arm-on" : ""}" data-act="arm">R</button>`
          : "";

        strip.innerHTML = `
          <div class="ch-top">
            <div class="ch-head-row">
              <span class="mono">${String(idx + 1).padStart(2, "0")}</span>
              <span>${ch.failover === "auto" ? "A/B" : ""}</span>
            </div>
            <div class="ch-name" title="Клік — вибрати канал; подвійний клік — вікно DSP">${ch.name}</div>
            ${trimHtml}
            ${routingHtml}
            ${pluginsHtml}
            ${grHtml}
          </div>
          <div class="ch-fader-area">
            <div class="fader-col">
              <input type="range" class="v-fader" min="-60" max="12" step="0.5" value="${ch.fader}" />
            </div>
            <canvas class="ch-meter" width="12" height="145"></canvas>
          </div>
          <div class="ch-db mono">${dbStr} dB</div>
          <div class="ch-actions" style="grid-template-columns:${actionsCols}">
            <button class="tiny-btn ${ch.mute ? "mute-on" : ""}" data-act="mute">M</button>
            <button class="tiny-btn ${ch.pfl ? "cue-on" : ""}" data-act="pfl">PFL</button>
            ${armBtnHtml}
          </div>
        `;

        // Select channel on click
        strip.addEventListener("mousedown", () => {
          if (state.selectedCh !== idx) {
            state.selectedCh = idx;
            wrap.querySelectorAll(".ch-strip.selected").forEach((s) => s.classList.remove("selected"));
            strip.classList.add("selected");
            syncDockedDspAndFx();
          }
        });

        strip.querySelector(".ch-name").addEventListener("dblclick", () => {
          state.selectedCh = idx;
          openPluginModal("dsp");
        });

        const trimEl = strip.querySelector(".ch-trim-in");
        if (trimEl) {
          trimEl.addEventListener("input", (e) => { ch.trim = Number(e.target.value); });
        }

        const bindBtn = (sel, fn) => { const b = strip.querySelector(sel); if (b) b.addEventListener("click", fn); };
        bindBtn('[data-act="pgm"]', () => { ch.pgm = !ch.pgm; renderMixerStrips(); });
        bindBtn('[data-act="clean"]', () => { ch.clean = !ch.clean; renderMixerStrips(); });
        bindBtn('[data-act="eq"]', () => { state.selectedCh = idx; openPluginModal("dsp"); });
        bindBtn('[data-act="comp"]', () => { state.selectedCh = idx; openPluginModal("comp"); });
        bindBtn('[data-act="mute"]', () => { ch.mute = !ch.mute; renderMixerStrips(); });
        bindBtn('[data-act="pfl"]', () => { ch.pfl = !ch.pfl; syncCuePill(); renderMixerStrips(); });
        bindBtn('[data-act="arm"]', () => { ch.arm = !ch.arm; renderMixerStrips(); });

        const fader = strip.querySelector(".v-fader");
        const dbEl = strip.querySelector(".ch-db");
        fader.addEventListener("input", (e) => {
          ch.fader = Number(e.target.value);
          dbEl.textContent = (ch.fader <= -59 ? "-∞" : (ch.fader > 0 ? `+${ch.fader.toFixed(1)}` : ch.fader.toFixed(1))) + " dB";
        });

        meterCanvases.set(`ch_${idx}`, strip.querySelector(".ch-meter"));
        const grFill = strip.querySelector(".ch-gr-fill");
        if (grFill) grBars.set(idx, grFill);
        wrap.appendChild(strip);
      });
    } else {
      const list =
        state.mixerLayer === "stems" ? STEM_NAMES :
        state.mixerLayer === "aux" ? AUX_NAMES :
        state.mixerLayer === "mixminus" ? MM_NAMES : DCA_NAMES;
      const offset =
        state.mixerLayer === "stems" ? 0 :
        state.mixerLayer === "aux" ? 8 :
        state.mixerLayer === "mixminus" ? 16 : 24;

      list.forEach((name, i) => {
        const bi = offset + i;
        const strip = document.createElement("div");
        strip.className = `ch-strip width-${state.stripCfg.width}`;
        const val = state.busFaders[bi];
        const muted = state.busMutes[bi] === 1;
        strip.innerHTML = `
          <div class="ch-top">
            <div class="ch-head-row"><span class="mono">${state.mixerLayer.toUpperCase()}</span><span>${i + 1}</span></div>
            <div class="ch-name">${name}</div>
          </div>
          <div class="ch-fader-area">
            <div class="fader-col">
              <input type="range" class="v-fader" min="-60" max="12" step="0.5" value="${val}" />
            </div>
            <canvas class="ch-meter" width="12" height="145"></canvas>
          </div>
          <div class="ch-db mono">${val.toFixed(1)} dB</div>
          <div class="ch-actions" style="grid-template-columns:1fr 1fr">
            <button class="tiny-btn ${muted ? "mute-on" : ""}" data-act="bmute">M</button>
            <button class="tiny-btn" data-act="bafl">AFL</button>
          </div>
        `;
        const fader = strip.querySelector(".v-fader");
        const dbEl = strip.querySelector(".ch-db");
        fader.addEventListener("input", (e) => {
          state.busFaders[bi] = Number(e.target.value);
          dbEl.textContent = `${state.busFaders[bi].toFixed(1)} dB`;
        });
        strip.querySelector('[data-act="bmute"]').addEventListener("click", () => {
          state.busMutes[bi] = muted ? 0 : 1;
          renderMixerStrips();
        });
        meterCanvases.set(`bus_${bi}`, strip.querySelector(".ch-meter"));
        wrap.appendChild(strip);
      });
    }
    wrap.scrollLeft = prevScroll;
  }

  function syncCuePill() {
    let cnt = (state.pgmAfl ? 1 : 0) + (state.cleanAfl ? 1 : 0);
    state.channels.forEach((c) => { if (c.pfl) cnt++; });
    $("btnClearCue").classList.toggle("hidden", cnt === 0);
    $("cuePillLabel").textContent = `CUE · ${cnt}`;
  }

  // ==================== 4. FLOATING PLUGIN & SETTINGS WINDOWS (WITH EXPAND TO FULLSCREEN) ====================
  function openPluginModal(kind) {
    state.activeModal = kind;
    const ch = state.channels[state.selectedCh];
    const body = $("pwBody");
    const badge = $("pwBadge");
    const title = $("pwTitle");
    const expandBtn = $("btnModalExpand");

    let targetTab = "dsp";
    if (kind === "dsp") {
      badge.textContent = "8-BAND EQ / DSP";
      title.textContent = `Обробка каналу · ${String(ch.id + 1).padStart(2, "0")} ${ch.name}`;
      targetTab = "dsp";
      const band = ch.bands[state.selectedBand];
      body.innerHTML = `
        <div class="inline-row">
          <span class="row-lbl">8-смуговий ZDF / Dynamic EQ + RTA</span>
          <div class="card-head-actions">
            <button class="secondary-btn" id="mBtnKillFb">Kill Feedback</button>
            <label class="switch small"><input type="checkbox" id="mChkEqOn" ${ch.eqOn ? "checked" : ""} /><span class="switch-slider"></span></label>
          </div>
        </div>
        <canvas class="pw-eq-canvas" id="modalEqCanvas" width="640" height="150"></canvas>
        <div class="eq-bands-row" id="mEqBands"></div>
        <div class="grid-2">
          <div class="ctrl-item">
            <div class="ctrl-top"><span>Частота смуги ${state.selectedBand + 1}</span><strong class="mono" id="mValFreq">${band.freq} Гц</strong></div>
            <input type="range" id="mRngFreq" min="20" max="20000" step="10" value="${band.freq}" />
          </div>
          <div class="ctrl-item">
            <div class="ctrl-top"><span>Підсилення</span><strong class="mono" id="mValGain">${band.gain >= 0 ? "+" : ""}${band.gain.toFixed(1)} дБ</strong></div>
            <input type="range" id="mRngGain" min="-18" max="18" step="0.5" value="${band.gain}" />
          </div>
        </div>
        <div class="dock-dsp-grid">
          <label class="dock-toggle"><input type="checkbox" id="mChkDenoise" ${ch.denoise ? "checked" : ""} /><span>Bark Шумодав</span></label>
          <label class="dock-toggle"><input type="checkbox" id="mChkGate" ${ch.gate ? "checked" : ""} /><span>De-Bleed Gate</span></label>
          <label class="dock-toggle"><input type="checkbox" id="mChkDeEss" ${ch.deess ? "checked" : ""} /><span>De-Esser</span></label>
          <label class="dock-toggle"><input type="checkbox" id="mChkComp" ${ch.compOn ? "checked" : ""} /><span>Компресор</span></label>
          <label class="dock-toggle"><input type="checkbox" id="mChkRider" ${ch.riderOn ? "checked" : ""} /><span>Speech Rider</span></label>
        </div>
      `;

      const bandsRow = $("mEqBands");
      ch.bands.forEach((b, i) => {
        const btn = document.createElement("button");
        btn.className = "band-btn" + (state.selectedBand === i ? " active" : "");
        btn.textContent = `${i + 1}`;
        btn.addEventListener("click", () => { state.selectedBand = i; openPluginModal("dsp"); });
        bandsRow.appendChild(btn);
      });
      $("mChkEqOn").addEventListener("change", (e) => { ch.eqOn = e.target.checked; renderMixerStrips(); syncDockedDspAndFx(); drawEqCanvas($("modalEqCanvas")); });
      $("mRngFreq").addEventListener("input", (e) => {
        band.freq = Number(e.target.value);
        $("mValFreq").textContent = band.freq >= 1000 ? `${(band.freq / 1000).toFixed(2)} кГц` : `${band.freq} Гц`;
        drawEqCanvas($("modalEqCanvas"));
      });
      $("mRngGain").addEventListener("input", (e) => {
        band.gain = Number(e.target.value);
        $("mValGain").textContent = `${band.gain >= 0 ? "+" : ""}${band.gain.toFixed(1)} дБ`;
        drawEqCanvas($("modalEqCanvas"));
      });
      $("mBtnKillFb").addEventListener("click", () => {
        ch.bands[5].freq = 2840; ch.bands[5].gain = -12; ch.bands[5].q = 10;
        state.selectedBand = 5;
        openPluginModal("dsp");
        toast("Резонанс 2.84 кГц вирізано");
      });
      $("mChkDenoise").addEventListener("change", (e) => { ch.denoise = e.target.checked; syncDockedDspAndFx(); });
      $("mChkGate").addEventListener("change", (e) => { ch.gate = e.target.checked; syncDockedDspAndFx(); });
      $("mChkDeEss").addEventListener("change", (e) => { ch.deess = e.target.checked; });
      $("mChkComp").addEventListener("change", (e) => { ch.compOn = e.target.checked; renderMixerStrips(); syncDockedDspAndFx(); });
      $("mChkRider").addEventListener("change", (e) => { ch.riderOn = e.target.checked; syncDockedDspAndFx(); });
      requestAnimationFrame(() => drawEqCanvas($("modalEqCanvas")));

    } else if (kind === "comp") {
      badge.textContent = "ДИНАМІКА";
      title.textContent = `Компресор & Speech Rider · ${String(ch.id + 1).padStart(2, "0")} ${ch.name}`;
      targetTab = "dsp";
      body.innerHTML = `
        <div class="inline-row">
          <span class="row-lbl">Активувати компресор (${ch.compMode === "opto" ? "Smooth Opto" : "Fast VCA"})</span>
          <label class="switch"><input type="checkbox" id="mCompOn" ${ch.compOn ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <div class="grid-2">
          <div class="ctrl-item">
            <div class="ctrl-top"><span>Поріг (Threshold)</span><strong class="mono" id="mCompThrVal">${ch.compThr} дБ</strong></div>
            <input type="range" id="mCompThr" min="-40" max="0" step="1" value="${ch.compThr}" />
          </div>
          <div class="ctrl-item">
            <div class="ctrl-top"><span>Стиснення (Ratio)</span><strong class="mono" id="mCompRatVal">${ch.compRatio.toFixed(1)} : 1</strong></div>
            <input type="range" id="mCompRat" min="1.2" max="12" step="0.1" value="${ch.compRatio}" />
          </div>
        </div>
        <div class="inline-row">
          <span class="row-lbl">Speech Rider (авторівень -18 dBFS)</span>
          <label class="switch small"><input type="checkbox" id="mCompRider" ${ch.riderOn ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
      `;
      $("mCompOn").addEventListener("change", (e) => { ch.compOn = e.target.checked; renderMixerStrips(); syncDockedDspAndFx(); });
      $("mCompThr").addEventListener("input", (e) => { ch.compThr = Number(e.target.value); $("mCompThrVal").textContent = `${ch.compThr} дБ`; });
      $("mCompRat").addEventListener("input", (e) => { ch.compRatio = Number(e.target.value); $("mCompRatVal").textContent = `${ch.compRatio.toFixed(1)} : 1`; });
      $("mCompRider").addEventListener("change", (e) => { ch.riderOn = e.target.checked; syncDockedDspAndFx(); });

    } else if (kind === "automix") {
      badge.textContent = "АВТОМІКС І FX";
      title.textContent = "Швидке керування Spatial FX та Smart Ducking";
      targetTab = "automix";
      body.innerHTML = `<div class="fx-grid" id="mFxGrid"></div>`;
      const g = $("mFxGrid");
      state.fx.forEach((f) => {
        const c = document.createElement("div");
        c.className = "fx-box";
        c.innerHTML = `
          <div class="cm-head">
            <span>${f.name}</span>
            <label class="switch small"><input type="checkbox" ${f.on ? "checked" : ""} /><span class="switch-slider"></span></label>
          </div>
          <div class="cm-sub">${f.paramLbl}: ${f.val} ${f.unit} · Tail Ducking ${f.duck ? "ON" : "OFF"}</div>
        `;
        c.querySelector("input").addEventListener("change", (e) => { f.on = e.target.checked; syncDockedDspAndFx(); renderAutomixAndFx(); });
        g.appendChild(c);
      });

    } else if (kind === "master") {
      badge.textContent = "МАСТЕР R128";
      title.textContent = "Гучність EBU R128, Фіналізатор та A/V Lip-Sync";
      targetTab = "master";
      body.innerHTML = `
        <div class="kpi-row">
          <div class="kpi-box"><span class="kpi-lbl">Ціль</span><strong class="kpi-val mono">${state.targetLufs.toFixed(1)}</strong><span class="kpi-unit">LUFS</span></div>
          <div class="kpi-box"><span class="kpi-lbl">Стеля</span><strong class="kpi-val mono ok-txt">${state.ceilingTp.toFixed(1)}</strong><span class="kpi-unit">dBTP</span></div>
          <div class="kpi-box"><span class="kpi-lbl">A/V Delay</span><strong class="kpi-val mono accent-txt" id="mAvVal">${state.avDelayMs}</strong><span class="kpi-unit">мс</span></div>
        </div>
        <div class="ctrl-item">
          <div class="ctrl-top"><span>Затримка майстра під відео (ChronoAnchor)</span><strong class="mono">${state.avDelayMs} мс</strong></div>
          <input type="range" id="mAvRng" min="0" max="500" step="5" value="${state.avDelayMs}" />
        </div>
      `;
      $("mAvRng").addEventListener("input", (e) => {
        state.avDelayMs = Number(e.target.value);
        $("mAvVal").textContent = String(state.avDelayMs);
        $("rngAvDelay").value = state.avDelayMs;
        $("valAvDelay").textContent = `${state.avDelayMs} мс`;
      });

    } else if (kind === "system") {
      badge.textContent = "НАЛАШТУВАННЯ";
      title.textContent = "Запис RF64 Poly-WAV та CrossLink SHM";
      targetTab = "system";
      body.innerHTML = `
        <div class="info-list">
          <div class="info-row"><span>Мережевий міст</span><strong class="mono">CrossLink_DAW_Direct (256 ch)</strong></div>
          <div class="info-row"><span>Відеоміст OBS / LanVid</span><strong class="mono">BroadcastDAW_ChronoAV_v1</strong></div>
          <div class="info-row"><span>Формат запису</span><strong class="mono">RF64 Poly-WAV · Pre-Roll 15 с</strong></div>
        </div>
        <div class="inline-row">
          <span class="row-lbl">Керування записом</span>
          <button class="primary-btn" id="mBtnRec">${state.recording ? "Зупинити запис" : "Почати запис RF64"}</button>
        </div>
      `;
      $("mBtnRec").addEventListener("click", () => { toggleRecording(); openPluginModal("system"); });
    }

    expandBtn.onclick = () => {
      closePluginModal();
      setTab(targetTab);
    };
    $("pluginModalBackdrop").classList.remove("hidden");
  }

  function closePluginModal() {
    state.activeModal = null;
    $("pluginModalBackdrop").classList.add("hidden");
  }

  // ==================== FULLSCREEN DSP INSPECTOR & EQ CANVAS ====================
  function initDspChannelDropdown() {
    const sel = $("dspChannelSelect");
    sel.innerHTML = "";
    state.channels.forEach((ch, i) => {
      const opt = document.createElement("option");
      opt.value = String(i);
      opt.textContent = `Канал ${String(i + 1).padStart(2, "0")} · ${ch.name}`;
      sel.appendChild(opt);
    });
    sel.addEventListener("change", (e) => {
      state.selectedCh = Number(e.target.value);
      syncDspInspector();
      drawEqCanvas($("eqCanvas"));
    });
  }

  function syncDspInspector() {
    const ch = state.channels[state.selectedCh];
    $("dspChannelSelect").value = String(state.selectedCh);
    $("chkEqOn").checked = ch.eqOn;
    $("rngTrim").value = ch.trim;
    $("valTrim").textContent = `${ch.trim >= 0 ? "+" : ""}${ch.trim.toFixed(1)} дБ`;
    $("rngAlign").value = ch.align;
    $("valAlign").textContent = `${ch.align.toFixed(1)} мс`;
    $("btnPolarity").classList.toggle("active", ch.polarity);
    $("chkDeHum").checked = ch.dehum;
    $("chkDenoise").checked = ch.denoise;
    $("rngDenoise").value = ch.denoiseDb;
    $("chkGate").checked = ch.gate;
    $("rngGate").value = ch.gateThr;
    $("chkDeEss").checked = ch.deess;
    $("rngDeEss").value = ch.deessDb;
    $("chkCompOn").checked = ch.compOn;
    $("rngCompThr").value = ch.compThr;
    $("valCompThr").textContent = `${ch.compThr} дБ`;
    $("rngCompRatio").value = ch.compRatio;
    $("valCompRatio").textContent = `${ch.compRatio.toFixed(1)} : 1`;
    $("chkRiderOn").checked = ch.riderOn;

    setSeg("eqSatSelect", ch.sat);
    setSeg("failoverSelect", ch.failover);
    setSeg("compModeSelect", ch.compMode);

    const row = $("eqBandTabs");
    row.innerHTML = "";
    ch.bands.forEach((b, i) => {
      const btn = document.createElement("button");
      btn.className = "band-btn" + (state.selectedBand === i ? " active" : "");
      btn.textContent = `${i + 1} · ${b.freq >= 1000 ? (b.freq / 1000).toFixed(1) + "k" : b.freq}`;
      btn.addEventListener("click", () => {
        state.selectedBand = i;
        syncDspInspector();
        drawEqCanvas($("eqCanvas"));
      });
      row.appendChild(btn);
    });

    const band = ch.bands[state.selectedBand];
    $("rngEqFreq").value = band.freq;
    $("valEqFreq").textContent = band.freq >= 1000 ? `${(band.freq / 1000).toFixed(2)} кГц` : `${band.freq} Гц`;
    $("rngEqGain").value = band.gain;
    $("valEqGain").textContent = `${band.gain >= 0 ? "+" : ""}${band.gain.toFixed(1)} дБ`;
    $("rngEqQ").value = band.q;
    $("valEqQ").textContent = band.q.toFixed(1);
    $("chkEqDyn").checked = band.dyn;
    $("rngEqDynRange").value = band.dynRange;
  }

  function drawEqCanvas(canvas, ts = 0) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const gridCol = cssVar("--chart-grid");
    const blueCol = cssVar("--accent-blue");
    const textMuted = cssVar("--text-muted");
    const ch = state.channels[state.selectedCh];

    ctx.strokeStyle = gridCol;
    ctx.lineWidth = 1 * dpr;
    const freqs = [50, 100, 250, 500, 1000, 2000, 5000, 10000];
    const xOfFreq = (f) => ((Math.log10(f) - Math.log10(20)) / (Math.log10(20000) - Math.log10(20))) * w;

    freqs.forEach((f) => {
      const x = xOfFreq(f);
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
      ctx.fillStyle = textMuted;
      ctx.font = `${10 * dpr}px -apple-system, sans-serif`;
      ctx.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, x + 3 * dpr, h - 6 * dpr);
    });
    [0.25, 0.5, 0.75].forEach((r) => {
      ctx.beginPath(); ctx.moveTo(0, h * r); ctx.lineTo(w, h * r); ctx.stroke();
    });

    const t = ts * 0.001;
    ctx.fillStyle = state.theme === "dark" ? "rgba(100, 144, 226, 0.12)" : "rgba(52, 120, 246, 0.10)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let px = 0; px <= w; px += 8 * dpr) {
      const norm = px / w;
      const spec = 0.25 + 0.35 * Math.exp(-Math.pow((norm - 0.38) * 2.5, 2))
        + 0.14 * Math.sin(norm * 24 + t * 3.1) * Math.cos(norm * 9 - t * 1.9);
      ctx.lineTo(px, h * (1 - Math.max(0.05, Math.min(0.85, spec))));
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = ch.eqOn ? blueCol : textMuted;
    ctx.lineWidth = 2.2 * dpr;
    ctx.beginPath();
    for (let px = 0; px <= w; px += 3 * dpr) {
      const f = 20 * Math.pow(1000, px / w);
      let db = 0;
      if (ch.eqOn) {
        for (const b of ch.bands) {
          const oct = Math.log2(f / b.freq);
          const width = 0.9 / Math.max(0.3, b.q);
          db += b.gain * Math.exp(-(oct * oct) / (2 * width * width));
        }
      }
      const y = h * 0.5 - (db / 20) * (h * 0.44);
      if (px === 0) ctx.moveTo(px, y);
      else ctx.lineTo(px, y);
    }
    ctx.stroke();

    ch.bands.forEach((b, i) => {
      const x = xOfFreq(b.freq);
      const y = h * 0.5 - ((ch.eqOn ? b.gain : 0) / 20) * (h * 0.44);
      ctx.beginPath();
      ctx.arc(x, y, (state.selectedBand === i ? 6 : 4) * dpr, 0, Math.PI * 2);
      ctx.fillStyle = state.selectedBand === i ? blueCol : cssVar("--bg-card");
      ctx.fill();
      ctx.strokeStyle = blueCol;
      ctx.lineWidth = 1.6 * dpr;
      ctx.stroke();
    });
  }

  // ==================== AUTOMIXER, DUCKING & SPATIAL FX ====================
  const amxBars = [];
  function renderAutomixAndFx() {
    const amxBox = $("amxChannelsList");
    amxBox.innerHTML = "";
    amxBars.length = 0;
    for (let i = 0; i < 6; i++) {
      const row = document.createElement("div");
      row.className = "amx-row";
      row.innerHTML = `
        <span>${BASE_NAMES[i]}</span>
        <div class="amx-bar-bg"><div class="amx-bar-fill" style="width:40%"></div></div>
        <span class="mono muted-txt" style="text-align:right">-3.2 dB</span>
      `;
      amxBars.push({ fill: row.querySelector(".amx-bar-fill"), txt: row.querySelector(".mono") });
      amxBox.appendChild(row);
    }

    const duckBox = $("duckGrid");
    duckBox.innerHTML = "";
    state.ducks.forEach((d) => {
      const card = document.createElement("div");
      card.className = "duck-box";
      card.innerHTML = `
        <div class="cm-head">
          <span>${d.name}</span>
          <label class="switch small"><input type="checkbox" ${d.on ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <span class="cm-sub">Ключ: ${d.key} · Глибина ${d.depth} дБ</span>
      `;
      card.querySelector("input").addEventListener("change", (e) => { d.on = e.target.checked; });
      duckBox.appendChild(card);
    });

    const fxBox = $("fxGrid");
    fxBox.innerHTML = "";
    state.fx.forEach((fx) => {
      const card = document.createElement("div");
      card.className = "fx-box";
      card.innerHTML = `
        <div class="cm-head">
          <span>${fx.name}</span>
          <label class="switch small"><input type="checkbox" class="fx-en" ${fx.on ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
        <div class="ctrl-item">
          <div class="ctrl-top"><span>${fx.paramLbl}</span><strong class="mono fx-val">${fx.val} ${fx.unit}</strong></div>
          <input type="range" class="fx-rng" min="${fx.min}" max="${fx.max}" step="${fx.unit === "BPM" ? 1 : 0.05}" value="${fx.val}" />
        </div>
        <div class="inline-row">
          <span class="cm-sub">Tail Auto-Ducking (-8 дБ)</span>
          <label class="switch small"><input type="checkbox" class="fx-duck" ${fx.duck ? "checked" : ""} /><span class="switch-slider"></span></label>
        </div>
      `;
      card.querySelector(".fx-en").addEventListener("change", (e) => { fx.on = e.target.checked; syncDockedDspAndFx(); });
      card.querySelector(".fx-duck").addEventListener("change", (e) => { fx.duck = e.target.checked; });
      const valEl = card.querySelector(".fx-val");
      card.querySelector(".fx-rng").addEventListener("input", (e) => {
        fx.val = Number(e.target.value);
        valEl.textContent = `${fx.unit === "BPM" ? fx.val : fx.val.toFixed(2)} ${fx.unit}`;
      });
      fxBox.appendChild(card);
    });
  }

  // ==================== MASTER LOUDNESS HISTORY GRAPH ====================
  function drawLufsHistory() {
    const canvas = $("lufsHistoryCanvas");
    if (!canvas || state.tab !== "master") return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const blue = cssVar("--accent-blue");
    const green = cssVar("--accent-green");
    const grid = cssVar("--chart-grid");

    const yOfLufs = (v) => ((0 - v) / 36) * h;
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1 * dpr;
    [-6, -14, -23, -30].forEach((lv) => {
      const y = yOfLufs(lv);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    });

    const ty = yOfLufs(state.targetLufs);
    ctx.strokeStyle = green;
    ctx.setLineDash([4 * dpr, 4 * dpr]);
    ctx.beginPath(); ctx.moveTo(0, ty); ctx.lineTo(w, ty); ctx.stroke();
    ctx.setLineDash([]);

    const pts = state.lufsHistory;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, state.theme === "dark" ? "rgba(78, 139, 255, 0.24)" : "rgba(52, 120, 246, 0.18)");
    grad.addColorStop(1, "rgba(78, 139, 255, 0.01)");

    ctx.beginPath();
    pts.forEach((v, i) => {
      const x = (i / (pts.length - 1)) * w;
      const y = yOfLufs(v);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = blue;
    ctx.lineWidth = 2 * dpr;
    ctx.stroke();

    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
  }

  // ==================== 60 FPS LIVE METERS (WITH VIEWPORT CULLING) ====================
  function drawVerticalMeter(canvas, lv, pk) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = state.theme === "dark" ? "#111113" : "#E2E2E8";
    ctx.fillRect(0, 0, w, h);

    const clamped = Math.min(1, Math.max(0, lv));
    if (clamped > 0.01) {
      const fh = h * clamped;
      const grad = ctx.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, cssVar("--accent-green"));
      grad.addColorStop(0.78, cssVar("--accent-green"));
      grad.addColorStop(0.9, cssVar("--accent-amber"));
      grad.addColorStop(1, cssVar("--accent-red"));
      ctx.fillStyle = grad;
      ctx.fillRect(0, h - fh, w, fh);
    }
    if (pk > 0.03) {
      ctx.fillStyle = cssVar("--text-primary");
      ctx.fillRect(0, h * (1 - Math.min(1, pk)), w, 2);
    }
  }

  let lastSec = 0;
  function tick(ts) {
    const t = ts * 0.001;

    let pgmSum = 0;
    let cleanSum = 0;
    for (let i = 0; i < state.channels.length; i++) {
      const ch = state.channels[i];
      const wave = 0.5 + 0.5 * Math.sin(t * (1.5 + (i % 11) * 0.23) + i * 0.9);
      const speech = Math.pow(0.5 + 0.5 * Math.sin(t * 2.7 + i * 1.7), 3);
      const gain = ch.mute ? 0 : Math.pow(10, Math.max(-60, ch.fader) / 20);
      const raw = (0.18 + 0.48 * wave + 0.28 * speech) * Math.min(1.2, gain);
      ch.level = raw > ch.level ? raw : ch.level * 0.9;
      ch.peak = Math.max(ch.level, ch.peak * 0.992);
      ch.grPct = ch.compOn && ch.level > 0.55 ? Math.min(100, (ch.level - 0.55) * 160) : 0;
      if (ch.pgm && ch.level > pgmSum) pgmSum = ch.level;
      if (ch.clean && ch.level > cleanSum) cleanSum = ch.level;
    }

    if (state.tab === "mixer") {
      const scroller = $("mixerStrips");
      const sRect = scroller.getBoundingClientRect();
      if (state.mixerLayer === "channels") {
        // Viewport culling: only repaint meters currently visible on screen!
        for (let i = 0; i < state.channels.length; i++) {
          const cv = meterCanvases.get(`ch_${i}`);
          if (!cv) continue;
          const r = cv.getBoundingClientRect();
          if (r.right < sRect.left - 40 || r.left > sRect.right + 40) continue;
          drawVerticalMeter(cv, state.channels[i].level, state.channels[i].peak);
          const gr = grBars.get(i);
          if (gr) gr.style.width = `${Math.round(state.channels[i].grPct)}%`;
        }
      } else {
        for (let bi = 0; bi < 32; bi++) {
          const cv = meterCanvases.get(`bus_${bi}`);
          if (cv) {
            const v = state.busMutes[bi] ? 0 : (0.35 + 0.4 * Math.abs(Math.sin(t * 1.6 + bi)));
            drawVerticalMeter(cv, v, Math.min(0.95, v + 0.08));
          }
        }
      }

      if (state.panels.masterDock) {
        const pgmLv = state.pgmMute ? 0 : pgmSum * Math.pow(10, state.pgmDb / 20);
        const cleanLv = state.cleanMute ? 0 : cleanSum * Math.pow(10, state.cleanDb / 20);
        drawVerticalMeter($("meterPgm"), pgmLv, Math.min(0.96, pgmLv + 0.06));
        drawVerticalMeter($("meterClean"), cleanLv, Math.min(0.96, cleanLv + 0.06));
      }
    } else if (state.tab === "dsp") {
      drawEqCanvas($("eqCanvas"), ts);
    } else if (state.tab === "automix") {
      const weights = amxBars.map((_, i) => 0.1 + Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + i * 0.35) + i * 1.9), 4));
      const sum = weights.reduce((a, b) => a + b, 0);
      amxBars.forEach((b, i) => {
        const share = weights[i] / sum;
        b.fill.style.width = `${Math.round(share * 100)}%`;
        const db = 20 * Math.log10(Math.max(0.02, share));
        b.txt.textContent = `${db.toFixed(1)} dB`;
      });
    }

    if (state.activeModal === "dsp") {
      drawEqCanvas($("modalEqCanvas"), ts);
    }

    const sec = Math.floor(t);
    if (sec !== lastSec) {
      lastSec = sec;
      if (state.onAir) {
        state.onAirSec++;
        const hh = String(Math.floor(state.onAirSec / 3600)).padStart(2, "0");
        const mm = String(Math.floor((state.onAirSec % 3600) / 60)).padStart(2, "0");
        const ss = String(state.onAirSec % 60).padStart(2, "0");
        $("onAirTimer").textContent = `${hh}:${mm}:${ss}`;
      }
      const curS = state.targetLufs + (Math.sin(t * 0.6) * 0.8 + (Math.random() - 0.5) * 0.5);
      state.lufsHistory.push(curS);
      if (state.lufsHistory.length > 120) state.lufsHistory.shift();
      const intVal = (state.targetLufs - 0.2).toFixed(1);
      const tpVal = (state.ceilingTp - 0.1).toFixed(1);
      $("dockLufs").textContent = `${curS.toFixed(1)} LUFS`;
      $("kpiShort").textContent = curS.toFixed(1);
      $("kpiInt").textContent = intVal;
      $("kpiTp").textContent = tpVal;
      $("dockR128Int").textContent = intVal;
      $("dockR128Short").textContent = curS.toFixed(1);
      $("dockR128Tp").textContent = tpVal;
      if (state.tab === "master") drawLufsHistory();
    }

    requestAnimationFrame(tick);
  }

  // ==================== HELPERS & EVENT BINDINGS ====================
  function setSeg(id, val) {
    const el = $(id);
    if (!el) return;
    el.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.val === String(val)));
  }

  function bindSeg(id, cb) {
    $(id).querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        setSeg(id, b.dataset.val);
        cb(b.dataset.val);
      });
    });
  }

  function toggleRecording() {
    state.recording = !state.recording;
    $("recDotSmall").classList.toggle("recording", state.recording);
    $("recQuickLabel").textContent = state.recording ? "Йде запис RF64…" : "Запис RF64";
    $("btnRecMain").textContent = state.recording ? "Зупинити запис" : "Почати запис";
    $("navRecBadge").textContent = state.recording ? "REC" : "RF64";
    toast(state.recording ? "Запис RF64 Poly-WAV + Pre-Roll 15 с розпочато" : "Запис завершено і збережено на диск");
  }

  function closeAllPopovers() {
    $("overflowMenu").classList.add("hidden");
    $("layoutCustomizer").classList.add("hidden");
  }

  function initEvents() {
    // Main tabs
    $("mainNav").querySelectorAll(".nav-pill-btn").forEach((b) => {
      b.addEventListener("click", () => setTab(b.dataset.tab));
    });

    // Scale controls (- 100% +)
    $("btnScaleDown").addEventListener("click", () => setUiScale(state.uiScale - 0.05));
    $("btnScaleUp").addEventListener("click", () => setUiScale(state.uiScale + 0.05));
    $("btnScaleReset").addEventListener("click", () => setUiScale(1.0));
    $("pmResetScale").addEventListener("click", () => { closeAllPopovers(); setUiScale(1.0); });

    // Theme & Topbar pills
    $("btnThemeToggle").addEventListener("click", toggleTheme);

    $("btnOnAir").addEventListener("click", () => {
      state.onAir = !state.onAir;
      $("btnOnAir").classList.toggle("live", state.onAir);
      $("onAirTimer").classList.toggle("hidden", !state.onAir);
      if (!state.onAir) state.onAirSec = 0;
      toast(state.onAir ? "ON AIR АКТИВНО — небезпечні дії заблоковано" : "Режим ON AIR знято");
    });

    $("btnVscToggle").addEventListener("click", () => {
      if (state.onAir) { toast("Заблоковано в ON AIR"); return; }
      state.vsc = !state.vsc;
      $("btnVscToggle").classList.toggle("vsc-active", state.vsc);
      $("vscPillLabel").textContent = state.vsc ? "VSC (Саундчек)" : "LIVE";
      toast(state.vsc ? "Virtual Soundcheck активовано" : "Повернуто живі входи LIVE");
    });

    $("btnClearCue").addEventListener("click", () => {
      state.pgmAfl = false;
      state.cleanAfl = false;
      state.channels.forEach((c) => { c.pfl = false; });
      $("btnPgmAfl").classList.remove("cue-on");
      $("btnCleanAfl").classList.remove("cue-on");
      syncCuePill();
      renderMixerStrips();
    });

    // Popover menus (Overflow ... & Layout Customizer)
    $("btnOverflowMenu").addEventListener("click", (e) => {
      e.stopPropagation();
      const wasHidden = $("overflowMenu").classList.contains("hidden");
      closeAllPopovers();
      if (wasHidden) $("overflowMenu").classList.remove("hidden");
    });

    $("btnLayoutCustomizer").addEventListener("click", (e) => {
      e.stopPropagation();
      const wasHidden = $("layoutCustomizer").classList.contains("hidden");
      closeAllPopovers();
      if (wasHidden) $("layoutCustomizer").classList.remove("hidden");
    });

    $("pmOpenCustomizer").addEventListener("click", (e) => {
      e.stopPropagation();
      closeAllPopovers();
      setTab("mixer");
      $("layoutCustomizer").classList.remove("hidden");
    });

    $("layoutCustomizer").addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", closeAllPopovers);

    // Customizer checkboxes & presets
    document.querySelectorAll("[data-panel]").forEach((chk) => {
      chk.addEventListener("change", () => {
        state.panels[chk.dataset.panel] = chk.checked;
        applyModularLayout();
      });
    });
    document.querySelectorAll("[data-strip]").forEach((chk) => {
      chk.addEventListener("change", () => {
        state.stripCfg[chk.dataset.strip] = chk.checked;
        renderMixerStrips();
      });
    });
    bindSeg("stripWidthSelect", (v) => {
      state.stripCfg.width = v;
      renderMixerStrips();
    });
    document.querySelectorAll("[data-layout-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-layout-preset]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        const p = btn.dataset.layoutPreset;
        if (p === "minimal") {
          state.panels = { masterDock: true, dockDsp: false, dockR128: false, dockFx: false, dockRec: false };
          state.stripCfg = { trim: false, routing: false, plugins: true, gr: false, arm: false, width: "compact" };
        } else if (p === "studio") {
          state.panels = { masterDock: true, dockDsp: true, dockR128: true, dockFx: false, dockRec: false };
          state.stripCfg = { trim: false, routing: true, plugins: true, gr: true, arm: true, width: "normal" };
        } else {
          state.panels = { masterDock: true, dockDsp: true, dockR128: true, dockFx: true, dockRec: true };
          state.stripCfg = { trim: true, routing: true, plugins: true, gr: true, arm: true, width: "normal" };
        }
        applyModularLayout();
        renderMixerStrips();
        toast(`Компонування: ${btn.textContent}`);
      });
    });

    // Dock close buttons & modal/tab triggers
    document.querySelectorAll("[data-hide-panel]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.panels[btn.dataset.hidePanel] = false;
        applyModularLayout();
      });
    });
    document.querySelectorAll("[data-open-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAllPopovers();
        openPluginModal(btn.dataset.openModal);
      });
    });
    document.querySelectorAll("[data-goto-tab]").forEach((btn) => {
      btn.addEventListener("click", () => setTab(btn.dataset.gotoTab));
    });
    $("btnDockOpenMaster").addEventListener("click", () => openPluginModal("master"));

    // Dock quick DSP checkboxes
    $("dockChkEq").addEventListener("change", (e) => { state.channels[state.selectedCh].eqOn = e.target.checked; renderMixerStrips(); });
    $("dockChkDenoise").addEventListener("change", (e) => { state.channels[state.selectedCh].denoise = e.target.checked; });
    $("dockChkGate").addEventListener("change", (e) => { state.channels[state.selectedCh].gate = e.target.checked; });
    $("dockChkComp").addEventListener("change", (e) => { state.channels[state.selectedCh].compOn = e.target.checked; renderMixerStrips(); });
    $("dockChkRider").addEventListener("change", (e) => { state.channels[state.selectedCh].riderOn = e.target.checked; });
    $("dockBtnKillFb").addEventListener("click", () => {
      const ch = state.channels[state.selectedCh];
      ch.bands[5].freq = 2840; ch.bands[5].gain = -12; ch.bands[5].q = 10;
      toast(`Kill Feedback: вирізано 2.84 кГц на ${ch.name}`);
    });

    // Modal close handlers
    $("btnModalClose").addEventListener("click", closePluginModal);
    $("pluginModalBackdrop").addEventListener("click", (e) => {
      if (e.target === $("pluginModalBackdrop")) closePluginModal();
    });

    // Mixer Layer & Continuous Horizontal Wheel Scroll + Jump Pills
    $("mixerLayerSelect").querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        $("mixerLayerSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.mixerLayer = b.dataset.layer;
        renderMixerStrips();
      });
    });

    const scroller = $("mixerStrips");
    scroller.addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        scroller.scrollLeft += e.deltaY * 1.25;
      }
    }, { passive: false });

    scroller.addEventListener("scroll", () => {
      if (state.mixerLayer !== "channels") return;
      const stripW = state.stripCfg.width === "compact" ? 86 : state.stripCfg.width === "wide" ? 130 : 106;
      const firstIdx = Math.floor(scroller.scrollLeft / stripW);
      const group = Math.min(3, Math.floor(firstIdx / 16)) * 16;
      $("scrollJumps").querySelectorAll(".jump-btn").forEach((b) => {
        b.classList.toggle("active", Number(b.dataset.jump) === group);
      });
    });

    $("scrollJumps").querySelectorAll(".jump-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.jump);
        const stripW = state.stripCfg.width === "compact" ? 86 : state.stripCfg.width === "wide" ? 130 : 106;
        scroller.scrollTo({ left: idx * stripW, behavior: "smooth" });
      });
    });

    // Master dock controls
    $("faderPgm").addEventListener("input", (e) => { state.pgmDb = Number(e.target.value); $("valPgm").textContent = `${state.pgmDb.toFixed(1)} dB`; });
    $("faderClean").addEventListener("input", (e) => { state.cleanDb = Number(e.target.value); $("valClean").textContent = `${state.cleanDb.toFixed(1)} dB`; });
    $("btnPgmMute").addEventListener("click", () => {
      if (state.onAir) { toast("Заблоковано в ON AIR"); return; }
      state.pgmMute = !state.pgmMute; $("btnPgmMute").classList.toggle("mute-on", state.pgmMute);
    });
    $("btnCleanMute").addEventListener("click", () => { state.cleanMute = !state.cleanMute; $("btnCleanMute").classList.toggle("mute-on", state.cleanMute); });
    $("btnPgmAfl").addEventListener("click", () => { state.pgmAfl = !state.pgmAfl; $("btnPgmAfl").classList.toggle("cue-on", state.pgmAfl); syncCuePill(); });
    $("btnCleanAfl").addEventListener("click", () => { state.cleanAfl = !state.cleanAfl; $("btnCleanAfl").classList.toggle("cue-on", state.cleanAfl); syncCuePill(); });
    $("btnCueMono").addEventListener("click", () => { state.cueMono = !state.cueMono; $("btnCueMono").classList.toggle("active", state.cueMono); });
    $("btnCueDim").addEventListener("click", () => { state.cueDim = !state.cueDim; $("btnCueDim").classList.toggle("active", state.cueDim); });
    $("faderCue").addEventListener("input", (e) => { state.cueDb = Number(e.target.value); $("valCue").textContent = `${state.cueDb} dB`; });

    $("btnRecQuick").addEventListener("click", toggleRecording);
    $("btnRecMain").addEventListener("click", toggleRecording);

    // Fullscreen DSP Inspector bindings
    $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        const ch = state.channels[state.selectedCh];
        const p = b.dataset.preset;
        if (p === "unity") { ch.eqOn = false; ch.compOn = false; ch.denoise = false; ch.gate = false; ch.deess = false; ch.riderOn = false; }
        else { ch.eqOn = true; ch.compOn = true; ch.denoise = p !== "music"; ch.riderOn = p === "host" || p === "guest"; }
        syncDspInspector(); drawEqCanvas($("eqCanvas")); renderMixerStrips();
      });
    });

    $("chkEqOn").addEventListener("change", (e) => { state.channels[state.selectedCh].eqOn = e.target.checked; drawEqCanvas($("eqCanvas")); renderMixerStrips(); });
    $("rngEqFreq").addEventListener("input", (e) => { state.channels[state.selectedCh].bands[state.selectedBand].freq = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); });
    $("rngEqGain").addEventListener("input", (e) => { state.channels[state.selectedCh].bands[state.selectedBand].gain = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); });
    $("rngEqQ").addEventListener("input", (e) => { state.channels[state.selectedCh].bands[state.selectedBand].q = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); });
    $("chkEqDyn").addEventListener("change", (e) => { state.channels[state.selectedCh].bands[state.selectedBand].dyn = e.target.checked; });
    $("rngEqDynRange").addEventListener("input", (e) => { state.channels[state.selectedCh].bands[state.selectedBand].dynRange = Number(e.target.value); });
    $("btnKillFeedback").addEventListener("click", () => {
      const b = state.channels[state.selectedCh].bands[5];
      b.freq = 2840; b.gain = -12.0; b.q = 10.0; state.selectedBand = 5;
      syncDspInspector(); drawEqCanvas($("eqCanvas")); toast("Вирізано резонанс 2.84 кГц");
    });
    $("btnAutoGain").addEventListener("click", () => { state.channels[state.selectedCh].trim = 6.5; syncDspInspector(); toast("Auto-Gain: Trim +6.5 дБ"); });
    $("btnCopyDsp").addEventListener("click", () => { state.dspClipboard = JSON.parse(JSON.stringify(state.channels[state.selectedCh])); toast("DSP скопійовано"); });
    $("btnPasteDsp").addEventListener("click", () => {
      if (!state.dspClipboard) return;
      const dst = state.channels[state.selectedCh];
      Object.assign(dst, JSON.parse(JSON.stringify(state.dspClipboard)), { id: dst.id, name: dst.name });
      syncDspInspector(); drawEqCanvas($("eqCanvas")); toast("DSP вставлено");
    });

    $("rngTrim").addEventListener("input", (e) => { state.channels[state.selectedCh].trim = Number(e.target.value); syncDspInspector(); });
    $("rngAlign").addEventListener("input", (e) => { state.channels[state.selectedCh].align = Number(e.target.value); syncDspInspector(); });
    $("btnPolarity").addEventListener("click", () => { state.channels[state.selectedCh].polarity = !state.channels[state.selectedCh].polarity; syncDspInspector(); });
    $("rngCompThr").addEventListener("input", (e) => { state.channels[state.selectedCh].compThr = Number(e.target.value); syncDspInspector(); });
    $("rngCompRatio").addEventListener("input", (e) => { state.channels[state.selectedCh].compRatio = Number(e.target.value); syncDspInspector(); });

    bindSeg("eqSatSelect", (v) => { state.channels[state.selectedCh].sat = v; });
    bindSeg("failoverSelect", (v) => { state.channels[state.selectedCh].failover = v; renderMixerStrips(); });
    bindSeg("compModeSelect", (v) => { state.channels[state.selectedCh].compMode = v; });
    bindSeg("amxGroupSelect", (v) => { state.amxGroup = Number(v); });

    bindSeg("masterBusSelect", (v) => { state.masterBus = v; });
    bindSeg("lufsPresetSelect", (v) => {
      const map = { stream: [-14.0, -1.0], ebu: [-23.0, -1.0], atsc: [-24.0, -2.0], podcast: [-16.0, -1.0] };
      [state.targetLufs, state.ceilingTp] = map[v];
      $("rngLimCeil").value = state.ceilingTp;
      $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`;
      $("lufsTargetBadge").textContent = `Ціль: ${state.targetLufs.toFixed(1)} LUFS / ${state.ceilingTp.toFixed(1)} dBTP`;
      drawLufsHistory();
    });
    $("btnResetLufs").addEventListener("click", () => { state.lufsHistory = state.lufsHistory.map(() => state.targetLufs); drawLufsHistory(); });
    $("rngLimCeil").addEventListener("input", (e) => { state.ceilingTp = Number(e.target.value); $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`; });
    $("rngLimDrive").addEventListener("input", (e) => { state.limDrive = Number(e.target.value); $("valLimDrive").textContent = `+${state.limDrive.toFixed(1)} дБ`; });
    $("rngAvDelay").addEventListener("input", (e) => { state.avDelayMs = Number(e.target.value); $("valAvDelay").textContent = `${state.avDelayMs} мс`; });
    bindSeg("recFormatSelect", () => {});
    bindSeg("sysRateSelect", (v) => { $("mixerSummaryChip").textContent = `${Number(v) / 1000} кГц · 24-bit · DSP 11.4% · 0 XRUN`; });
    bindSeg("sysClockSelect", () => {});

    // Global keyboard shortcuts (Esc to close modal/menu, Cmd/Ctrl +/-/0 for scale)
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { closePluginModal(); closeAllPopovers(); }
      if ((e.metaKey || e.ctrlKey) && (e.key === "=" || e.key === "+")) { e.preventDefault(); setUiScale(state.uiScale + 0.05); }
      if ((e.metaKey || e.ctrlKey) && e.key === "-") { e.preventDefault(); setUiScale(state.uiScale - 0.05); }
      if ((e.metaKey || e.ctrlKey) && e.key === "0") { e.preventDefault(); setUiScale(1.0); }
    });
  }

  // Hot-reload on localhost
  const isLocal = window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  let lastMtime = null;
  async function pollReload() {
    try {
      const r = await fetch("/api/mtime", { cache: "no-store" });
      if (r.ok) {
        const d = await r.json();
        if (lastMtime !== null && d.mtime !== lastMtime) { window.location.reload(); return; }
        lastMtime = d.mtime;
      }
    } catch (_) {}
    setTimeout(pollReload, 1200);
  }

  // Boot
  try {
    const savedScale = parseFloat(localStorage.getItem("bdaw_ui_scale") || "1");
    if (!Number.isNaN(savedScale)) setUiScale(savedScale, true);
  } catch (_) {}
  initDspChannelDropdown();
  renderMixerStrips();
  renderAutomixAndFx();
  applyModularLayout();
  syncDspInspector();
  initEvents();
  requestAnimationFrame(tick);
  if (isLocal) pollReload();
})();
