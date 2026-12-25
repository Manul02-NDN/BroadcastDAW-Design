/*
 * BroadcastDAW v4.3 — Adaptive Multi-Pane LanVid Console UI
 * - Responsive desktop / tablet / mobile layout + LanVid UI Scale Pill (- 100% +)
 * - Multi-Pane Console Grid (1, 1|1, 1+2, 2x2, Top/Bottom) with Drag & Drop of any fader strip between panes
 * - Separate DCA, VCA, Bus/Stems, Aux, FX Send Returns, Mix-Minus & Mute Groups (MG 1..4) on main console
 * - Per-channel Plugin Insert Rack + Clickable Sends, Groups & Send Returns with instant jump-highlight
 */
(() => {
  const BASE_NAMES = [
    "Ведучий 1", "Ведучий 2", "Гість 1", "Гість 2", "Гість 3", "Гість 4",
    "Вокал Lead", "Бек-вокал 1", "Клавіші L", "Клавіші R",
    "Гітара Ел.", "Гітара Ак.", "Бас-гітара", "Бочка (Kick)", "Малий (Snare)", "Хай-хет",
    "Оверхед L", "Оверхед R", "Зал L", "Зал R"
  ];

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

  const PLUGIN_CATALOG = [
    { id: "eq", label: "8-Band EQ", modal: "dsp" },
    { id: "clean", label: "Clean / Gate", modal: "clean" },
    { id: "comp", label: "Comp", modal: "comp" },
    { id: "glue", label: "Bus Glue", modal: "comp" },
    { id: "fx", label: "Spatial FX", modal: "automix" },
    { id: "rider", label: "Speech Rider", modal: "comp" },
    { id: "dehum", label: "De-Hum 50Hz", modal: "clean" },
    { id: "deess", label: "De-Esser", modal: "clean" },
    { id: "limiter", label: "Peak Limiter", modal: "comp" },
    { id: "align", label: "Align Delay", modal: "dsp" },
  ];

  let nextChannelUid = 1;
  function makeChannel(i, customName) {
    const uid = nextChannelUid++;
    return {
      uid,
      pane: 0,
      name: customName || (i < BASE_NAMES.length ? BASE_NAMES[i] : `Канал ${uid}`),
      fader: i < 6 ? 0.0 : i < 14 ? -3.0 : -6.0,
      mute: false,
      solo: false,
      pfl: false,
      arm: i < 16,
      pgm: true,
      clean: i >= 6,
      // Real broadcast routing assignments (supports dynamic adding/removing)
      stemIdx: i < 6 ? 0 : i < 13 ? 1 : i < 18 ? 2 : 3,
      dcaIdx: i < 8 ? 0 : 1,
      vcaIdx: i < 6 ? 0 : 1,
      mgIdx: i < 2 ? 0 : i < 6 ? 2 : i < 18 ? 1 : 3,
      auxSends: [{ idx: i < 2 ? 0 : i < 6 ? 1 : 2, db: i < 6 ? -6 : -10 }],
      retSends: [{ idx: i < 8 ? 0 : i < 14 ? 1 : 2, db: i < 8 ? -8 : -12 }],
      plugins: i < 6 ? ["eq", "clean", "comp", "rider"] : ["eq", "clean", "comp"],
      pluginBypass: {},
      level: 0,
      peak: 0,
      clipped: false,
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
      gate: i < 10,
      gateThr: -46,
      deess: i < 8,
      deessDb: 8,
      compOn: true,
      compMode: i < 10 ? "opto" : "vca",
      compThr: -18,
      compRatio: 3.5,
      riderOn: i < 6,
      bands: defaultBands(),
    };
  }

  let nextBusUid = 1;
  function makeBus(type, name, pane = 1, fader = 0.0) {
    const defaultPlugs =
      type === "stem" ? ["eq", "glue", "limiter"] :
      type === "return" ? ["fx", "eq", "comp"] :
      type === "aux" || type === "mixminus" ? ["eq", "limiter"] :
      ["eq", "comp"];
    return {
      uid: nextBusUid++,
      type, // "stem" | "dca" | "vca" | "aux" | "return" | "mixminus"
      pane,
      name,
      fader,
      mute: false,
      solo: false,
      afl: false,
      arm: type === "stem",
      pgm: type === "stem" || type === "return",
      clean: type === "stem" || type === "return",
      stemIdx: -1,
      dcaIdx: -1,
      vcaIdx: -1,
      mgIdx: type === "return" ? 3 : -1,
      auxSends: type === "return" ? [{ idx: 0, db: -12 }] : [],
      retSends: type === "stem" ? [{ idx: 0, db: -10 }] : [],
      plugins: defaultPlugs,
      pluginBypass: {},
      trim: 0,
      eqOn: true,
      compOn: true,
      compMode: "opto",
      denoise: false,
      gate: false,
      deess: false,
      dehum: false,
      riderOn: false,
      grPct: 0,
      bands: defaultBands(),
      level: 0,
      peak: 0,
      clipped: false,
    };
  }

  const state = {
    theme: "dark",
    uiScale: 1.0,
    uiLocked: false,
    colSplit: 58,
    rowSplit: 52,
    tab: "mixer",
    gridLayout: "1", // "1" | "2col" | "1plus2" | "2x2" | "2row"
    selectedCh: 0,
    selectedBand: 4,
    activeModal: null,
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
    muteGroups: [false, false, false, false],
    showTypes: {
      channels: true,
      stems: true,
      dca: true,
      vca: true,
      aux: true,
      returns: true,
      mixminus: false,
    },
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
      sends: true,
      plugins: true,
      gr: true,
      arm: true,
      width: "normal",
    },
    channels: Array.from({ length: 20 }, (_, i) => makeChannel(i)),
    stems: [
      makeBus("stem", "Bus · Голоси", 1),
      makeBus("stem", "Bus · Гурт", 1),
      makeBus("stem", "Bus · Ударні", 1),
      makeBus("stem", "Bus · Зал", 1),
    ],
    dcas: [
      makeBus("dca", "DCA 1 · Спікери", 1),
      makeBus("dca", "DCA 2 · Музика", 1),
    ],
    vcas: [
      makeBus("vca", "VCA 1 · Ведучі", 1),
      makeBus("vca", "VCA 2 · Інструм.", 1),
    ],
    auxes: [
      makeBus("aux", "Aux 1 · IEM 1", 2),
      makeBus("aux", "Aux 2 · IEM 2", 2),
      makeBus("aux", "Aux 3 · Сцена", 2),
    ],
    returns: [
      makeBus("return", "Ret 1 · Plate", 2),
      makeBus("return", "Ret 2 · Hall", 2),
      makeBus("return", "Ret 3 · Delay", 2),
    ],
    mixminuses: [
      makeBus("mixminus", "N-1 Гість 1", 2),
      makeBus("mixminus", "N-1 Студія Б", 2),
    ],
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

  function linearToDbfs(lv) {
    if (lv <= 0.0008) return -60.0;
    return Math.min(0.0, 20 * Math.log10(lv));
  }

  function formatFaderDb(db) {
    if (db <= -59.5) return "-∞";
    return db > 0 ? `+${db.toFixed(1)}` : db.toFixed(1);
  }

  function getSelectedChannel() {
    if (state.channels.length === 0) return null;
    if (state.selectedCh >= state.channels.length) state.selectedCh = state.channels.length - 1;
    return state.channels[state.selectedCh];
  }

  function paneCountForLayout(layout) {
    if (layout === "1") return 1;
    if (layout === "2col" || layout === "2row") return 2;
    if (layout === "1plus2") return 3;
    return 4; // 2x2
  }

  // ==================== LANVID UI SCALE (- 100% +) ====================
  function setUiScale(nextScale, silent = false) {
    const clamped = Math.round(Math.min(1.4, Math.max(0.75, nextScale)) * 20) / 20;
    state.uiScale = clamped;
    $("scaleRoot").style.setProperty("--ui-scale", String(clamped));
    $("btnScaleReset").textContent = `${Math.round(clamped * 100)}%`;
    try { localStorage.setItem("bdaw_ui_scale", String(clamped)); } catch (_) {}
    if (!silent) toast(`Масштаб: ${Math.round(clamped * 100)}%`);
  }

  // ==================== NAVIGATION & THEME ====================
  function setTab(tab) {
    state.tab = tab;
    $("mainNav").querySelectorAll(".nav-pill-btn").forEach((b) => {
      const act = b.dataset.tab === tab;
      b.classList.toggle("active", act);
      b.setAttribute("aria-selected", act ? "true" : "false");
    });
    document.querySelectorAll(".tab-view").forEach((v) => v.classList.toggle("hidden", v.id !== `view-${tab}`));
    if (tab === "dsp") {
      initDspChannelDropdown();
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

  // ==================== LAYOUT, FILTER CHIPS & MUTE GROUPS ====================
  function applyModularLayout() {
    $("panelMasterDock").classList.toggle("hidden", !state.panels.masterDock);
    $("mixerStage").classList.toggle("no-master", !state.panels.masterDock);

    const anyBottom = state.panels.dockDsp || state.panels.dockR128 || state.panels.dockFx || state.panels.dockRec;
    $("modularDock").classList.toggle("hidden", !anyBottom);
    $("panelDockDsp").classList.toggle("hidden", !state.panels.dockDsp);
    $("panelDockR128").classList.toggle("hidden", !state.panels.dockR128);
    $("panelDockFx").classList.toggle("hidden", !state.panels.dockFx);
    $("panelDockRec").classList.toggle("hidden", !state.panels.dockRec);

    document.querySelectorAll("[data-panel]").forEach((chk) => { chk.checked = !!state.panels[chk.dataset.panel]; });
    document.querySelectorAll("[data-strip]").forEach((chk) => { chk.checked = !!state.stripCfg[chk.dataset.strip]; });
    setSeg("stripWidthSelect", state.stripCfg.width);

    syncStripFilterChips();
    syncMuteGroupButtons();
    syncDockedDspAndFx();
  }

  function syncStripFilterChips() {
    $("cntCh").textContent = String(state.channels.length);
    $("cntStems").textContent = String(state.stems.length);
    $("cntDca").textContent = String(state.dcas.length);
    $("cntVca").textContent = String(state.vcas.length);
    $("cntAux").textContent = String(state.auxes.length);
    $("cntRet").textContent = String(state.returns.length);
    $("cntMm").textContent = String(state.mixminuses.length);

    $("chipShowCh").classList.toggle("active", state.showTypes.channels);
    $("chipShowStems").classList.toggle("active", state.showTypes.stems);
    $("chipShowDca").classList.toggle("active", state.showTypes.dca);
    $("chipShowVca").classList.toggle("active", state.showTypes.vca);
    $("chipShowAux").classList.toggle("active", state.showTypes.aux);
    $("chipShowRet").classList.toggle("active", state.showTypes.returns);
    $("chipShowMm").classList.toggle("active", state.showTypes.mixminus);
  }

  function syncMuteGroupButtons() {
    $("muteGroupsBar").querySelectorAll(".mg-btn").forEach((btn) => {
      const idx = Number(btn.dataset.mg);
      btn.classList.toggle("muted", !!state.muteGroups[idx]);
    });
  }

  function toggleMuteGroup(idx) {
    state.muteGroups[idx] = !state.muteGroups[idx];
    syncMuteGroupButtons();
    renderConsoleGrid();
    toast(`М'ют-група MG ${idx + 1}: ${state.muteGroups[idx] ? "ЗАГЛУШЕНО" : "АКТИВНА"}`);
  }

  function syncDockedDspAndFx() {
    const ch = getSelectedChannel();
    if (ch) {
      $("dockDspTitle").textContent = `DSP · ${String(state.selectedCh + 1).padStart(2, "0")} ${ch.name}`;
      $("dockChkEq").checked = ch.eqOn;
      $("dockChkDenoise").checked = ch.denoise;
      $("dockChkGate").checked = ch.gate;
      $("dockChkComp").checked = ch.compOn;
      $("dockChkRider").checked = ch.riderOn;
    }

    const fxWrap = $("dockFxPills");
    fxWrap.innerHTML = "";
    state.fx.forEach((f) => {
      const b = document.createElement("button");
      b.className = "toggle-chip" + (f.on ? " active" : "");
      b.textContent = f.name.split(" · ")[0] + (f.on ? " ON" : "");
      b.addEventListener("click", () => { f.on = !f.on; syncDockedDspAndFx(); renderAutomixAndFx(); });
      fxWrap.appendChild(b);
    });
  }

  // ==================== JUMP-TO-STRIP HELPER (FROM CHANNEL SENDS / GROUPS / RETURNS) ====================
  const stripDomByKey = new Map();

  function jumpToStrip(typeKey, showTypeProp, uid) {
    if (!state.showTypes[showTypeProp]) {
      state.showTypes[showTypeProp] = true;
      syncStripFilterChips();
      renderConsoleGrid();
    }
    const el = stripDomByKey.get(`${typeKey}_${uid}`);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    el.classList.remove("jump-highlight");
    void el.offsetWidth;
    el.classList.add("jump-highlight");
  }

  // ==================== MULTI-PANE CONSOLE GRID + DRAG & DROP ====================
  const meterCanvases = new Map();
  const peakReadouts = new Map();
  const grBars = new Map();
  const channelFaderDom = new Map();
  let draggedStripRef = null; // { kind: "channel"|"bus", uid: number }

  function getVcaOffsetDb(ch) {
    const vca = ch.vcaIdx >= 0 ? state.vcas[ch.vcaIdx] : null;
    return vca ? vca.fader : 0;
  }

  function effectiveChannelDb(ch) {
    const off = getVcaOffsetDb(ch);
    if (ch.fader <= -59.5 || off <= -59.5) return -60;
    return Math.max(-60, Math.min(12, ch.fader + off));
  }

  function updateChannelFaderVisual(ch) {
    const refs = channelFaderDom.get(ch.uid);
    if (!refs) return;
    const off = getVcaOffsetDb(ch);
    const eff = effectiveChannelDb(ch);
    refs.fader.value = String(eff);
    refs.dbEl.textContent = formatFaderDb(eff);
    refs.dbEl.classList.toggle("vca-linked", Math.abs(off) > 0.05);
    if (refs.ghostEl) {
      const hasOffset = Math.abs(off) > 0.05;
      refs.ghostEl.classList.toggle("visible", hasOffset);
      if (hasOffset) {
        // Map base ch.fader [-60..+12] to top% [94%..6%]
        const norm = (12 - Math.max(-60, Math.min(12, ch.fader))) / 72;
        refs.ghostEl.style.top = `${6 + norm * 88}%`;
      }
    }
  }

  function syncVcaMemberFaders(vcaIdx) {
    for (let i = 0; i < state.channels.length; i++) {
      if (state.channels[i].vcaIdx === vcaIdx) {
        updateChannelFaderVisual(state.channels[i]);
      }
    }
  }

  const SCALE_HTML = `
    <div class="fader-scale" aria-hidden="true">
      <span>+12</span><span class="tick-zero">0</span><span>-10</span><span>-20</span><span>-40</span><span>-∞</span>
    </div>
  `;

  function isPluginActive(ch, pid) {
    if (pid === "eq") return ch.eqOn;
    if (pid === "clean") return ch.denoise || ch.gate || ch.deess || ch.dehum;
    if (pid === "comp") return ch.compOn;
    if (pid === "rider") return ch.riderOn;
    if (pid === "dehum") return ch.dehum;
    if (pid === "deess") return ch.deess;
    return !ch.pluginBypass[pid];
  }

  function togglePluginActive(ch, pid) {
    if (pid === "eq") ch.eqOn = !ch.eqOn;
    else if (pid === "comp") ch.compOn = !ch.compOn;
    else if (pid === "rider") ch.riderOn = !ch.riderOn;
    else if (pid === "dehum") ch.dehum = !ch.dehum;
    else if (pid === "deess") ch.deess = !ch.deess;
    else if (pid === "clean") {
      const n = !(ch.denoise || ch.gate || ch.deess || ch.dehum);
      ch.denoise = n; ch.gate = n; ch.deess = n;
    } else {
      ch.pluginBypass[pid] = !ch.pluginBypass[pid];
    }
  }

  function openTrackAddPopover(anchorEl, ch, cat) {
    if (state.uiLocked) { toast("Інтерфейс заблоковано (Замок UI)"); return; }
    closeAllPopovers();
    const pop = $("trackAddPopover");
    pop.innerHTML = "";

    const addSection = (title) => {
      const d = document.createElement("div");
      d.className = "pm-section-lbl";
      d.textContent = title;
      pop.appendChild(d);
    };
    const addSep = () => {
      const d = document.createElement("div");
      d.className = "pm-sep";
      pop.appendChild(d);
    };
    const addItem = (label, selected, onClick) => {
      const b = document.createElement("button");
      b.className = "pm-item" + (selected ? " is-selected" : "");
      b.textContent = (selected ? "✓ " : "") + label;
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onClick();
        closeAllPopovers();
        syncStripFilterChips();
        renderConsoleGrid();
        syncDockedDspAndFx();
      });
      pop.appendChild(b);
    };

    if (cat === "groups") {
      addSection("Призначити Bus / Стем");
      state.stems.forEach((s, idx) => addItem(s.name, ch.stemIdx === idx, () => { ch.stemIdx = ch.stemIdx === idx ? -1 : idx; }));
      addItem("+ Створити новий Bus", false, () => {
        const b = makeBus("stem", `Bus · Стем ${state.stems.length + 1}`, 1);
        state.stems.push(b); ch.stemIdx = state.stems.length - 1; state.showTypes.stems = true;
      });
      addSep();
      addSection("DCA група");
      state.dcas.forEach((d, idx) => addItem(d.name, ch.dcaIdx === idx, () => { ch.dcaIdx = ch.dcaIdx === idx ? -1 : idx; }));
      addSep();
      addSection("VCA група");
      state.vcas.forEach((v, idx) => addItem(v.name, ch.vcaIdx === idx, () => { ch.vcaIdx = ch.vcaIdx === idx ? -1 : idx; }));
      addSep();
      addSection("М'ют-група (MG)");
      ["MG 1 · Голоси", "MG 2 · Гурт", "MG 3 · Гості", "MG 4 · FX"].forEach((lbl, idx) => {
        addItem(lbl, ch.mgIdx === idx, () => { ch.mgIdx = ch.mgIdx === idx ? -1 : idx; });
      });
    } else if (cat === "sends") {
      addSection("Додати / прибрати Aux посил");
      state.auxes.forEach((a, idx) => {
        const exists = ch.auxSends.some((s) => s.idx === idx);
        addItem(a.name, exists, () => {
          if (exists) ch.auxSends = ch.auxSends.filter((s) => s.idx !== idx);
          else ch.auxSends.push({ idx, db: -6 });
        });
      });
      addItem("+ Створити новий Aux", false, () => {
        const b = makeBus("aux", `Aux ${state.auxes.length + 1}`, 2);
        state.auxes.push(b); ch.auxSends.push({ idx: state.auxes.length - 1, db: -6 }); state.showTypes.aux = true;
      });
      addSep();
      addSection("Додати / прибрати FX Send Return");
      state.returns.forEach((r, idx) => {
        const exists = ch.retSends.some((s) => s.idx === idx);
        addItem(r.name, exists, () => {
          if (exists) ch.retSends = ch.retSends.filter((s) => s.idx !== idx);
          else ch.retSends.push({ idx, db: -8 });
        });
      });
      addItem("+ Створити новий FX Return", false, () => {
        const b = makeBus("return", `Ret ${state.returns.length + 1} · FX`, 2);
        state.returns.push(b); ch.retSends.push({ idx: state.returns.length - 1, db: -8 }); state.showTypes.returns = true;
      });
    } else if (cat === "plugins") {
      addSection("Додати плагін на доріжку");
      PLUGIN_CATALOG.forEach((p) => {
        const has = ch.plugins.includes(p.id);
        addItem(p.label, has, () => {
          if (has) ch.plugins = ch.plugins.filter((x) => x !== p.id);
          else {
            ch.plugins.push(p.id);
            if (p.id === "eq") ch.eqOn = true;
            if (p.id === "comp") ch.compOn = true;
            if (p.id === "rider") ch.riderOn = true;
            if (p.id === "dehum") ch.dehum = true;
            if (p.id === "deess") ch.deess = true;
          }
        });
      });
    }

    pop.classList.remove("hidden");
    const rect = anchorEl.getBoundingClientRect();
    const scale = state.uiScale || 1;
    const x = Math.min((window.innerWidth / scale) - 235, Math.max(8, rect.left / scale));
    const y = Math.min((window.innerHeight / scale) - 330, Math.max(8, (rect.bottom / scale) + 4));
    pop.style.left = `${x}px`;
    pop.style.top = `${y}px`;
  }

  function buildChannelStrip(ch, idx) {
    const strip = document.createElement("div");
    strip.className = `ch-strip width-${state.stripCfg.width}` + (state.selectedCh === idx ? " selected" : "");

    const compLabel = ch.compMode === "opto" ? "Opto" : "VCA";
    const stem = ch.stemIdx >= 0 ? state.stems[ch.stemIdx] : null;
    const dca = ch.dcaIdx >= 0 ? state.dcas[ch.dcaIdx] : null;
    const vca = ch.vcaIdx >= 0 ? state.vcas[ch.vcaIdx] : null;
    const mgMuted = ch.mgIdx >= 0 && !!state.muteGroups[ch.mgIdx];

    const recCls = ch.arm ? (state.recording ? "recording" : "armed") : "";
    const recTxt = ch.arm ? (state.recording ? "ЗАПИС" : "ГОТОВИЙ") : "REC";
    const topRecHtml = state.stripCfg.arm
      ? `<button class="ch-rec-btn ${recCls}" data-act="arm" title="${ch.arm ? (state.recording ? "Іде запис каналу" : "Канал готовий до запису (Armed)") : "Увімкнути готовність до запису"}"><span class="ch-rec-dot"></span><span>${recTxt}</span></button>`
      : "";

    const trimHtml = state.stripCfg.trim
      ? `<div class="ch-cat-section"><span class="ch-cat-lbl">Вхід</span><div class="ch-trim-row"><span>Tr</span><input type="range" class="ch-trim-in" min="-24" max="36" step="1" value="${ch.trim}" /></div></div>`
      : "";

    // Категорія: Шини та Групи + кнопка "+"
    let groupsSectionHtml = "";
    if (state.stripCfg.routing || state.stripCfg.sends) {
      const pgmRow = state.stripCfg.routing
        ? `<div class="ch-grid-2">
             <button class="mini-pill ${ch.pgm ? "on-blue" : ""}" data-act="pgm">PGM</button>
             <button class="mini-pill ${ch.clean ? "on-green" : ""}" data-act="clean">CLN</button>
           </div>`
        : "";
      const grpRows = state.stripCfg.sends
        ? `${stem ? `<button class="ch-full-btn t-bus" data-jump-bus="${stem.uid}" title="Перейти до ${stem.name}"><span>${stem.name.replace("Bus · ", "Bus: ")}</span><span class="btn-val">↗</span></button>` : ""}
           ${(dca || vca) ? `<div class="ch-grid-2">
             ${dca ? `<button class="ch-full-btn center t-dca" data-jump-dca="${dca.uid}" title="Перейти до ${dca.name}">DCA ${ch.dcaIdx + 1}</button>` : `<span></span>`}
             ${vca ? `<button class="ch-full-btn center t-vca" data-jump-vca="${vca.uid}" title="Перейти до ${vca.name}">VCA ${ch.vcaIdx + 1}</button>` : `<span></span>`}
           </div>` : ""}
           ${ch.mgIdx >= 0 ? `<button class="ch-full-btn center t-mg ${mgMuted ? "mg-active" : ""}" data-toggle-mg="${ch.mgIdx}" title="М'ют-група MG ${ch.mgIdx + 1}">MG ${ch.mgIdx + 1}${mgMuted ? " · MUTE" : ""}</button>` : ""}
           <button class="ch-add-btn" data-cat-add="groups" title="Додати або змінити Bus / DCA / VCA / MG">+</button>`
        : "";
      groupsSectionHtml = `<div class="ch-cat-section"><span class="ch-cat-lbl">Шини та групи</span>${pgmRow}${grpRows}</div>`;
    }

    // Категорія: Сенди та Ретерни (динамічний список + кнопка "+")
    const auxRowsHtml = ch.auxSends.map((s) => {
      const aux = state.auxes[s.idx];
      if (!aux) return "";
      return `<div class="ch-row-wrap"><button class="ch-full-btn t-aux" data-jump-aux="${aux.uid}" title="Перейти до ${aux.name}"><span>Aux ${s.idx + 1}</span><span class="btn-val">${s.db} dB</span></button><button class="slot-rm-btn" data-rm-aux="${s.idx}" title="Прибрати посил">×</button></div>`;
    }).join("");
    const retRowsHtml = ch.retSends.map((s) => {
      const ret = state.returns[s.idx];
      if (!ret) return "";
      return `<div class="ch-row-wrap"><button class="ch-full-btn t-ret" data-jump-ret="${ret.uid}" title="Перейти до ${ret.name}"><span>${ret.name.replace("Ret ", "R").replace(" · ", " ")}</span><span class="btn-val">${s.db}</span></button><button class="slot-rm-btn" data-rm-ret="${s.idx}" title="Прибрати ретерн">×</button></div>`;
    }).join("");

    const sendsSectionHtml = state.stripCfg.sends
      ? `<div class="ch-cat-section">
           <span class="ch-cat-lbl">Сенди / Ретерни</span>
           ${auxRowsHtml}
           ${retRowsHtml}
           <button class="ch-add-btn" data-cat-add="sends" title="Додати Aux посил або FX Send Return">+</button>
         </div>`
      : "";

    // Категорія: Плагіни (динамічний список + кнопка "+")
    const pluginSlotsHtml = ch.plugins.map((pid) => {
      const meta = PLUGIN_CATALOG.find((p) => p.id === pid) || { id: pid, label: pid, modal: "dsp" };
      const label = pid === "comp" ? `${compLabel} Comp` : meta.label;
      const active = isPluginActive(ch, pid);
      return `<div class="plugin-slot ${active ? "active" : ""}">
        <button class="plugin-pwr" data-pwr="${pid}" title="Вкл / Викл ${label}"></button>
        <button class="plugin-open" data-open="${meta.modal}">${label}</button>
        <button class="slot-rm-btn" data-rm-plug="${pid}" title="Прибрати плагін">×</button>
      </div>`;
    }).join("");

    const grHtml = state.stripCfg.gr
      ? `<div class="ch-gr-bar"><div class="ch-gr-fill"></div></div>`
      : "";
    const pluginsSectionHtml = state.stripCfg.plugins
      ? `<div class="ch-cat-section">
           <span class="ch-cat-lbl">Плагіни</span>
           <div class="plugin-rack">${pluginSlotsHtml}</div>
           <button class="ch-add-btn" data-cat-add="plugins" title="Додати плагін на доріжку">+</button>
           ${grHtml}
         </div>`
      : (grHtml ? `<div class="ch-cat-section">${grHtml}</div>` : "");

    strip.innerHTML = `
      <div class="ch-top">
        <div class="ch-drag-header" draggable="${!state.uiLocked}" title="${state.uiLocked ? "Інтерфейс заблоковано" : "Перетягни канал за цю верхню шапку"}">
          <div class="ch-head-row">
            <span class="mono"><span class="drag-grip">⠿</span>${String(idx + 1).padStart(2, "0")}</span>
            <button class="strip-del-btn" data-act="del" title="Прибрати канал">×</button>
          </div>
          <div class="ch-name" title="Подвійний клік — відкрити DSP">${ch.name}</div>
        </div>
        ${topRecHtml}
        ${trimHtml}
        ${groupsSectionHtml}
        ${sendsSectionHtml}
        ${pluginsSectionHtml}
      </div>
      <div class="ch-fader-area">
        ${SCALE_HTML}
        <div class="fader-col">
          <div class="vca-ghost-mark" title="Базове положення каналу без VCA"></div>
          <input type="range" class="v-fader" min="-60" max="12" step="0.5" value="${effectiveChannelDb(ch)}" title="Подвійний клік — 0.0 dB" />
        </div>
        <canvas class="ch-meter" width="10" height="145"></canvas>
      </div>
      <div class="ch-readouts mono">
        <span class="ch-db-val">${formatFaderDb(effectiveChannelDb(ch))}</span>
        <span class="ch-peak-val" title="Піковий рівень (dBFS)">-18.0</span>
      </div>
      <div class="ch-actions-stack">
        <div class="ch-ms-row">
          <button class="tiny-btn ${ch.mute || mgMuted ? "mute-on" : ""}" data-act="mute" title="Mute (заглушити канал)">M</button>
          <button class="tiny-btn ${ch.solo ? "solo-on" : ""}" data-act="solo" title="Solo">S</button>
        </div>
        <button class="pfl-wide-btn ${ch.pfl ? "cue-on" : ""}" data-act="pfl" title="Pre-Fader Listen (у навушники Cue)">PFL</button>
      </div>
    `;

    // Drag ONLY from the top header (.ch-drag-header)
    const dragHdr = strip.querySelector(".ch-drag-header");
    dragHdr.addEventListener("dragstart", (e) => {
      if (state.uiLocked) { e.preventDefault(); return; }
      draggedStripRef = { kind: "channel", uid: ch.uid };
      strip.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(strip, 50, 20);
    });
    dragHdr.addEventListener("dragend", () => {
      strip.classList.remove("dragging");
      draggedStripRef = null;
    });

    strip.addEventListener("mousedown", () => {
      if (state.selectedCh !== idx) {
        state.selectedCh = idx;
        $("consoleGrid").querySelectorAll(".ch-strip.selected").forEach((s) => s.classList.remove("selected"));
        strip.classList.add("selected");
        syncDockedDspAndFx();
      }
    });

    strip.querySelector(".ch-name").addEventListener("dblclick", () => { state.selectedCh = idx; openPluginModal("dsp"); });

    strip.querySelector('[data-act="del"]').addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.onAir) { toast("Заблоковано в ON AIR"); return; }
      if (state.channels.length <= 1) return;
      const rem = state.channels.splice(idx, 1)[0];
      if (state.selectedCh >= state.channels.length) state.selectedCh = state.channels.length - 1;
      syncStripFilterChips(); initDspChannelDropdown(); renderConsoleGrid();
      toast(`Канал «${rem.name}» прибрано`);
    });

    // Clickable route badges -> Jump directly to Bus / DCA / VCA / Aux / Return or toggle MG!
    const bindJumpAll = (attr, typeKey, showProp) => {
      strip.querySelectorAll(`[${attr}]`).forEach((b) => {
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          jumpToStrip(typeKey, showProp, Number(b.getAttribute(attr)));
        });
      });
    };
    bindJumpAll("data-jump-bus", "bus", "stems");
    bindJumpAll("data-jump-dca", "bus", "dca");
    bindJumpAll("data-jump-vca", "bus", "vca");
    bindJumpAll("data-jump-aux", "bus", "aux");
    bindJumpAll("data-jump-ret", "bus", "returns");

    const mgBtn = strip.querySelector("[data-toggle-mg]");
    if (mgBtn) mgBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMuteGroup(Number(mgBtn.dataset.toggleMg)); });

    // Per-category "+" buttons & slot remove buttons
    strip.querySelectorAll("[data-cat-add]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        state.selectedCh = idx;
        openTrackAddPopover(btn, ch, btn.dataset.catAdd);
      });
    });
    strip.querySelectorAll("[data-rm-aux]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const rIdx = Number(btn.dataset.rmAux);
        ch.auxSends = ch.auxSends.filter((s) => s.idx !== rIdx);
        renderConsoleGrid();
      });
    });
    strip.querySelectorAll("[data-rm-ret]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const rIdx = Number(btn.dataset.rmRet);
        ch.retSends = ch.retSends.filter((s) => s.idx !== rIdx);
        renderConsoleGrid();
      });
    });
    strip.querySelectorAll("[data-rm-plug]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        ch.plugins = ch.plugins.filter((p) => p !== btn.dataset.rmPlug);
        renderConsoleGrid();
      });
    });

    // Plugins bypass & open
    strip.querySelectorAll("[data-pwr]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        togglePluginActive(ch, btn.dataset.pwr);
        renderConsoleGrid(); syncDockedDspAndFx();
      });
    });
    strip.querySelectorAll("[data-open]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); state.selectedCh = idx; openPluginModal(btn.dataset.open); });
    });

    const trimEl = strip.querySelector(".ch-trim-in");
    if (trimEl) trimEl.addEventListener("input", (e) => { ch.trim = Number(e.target.value); });

    const bindBtn = (sel, fn) => { const b = strip.querySelector(sel); if (b) b.addEventListener("click", fn); };
    bindBtn('[data-act="pgm"]', () => { ch.pgm = !ch.pgm; renderConsoleGrid(); });
    bindBtn('[data-act="clean"]', () => { ch.clean = !ch.clean; renderConsoleGrid(); });
    bindBtn('[data-act="mute"]', () => { ch.mute = !ch.mute; renderConsoleGrid(); });
    bindBtn('[data-act="solo"]', () => {
      ch.solo = !ch.solo;
      if (state.onAir && ch.solo) {
        ch.pfl = true;
        syncCuePill();
        toast("ON AIR: Solo безпечно спрямовано в Cue (PGM не зачеплено)");
      }
      renderConsoleGrid();
    });
    bindBtn('[data-act="pfl"]', () => { ch.pfl = !ch.pfl; syncCuePill(); renderConsoleGrid(); });
    bindBtn('[data-act="arm"]', () => { ch.arm = !ch.arm; syncRecordingIndicators(); renderConsoleGrid(); });

    const fader = strip.querySelector(".v-fader");
    const dbEl = strip.querySelector(".ch-db-val");
    const ghostEl = strip.querySelector(".vca-ghost-mark");
    channelFaderDom.set(ch.uid, { fader, dbEl, ghostEl });
    updateChannelFaderVisual(ch);

    fader.addEventListener("input", (e) => {
      const off = getVcaOffsetDb(ch);
      ch.fader = Math.max(-60, Math.min(12, Number(e.target.value) - off));
      updateChannelFaderVisual(ch);
    });
    fader.addEventListener("dblclick", () => {
      ch.fader = 0;
      updateChannelFaderVisual(ch);
    });

    const pkEl = strip.querySelector(".ch-peak-val");
    pkEl.addEventListener("click", () => { ch.clipped = false; ch.peak = 0; });

    stripDomByKey.set(`ch_${ch.uid}`, strip);
    meterCanvases.set(`ch_${ch.uid}`, strip.querySelector(".ch-meter"));
    peakReadouts.set(`ch_${ch.uid}`, pkEl);
    const grFill = strip.querySelector(".ch-gr-fill");
    if (grFill) grBars.set(ch.uid, grFill);
    return strip;
  }

  function buildBusStrip(bus, arr, idx) {
    const strip = document.createElement("div");
    strip.className = `ch-strip type-${bus.type} width-${state.stripCfg.width}`;

    const tagMap = { stem: "BUS", dca: "DCA", vca: "VCA", aux: "AUX", return: "RET", mixminus: "N-1" };
    const compLabel = bus.compMode === "opto" ? "Opto" : "VCA";
    const stem = bus.stemIdx >= 0 ? state.stems[bus.stemIdx] : null;
    const dca = bus.dcaIdx >= 0 ? state.dcas[bus.dcaIdx] : null;
    const vca = bus.vcaIdx >= 0 ? state.vcas[bus.vcaIdx] : null;
    const mgMuted = bus.mgIdx >= 0 && !!state.muteGroups[bus.mgIdx];

    const recCls = bus.arm ? (state.recording ? "recording" : "armed") : "";
    const recTxt = bus.arm ? (state.recording ? "ЗАПИС" : "ГОТОВИЙ") : "REC";
    const topRecHtml = state.stripCfg.arm
      ? `<button class="ch-rec-btn ${recCls}" data-act="barm" title="${bus.arm ? (state.recording ? "Іде запис шини" : "Шина готова до запису") : "Увімкнути запис шини"}"><span class="ch-rec-dot"></span><span>${recTxt}</span></button>`
      : "";

    const trimHtml = state.stripCfg.trim
      ? `<div class="ch-cat-section"><span class="ch-cat-lbl">Вхід</span><div class="ch-trim-row"><span>Tr</span><input type="range" class="ch-trim-in" min="-24" max="36" step="1" value="${bus.trim}" /></div></div>`
      : "";

    // Категорія: Шини та Групи + кнопка "+"
    let groupsSectionHtml = "";
    if (state.stripCfg.routing || state.stripCfg.sends) {
      const pgmRow = state.stripCfg.routing
        ? `<div class="ch-grid-2">
             <button class="mini-pill ${bus.pgm ? "on-blue" : ""}" data-act="bpgm">PGM</button>
             <button class="mini-pill ${bus.clean ? "on-green" : ""}" data-act="bclean">CLN</button>
           </div>`
        : "";
      const grpRows = state.stripCfg.sends
        ? `${stem ? `<button class="ch-full-btn t-bus" data-jump-bus="${stem.uid}" title="Перейти до ${stem.name}"><span>${stem.name.replace("Bus · ", "Bus: ")}</span><span class="btn-val">↗</span></button>` : ""}
           ${(dca || vca) ? `<div class="ch-grid-2">
             ${dca ? `<button class="ch-full-btn center t-dca" data-jump-dca="${dca.uid}">DCA ${bus.dcaIdx + 1}</button>` : `<span></span>`}
             ${vca ? `<button class="ch-full-btn center t-vca" data-jump-vca="${vca.uid}">VCA ${bus.vcaIdx + 1}</button>` : `<span></span>`}
           </div>` : ""}
           ${bus.mgIdx >= 0 ? `<button class="ch-full-btn center t-mg ${mgMuted ? "mg-active" : ""}" data-toggle-mg="${bus.mgIdx}">MG ${bus.mgIdx + 1}${mgMuted ? " · MUTE" : ""}</button>` : ""}
           <button class="ch-add-btn" data-cat-add="groups" title="Додати або змінити Bus / DCA / VCA / MG">+</button>`
        : "";
      groupsSectionHtml = `<div class="ch-cat-section"><span class="ch-cat-lbl">Шини та групи</span>${pgmRow}${grpRows}</div>`;
    }

    // Категорія: Сенди та Ретерни + кнопка "+"
    const auxRowsHtml = bus.auxSends.map((s) => {
      const aux = state.auxes[s.idx];
      if (!aux) return "";
      return `<div class="ch-row-wrap"><button class="ch-full-btn t-aux" data-jump-aux="${aux.uid}"><span>Aux ${s.idx + 1}</span><span class="btn-val">${s.db} dB</span></button><button class="slot-rm-btn" data-rm-aux="${s.idx}" title="Прибрати">×</button></div>`;
    }).join("");
    const retRowsHtml = bus.retSends.map((s) => {
      const ret = state.returns[s.idx];
      if (!ret) return "";
      return `<div class="ch-row-wrap"><button class="ch-full-btn t-ret" data-jump-ret="${ret.uid}"><span>${ret.name.replace("Ret ", "R").replace(" · ", " ")}</span><span class="btn-val">${s.db}</span></button><button class="slot-rm-btn" data-rm-ret="${s.idx}" title="Прибрати">×</button></div>`;
    }).join("");

    const sendsSectionHtml = state.stripCfg.sends
      ? `<div class="ch-cat-section">
           <span class="ch-cat-lbl">Сенди / Ретерни</span>
           ${auxRowsHtml}
           ${retRowsHtml}
           <button class="ch-add-btn" data-cat-add="sends" title="Додати Aux посил або FX Return">+</button>
         </div>`
      : "";

    // Категорія: Плагіни + кнопка "+"
    const pluginSlotsHtml = bus.plugins.map((pid) => {
      const meta = PLUGIN_CATALOG.find((p) => p.id === pid) || { id: pid, label: pid, modal: "dsp" };
      const label = pid === "comp" ? `${compLabel} Comp` : meta.label;
      const active = isPluginActive(bus, pid);
      return `<div class="plugin-slot ${active ? "active" : ""}">
        <button class="plugin-pwr" data-pwr="${pid}" title="Вкл / Викл ${label}"></button>
        <button class="plugin-open" data-open="${meta.modal}">${label}</button>
        <button class="slot-rm-btn" data-rm-plug="${pid}" title="Прибрати плагін">×</button>
      </div>`;
    }).join("");

    const grHtml = state.stripCfg.gr
      ? `<div class="ch-gr-bar"><div class="ch-gr-fill"></div></div>`
      : "";
    const pluginsSectionHtml = state.stripCfg.plugins
      ? `<div class="ch-cat-section">
           <span class="ch-cat-lbl">Плагіни</span>
           <div class="plugin-rack">${pluginSlotsHtml}</div>
           <button class="ch-add-btn" data-cat-add="plugins" title="Додати плагін на доріжку">+</button>
           ${grHtml}
         </div>`
      : (grHtml ? `<div class="ch-cat-section">${grHtml}</div>` : "");

    strip.innerHTML = `
      <div class="ch-top">
        <div class="ch-drag-header" draggable="${!state.uiLocked}" title="${state.uiLocked ? "Інтерфейс заблоковано" : "Перетягни за верхню шапку"}">
          <div class="ch-head-row">
            <span class="mono"><span class="drag-grip">⠿</span>${tagMap[bus.type]} ${idx + 1}</span>
            <button class="strip-del-btn" data-act="bdel" title="Прибрати">×</button>
          </div>
          <div class="ch-name">${bus.name}</div>
        </div>
        ${topRecHtml}
        ${trimHtml}
        ${groupsSectionHtml}
        ${sendsSectionHtml}
        ${pluginsSectionHtml}
      </div>
      <div class="ch-fader-area">
        ${SCALE_HTML}
        <div class="fader-col">
          <input type="range" class="v-fader" min="-60" max="12" step="0.5" value="${bus.fader}" title="Подвійний клік — 0.0 dB" />
        </div>
        <canvas class="ch-meter" width="10" height="145"></canvas>
      </div>
      <div class="ch-readouts mono">
        <span class="ch-db-val">${formatFaderDb(bus.fader)}</span>
        <span class="ch-peak-val">-16.0</span>
      </div>
      <div class="ch-actions-stack">
        <div class="ch-ms-row">
          <button class="tiny-btn ${bus.mute || mgMuted ? "mute-on" : ""}" data-act="bmute" title="Mute">M</button>
          <button class="tiny-btn ${bus.solo ? "solo-on" : ""}" data-act="bsolo" title="Solo">S</button>
        </div>
        <button class="pfl-wide-btn ${bus.afl ? "cue-on" : ""}" data-act="bafl" title="After-Fader Listen (у навушники Cue)">AFL</button>
      </div>
    `;

    const dragHdr = strip.querySelector(".ch-drag-header");
    dragHdr.addEventListener("dragstart", (e) => {
      if (state.uiLocked) { e.preventDefault(); return; }
      draggedStripRef = { kind: "bus", uid: bus.uid };
      strip.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
      if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(strip, 50, 20);
    });
    dragHdr.addEventListener("dragend", () => { strip.classList.remove("dragging"); draggedStripRef = null; });

    strip.querySelector('[data-act="bdel"]').addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.onAir) { toast("Заблоковано в ON AIR"); return; }
      const rem = arr.splice(idx, 1)[0];
      syncStripFilterChips(); syncRecordingIndicators(); renderConsoleGrid();
      toast(`Прибрано «${rem.name}»`);
    });

    const bindJumpAll = (attr, typeKey, showProp) => {
      strip.querySelectorAll(`[${attr}]`).forEach((b) => {
        b.addEventListener("click", (e) => { e.stopPropagation(); jumpToStrip(typeKey, showProp, Number(b.getAttribute(attr))); });
      });
    };
    bindJumpAll("data-jump-bus", "bus", "stems");
    bindJumpAll("data-jump-dca", "bus", "dca");
    bindJumpAll("data-jump-vca", "bus", "vca");
    bindJumpAll("data-jump-aux", "bus", "aux");
    bindJumpAll("data-jump-ret", "bus", "returns");

    const mgBtn = strip.querySelector("[data-toggle-mg]");
    if (mgBtn) mgBtn.addEventListener("click", (e) => { e.stopPropagation(); toggleMuteGroup(Number(mgBtn.dataset.toggleMg)); });

    strip.querySelectorAll("[data-cat-add]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); openTrackAddPopover(btn, bus, btn.dataset.catAdd); });
    });
    strip.querySelectorAll("[data-rm-aux]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); bus.auxSends = bus.auxSends.filter((s) => s.idx !== Number(btn.dataset.rmAux)); renderConsoleGrid(); });
    });
    strip.querySelectorAll("[data-rm-ret]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); bus.retSends = bus.retSends.filter((s) => s.idx !== Number(btn.dataset.rmRet)); renderConsoleGrid(); });
    });
    strip.querySelectorAll("[data-rm-plug]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); bus.plugins = bus.plugins.filter((p) => p !== btn.dataset.rmPlug); renderConsoleGrid(); });
    });
    strip.querySelectorAll("[data-pwr]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); togglePluginActive(bus, btn.dataset.pwr); renderConsoleGrid(); });
    });
    strip.querySelectorAll("[data-open]").forEach((btn) => {
      btn.addEventListener("click", (e) => { e.stopPropagation(); openPluginModal(btn.dataset.open); });
    });

    const trimEl = strip.querySelector(".ch-trim-in");
    if (trimEl) trimEl.addEventListener("input", (e) => { bus.trim = Number(e.target.value); });

    const bindB = (sel, fn) => { const el = strip.querySelector(sel); if (el) el.addEventListener("click", fn); };
    bindB('[data-act="barm"]', () => { bus.arm = !bus.arm; syncRecordingIndicators(); renderConsoleGrid(); });
    bindB('[data-act="bpgm"]', () => { bus.pgm = !bus.pgm; renderConsoleGrid(); });
    bindB('[data-act="bclean"]', () => { bus.clean = !bus.clean; renderConsoleGrid(); });
    bindB('[data-act="bmute"]', () => { bus.mute = !bus.mute; renderConsoleGrid(); });
    bindB('[data-act="bsolo"]', () => {
      bus.solo = !bus.solo;
      if (state.onAir && bus.solo) { bus.afl = true; syncCuePill(); toast("ON AIR: Solo шини спрямовано в Cue"); }
      renderConsoleGrid();
    });
    bindB('[data-act="bafl"]', () => { bus.afl = !bus.afl; syncCuePill(); renderConsoleGrid(); });

    const fader = strip.querySelector(".v-fader");
    const dbEl = strip.querySelector(".ch-db-val");
    fader.addEventListener("input", (e) => {
      bus.fader = Number(e.target.value);
      dbEl.textContent = formatFaderDb(bus.fader);
      if (bus.type === "vca") syncVcaMemberFaders(idx);
    });
    fader.addEventListener("dblclick", () => {
      bus.fader = 0;
      fader.value = "0";
      dbEl.textContent = "0.0";
      if (bus.type === "vca") syncVcaMemberFaders(idx);
    });

    const pkEl = strip.querySelector(".ch-peak-val");
    pkEl.addEventListener("click", () => { bus.clipped = false; });

    stripDomByKey.set(`bus_${bus.uid}`, strip);
    meterCanvases.set(`bus_${bus.uid}`, strip.querySelector(".ch-meter"));
    peakReadouts.set(`bus_${bus.uid}`, pkEl);
    const grFill = strip.querySelector(".ch-gr-fill");
    if (grFill) grBars.set(`bus_${bus.uid}`, grFill);
    return strip;
  }

  function findStripItem(ref) {
    if (!ref) return null;
    if (ref.kind === "channel") return state.channels.find((c) => c.uid === ref.uid) || null;
    const all = [...state.stems, ...state.dcas, ...state.vcas, ...state.auxes, ...state.returns, ...state.mixminuses];
    return all.find((b) => b.uid === ref.uid) || null;
  }

  function renderConsoleGrid() {
    const grid = $("consoleGrid");
    const nPanes = paneCountForLayout(state.gridLayout);
    const prevScrolls = Array.from(grid.querySelectorAll(".pane-strips")).map((el) => el.scrollLeft);

    grid.className = `console-grid layout-${state.gridLayout}`;
    grid.style.setProperty("--col-split", `${state.colSplit}%`);
    grid.style.setProperty("--row-split", `${state.rowSplit}%`);
    grid.innerHTML = "";
    stripDomByKey.clear();
    meterCanvases.clear();
    peakReadouts.clear();
    grBars.clear();
    channelFaderDom.clear();

    const makeSplitter = (axis) => {
      const sp = document.createElement("div");
      sp.className = `grid-splitter ${axis === "col" ? "split-v" : "split-h"}`;
      sp.title = axis === "col" ? "Перетягни вліво/вправо (подвійний клік — скинути)" : "Перетягни вверх/вниз (подвійний клік — скинути)";
      sp.addEventListener("dblclick", () => {
        if (state.uiLocked) return;
        if (axis === "col") state.colSplit = state.gridLayout === "1plus2" ? 58 : 50;
        else state.rowSplit = 52;
        grid.style.setProperty("--col-split", `${state.colSplit}%`);
        grid.style.setProperty("--row-split", `${state.rowSplit}%`);
      });
      sp.addEventListener("pointerdown", (e) => {
        if (state.uiLocked) { toast("Інтерфейс заблоковано (Замок UI)"); return; }
        e.preventDefault();
        sp.classList.add("active");
        sp.setPointerCapture(e.pointerId);
        const rect = grid.getBoundingClientRect();
        const onMove = (ev) => {
          if (axis === "col") {
            const pct = Math.min(78, Math.max(22, ((ev.clientX - rect.left) / rect.width) * 100));
            state.colSplit = Math.round(pct * 10) / 10;
            grid.style.setProperty("--col-split", `${state.colSplit}%`);
          } else {
            const pct = Math.min(78, Math.max(22, ((ev.clientY - rect.top) / rect.height) * 100));
            state.rowSplit = Math.round(pct * 10) / 10;
            grid.style.setProperty("--row-split", `${state.rowSplit}%`);
          }
        };
        const onUp = () => {
          sp.classList.remove("active");
          sp.removeEventListener("pointermove", onMove);
          sp.removeEventListener("pointerup", onUp);
          sp.removeEventListener("pointercancel", onUp);
        };
        sp.addEventListener("pointermove", onMove);
        sp.addEventListener("pointerup", onUp);
        sp.addEventListener("pointercancel", onUp);
      });
      return sp;
    };

    if (state.gridLayout === "2col" || state.gridLayout === "1plus2" || state.gridLayout === "2x2") {
      grid.appendChild(makeSplitter("col"));
    }
    if (state.gridLayout === "2row" || state.gridLayout === "1plus2" || state.gridLayout === "2x2") {
      grid.appendChild(makeSplitter("row"));
    }

    const paneTitles = [
      nPanes === 1 ? "Головна консоль (перетягування доступне в сітці 1|1, 1+2, 2×2)" : "Вікно 1 · Основна секція",
      "Вікно 2 · Шини / DCA / VCA",
      "Вікно 3 · Aux / FX Returns",
      "Вікно 4 · Додаткова зона",
    ];

    const paneContainers = [];
    for (let p = 0; p < nPanes; p++) {
      const paneEl = document.createElement("div");
      paneEl.className = "grid-pane";
      paneEl.dataset.paneIdx = String(p);

      const bar = document.createElement("div");
      bar.className = "pane-bar";
      bar.innerHTML = `<span class="pane-bar-title">${paneTitles[p]}</span><span class="pane-bar-hint mono" data-pane-cnt="${p}">0 смуг</span>`;
      paneEl.appendChild(bar);

      const stripsEl = document.createElement("div");
      stripsEl.className = "pane-strips";
      stripsEl.addEventListener("wheel", (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          stripsEl.scrollLeft += e.deltaY * 1.25;
        }
      }, { passive: false });

      // Drag & Drop target
      paneEl.addEventListener("dragover", (e) => {
        if (state.uiLocked || !draggedStripRef) return;
        e.preventDefault();
        paneEl.classList.add("drag-over");
      });
      paneEl.addEventListener("dragleave", () => paneEl.classList.remove("drag-over"));
      paneEl.addEventListener("drop", (e) => {
        e.preventDefault();
        paneEl.classList.remove("drag-over");
        if (state.uiLocked) return;
        const item = findStripItem(draggedStripRef);
        if (item && item.pane !== p) {
          item.pane = p;
          renderConsoleGrid();
          toast(`Перенесено «${item.name}» у Вікно ${p + 1}`);
        }
      });

      paneEl.appendChild(stripsEl);
      grid.appendChild(paneEl);
      paneContainers.push({ stripsEl, count: 0, lastCat: null });
    }

    const placeInPane = (paneIdx, cat, node) => {
      const target = nPanes === 1 ? 0 : Math.min(nPanes - 1, Math.max(0, paneIdx));
      const box = paneContainers[target];
      if (box.lastCat && box.lastCat !== cat) {
        const div = document.createElement("div");
        div.className = "console-divider";
        box.stripsEl.appendChild(div);
      }
      box.lastCat = cat;
      box.stripsEl.appendChild(node);
      box.count++;
    };

    if (state.showTypes.channels) state.channels.forEach((ch, i) => placeInPane(ch.pane, "ch", buildChannelStrip(ch, i)));
    if (state.showTypes.stems) state.stems.forEach((b, i) => placeInPane(b.pane, "stem", buildBusStrip(b, state.stems, i)));
    if (state.showTypes.dca) state.dcas.forEach((b, i) => placeInPane(b.pane, "dca", buildBusStrip(b, state.dcas, i)));
    if (state.showTypes.vca) state.vcas.forEach((b, i) => placeInPane(b.pane, "vca", buildBusStrip(b, state.vcas, i)));
    if (state.showTypes.aux) state.auxes.forEach((b, i) => placeInPane(b.pane, "aux", buildBusStrip(b, state.auxes, i)));
    if (state.showTypes.returns) state.returns.forEach((b, i) => placeInPane(b.pane, "ret", buildBusStrip(b, state.returns, i)));
    if (state.showTypes.mixminus) state.mixminuses.forEach((b, i) => placeInPane(b.pane, "mm", buildBusStrip(b, state.mixminuses, i)));

    paneContainers.forEach((box, p) => {
      const cntEl = grid.querySelector(`[data-pane-cnt="${p}"]`);
      if (cntEl) cntEl.textContent = `${box.count} смуг`;
      if (box.count === 0) {
        const empty = document.createElement("div");
        empty.className = "pane-empty";
        empty.textContent = "Перетягни сюди будь-який канал, шину, DCA, VCA або Aux (за ручку ⠿)";
        box.stripsEl.appendChild(empty);
      }
      if (prevScrolls[p]) box.stripsEl.scrollLeft = prevScrolls[p];
    });
  }

  function syncCuePill() {
    let cnt = (state.pgmAfl ? 1 : 0) + (state.cleanAfl ? 1 : 0);
    state.channels.forEach((c) => { if (c.pfl) cnt++; });
    [...state.stems, ...state.dcas, ...state.vcas, ...state.auxes, ...state.returns, ...state.mixminuses].forEach((b) => { if (b.afl) cnt++; });
    $("btnClearCue").classList.toggle("hidden", cnt === 0);
    $("cuePillLabel").textContent = `CUE · ${cnt}`;
  }

  // ==================== FLOATING PLUGIN & SETTINGS WINDOWS ====================
  function openPluginModal(kind) {
    state.activeModal = kind;
    const ch = getSelectedChannel() || state.channels[0];
    const body = $("pwBody");
    const badge = $("pwBadge");
    const title = $("pwTitle");
    const expandBtn = $("btnModalExpand");

    let targetTab = "dsp";
    if (kind === "dsp") {
      badge.textContent = "8-BAND EQ";
      title.textContent = `Еквалайзер · ${String(state.selectedCh + 1).padStart(2, "0")} ${ch.name}`;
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
      `;
      const bandsRow = $("mEqBands");
      ch.bands.forEach((_, i) => {
        const btn = document.createElement("button");
        btn.className = "band-btn" + (state.selectedBand === i ? " active" : "");
        btn.textContent = `${i + 1}`;
        btn.addEventListener("click", () => { state.selectedBand = i; openPluginModal("dsp"); });
        bandsRow.appendChild(btn);
      });
      $("mChkEqOn").addEventListener("change", (e) => { ch.eqOn = e.target.checked; renderConsoleGrid(); syncDockedDspAndFx(); drawEqCanvas($("modalEqCanvas")); });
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
        ch.bands[5].freq = 2840; ch.bands[5].gain = -12; ch.bands[5].q = 10; state.selectedBand = 5;
        openPluginModal("dsp"); toast("Резонанс 2.84 кГц вирізано");
      });
      requestAnimationFrame(() => drawEqCanvas($("modalEqCanvas")));
    } else if (kind === "clean") {
      badge.textContent = "ЧИСТКА МОВИ";
      title.textContent = `De-Hum / Denoiser / Gate / De-Esser · ${ch.name}`;
      targetTab = "dsp";
      body.innerHTML = `
        <div class="clean-toggles-grid">
          <div class="clean-mod"><div class="cm-head"><span>De-Hum 50 Гц</span><label class="switch small"><input type="checkbox" id="mcDeHum" ${ch.dehum ? "checked" : ""} /><span class="switch-slider"></span></label></div><span class="cm-sub">Адаптивний режектор до 8 гармонік</span></div>
          <div class="clean-mod"><div class="cm-head"><span>Bark Шумодав</span><label class="switch small"><input type="checkbox" id="mcDenoise" ${ch.denoise ? "checked" : ""} /><span class="switch-slider"></span></label></div><input type="range" id="mcRngDn" min="0" max="18" step="1" value="${ch.denoiseDb}" /></div>
          <div class="clean-mod"><div class="cm-head"><span>De-Bleed Gate</span><label class="switch small"><input type="checkbox" id="mcGate" ${ch.gate ? "checked" : ""} /><span class="switch-slider"></span></label></div><input type="range" id="mcRngGate" min="-70" max="-20" step="1" value="${ch.gateThr}" /></div>
          <div class="clean-mod"><div class="cm-head"><span>Split De-Esser</span><label class="switch small"><input type="checkbox" id="mcDeEss" ${ch.deess ? "checked" : ""} /><span class="switch-slider"></span></label></div><input type="range" id="mcRngDeEss" min="0" max="16" step="1" value="${ch.deessDb}" /></div>
        </div>
      `;
      $("mcDeHum").addEventListener("change", (e) => { ch.dehum = e.target.checked; renderConsoleGrid(); });
      $("mcDenoise").addEventListener("change", (e) => { ch.denoise = e.target.checked; renderConsoleGrid(); syncDockedDspAndFx(); });
      $("mcRngDn").addEventListener("input", (e) => { ch.denoiseDb = Number(e.target.value); });
      $("mcGate").addEventListener("change", (e) => { ch.gate = e.target.checked; renderConsoleGrid(); syncDockedDspAndFx(); });
      $("mcRngGate").addEventListener("input", (e) => { ch.gateThr = Number(e.target.value); });
      $("mcDeEss").addEventListener("change", (e) => { ch.deess = e.target.checked; renderConsoleGrid(); });
      $("mcRngDeEss").addEventListener("input", (e) => { ch.deessDb = Number(e.target.value); });
    } else if (kind === "comp") {
      badge.textContent = "ДИНАМІКА";
      title.textContent = `Компресор & Speech Rider · ${ch.name}`;
      targetTab = "dsp";
      body.innerHTML = `
        <div class="inline-row"><span class="row-lbl">Компресор (${ch.compMode === "opto" ? "Smooth Opto" : "Fast VCA"})</span><label class="switch"><input type="checkbox" id="mCompOn" ${ch.compOn ? "checked" : ""} /><span class="switch-slider"></span></label></div>
        <div class="grid-2">
          <div class="ctrl-item"><div class="ctrl-top"><span>Поріг</span><strong class="mono" id="mCompThrVal">${ch.compThr} дБ</strong></div><input type="range" id="mCompThr" min="-40" max="0" step="1" value="${ch.compThr}" /></div>
          <div class="ctrl-item"><div class="ctrl-top"><span>Стиснення</span><strong class="mono" id="mCompRatVal">${ch.compRatio.toFixed(1)} : 1</strong></div><input type="range" id="mCompRat" min="1.2" max="12" step="0.1" value="${ch.compRatio}" /></div>
        </div>
        <div class="inline-row"><span class="row-lbl">Speech Rider (-18 dBFS)</span><label class="switch small"><input type="checkbox" id="mCompRider" ${ch.riderOn ? "checked" : ""} /><span class="switch-slider"></span></label></div>
      `;
      $("mCompOn").addEventListener("change", (e) => { ch.compOn = e.target.checked; renderConsoleGrid(); syncDockedDspAndFx(); });
      $("mCompThr").addEventListener("input", (e) => { ch.compThr = Number(e.target.value); $("mCompThrVal").textContent = `${ch.compThr} дБ`; });
      $("mCompRat").addEventListener("input", (e) => { ch.compRatio = Number(e.target.value); $("mCompRatVal").textContent = `${ch.compRatio.toFixed(1)} : 1`; });
      $("mCompRider").addEventListener("change", (e) => { ch.riderOn = e.target.checked; syncDockedDspAndFx(); });
    } else if (kind === "automix") {
      badge.textContent = "АВТОМІКС І FX";
      title.textContent = "Spatial FX та Smart Ducking";
      targetTab = "automix";
      body.innerHTML = `<div class="fx-grid" id="mFxGrid"></div>`;
      const g = $("mFxGrid");
      state.fx.forEach((f) => {
        const c = document.createElement("div");
        c.className = "fx-box";
        c.innerHTML = `<div class="cm-head"><span>${f.name}</span><label class="switch small"><input type="checkbox" ${f.on ? "checked" : ""} /><span class="switch-slider"></span></label></div><div class="cm-sub">${f.paramLbl}: ${f.val} ${f.unit}</div>`;
        c.querySelector("input").addEventListener("change", (e) => { f.on = e.target.checked; syncDockedDspAndFx(); renderAutomixAndFx(); });
        g.appendChild(c);
      });
    } else if (kind === "master") {
      badge.textContent = "МАСТЕР R128";
      title.textContent = "Гучність EBU R128 та A/V Lip-Sync";
      targetTab = "master";
      body.innerHTML = `
        <div class="kpi-row">
          <div class="kpi-box"><span class="kpi-lbl">Ціль</span><strong class="kpi-val mono">${state.targetLufs.toFixed(1)}</strong><span class="kpi-unit">LUFS</span></div>
          <div class="kpi-box"><span class="kpi-lbl">Стеля</span><strong class="kpi-val mono ok-txt">${state.ceilingTp.toFixed(1)}</strong><span class="kpi-unit">dBTP</span></div>
          <div class="kpi-box"><span class="kpi-lbl">A/V Delay</span><strong class="kpi-val mono accent-txt" id="mAvVal">${state.avDelayMs}</strong><span class="kpi-unit">мс</span></div>
        </div>
        <div class="ctrl-item"><div class="ctrl-top"><span>Затримка майстра під відео</span><strong class="mono">${state.avDelayMs} мс</strong></div><input type="range" id="mAvRng" min="0" max="500" step="5" value="${state.avDelayMs}" /></div>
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
        </div>
        <div class="inline-row"><span class="row-lbl">Запис RF64</span><button class="primary-btn" id="mBtnRec">${state.recording ? "Зупинити" : "Почати запис"}</button></div>
      `;
      $("mBtnRec").addEventListener("click", () => { toggleRecording(); openPluginModal("system"); });
    }

    expandBtn.onclick = () => { closePluginModal(); setTab(targetTab); };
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
  }

  function syncDspInspector() {
    const ch = getSelectedChannel();
    if (!ch) return;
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
      btn.addEventListener("click", () => { state.selectedBand = i; syncDspInspector(); drawEqCanvas($("eqCanvas")); });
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
    const ch = getSelectedChannel();
    if (!ch) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const gridCol = cssVar("--chart-grid");
    const blueCol = cssVar("--accent-blue");
    const textMuted = cssVar("--text-muted");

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
    [0.25, 0.5, 0.75].forEach((r) => { ctx.beginPath(); ctx.moveTo(0, h * r); ctx.lineTo(w, h * r); ctx.stroke(); });

    const t = ts * 0.001;
    ctx.fillStyle = state.theme === "dark" ? "rgba(100, 144, 226, 0.12)" : "rgba(52, 120, 246, 0.10)";
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let px = 0; px <= w; px += 8 * dpr) {
      const norm = px / w;
      const spec = 0.25 + 0.35 * Math.exp(-Math.pow((norm - 0.38) * 2.5, 2)) + 0.14 * Math.sin(norm * 24 + t * 3.1) * Math.cos(norm * 9 - t * 1.9);
      ctx.lineTo(px, h * (1 - Math.max(0.05, Math.min(0.85, spec))));
    }
    ctx.lineTo(w, h); ctx.closePath(); ctx.fill();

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
      if (px === 0) ctx.moveTo(px, y); else ctx.lineTo(px, y);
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
      row.innerHTML = `<span>${BASE_NAMES[i]}</span><div class="amx-bar-bg"><div class="amx-bar-fill" style="width:40%"></div></div><span class="mono muted-txt" style="text-align:right">-3.2 dB</span>`;
      amxBars.push({ fill: row.querySelector(".amx-bar-fill"), txt: row.querySelector(".mono") });
      amxBox.appendChild(row);
    }
    const duckBox = $("duckGrid");
    duckBox.innerHTML = "";
    state.ducks.forEach((d) => {
      const card = document.createElement("div");
      card.className = "duck-box";
      card.innerHTML = `<div class="cm-head"><span>${d.name}</span><label class="switch small"><input type="checkbox" ${d.on ? "checked" : ""} /><span class="switch-slider"></span></label></div><span class="cm-sub">Ключ: ${d.key} · Глибина ${d.depth} дБ</span>`;
      card.querySelector("input").addEventListener("change", (e) => { d.on = e.target.checked; });
      duckBox.appendChild(card);
    });
    const fxBox = $("fxGrid");
    fxBox.innerHTML = "";
    state.fx.forEach((fx) => {
      const card = document.createElement("div");
      card.className = "fx-box";
      card.innerHTML = `
        <div class="cm-head"><span>${fx.name}</span><label class="switch small"><input type="checkbox" class="fx-en" ${fx.on ? "checked" : ""} /><span class="switch-slider"></span></label></div>
        <div class="ctrl-item"><div class="ctrl-top"><span>${fx.paramLbl}</span><strong class="mono fx-val">${fx.val} ${fx.unit}</strong></div><input type="range" class="fx-rng" min="${fx.min}" max="${fx.max}" step="${fx.unit === "BPM" ? 1 : 0.05}" value="${fx.val}" /></div>
        <div class="inline-row"><span class="cm-sub">Tail Auto-Ducking (-8 дБ)</span><label class="switch small"><input type="checkbox" class="fx-duck" ${fx.duck ? "checked" : ""} /><span class="switch-slider"></span></label></div>
      `;
      card.querySelector(".fx-en").addEventListener("change", (e) => { fx.on = e.target.checked; syncDockedDspAndFx(); });
      card.querySelector(".fx-duck").addEventListener("change", (e) => { fx.duck = e.target.checked; });
      const valEl = card.querySelector(".fx-val");
      card.querySelector(".fx-rng").addEventListener("input", (e) => { fx.val = Number(e.target.value); valEl.textContent = `${fx.unit === "BPM" ? fx.val : fx.val.toFixed(2)} ${fx.unit}`; });
      fxBox.appendChild(card);
    });
  }

  function drawLufsHistory() {
    const canvas = $("lufsHistoryCanvas");
    if (!canvas || state.tab !== "master") return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.floor(rect.width * dpr);
    const h = Math.floor(rect.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);

    const blue = cssVar("--accent-blue");
    const green = cssVar("--accent-green");
    const grid = cssVar("--chart-grid");
    const yOfLufs = (v) => ((0 - v) / 36) * h;

    ctx.strokeStyle = grid;
    ctx.lineWidth = 1 * dpr;
    [-6, -14, -23, -30].forEach((lv) => { const y = yOfLufs(lv); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); });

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
    pts.forEach((v, i) => { const x = (i / (pts.length - 1)) * w; const y = yOfLufs(v); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = blue; ctx.lineWidth = 2 * dpr; ctx.stroke();
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = grad; ctx.fill();
  }

  // ==================== 60 FPS LIVE METERS & dBFS READOUTS ====================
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
      grad.addColorStop(0.76, cssVar("--accent-green"));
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

  function updatePeakReadoutEl(el, lv, clipped) {
    if (!el) return;
    if (clipped) { el.textContent = "CLIP"; el.className = "ch-peak-val clip"; return; }
    const db = linearToDbfs(lv);
    el.textContent = db <= -59 ? "-∞" : db.toFixed(1);
    el.className = "ch-peak-val" + (db > -3.5 ? " warn" : "");
  }

  let lastSec = 0;
  let frameCnt = 0;
  function tick(ts) {
    const t = ts * 0.001;
    frameCnt++;
    const updateTextNow = (frameCnt % 5) === 0;

    let pgmSum = 0;
    let cleanSum = 0;
    const anyChSolo = !state.onAir && state.channels.some((c) => c.solo);
    for (let i = 0; i < state.channels.length; i++) {
      const ch = state.channels[i];
      const mgMuted = ch.mgIdx >= 0 && !!state.muteGroups[ch.mgIdx];
      const soloDimmed = anyChSolo && !ch.solo;
      const dca = ch.dcaIdx >= 0 ? state.dcas[ch.dcaIdx] : null;
      const vca = ch.vcaIdx >= 0 ? state.vcas[ch.vcaIdx] : null;
      const dcaGain = dca ? (dca.mute ? 0 : Math.pow(10, Math.max(-60, dca.fader) / 20)) : 1;
      const vcaGain = vca ? (vca.mute ? 0 : Math.pow(10, Math.max(-60, vca.fader) / 20)) : 1;
      const wave = 0.5 + 0.5 * Math.sin(t * (1.5 + (i % 11) * 0.23) + i * 0.9);
      const speech = Math.pow(0.5 + 0.5 * Math.sin(t * 2.7 + i * 1.7), 3);
      const gain = (ch.mute || mgMuted || soloDimmed) ? 0 : Math.pow(10, Math.max(-60, ch.fader) / 20) * dcaGain * vcaGain;
      const raw = (0.18 + 0.45 * wave + 0.25 * speech) * Math.min(1.4, gain);
      ch.level = raw > ch.level ? raw : ch.level * 0.9;
      ch.peak = Math.max(ch.level, ch.peak * 0.992);
      if (ch.level >= 0.995) ch.clipped = true;
      ch.grPct = ch.compOn && ch.level > 0.55 ? Math.min(100, (ch.level - 0.55) * 160) : 0;
      if (ch.pgm && ch.level > pgmSum) pgmSum = ch.level;
      if (ch.clean && ch.level > cleanSum) cleanSum = ch.level;
    }

    if (state.tab === "mixer") {
      if (state.showTypes.channels) {
        for (let i = 0; i < state.channels.length; i++) {
          const ch = state.channels[i];
          const cv = meterCanvases.get(`ch_${ch.uid}`);
          if (!cv) continue;
          drawVerticalMeter(cv, ch.level, ch.peak);
          if (updateTextNow) updatePeakReadoutEl(peakReadouts.get(`ch_${ch.uid}`), ch.peak, ch.clipped);
          const gr = grBars.get(ch.uid);
          if (gr) gr.style.width = `${Math.round(ch.grPct)}%`;
        }
      }

      const allBuses = [
        ...(state.showTypes.stems ? state.stems : []),
        ...(state.showTypes.dca ? state.dcas : []),
        ...(state.showTypes.vca ? state.vcas : []),
        ...(state.showTypes.aux ? state.auxes : []),
        ...(state.showTypes.returns ? state.returns : []),
        ...(state.showTypes.mixminus ? state.mixminuses : []),
      ];
      for (let i = 0; i < allBuses.length; i++) {
        const b = allBuses[i];
        const cv = meterCanvases.get(`bus_${b.uid}`);
        if (!cv) continue;
        const mgBusMuted = b.mgIdx >= 0 && !!state.muteGroups[b.mgIdx];
        const gain = (b.mute || mgBusMuted) ? 0 : Math.pow(10, Math.max(-60, b.fader) / 20);
        const raw = (0.28 + 0.36 * Math.abs(Math.sin(t * 1.5 + b.uid * 0.8))) * Math.min(1.4, gain);
        b.level = raw > b.level ? raw : b.level * 0.9;
        b.peak = Math.max(b.level, b.peak * 0.992);
        if (b.level >= 0.995) b.clipped = true;
        b.grPct = b.compOn && b.level > 0.55 ? Math.min(100, (b.level - 0.55) * 160) : 0;
        drawVerticalMeter(cv, b.level, b.peak);
        if (updateTextNow) updatePeakReadoutEl(peakReadouts.get(`bus_${b.uid}`), b.peak, b.clipped);
        const bGr = grBars.get(`bus_${b.uid}`);
        if (bGr) bGr.style.width = `${Math.round(b.grPct)}%`;
      }

      if (state.panels.masterDock) {
        const pgmLv = state.pgmMute ? 0 : pgmSum * Math.pow(10, state.pgmDb / 20);
        const cleanLv = state.cleanMute ? 0 : cleanSum * Math.pow(10, state.cleanDb / 20);
        drawVerticalMeter($("meterPgm"), pgmLv, Math.min(0.96, pgmLv + 0.05));
        drawVerticalMeter($("meterClean"), cleanLv, Math.min(0.96, cleanLv + 0.05));
      }
    } else if (state.tab === "dsp") {
      drawEqCanvas($("eqCanvas"), ts);
    } else if (state.tab === "automix") {
      const weights = amxBars.map((_, i) => 0.1 + Math.pow(0.5 + 0.5 * Math.sin(t * (1.2 + i * 0.35) + i * 1.9), 4));
      const sum = weights.reduce((a, b) => a + b, 0);
      amxBars.forEach((b, i) => {
        const share = weights[i] / sum;
        b.fill.style.width = `${Math.round(share * 100)}%`;
        b.txt.textContent = `${(20 * Math.log10(Math.max(0.02, share))).toFixed(1)} dB`;
      });
    }

    if (state.activeModal === "dsp") drawEqCanvas($("modalEqCanvas"), ts);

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

  // ==================== HELPERS & EVENTS ====================
  function setSeg(id, val) {
    const el = $(id);
    if (!el) return;
    el.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.val === String(val)));
  }

  function bindSeg(id, cb) {
    $(id).querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => { setSeg(id, b.dataset.val); cb(b.dataset.val); });
    });
  }

  function syncRecordingIndicators() {
    const allBuses = [...state.stems, ...state.dcas, ...state.vcas, ...state.auxes, ...state.returns, ...state.mixminuses];
    const armedCnt = state.channels.filter((c) => c.arm).length + allBuses.filter((b) => b.arm).length;
    $("recDotSmall").classList.toggle("recording", state.recording);
    $("recQuickLabel").textContent = state.recording ? `Запис (${armedCnt})…` : `Запис (${armedCnt})`;
    $("btnRecMain").textContent = state.recording ? "Зупинити запис" : `Почати запис (${armedCnt} кан.)`;
    $("navRecBadge").textContent = state.recording ? "REC" : "RF64";
  }

  function toggleRecording() {
    state.recording = !state.recording;
    syncRecordingIndicators();
    renderConsoleGrid();
    const armedCnt = state.channels.filter((c) => c.arm).length;
    toast(state.recording ? `Йде запис RF64 Poly-WAV (${armedCnt} доріжок + Pre-Roll 15 с)` : "Запис завершено і збережено на диск");
  }

  function closeAllPopovers() {
    $("overflowMenu").classList.add("hidden");
    $("layoutCustomizer").classList.add("hidden");
    $("addStripMenu").classList.add("hidden");
    $("trackAddPopover").classList.add("hidden");
  }

  function initEvents() {
    $("mainNav").querySelectorAll(".nav-pill-btn").forEach((b) => b.addEventListener("click", () => setTab(b.dataset.tab)));

    $("btnScaleDown").addEventListener("click", () => setUiScale(state.uiScale - 0.05));
    $("btnScaleUp").addEventListener("click", () => setUiScale(state.uiScale + 0.05));
    $("btnScaleReset").addEventListener("click", () => setUiScale(1.0));
    $("pmResetScale").addEventListener("click", () => { closeAllPopovers(); setUiScale(1.0); });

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
    });

    $("btnClearCue").addEventListener("click", () => {
      state.pgmAfl = false; state.cleanAfl = false;
      state.channels.forEach((c) => { c.pfl = false; });
      [...state.stems, ...state.dcas, ...state.vcas, ...state.auxes, ...state.returns, ...state.mixminuses].forEach((b) => { b.afl = false; });
      $("btnPgmAfl").classList.remove("cue-on");
      $("btnCleanAfl").classList.remove("cue-on");
      syncCuePill(); renderConsoleGrid();
    });

    // Grid layout switcher (1, 1|1, 1+2, 2x2, Top/Bottom)
    $("gridLayoutSelect").querySelectorAll(".seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.uiLocked) { toast("Інтерфейс заблоковано (Замок UI)"); return; }
        $("gridLayoutSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        state.gridLayout = btn.dataset.grid;
        state.colSplit = state.gridLayout === "1plus2" ? 58 : 50;
        state.rowSplit = 52;
        renderConsoleGrid();
        toast(`Сітка консолі: ${btn.textContent} (перетягуй роздільники та фейдери)`);
      });
    });

    // UI Lock toggle
    $("btnUiLock").addEventListener("click", () => {
      state.uiLocked = !state.uiLocked;
      $("appShell").classList.toggle("ui-locked", state.uiLocked);
      $("btnUiLock").classList.toggle("locked", state.uiLocked);
      $("uiLockIcon").textContent = state.uiLocked ? "🔒" : "🔓";
      $("uiLockLabel").textContent = state.uiLocked ? "UI Заблоковано" : "Замок UI";
      renderConsoleGrid();
      toast(state.uiLocked ? "Зміну інтерфейсу заблоковано (перетягування та сітка захищені)" : "Редагування інтерфейсу розблоковано");
    });

    // Mute Groups bar
    $("muteGroupsBar").querySelectorAll(".mg-btn").forEach((btn) => {
      btn.addEventListener("click", () => toggleMuteGroup(Number(btn.dataset.mg)));
    });

    // Strip type visibility toggles
    $("consoleStripToggles").querySelectorAll("[data-show-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.showType;
        state.showTypes[t] = !state.showTypes[t];
        syncStripFilterChips();
        renderConsoleGrid();
      });
    });

    // "+ Додати" menu
    $("btnAddStripMenu").addEventListener("click", (e) => {
      e.stopPropagation();
      if (state.uiLocked) { toast("Інтерфейс заблоковано (Замок UI)"); return; }
      const wasHidden = $("addStripMenu").classList.contains("hidden");
      closeAllPopovers();
      if (wasHidden) $("addStripMenu").classList.remove("hidden");
    });

    $("addStripMenu").querySelectorAll("[data-add-strip]").forEach((btn) => {
      btn.addEventListener("click", () => {
        closeAllPopovers();
        const kind = btn.dataset.addStrip;
        if (kind === "channel") {
          const ch = makeChannel(state.channels.length, `Канал ${state.channels.length + 1}`);
          state.channels.push(ch); state.showTypes.channels = true; state.selectedCh = state.channels.length - 1;
          initDspChannelDropdown(); toast(`Додано «${ch.name}»`);
        } else if (kind === "stem") {
          const b = makeBus("stem", `Bus · Стем ${state.stems.length + 1}`, 1);
          state.stems.push(b); state.showTypes.stems = true; toast(`Додано «${b.name}»`);
        } else if (kind === "dca") {
          const b = makeBus("dca", `DCA ${state.dcas.length + 1}`, 1);
          state.dcas.push(b); state.showTypes.dca = true; toast(`Додано «${b.name}»`);
        } else if (kind === "vca") {
          const b = makeBus("vca", `VCA ${state.vcas.length + 1}`, 1);
          state.vcas.push(b); state.showTypes.vca = true; toast(`Додано «${b.name}»`);
        } else if (kind === "aux") {
          const b = makeBus("aux", `Aux ${state.auxes.length + 1}`, 2);
          state.auxes.push(b); state.showTypes.aux = true; toast(`Додано «${b.name}»`);
        } else if (kind === "return") {
          const b = makeBus("return", `Ret ${state.returns.length + 1} · FX`, 2);
          state.returns.push(b); state.showTypes.returns = true; toast(`Додано «${b.name}»`);
        } else if (kind === "mixminus") {
          const b = makeBus("mixminus", `N-1 Гість ${state.mixminuses.length + 1}`, 2);
          state.mixminuses.push(b); state.showTypes.mixminus = true; toast(`Додано «${b.name}»`);
        }
        syncStripFilterChips();
        renderConsoleGrid();
      });
    });

    // Popovers
    $("btnOverflowMenu").addEventListener("click", (e) => {
      e.stopPropagation();
      const h = $("overflowMenu").classList.contains("hidden");
      closeAllPopovers();
      if (h) $("overflowMenu").classList.remove("hidden");
    });
    $("btnLayoutCustomizer").addEventListener("click", (e) => {
      e.stopPropagation();
      const h = $("layoutCustomizer").classList.contains("hidden");
      closeAllPopovers();
      if (h) $("layoutCustomizer").classList.remove("hidden");
    });
    $("pmOpenCustomizer").addEventListener("click", (e) => {
      e.stopPropagation(); closeAllPopovers(); setTab("mixer"); $("layoutCustomizer").classList.remove("hidden");
    });
    $("layoutCustomizer").addEventListener("click", (e) => e.stopPropagation());
    document.addEventListener("click", closeAllPopovers);

    document.querySelectorAll("[data-panel]").forEach((chk) => {
      chk.addEventListener("change", () => { state.panels[chk.dataset.panel] = chk.checked; applyModularLayout(); });
    });
    document.querySelectorAll("[data-strip]").forEach((chk) => {
      chk.addEventListener("change", () => { state.stripCfg[chk.dataset.strip] = chk.checked; renderConsoleGrid(); });
    });
    bindSeg("stripWidthSelect", (v) => { state.stripCfg.width = v; renderConsoleGrid(); });

    document.querySelectorAll("[data-layout-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-layout-preset]").forEach((x) => x.classList.remove("active"));
        btn.classList.add("active");
        const p = btn.dataset.layoutPreset;
        if (p === "minimal") {
          state.panels = { masterDock: true, dockDsp: false, dockR128: false, dockFx: false, dockRec: false };
          state.stripCfg = { trim: false, routing: false, sends: false, plugins: true, gr: false, arm: false, width: "compact" };
        } else if (p === "studio") {
          state.panels = { masterDock: true, dockDsp: true, dockR128: true, dockFx: false, dockRec: false };
          state.stripCfg = { trim: false, routing: true, sends: true, plugins: true, gr: true, arm: true, width: "normal" };
        } else {
          state.panels = { masterDock: true, dockDsp: true, dockR128: true, dockFx: true, dockRec: true };
          state.stripCfg = { trim: true, routing: true, sends: true, plugins: true, gr: true, arm: true, width: "normal" };
        }
        applyModularLayout(); renderConsoleGrid();
      });
    });

    document.querySelectorAll("[data-hide-panel]").forEach((btn) => btn.addEventListener("click", () => { state.panels[btn.dataset.hidePanel] = false; applyModularLayout(); }));
    document.querySelectorAll("[data-open-modal]").forEach((btn) => btn.addEventListener("click", () => { closeAllPopovers(); openPluginModal(btn.dataset.openModal); }));
    document.querySelectorAll("[data-goto-tab]").forEach((btn) => btn.addEventListener("click", () => setTab(btn.dataset.gotoTab)));
    $("btnDockOpenMaster").addEventListener("click", () => openPluginModal("master"));

    $("dockChkEq").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.eqOn = e.target.checked; renderConsoleGrid(); } });
    $("dockChkDenoise").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.denoise = e.target.checked; renderConsoleGrid(); } });
    $("dockChkGate").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.gate = e.target.checked; renderConsoleGrid(); } });
    $("dockChkComp").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.compOn = e.target.checked; renderConsoleGrid(); } });
    $("dockChkRider").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.riderOn = e.target.checked; } });
    $("dockBtnKillFb").addEventListener("click", () => {
      const c = getSelectedChannel(); if (!c) return;
      c.bands[5].freq = 2840; c.bands[5].gain = -12; c.bands[5].q = 10;
      toast(`Kill Feedback: вирізано 2.84 кГц на ${c.name}`);
    });

    $("btnModalClose").addEventListener("click", closePluginModal);
    $("pluginModalBackdrop").addEventListener("click", (e) => { if (e.target === $("pluginModalBackdrop")) closePluginModal(); });

    // Master dock
    $("faderPgm").addEventListener("input", (e) => { state.pgmDb = Number(e.target.value); $("valPgm").textContent = `${state.pgmDb.toFixed(1)} dB`; });
    $("faderPgm").addEventListener("dblclick", () => { state.pgmDb = 0; $("faderPgm").value = "0"; $("valPgm").textContent = "0.0 dB"; });
    $("faderClean").addEventListener("input", (e) => { state.cleanDb = Number(e.target.value); $("valClean").textContent = `${state.cleanDb.toFixed(1)} dB`; });
    $("faderClean").addEventListener("dblclick", () => { state.cleanDb = 0; $("faderClean").value = "0"; $("valClean").textContent = "0.0 dB"; });
    $("btnPgmMute").addEventListener("click", () => { if (state.onAir) { toast("Заблоковано в ON AIR"); return; } state.pgmMute = !state.pgmMute; $("btnPgmMute").classList.toggle("mute-on", state.pgmMute); });
    $("btnCleanMute").addEventListener("click", () => { state.cleanMute = !state.cleanMute; $("btnCleanMute").classList.toggle("mute-on", state.cleanMute); });
    $("btnPgmAfl").addEventListener("click", () => { state.pgmAfl = !state.pgmAfl; $("btnPgmAfl").classList.toggle("cue-on", state.pgmAfl); syncCuePill(); });
    $("btnCleanAfl").addEventListener("click", () => { state.cleanAfl = !state.cleanAfl; $("btnCleanAfl").classList.toggle("cue-on", state.cleanAfl); syncCuePill(); });
    $("btnCueMono").addEventListener("click", () => { state.cueMono = !state.cueMono; $("btnCueMono").classList.toggle("active", state.cueMono); });
    $("btnCueDim").addEventListener("click", () => { state.cueDim = !state.cueDim; $("btnCueDim").classList.toggle("active", state.cueDim); });
    $("faderCue").addEventListener("input", (e) => { state.cueDb = Number(e.target.value); $("valCue").textContent = `${state.cueDb} dB`; });

    $("btnRecQuick").addEventListener("click", toggleRecording);
    $("btnRecMain").addEventListener("click", toggleRecording);

    // Fullscreen DSP bindings
    $("dspChannelSelect").addEventListener("change", (e) => { state.selectedCh = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); });
    $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((b) => {
      b.addEventListener("click", () => {
        $("dspPresetSelect").querySelectorAll(".seg-btn").forEach((x) => x.classList.remove("active"));
        b.classList.add("active");
        const c = getSelectedChannel(); if (!c) return;
        const p = b.dataset.preset;
        if (p === "unity") { c.eqOn = false; c.compOn = false; c.denoise = false; c.gate = false; c.deess = false; c.riderOn = false; }
        else { c.eqOn = true; c.compOn = true; c.denoise = p !== "music"; c.riderOn = p === "host" || p === "guest"; }
        syncDspInspector(); drawEqCanvas($("eqCanvas")); renderConsoleGrid();
      });
    });

    $("chkEqOn").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) { c.eqOn = e.target.checked; drawEqCanvas($("eqCanvas")); renderConsoleGrid(); } });
    $("rngEqFreq").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.bands[state.selectedBand].freq = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); } });
    $("rngEqGain").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.bands[state.selectedBand].gain = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); } });
    $("rngEqQ").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.bands[state.selectedBand].q = Number(e.target.value); syncDspInspector(); drawEqCanvas($("eqCanvas")); } });
    $("chkEqDyn").addEventListener("change", (e) => { const c = getSelectedChannel(); if (c) c.bands[state.selectedBand].dyn = e.target.checked; });
    $("rngEqDynRange").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) c.bands[state.selectedBand].dynRange = Number(e.target.value); });
    $("btnKillFeedback").addEventListener("click", () => { const c = getSelectedChannel(); if (!c) return; c.bands[5].freq = 2840; c.bands[5].gain = -12; c.bands[5].q = 10; state.selectedBand = 5; syncDspInspector(); drawEqCanvas($("eqCanvas")); toast("Вирізано 2.84 кГц"); });
    $("btnAutoGain").addEventListener("click", () => { const c = getSelectedChannel(); if (c) { c.trim = 6.5; syncDspInspector(); toast("Auto-Gain: Trim +6.5 дБ"); } });
    $("btnCopyDsp").addEventListener("click", () => { const c = getSelectedChannel(); if (c) { state.dspClipboard = JSON.parse(JSON.stringify(c)); toast("DSP скопійовано"); } });
    $("btnPasteDsp").addEventListener("click", () => { const c = getSelectedChannel(); if (!c || !state.dspClipboard) return; Object.assign(c, JSON.parse(JSON.stringify(state.dspClipboard)), { uid: c.uid, name: c.name, pane: c.pane }); syncDspInspector(); drawEqCanvas($("eqCanvas")); renderConsoleGrid(); toast("DSP вставлено"); });

    $("rngTrim").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.trim = Number(e.target.value); syncDspInspector(); } });
    $("rngAlign").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.align = Number(e.target.value); syncDspInspector(); } });
    $("btnPolarity").addEventListener("click", () => { const c = getSelectedChannel(); if (c) { c.polarity = !c.polarity; syncDspInspector(); } });
    $("rngCompThr").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.compThr = Number(e.target.value); syncDspInspector(); } });
    $("rngCompRatio").addEventListener("input", (e) => { const c = getSelectedChannel(); if (c) { c.compRatio = Number(e.target.value); syncDspInspector(); } });

    bindSeg("eqSatSelect", (v) => { const c = getSelectedChannel(); if (c) c.sat = v; });
    bindSeg("failoverSelect", (v) => { const c = getSelectedChannel(); if (c) { c.failover = v; renderConsoleGrid(); } });
    bindSeg("compModeSelect", (v) => { const c = getSelectedChannel(); if (c) { c.compMode = v; renderConsoleGrid(); } });
    bindSeg("amxGroupSelect", (v) => { state.amxGroup = Number(v); });

    bindSeg("masterBusSelect", (v) => { state.masterBus = v; });
    bindSeg("lufsPresetSelect", (v) => {
      const map = { stream: [-14.0, -1.0], ebu: [-23.0, -1.0], atsc: [-24.0, -2.0], podcast: [-16.0, -1.0] };
      [state.targetLufs, state.ceilingTp] = map[v];
      $("rngLimCeil").value = state.ceilingTp; $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`;
      $("lufsTargetBadge").textContent = `Ціль: ${state.targetLufs.toFixed(1)} LUFS / ${state.ceilingTp.toFixed(1)} dBTP`;
      drawLufsHistory();
    });
    $("btnResetLufs").addEventListener("click", () => { state.lufsHistory = state.lufsHistory.map(() => state.targetLufs); drawLufsHistory(); });
    $("rngLimCeil").addEventListener("input", (e) => { state.ceilingTp = Number(e.target.value); $("valLimCeil").textContent = `${state.ceilingTp.toFixed(1)} dBTP`; });
    $("rngLimDrive").addEventListener("input", (e) => { state.limDrive = Number(e.target.value); $("valLimDrive").textContent = `+${state.limDrive.toFixed(1)} дБ`; });
    $("rngAvDelay").addEventListener("input", (e) => { state.avDelayMs = Number(e.target.value); $("valAvDelay").textContent = `${state.avDelayMs} мс`; });
    bindSeg("recFormatSelect", () => {});
    bindSeg("sysRateSelect", () => {});
    bindSeg("sysClockSelect", () => {});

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
  syncRecordingIndicators();
  renderConsoleGrid();
  renderAutomixAndFx();
  applyModularLayout();
  syncDspInspector();
  initEvents();
  requestAnimationFrame(tick);
  if (isLocal) pollReload();
})();
