// Quick settings overlay for OneXConsole: our own replacement for the stock quick-settings screen.
// It runs in the same window and talks to OneXConsole's main process with the same messages the stock screen used.
'use strict';
(function () {
  // In the app the window has Node integration; in a plain browser (for previewing) window.__qsFakeIpc stands in.
  const ipc = (typeof require === 'function') ? require('electron').ipcRenderer : window.__qsFakeIpc;
  const $ = (id) => document.getElementById(id);

  // Controller event codes sent by the main process in "HANDLED" messages.
  const EV = {
    A: 2300, B: 2301, X: 2302, Y: 2303, LB: 2304, RB: 2306,
    UP: 2400, DOWN: 2401, LEFT: 2402, RIGHT: 2403, UP_R: 2404, DOWN_R: 2405, LEFT_R: 2406, RIGHT_R: 2407,
    R_REL: 2500, R_UP: 2501, R_DOWN: 2502, R_LEFT: 2503, R_RIGHT: 2504,
    D4_REL: 2505, D4_UP: 2506, D4_DOWN: 2507, D4_LEFT: 2508, D4_RIGHT: 2509
  };
  const DIR_PRESS = { [EV.UP]: 'up', [EV.DOWN]: 'down', [EV.LEFT]: 'left', [EV.RIGHT]: 'right',
    [EV.R_UP]: 'up', [EV.R_DOWN]: 'down', [EV.R_LEFT]: 'left', [EV.R_RIGHT]: 'right',
    [EV.D4_UP]: 'up', [EV.D4_DOWN]: 'down', [EV.D4_LEFT]: 'left', [EV.D4_RIGHT]: 'right' };
  const DIR_RELEASE = new Set([EV.UP_R, EV.DOWN_R, EV.LEFT_R, EV.RIGHT_R, EV.R_REL, EV.D4_REL]);

  const S = {
    supportFunc: {}, tdp: 15, minTdp: 3, maxTdp: 40, fanMode: 0, fanSpeed: null, temperatureDetail: '',
    vibration: 0, brightness: 50, volume: 50, rgbEnable: false, isOneKeyOn: false, osdType: 1,
    cpuBoost: false, gyroEnable: false, gyroControllerMode: '', gyroTriggerMode: '',
    fridgeSuspendingCount: 0, trainerUsing: false, trainerName: null, gamePresetTitle: null,
    chargeLimit: 100, byPassPowerMode: 0, resolution: null, tffMode: 0, supportTdpFollowFramerate: false,
    intelPnPPowerMode: false, intelPnPPowerOEMVar: 1, qcIcon: null, isFxSoundRunning: false, soundDetail: '',
    muted: false, battery: null, charging: false
  };
  let lastUserChange = 0; // the app's periodic refresh must not undo a value the user is changing

  // ---------- sounds (the app's own sound files) ----------
  const SOUNDS = { confirm: '../media/confirm.e2a0908a.mp3', cancel: '../media/cancel.f44a59b4.mp3',
    move: '../media/move.1a47d56a.mp3', hitwall: '../media/hitwall.11e04a8e.mp3',
    sys1: '../media/sys1.35a5918b.mp3', sys2: '../media/sys2.64919494.mp3', sys3: '../media/sys3.f37a39f9.mp3',
    mouse_simulate_start: '../media/mouse_simulate_start.df191d25.mp3', mouse_simulate_stop: '../media/mouse_simulate_stop.c48c2cdf.mp3' };
  function play(name, force) {
    if (S.muted && !force) return;
    const src = SOUNDS[name]; if (!src) return;
    try { const a = new Audio(src); a.volume = 0.6; a.play().catch(() => {}); } catch (e) { /* no audio */ }
  }

  function send(channel, value) {
    if (!ipc) return;
    if (arguments.length > 1) ipc.send(channel, value); else ipc.send(channel);
  }

  // ---------- scaling: the window is 10:16 at full screen height ----------
  function fit() { document.body.style.zoom = String(window.innerHeight / 960); }
  window.addEventListener('resize', fit); fit();

  // ---------- rendering ----------
  const pct = (v, lo, hi) => (hi > lo ? ((v - lo) / (hi - lo) * 100) : 0) + '%';
  function setSlider(el, v) { el.value = v; el.style.setProperty('--p', pct(Number(el.value), Number(el.min), Number(el.max))); el.style.setProperty('--f', (Number(el.value) - Number(el.min)) / ((Number(el.max) - Number(el.min)) || 1)); }
  const VIB = ['Off', 'Light', 'Level 2', 'Level 3', 'Level 4', 'Strong'];

  function render() {
    const sf = S.supportFunc || {};
    const show = { brightness: sf.brightness !== false, volume: sf.volume !== false, fan: !!sf.fan, vibration: !!sf.vibration,
      resolution: sf.resolution !== false, rgb: !!sf.rgb, cpuPower: !!sf.cpuPower, enableGyro: !!sf.enableGyro, fridge: !!sf.fridge,
      enableTrainer: !!sf.enableTrainer, enableGamePresets: !!sf.enableGamePresets, enableBatteryProtection: !!sf.enableBatteryProtection };
    document.querySelectorAll('[data-show]').forEach(el => { el.hidden = !show[el.dataset.show]; });

    setSlider($('brightness'), S.brightness); $('brightnessVal').textContent = S.brightness;
    setSlider($('volume'), S.volume); $('volumeVal').textContent = S.volume;

    const tdp = $('tdp');
    if (S.intelPnPPowerMode) {
      tdp.min = 1; tdp.max = 3; setSlider(tdp, S.intelPnPPowerOEMVar);
      $('powerTitle').textContent = 'Power mode'; $('tdpVal').textContent = ['', 'Quiet', 'Balanced', 'Performance'][S.intelPnPPowerOEMVar] || '';
      $('tdpTicks').innerHTML = '<span>Quiet</span><span>Balanced</span><span>Performance</span>';
    } else {
      tdp.min = S.minTdp; tdp.max = S.maxTdp; setSlider(tdp, S.tdp);
      $('powerTitle').textContent = 'Power limit'; $('tdpVal').textContent = S.tdp + ' W';
      const lo = Number(S.minTdp), hi = Number(S.maxTdp), ticks = [];
      for (let i = 0; i < 5; i++) ticks.push('<span>' + Math.round(lo + (hi - lo) * i / 4) + ' W</span>');
      $('tdpTicks').innerHTML = ticks.join('');
    }
    $('tffChip').hidden = !(S.supportTdpFollowFramerate && S.tffMode === 2);
    renderCharger();

    document.querySelectorAll('[data-fan]').forEach(b => {
      const on = Number(b.dataset.fan) === Number(S.fanMode);
      b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on));
    });
    const unit = sf.fanUnit || '';
    $('fanInfo').textContent = [S.fanSpeed != null ? S.fanSpeed + unit : '', S.temperatureDetail || ''].filter(Boolean).join(' · ');

    setSlider($('vibration'), S.vibration); $('vibVal').textContent = VIB[S.vibration] || '';

    $('resSub').textContent = S.resolution ? S.resolution.w + '×' + S.resolution.h : '';
    $('rgbTile').classList.toggle('on', !!S.rgbEnable); $('rgbSub').textContent = S.rgbEnable ? 'On' : 'Off';
    $('osdTile').classList.toggle('on', !!S.isOneKeyOn);
    $('osdSub').textContent = S.isOneKeyOn ? (S.osdType === 2 ? 'In games' : 'Always') : 'Off';
    $('turboTile').classList.toggle('on', !!S.cpuBoost); $('turboSub').textContent = S.cpuBoost ? 'On' : 'Off';
    $('gyroTile').classList.toggle('on', !!S.gyroEnable);
    $('gyroSub').textContent = S.gyroEnable ? (S.gyroControllerMode === 'DS4' ? 'DS4' : [S.gyroControllerMode, S.gyroTriggerMode].filter(Boolean).join(' · ') || 'On') : 'Off';
    $('fridgeTile').classList.toggle('on', S.fridgeSuspendingCount > 0);
    $('fridgeSub').textContent = S.fridgeSuspendingCount > 0 ? S.fridgeSuspendingCount + ' frozen' : 'Nothing frozen';
    $('trainerTile').classList.toggle('on', !!S.trainerUsing);
    $('trainerSub').textContent = S.trainerUsing ? (S.trainerName || 'On') : 'Off';
    $('presetSub').textContent = S.gamePresetTitle || 'None active';
    $('battTile').classList.toggle('on', S.byPassPowerMode > 0 || S.chargeLimit < 100);
    $('battSub').textContent = S.byPassPowerMode > 0 ? 'Bypass charging' : (S.chargeLimit < 100 ? 'Limit ' + S.chargeLimit + '%' : 'Normal');
    renderStatus();
  }

  // qcIcon is the app's power-source icon name (set for every power state, not only fast chargers).
  // Charger names show only while plugged in, since the value can outlive the charger. (On Windows, Chromium's
  // battery "charging" means "on AC power", so it stays true at 100% or at a charge limit.) The two
  // battery states (they lower the power limit) show whatever the plug state.
  const CHARGER = { icon_power_typec65: '65 W charger', icon_power_typec100: '100 W charger', icon_power_typec140: '140 W charger', icon_power_dcin: 'DC charger' };
  const LIMITED = { icon_power_battery_low: 'Low battery', icon_power_battery_overheat: 'Battery hot' };
  function renderCharger() {
    const text = LIMITED[S.qcIcon] || (S.charging ? CHARGER[S.qcIcon] : null);
    $('chargerChip').hidden = !text;
    if (text) $('chargerChip').textContent = text;
  }

  function renderStatus() {
    const d = new Date();
    $('clock').textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    $('wifi').classList.toggle('off', !navigator.onLine);
    $('wifi').setAttribute('aria-label', navigator.onLine ? 'Online' : 'Offline');
    if (S.battery != null) {
      $('battPct').textContent = S.battery + '%';
      $('battFill').setAttribute('width', String(Math.max(1, 17 * S.battery / 100)));
    }
    $('battBolt').toggleAttribute('hidden', !S.charging); // SVG elements have no .hidden property
    $('battFill').style.fill = S.charging ? '#3fb950' : '';
    $('battPct').parentElement.setAttribute('aria-label', 'Battery ' + (S.battery != null ? S.battery + '%' : 'level unknown') + (S.charging ? ', plugged in' : ''));
    renderCharger();
  }
  setInterval(renderStatus, 10000);
  if (navigator.getBattery) {
    navigator.getBattery().then(b => {
      const upd = () => { S.battery = Math.round(b.level * 100); S.charging = b.charging; renderStatus(); };
      upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd);
    }).catch(() => {});
  }

  // ---------- value changes (debounced like the stock screen) ----------
  const timers = {};
  function later(key, ms, fn) { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms); }
  function changeValue(id, v, fromKey) {
    lastUserChange = Date.now();
    if (id === 'brightness') { S.brightness = clamp(v, 0, 100); later(id, 200, () => send('brightnessChanging', S.brightness)); }
    if (id === 'volume') { S.volume = clamp(v, 0, 100); later(id, 200, () => send('volumeChanging', S.volume)); }
    if (id === 'vibration') { S.vibration = clamp(v, 0, 5); later(id, fromKey ? 1000 : 300, () => send('vibrationChanged', S.vibration)); }
    if (id === 'tdp') {
      if (S.intelPnPPowerMode) { S.intelPnPPowerOEMVar = clamp(v, 1, 3); later(id, 500, () => send('intelPnPPowerOEMVarChanged', S.intelPnPPowerOEMVar)); }
      else { S.tdp = clamp(v, S.minTdp, S.maxTdp); later(id, 500, () => send('tdpChanged', S.tdp)); }
    }
    render();
  }
  const clamp = (v, lo, hi) => Math.min(Number(hi), Math.max(Number(lo), Math.round(Number(v))));
  ['brightness', 'volume', 'vibration', 'tdp'].forEach(id => {
    $(id).addEventListener('input', e => changeValue(id, e.target.value, false));
  });
  const STEP = { brightness: 5, volume: 5, vibration: 1, tdp: 1 };

  // ---------- actions ----------
  function setFan(m) { S.fanMode = m; lastUserChange = Date.now(); render(); later('fan', 300, () => send('fanModeChanged', S.fanMode)); }
  document.querySelectorAll('[data-fan]').forEach(b => b.addEventListener('click', () => setFan(Number(b.dataset.fan))));
  document.querySelectorAll('[data-send]').forEach(b => b.addEventListener('click', () => send(b.dataset.send)));
  $('rgbToggle').addEventListener('click', () => { S.rgbEnable = !S.rgbEnable; render(); send('setRGBEnable', S.rgbEnable); });
  $('rgbMore').addEventListener('click', () => send(S.apiMode === 'rog' ? 'showSelectRGBRogAura' : 'showSelectRGB'));
  $('osdToggle').addEventListener('click', () => { S.isOneKeyOn = !S.isOneKeyOn; render(); send('oneKeyRun', S.isOneKeyOn); });
  $('gyroToggle').addEventListener('click', () => { S.gyroEnable = !S.gyroEnable; render(); send('gyroSetGyroEnable', S.gyroEnable); });

  // Y on a control opens its extra options, as in the stock screen.
  const Y_ACTION = { volume: 'openSoundSetting', tdp: null, rgbToggle: null };
  function yAction(el) {
    if (!el) return;
    if (el.id === 'volume') return send('openSoundSetting');
    if (el.id === 'tdp' && S.supportTdpFollowFramerate) { S.tffMode = S.tffMode === 2 ? 0 : 2; render(); return send('tdpFollowFramerateChanged', S.tffMode); }
    if (el.dataset.fan != null) return send('openFanPreSetting');
    if (el.id === 'rgbToggle') return $('rgbMore').click();
    if (el.id === 'gyroToggle') return send('openGyroSetting');
    if (el.id === 'osdToggle') return send('openOneKeySetting');
  }
  void Y_ACTION;

  // ---------- controller navigation ----------
  let focused = null, active = false;
  const visibleNav = () => Array.from(document.querySelectorAll('.nav')).filter(el => el.offsetParent !== null);
  // A slider moves only while selected: A selects it (square frame on the handle), then left/right adjust it.
  // A or up/down keep the value; B puts back the value from before A.
  let adjusting = null, adjustFrom = null;
  function stopAdjust() { if (adjusting) adjusting.classList.remove('adjust'); adjusting = null; adjustFrom = null; }
  function sliderValue(el) { return el.id === 'tdp' ? (S.intelPnPPowerMode ? S.intelPnPPowerOEMVar : S.tdp) : Number(S[el.id]); }
  function setFocus(el) {
    if (adjusting && el !== adjusting) stopAdjust();
    if (focused) focused.classList.remove('focus');
    focused = el || null;
    if (focused) focused.classList.add('focus');
  }
  function center(r) { return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
  function move(dir) {
    const items = visibleNav();
    if (!focused || !items.includes(focused)) { setFocus(items[0]); return; }
    const a = focused.getBoundingClientRect(), ac = center(a);
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === focused) continue;
      const b = el.getBoundingClientRect(), bc = center(b);
      const dx = bc.x - ac.x, dy = bc.y - ac.y;
      // Distance along the move, plus how far the target sits off to the side (0 when they line up).
      const xGap = Math.max(0, b.left - a.right, a.left - b.right), yGap = Math.max(0, b.top - a.bottom, a.top - b.bottom);
      let main, cross;
      if (dir === 'up') { if (b.bottom > a.top + 2) continue; main = a.top - b.bottom; cross = xGap; }
      if (dir === 'down') { if (b.top < a.bottom - 2) continue; main = b.top - a.bottom; cross = xGap; }
      if (dir === 'left') { if (b.right > a.left + 2 || yGap > 0) continue; main = a.left - b.right; cross = Math.abs(dy); }
      if (dir === 'right') { if (b.left < a.right - 2 || yGap > 0) continue; main = b.left - a.right; cross = Math.abs(dy); }
      void dx;
      const score = main + cross * 3;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { setFocus(best); play('move'); } else play('hitwall');
  }
  function direction(dir) {
    // Left/right change a slider only while it is selected (A); otherwise they move the focus, e.g. to the > beside volume.
    if (focused && focused.type === 'range' && adjusting === focused && (dir === 'left' || dir === 'right')) {
      const id = focused.id, cur = Number(focused.value), step = STEP[id] || 1;
      changeValue(id, cur + (dir === 'right' ? step : -step), true);
      return;
    }
    if (adjusting) stopAdjust();
    move(dir);
  }
  // Holding a direction repeats it.
  let holdTimer = null;
  // After waking, the helper can send a press, release and press again within a few ms, and then no release
  // (seen in gx-debug: 2401, 2405, 2401 within 3 ms). So: a press that comes right after a release, or again
  // while the same direction is held, is a duplicate and is dropped; and holding repeats for a few seconds at
  // most without a release, so a lost release can't keep the focus or a slider moving.
  let held = null, heldAt = 0, lastRelAt = -1e9, lastRelDir = null;
  function pressDir(dir) {
    const now = performance.now();
    if (dir === lastRelDir && now - lastRelAt < 40) return;
    if (dir === held && now - heldAt < 80) return;
    held = dir; heldAt = now; startHold(dir);
  }
  function releaseDir() { lastRelDir = held; lastRelAt = performance.now(); held = null; stopHold(); }
  function startHold(dir) {
    stopHold(); direction(dir);
    const t0 = performance.now(), limit = adjusting ? 4000 : 2500;
    holdTimer = setTimeout(function rep() { if (performance.now() - t0 > limit) { held = null; return stopHold(); } direction(dir); holdTimer = setTimeout(rep, 110); }, 380);
  }
  function stopHold() { clearTimeout(holdTimer); holdTimer = null; }

  function onHandled(ev) {
    if (!ev || !active) return;
    const t = ev.type;
    if (DIR_PRESS[t]) return pressDir(DIR_PRESS[t]);
    if (DIR_RELEASE.has(t)) return releaseDir();
    if (t === EV.A) {
      if (!focused) return;
      if (focused.type !== 'range') { play('confirm'); focused.click(); return; }
      stopHold(); play('confirm');
      if (adjusting === focused) stopAdjust(); else { adjusting = focused; adjustFrom = sliderValue(focused); focused.classList.add('adjust'); }
      return;
    }
    if (t === EV.B) {
      stopHold();
      if (adjusting) { const el = adjusting, v = adjustFrom; stopAdjust(); play('cancel'); if (v != null && v !== sliderValue(el)) changeValue(el.id, v, true); return; }
      return send('quickSettingHide');
    }
    if (t === EV.Y) return yAction(focused);
    if (t === EV.LB || t === EV.RB) { // bumpers change the power limit from anywhere
      const step = t === EV.RB ? 1 : -1;
      return changeValue('tdp', (S.intelPnPPowerMode ? S.intelPnPPowerOEMVar : S.tdp) + step, true);
    }
  }

  // Touch or mouse: clicking outside the panel closes it, like the stock screen.
  document.addEventListener('mousedown', e => { if (!e.target.closest('#panel')) send('checkIfOtherWindowShowThenClose'); });

  // ---------- messages from the main process ----------
  if (ipc) {
    // Debug log (gx-debug-<date>.log): when the panel opens and the first controller event it gets.
    let logged = 0;
    const dbg = (m) => { try { ipc.send('gxKbLog', 'quick settings ' + m); } catch (e) { /* none */ } };
    ipc.on('HANDLED', (e, ev) => { if (logged++ < 1) dbg('first controller event ' + (ev && ev.type) + ' active=' + active); onHandled(ev); });
    ipc.on('show', () => {
      logged = 0; dbg('show');
      active = true; document.body.classList.remove('hiding'); fit(); play('confirm');
      if (!focused || focused.offsetParent === null) setFocus(visibleNav()[0]);
      render();
    });
    ipc.on('hide', (e, t, opt) => { active = false; stopHold(); stopAdjust(); document.body.classList.add('hiding'); if (!(opt && opt.quiet)) play('cancel'); });
    ipc.on('areaResume', () => { active = true; });
    ipc.on('PLAY_MUSIC', (e, m) => m && play(m.type, true));
    ipc.on('globalOperateMute', (e, m) => { S.muted = !!m; });
    ipc.on('showInit', (e, t, d) => { if (d && d.resolution) S.resolution = d.resolution; render(); });
    ipc.on('resolutionSelected', (e, r) => { if (r) S.resolution = r; active = true; render(); });
    ipc.on('rgbSelected', () => { active = true; });
    ipc.on('game:preset:selected', () => { active = true; });
    ipc.on('setIsOneKeyOn', (e, v) => { S.isOneKeyOn = !!v; render(); });
    ipc.on('initSettingEvent', (e, d) => {
      if (!d) return;
      const keys = ['supportFunc', 'minTdp', 'maxTdp', 'tdp', 'fanSpeed', 'fanMode', 'rgbEnable', 'cpuBoost', 'tffMode',
        'supportTdpFollowFramerate', 'gyroControllerMode', 'gyroTriggerMode', 'intelPnPPowerMode', 'intelPnPPowerOEMVar',
        'trainerUsing', 'osdType', 'chargeLimit', 'byPassPowerMode', 'apiMode', 'fridgeSuspendingCount'];
      keys.forEach(k => { if (d[k] != null) S[k] = d[k]; });
      if (d.qcIcon !== undefined) S.qcIcon = d.qcIcon; // null clears it
      if (d.vibrationLevel != null) S.vibration = d.vibrationLevel;
      if (d.gyroEnable != null) S.gyroEnable = d.gyroEnable;
      render();
    });
    ipc.on('setCurrentSetting', (e, d) => {
      if (!d) return;
      ['tdp', 'maxTdp', 'tffMode', 'supportTdpFollowFramerate', 'rgbEnable', 'cpuBoost', 'gyroEnable',
        'gyroControllerMode', 'gyroTriggerMode', 'intelPnPPowerOEMVar', 'trainerUsing', 'osdType', 'chargeLimit',
        'byPassPowerMode', 'fanMode', 'fridgeSuspendingCount'].forEach(k => { if (d[k] != null) S[k] = d[k]; });
      if (d.qcIcon !== undefined) S.qcIcon = d.qcIcon; // null clears it
      if ('trainerName' in d) S.trainerName = d.trainerName;
      if (d.gamePresetTitle !== undefined) S.gamePresetTitle = d.gamePresetTitle;
      if (S.supportFunc.brightness && d.brightness != null) S.brightness = d.brightness;
      if (S.supportFunc.volume && d.volume != null) S.volume = d.volume;
      if (d.vibrationLevel != null) S.vibration = d.vibrationLevel;
      render();
    });
    ipc.on('checkSettingEvent', (e, d) => {
      if (!d || (d.time && d.time <= lastUserChange + 3000)) return;
      if (d.tdp != null) S.tdp = d.tdp;
      if (d.volume != null) S.volume = d.volume;
      if (d.brightness != null) S.brightness = d.brightness;
      if (d.fanSpeed != null) S.fanSpeed = d.fanSpeed;
      S.isFxSoundRunning = !!d.isFxSoundRunning; S.soundDetail = d.soundDetail || '';
      S.temperatureDetail = d.temperatureDetail || '';
      render();
    });
  }
  render();
})();
