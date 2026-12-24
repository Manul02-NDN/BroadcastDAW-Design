/*
 * BroadcastDAW v4.3 — Interactive LanVid-Style Studio UI
 */
(() => {
  const CHANNEL_NAMES = [
    "Ведучий 1", "Ведучий 2", "Гість 1", "Гість 2",
    "Вокал Lead", "Бек-вокал", "Клавіші L", "Клавіші R",
    "Гітара", "Бас", "Зал Ambience", "Плейбек"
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

  const state = {
    theme: "dark",
    tab: "mixer",
    mixerLayer: "channels",
    bank: 0,
    selectedCh: 0,
    selectedBand: 4,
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
    lufsPreset: "stream",
    targetLufs: -14.0,
    ceilingTp: -1.0,
    limDrive: 2.0,
    avDelayMs: 40,
    amxGroup: 0,
    dspClipboard: null,
    channels: Array.from({ length: 12 }, (_, i) => ({
      id: i,
      name: CHANNEL_NAMES[i],
      fader: i < 4 ? 0.0 : i < 10 ? -3.0 : -6.0,
      mute: false,
      pfl: false,
      arm: i < 10,
      pgm: true,
      clean: i >= 4,
      level: 0,
      peak: 0,
      eqOn: true,
      sat: "clean",
      trim: 0,
      align: 0,
      polarity: false,
      failover: i < 2 ? "auto" : "off",
      dehum: false,
      denoise: i < 4,
      denoiseDb: 9,
      gate: i < 6,
      gateThr: -46,
      deess: i < 6,
      deessDb: 8,
      compOn: true,
      compMode: i < 6 ? "opto" : "vca",
      compThr: -18,
      compRatio: 3.5,
      riderOn: i < 4,
      bands: defaultBands(),
    })),
    busLevels: new Float32Array(32),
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
      { name: "FX 1 · Vocal Lush Plate", type: "Plate", on: true, paramLbl: "Decay RT60", val: 1.8, min: 0.4, max: 5.0, unit: "с", duck: true },
      { name: "FX 2 · Concert Hall", type: "Hall", on: true, paramLbl: "Decay RT60", val: 2.4, min: 0.5, max: 6.0, unit: "с", duck: true },
      { name: "FX 3 · Ambience Room", type: "Room", on: false, paramLbl: "Size", val: 0.75, min: 0.3, max: 1.4, unit: "×", duck: false },
      { name: "FX 4 · Tap-Tempo Delay", type: "Delay 1/8D", on: true, paramLbl: "Темп BPM", val: 120, min: 60, max: 200, unit: "BPM", duck: true },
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
      drawEqCanvas();
    } else if (tab === "master") {
      drawLufsHistory();
    }
  }

  function toggleTheme() {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", state.theme);
    const svg = $("iconSunMoon");
    svg.innerHTML =
      state.theme === "dark"
        ? '<path d="M16.5 11.8A6.8 6.8 0 0 1 8.2 3.5a6.8 6.8 0 1 0 8.3 8.3z" />'
        : '<circle cx="10" cy="10" r="3.6" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4" />';
    drawEqCanvas();
    drawLufsHistory();
    toast(state.theme === "dark" ? "Темна студійна тема LanVid" : "Світла студійна тема LanVid");
  }

  // ==================== MIXER STRIPS RENDERING ====================
  const meterCanvases = new Map();

  function renderMixerStrips() {
    const wrap = $("mixerStrips");
    wrap.innerHTML = "";
    meterCanvases.clear();

    const bankWrap = $("bankSelect");
    bankWrap.classList.toggle("hidden", state.mixerLayer !== "channels");

    if (state.mixerLayer === "channels") {
      const bankOffset = state.bank * 12;
      state.channels.forEach((ch, idx) => {
        const strip = document.createElement("div");
        strip.className = "ch-strip" + (state.selectedCh === idx ? " selected" : "");
        const num = bankOffset + idx + 1;
        const dbStr = ch.fader <= -59 ? "-∞" : (ch.fader > 0 ? `+${ch.fader.toFixed(1)}` : ch.fader.toFixed(1));

        strip.innerHTML = `
          <div class="ch-top">
            <div class="ch-head-row">
              <span class="mono">${String(num).padStart(2, "0")}</span>
              <span>${ch.failover === "auto" ? "A/B" : ""}</span>
            </div>
            <div class="ch-name" title="Клікни для відкриття DSP-обробки">${bankOffset === 0 ? ch.name : `Канал ${num}`}</div>
            <div class="ch-badges">
              <button class="mini-pill ${ch.pgm ? "on-blue" : ""}" data-act="pgm">PGM</button>
              <button class="mini-pill ${ch.clean ? "on-green" : ""}" data-act="clean">CLN</button>
              <button class="mini-pill" data-act="dsp">DSP</button>
            </div>
          </div>
          <div class="ch-fader-area">
            <div class="fader-col">
              <input type="range" class="v-fader" min="-60" max="12" step="0.5" value="${ch.fader}" />
            </div>
            <canvas class="ch-meter" width="12" height="145"></canvas>
          </div>
          <div class="ch-db mono">${dbStr} dB</div>
          <div class="ch-actions">
            <button class="tiny-btn ${ch.mute ? "mute-on" : ""}" data-act="mute">M</button>
            <button class="tiny-btn ${ch.pfl ? "cue-on" : ""}" data-act="pfl">PFL</button>
            <button class="tiny-btn ${ch.arm ? "arm-on" : ""}" data-act="arm">R</button>
          </div>
        `;

        strip.querySelector(".ch-name").addEventListener("click", () => {
          state.selectedCh = idx;
          setTab("dsp");
        });
        strip.querySelector('[data-act="dsp"]').addEventListener("click", () => {
          state.selectedCh = idx;
          setTab("dsp");
        });
        strip.querySelector('[data-act="pgm"]').addEventListener("click", () => {
          ch.pgm = !ch.pgm;
          renderMixerStrips();
        });
        strip.querySelector('[data-act="clean"]').addEventListener("click", () => {
          ch.clean = !ch.clean;
          renderMixerStrips();
        });
        strip.querySelector('[data-act="mute"]').addEventListener("click", () => {
          ch.mute = !ch.mute;
          renderMixerStrips();
        });
        strip.querySelector('[data-act="pfl"]').addEventListener("click", () => {
          ch.pfl = !ch.pfl;
          syncCuePill();
          renderMixerStrips();
        });
        strip.querySelector('[data-act="arm"]').addEventListener("click", () => {
          ch.arm = !ch.arm;
          renderMixerStrips();
        });

        const fader = strip.querySelector(".v-fader");
        const dbEl = strip.querySelector(".ch-db");
        fader.addEventListener("input", (e) => {
          ch.fader = Number(e.target.value);
          dbEl.textContent = (ch.fader <= -59 ? "-∞" : (ch.fader > 0 ? `+${ch.fader.toFixed(1)}` : ch.fader.toFixed(1))) + " dB";
        });

        meterCanvases.set(`ch_${idx}`, strip.querySelector(".ch-meter"));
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
        strip.className = "ch-strip";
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
  }

  function syncCuePill() {
    let cnt = (state.pgmAfl ? 1 : 0) + (state.cleanAfl ? 1 : 0);
    state.channels.forEach((c) => { if (c.pfl) cnt++; });
    const pill = $("btnClearCue");
    pill.classList.toggle("hidden", cnt === 0);
    $("cuePillLabel").textContent = `CUE · ${cnt}`;
  }

  // ==================== DSP INSPECTOR & INTERACTIVE 8-BAND EQ CANVAS ====================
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
      drawEqCanvas();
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

    // 8 Band buttons
    const row = $("eqBandTabs");
    row.innerHTML = "";
    ch.bands.forEach((b, i) => {
      const btn = document.createElement("button");
      btn.className = "band-btn" + (state.selectedBand === i ? " active" : "");
      btn.textContent = `${i + 1} · ${b.freq >= 1000 ? (b.freq / 1000).toFixed(1) + "k" : b.freq}`;
      btn.addEventListener("click", () => {
        state.selectedBand = i;
        syncDspInspector();
        drawEqCanvas();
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

  function drawEqCanvas(ts = 0) {
    const canvas = $("eqCanvas");
    if (!canvas || state.tab !== "dsp") return;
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

    // Grid lines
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

    // Subtle live RTA spectrum behind EQ curve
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

    // Composite 8-band EQ curve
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

    // Band nodes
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
        <span>${CHANNEL_NAMES[i]}</span>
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
      card.querySelector("input").addEventListener("change", (e) => {
        d.on = e.target.checked;
        toast(`${d.name}: ${d.on ? "увімкнено" : "вимкнено"}`);
      });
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
      card.querySelector(".fx-en").addEventListener("change", (e) => { fx.on = e.target.checked; });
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

    // Target line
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

    // Area chart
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

  // ==================== 60 FPS LIVE METER & ENGINE LOOP ====================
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

    // Update channel levels
    let pgmSum = 0;
    let cleanSum = 0;
    state.channels.forEach((ch, i) => {
      const wave = 0.5 + 0.5 * Math.sin(t * (1.8 + i * 0.27) + i * 1.1);
      const speech = Math.pow(0.5 + 0.5 * Math.sin(t * 2.9 + i * 2.3), 3);
      const gain = ch.mute ? 0 : Math.pow(10, Math.max(-60, ch.fader) / 20);
      const raw = (0.22 + 0.5 * wave + 0.25 * speech) * Math.min(1.2, gain);
      ch.level = raw > ch.level ? raw : ch.level * 0.9;
      ch.peak = Math.max(ch.level, ch.peak * 0.992);
      if (ch.pgm) pgmSum = Math.max(pgmSum, ch.level);
      if (ch.clean) cleanSum = Math.max(cleanSum, ch.level);
    });

    if (state.tab === "mixer") {
      if (state.mixerLayer === "channels") {
        state.channels.forEach((ch, i) => drawVerticalMeter(meterCanvases.get(`ch_${i}`), ch.level, ch.peak));
      } else {
        for (let bi = 0; bi < 32; bi++) {
          const cv = meterCanvases.get(`bus_${bi}`);
          if (cv) {
            const v = state.busMutes[bi] ? 0 : (0.35 + 0.4 * Math.abs(Math.sin(t * 1.6 + bi)));
            drawVerticalMeter(cv, v, Math.min(0.95, v + 0.08));
          }
        }
      }
      const pgmLv = state.pgmMute ? 0 : pgmSum * Math.pow(10, state.pgmDb / 20);
      const cleanLv = state.cleanMute ? 0 : cleanSum * Math.pow(10, state.cleanDb / 20);
      drawVerticalMeter($("meterPgm"), pgmLv, Math.min(0.96, pgmLv + 0.06));
      drawVerticalMeter($("meterClean"), cleanLv, Math.min(0.96, cleanLv + 0.06));
    } else if (state.tab === "dsp") {
      drawEqCanvas(ts);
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

    // 1 Hz updates (ON AIR timer & Loudness history)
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
      $("dockLufs").textContent = `${curS.toFixed(1)} LUFS`;
      $("kpiShort").textContent = curS.toFixed(1);
      $("kpiInt").textContent = (state.targetLufs - 0.2).toFixed(1);
      $("kpiTp").textContent = (state.ceilingTp - 0.1).toFixed(1);
      if (state.tab === "master") drawLufsHistory();
    }

    requestAnimationFrame(tick);
  }

  // ==================== HELPERS & EVENTS ====================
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

  function initEvents() {
    $("mainNav").querySelectorAll(".nav-pill-btn").forEach((b) => {
      b.addEventListener("click", () => setTab(b.dataset.tab));
    });

    $("btnThemeToggle").addEventListener("click", toggleTheme);

    $("btnOnAir").addEventListener("click", () => {
      state.onAir = !state.onAir;
      $("btnOnAir").classList.toggle("live", state.onAir);
      $("onAirTimer").classList.toggle("hidden", !state.onAir);
      if (!state.onAir) state.onAirSec = 0;
      toast(state.onAir ? "ON AIR АКТИВНО — небезпечні дії заблоковано, Solo тільки в Cue" : "Режим ON AIR знято");
    });

    $("btnVscToggle").addEventListener("click", () => {
      if (state.onAir) {
        toast("Заблоковано в ON AIR: перемикання LIVE / VSC заборонено під час ефіру");
        return;
      }
      state.vsc = !state.vsc;
      $("btnVscToggle").classList.toggle("vsc-active", state.vsc);
      $("vscPillLabel").textContent = state.vsc ? "VSC (Саундчек)" : "LIVE";
      toast(state.vsc ? "Увімкнено Virtual Soundcheck (відтворення мультитреку)" : "Повернуто живі входи (LIVE)");
    });

    $("btnClearCue").addEventListener("click", () => {
      state.pgmAfl = false;
      state.cleanAfl = false;
      state.channels.forEach((c) => { c.pfl = false; });
      $("btnPgmAfl").classList.remove("cue-on");
      $("btnCleanAfl").classList.remove("cue-on");
      syncCuePill();
      renderMixerStrips();
      toast("Прослуховування Cue очищено");
    });

    // Mixer layer & bank
    $("mixerLayerSelect").querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        $("mixerLayerSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        state.mixerLayer = b.dataset.layer;
        renderMixerStrips();
      });
    });
    $("bankSelect").addEventListener("change", (e) => {
      state.bank = Number(e.target.value);
      renderMixerStrips();
    });

    // Master dock
    $("faderPgm").addEventListener("input", (e) => {
      state.pgmDb = Number(e.target.value);
      $("valPgm").textContent = `${state.pgmDb.toFixed(1)} dB`;
    });
    $("faderClean").addEventListener("input", (e) => {
      state.cleanDb = Number(e.target.value);
      $("valClean").textContent = `${state.cleanDb.toFixed(1)} dB`;
    });
    $("btnPgmMute").addEventListener("click", () => {
      if (state.onAir) { toast("Заблоковано в ON AIR: Mute майстра PGM заборонено"); return; }
      state.pgmMute = !state.pgmMute;
      $("btnPgmMute").classList.toggle("mute-on", state.pgmMute);
    });
    $("btnCleanMute").addEventListener("click", () => {
      state.cleanMute = !state.cleanMute;
      $("btnCleanMute").classList.toggle("mute-on", state.cleanMute);
    });
    $("btnPgmAfl").addEventListener("click", () => {
      state.pgmAfl = !state.pgmAfl;
      $("btnPgmAfl").classList.toggle("cue-on", state.pgmAfl);
      syncCuePill();
    });
    $("btnCleanAfl").addEventListener("click", () => {
      state.cleanAfl = !state.cleanAfl;
      $("btnCleanAfl").classList.toggle("cue-on", state.cleanAfl);
      syncCuePill();
    });
    $("btnCueMono").addEventListener("click", () => {
      state.cueMono = !state.cueMono;
      $("btnCueMono").classList.toggle("active", state.cueMono);
    });
    $("btnCueDim").addEventListener("click", () => {
      state.cueDim = !state.cueDim;
      $("btnCueDim").classList.toggle("active", state.cueDim);
    });
    $("faderCue").addEventListener("input", (e) => {
      state.cueDb = Number(e.target.value);
      $("valCue").textContent = `${state.cueDb} dB`;
    });

    $("btnRecQuick").addEventListener("click", toggleRecording);
    $("btnRecMain").addEventListener("click", toggleRecording);

    // DSP Inspector bindings
    $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        const ch = state.channels[state.selectedCh];
        const p = b.dataset.preset;
        if (p === "unity") {
          ch.eqOn = false; ch.compOn = false; ch.denoise = false; ch.gate = false; ch.deess = false; ch.riderOn = false;
        } else {
          ch.eqOn = true; ch.compOn = true; ch.denoise = p !== "music"; ch.riderOn = p === "host" || p === "guest";
        }
        syncDspInspector();
        drawEqCanvas();
        toast(`Пресет «${b.textContent}» застосовано до ${ch.name}`);
      });
    });

    $("chkEqOn").addEventListener("change", (e) => { state.channels[state.selectedCh].eqOn = e.target.checked; drawEqCanvas(); });
    $("rngEqFreq").addEventListener("input", (e) => {
      state.channels[state.selectedCh].bands[state.selectedBand].freq = Number(e.target.value);
      syncDspInspector(); drawEqCanvas();
    });
    $("rngEqGain").addEventListener("input", (e) => {
      state.channels[state.selectedCh].bands[state.selectedBand].gain = Number(e.target.value);
      syncDspInspector(); drawEqCanvas();
    });
    $("rngEqQ").addEventListener("input", (e) => {
      state.channels[state.selectedCh].bands[state.selectedBand].q = Number(e.target.value);
      syncDspInspector(); drawEqCanvas();
    });
    $("chkEqDyn").addEventListener("change", (e) => {
      state.channels[state.selectedCh].bands[state.selectedBand].dyn = e.target.checked;
    });
    $("rngEqDynRange").addEventListener("input", (e) => {
      state.channels[state.selectedCh].bands[state.selectedBand].dynRange = Number(e.target.value);
    });
    $("btnKillFeedback").addEventListener("click", () => {
      const b = state.channels[state.selectedCh].bands[5];
      b.freq = 2840; b.gain = -12.0; b.q = 10.0;
      state.selectedBand = 5;
      syncDspInspector(); drawEqCanvas();
      toast("Виявлено й вирізано резонанс 2.84 кГц (-12 дБ, Q=10)");
    });
    $("btnAutoGain").addEventListener("click", () => {
      state.channels[state.selectedCh].trim = 6.5;
      syncDspInspector();
      toast("Auto-Gain: встановлено Trim +6.5 дБ (ціль -18 dBFS RMS)");
    });
    $("btnCopyDsp").addEventListener("click", () => {
      state.dspClipboard = JSON.parse(JSON.stringify(state.channels[state.selectedCh]));
      toast(`Скопійовано DSP-налаштування каналу ${state.channels[state.selectedCh].name}`);
    });
    $("btnPasteDsp").addEventListener("click", () => {
      if (!state.dspClipboard) { toast("Буфер DSP порожній"); return; }
      const dst = state.channels[state.selectedCh];
      Object.assign(dst, JSON.parse(JSON.stringify(state.dspClipboard)), { id: dst.id, name: dst.name });
      syncDspInspector(); drawEqCanvas();
      toast(`Вставлено DSP у канал ${dst.name}`);
    });

    $("rngTrim").addEventListener("input", (e) => { state.channels[state.selectedCh].trim = Number(e.target.value); syncDspInspector(); });
    $("rngAlign").addEventListener("input", (e) => { state.channels[state.selectedCh].align = Number(e.target.value); syncDspInspector(); });
    $("btnPolarity").addEventListener("click", () => { state.channels[state.selectedCh].polarity = !state.channels[state.selectedCh].polarity; syncDspInspector(); });
    $("rngCompThr").addEventListener("input", (e) => { state.channels[state.selectedCh].compThr = Number(e.target.value); syncDspInspector(); });
    $("rngCompRatio").addEventListener("input", (e) => { state.channels[state.selectedCh].compRatio = Number(e.target.value); syncDspInspector(); });

    bindSeg("eqSatSelect", (v) => { state.channels[state.selectedCh].sat = v; });
    bindSeg("failoverSelect", (v) => { state.channels[state.selectedCh].failover = v; renderMixerStrips(); });
    bindSeg("compModeSelect", (v) => { state.channels[state.selectedCh].compMode = v; });
    bindSeg("amxGroupSelect", (v) => { state.amxGroup = Number(v); toast(`Автомікшер: Група ${["A", "B", "C", "D"][state.amxGroup]}`); });

    // Mastering
    bindSeg("masterBusSelect", (v) => { state.masterBus = v; });
    bindSeg("lufsPresetSelect", (v) => {
      const map = {
        stream: [-14.0, -1.0],
        ebu: [-23.0, -1.0],
        atsc: [-24.0, -2.0],
        podcast: [-16.0, -1.0],
      };
      [state.targetLufs, state.ceilingTp] = map[v];
      $("rngLimCeil").value = state.ceilingTp;
      $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`;
      $("lufsTargetBadge").textContent = `Ціль: ${state.targetLufs.toFixed(1)} LUFS / ${state.ceilingTp.toFixed(1)} dBTP`;
      drawLufsHistory();
    });
    $("btnResetLufs").addEventListener("click", () => {
      state.lufsHistory = state.lufsHistory.map(() => state.targetLufs);
      drawLufsHistory();
      toast("Інтегратор EBU R128 скинуто");
    });
    $("rngLimCeil").addEventListener("input", (e) => {
      state.ceilingTp = Number(e.target.value);
      $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`;
    });
    $("rngLimDrive").addEventListener("input", (e) => {
      state.limDrive = Number(e.target.value);
      $("valLimDrive").textContent = `+${state.limDrive.toFixed(1)} дБ`;
    });
    $("rngAvDelay").addEventListener("input", (e) => {
      state.avDelayMs = Number(e.target.value);
      $("valAvDelay").textContent = `${state.avDelayMs} мс`;
    });

    bindSeg("recFormatSelect", (v) => { toast(v === "poly" ? "Формат запису: RF64 Poly-WAV" : "Формат запису: Окремі Mono WAV"); });
    bindSeg("sysRateSelect", (v) => { $("mixerSummaryChip").textContent = `${Number(v) / 1000} кГц · 24-bit · DSP 11.4% · 0 XRUN`; });
    bindSeg("sysClockSelect", () => {});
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
  initDspChannelDropdown();
  renderMixerStrips();
  renderAutomixAndFx();
  syncDspInspector();
  initEvents();
  requestAnimationFrame(tick);
  if (isLocal) pollReload();
})();
