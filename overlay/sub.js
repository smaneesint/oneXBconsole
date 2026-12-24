// Sub-screens for the quick-settings overlay (Display, RGB, Overlay, Gyroscope, Fan presets, Sound, Turbo,
// Fridge, Game trainer, Presets, Battery care, Settings, HandyKit and the "software missing" dialogs).
// OneXConsole's main process is unchanged: it sizes the window and sends "show" with the screen's data;
// each screen sends back the same messages the stock screens sent.
'use strict';
(function () {
  const ipc = (typeof require === 'function') ? require('electron').ipcRenderer : window.__qsFakeIpc;
  const panel = document.getElementById('panel');

  // ---------------------------------------------------------------- tiny DOM helper
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const ICON = {
    back: '<path d="M15 6l-6 6 6 6"/>', chev: '<path d="M9 6l6 6-6 6"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    desk: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    min: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 15h8"/>',
    close: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9.5 9.5l5 5M14.5 9.5l-5 5"/>',
    power: '<path d="M12 3v8"/><path d="M6.5 7a7 7 0 1 0 11 0"/>',
    vib: '<rect x="8" y="4" width="8" height="16" rx="2"/><path d="M4.5 8v8M19.5 8v8"/>',
    kb: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    eject: '<path d="M12 5l7 8H5z"/><path d="M5 18h14"/>',
    gamepad: '<path d="M8 6h8c2.6 0 4.2 1.4 4.8 4l1.2 5.2c.5 2.1-.6 3.8-2.4 3.8-1.2 0-2.1-.6-2.9-1.6L15.2 15.5H8.8L7.3 17.4C6.5 18.4 5.6 19 4.4 19 2.6 19 1.5 17.3 2 15.2L3.2 10C3.8 7.4 5.4 6 8 6z"/><path d="M8.2 8.9v3.8M6.3 10.8h3.8M14.6 12h.01M17 9.8h.01"/>',
    joycon: '<path d="M10 3H7.5A4.5 4.5 0 0 0 3 7.5v9A4.5 4.5 0 0 0 7.5 21H10z"/><circle cx="6.6" cy="8.6" r="1.1"/><path d="M6.6 14.8h.01"/><path d="M14 3h2.5A4.5 4.5 0 0 1 21 7.5v9a4.5 4.5 0 0 1-4.5 4.5H14z"/><circle cx="17.4" cy="15.4" r="1.1"/><path d="M17.4 9.2h.01"/>',
    joyset: '<path d="M10 3H7.5A4.5 4.5 0 0 0 3 7.5v9A4.5 4.5 0 0 0 7.5 21H10z"/><circle cx="6.6" cy="8.6" r="1.1"/><path d="M6.6 14.8h.01"/><path d="M14 8h3M14 16h.5M19.5 16h3"/><circle cx="19.5" cy="8" r="2.5"/><circle cx="17" cy="16" r="2.5"/>',
    down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    rec: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5" fill="currentColor"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    touch: '<path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V11M12 10.5a1.5 1.5 0 0 1 3 0V12M15 11.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-.5a6 6 0 0 1-5-2.7L4 15a1.5 1.5 0 0 1 2.5-1.6L9 16"/>',
    tv: '<rect x="2" y="5" width="20" height="13" rx="2"/><path d="M8 21h8"/><path d="M9 11.5h3M10.5 10v3M14.5 11h.01M16 12.5h.01"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    chart: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 15l3-4 3 2 4-5"/>',
    stack: '<rect x="3" y="8" width="13" height="11" rx="2"/><path d="M7 5h12a2 2 0 0 1 2 2v9"/>',
    chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
    sliders: '<path d="M4 6h9M19 6h1M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
    crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
    images: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M21 16l-5-5-8 8"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    nausea: '<circle cx="12" cy="12" r="9"/><path d="M8 10h.01M16 10h.01M8 15c1.5-1 2.5 1 4 0s2.5 1 4 0"/>'
  };
  function icon(name, size = 20, sw = 1.6) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', sw);
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[name] || ''; return s;
  }

  // ---------------------------------------------------------------- IPC helpers
  function send(ch, ...args) { if (ipc) ipc.send(ch, ...args); }
  function sendSync(ch, ...args) { try { return ipc ? ipc.sendSync(ch, ...args) : undefined; } catch (e) { console.error(e); return undefined; } }
  async function invoke(ch, ...args) { try { return ipc ? await ipc.invoke(ch, ...args) : undefined; } catch (e) { console.error(e); return undefined; } }
  const timers = {};
  function later(key, ms, fn) { clearTimeout(timers[key]); timers[key] = setTimeout(fn, ms); }

  // ---------------------------------------------------------------- sounds (the app's own files)
  const SOUNDS = { confirm: '../media/confirm.e2a0908a.mp3', cancel: '../media/cancel.f44a59b4.mp3', move: '../media/move.1a47d56a.mp3', hitwall: '../media/hitwall.11e04a8e.mp3' };
  let muted = false;
  function play(n) { if (muted || !SOUNDS[n]) return; try { const a = new Audio(SOUNDS[n]); a.volume = 0.6; a.play().catch(() => {}); } catch (e) { /* none */ } }

  // ---------------------------------------------------------------- scaling: designed at 960 px height
  let zoom = 1;
  // The "software missing" dialogs are wide and short, so they scale by width (designed 560 px wide).
  function fit() { zoom = document.body.classList.contains('dialog') ? window.innerWidth / 560 : window.innerHeight / 960; document.body.style.zoom = String(zoom); }
  window.addEventListener('resize', fit); fit();

  // ---------------------------------------------------------------- building blocks
  const UI = {
    header(title, onBack, right) {
      return h('div', { class: 'head' },
        h('button', { class: 'btn back nav', 'aria-label': 'Back', 'data-k': 'back', onclick: onBack }, icon('back', 18, 1.8)),
        h('h1', null, title), right || null);
    },
    section(label, ...kids) { return h('div', { class: 'section' }, label ? (typeof label === 'string' ? h('div', { class: 'label' }, label) : label) : null, kids); },
    label(text, val) { return h('div', { class: 'label' }, text, val != null ? h('span', { class: 'val' }, val) : null); },
    hint(text, warn) { return h('p', { class: 'hint' + (warn ? ' warn' : '') }, text); },
    rule() { return h('div', { class: 'rule' }); },
    switchEl(k, on, name, onChange, disabled) {
      return h('button', { class: 'switch nav', role: 'switch', 'aria-checked': on ? 'true' : 'false', 'aria-label': name, 'data-k': k, disabled,
        onclick: () => onChange(!on) });
    },
    // A row with a name, optional description and a switch on the right. A on the row toggles it.
    toggle(k, name, on, onChange, opts = {}) {
      return h('div', { class: 'row' },
        h('div', { class: 'txt' }, h('div', { class: 't1' }, name), opts.sub ? h('div', { class: 't2' }, opts.sub) : null),
        opts.state === false ? null : h('span', { class: 'st' }, on ? (opts.onText || 'On') : (opts.offText || 'Off')),
        UI.switchEl(k, on, name, onChange, opts.disabled));
    },
    // Slider. onInput runs while moving; onChange after the value settles.
    slider(k, name, o) {
      const lo = Number(o.min), hi = Number(o.max), v = Number(o.value);
      const fmt = o.fmt || (x => String(x));
      const valEl = h('span', { class: 'val' }, fmt(v));
      const input = h('input', { class: 'xr nav', type: 'range', min: lo, max: hi, step: o.step || 1, value: v, 'aria-label': name, 'data-k': k, disabled: o.disabled });
      const paint = (x) => { input.style.setProperty('--p', ((x - lo) / (hi - lo || 1) * 100) + '%'); input.style.setProperty('--f', (x - lo) / (hi - lo || 1)); valEl.textContent = fmt(x); };
      paint(v);
      let last = v;
      input.__set = (x) => { if (o.snap) x = o.snap(x, last); x = Math.min(hi, Math.max(lo, x)); input.value = x; last = Number(input.value); paint(last); fire(); };
      input.__step = Number(o.keyStep || o.step || 1);
      const fire = () => { const x = Number(input.value); if (o.onInput) o.onInput(x); later('sl:' + k, o.delay == null ? 350 : o.delay, () => o.onChange && o.onChange(Number(input.value))); };
      input.addEventListener('input', () => { if (o.snap) input.value = o.snap(Number(input.value), last); last = Number(input.value); paint(last); fire(); });
      return h('div', { class: 'section', style: 'gap: 6px' },
        h('div', { class: 'label' }, name, valEl), input,
        o.ticks ? h('div', { class: 'ticks' }, o.ticks.map(t => h('span', null, t))) : null);
    },
    // Group of mutually exclusive buttons. opts: [{label, value, disabled}]
    seg(k, opts, value, onPick, cols, height) {
      return h('div', { class: 'grid', role: 'radiogroup', style: `grid-template-columns: repeat(${cols || opts.length}, minmax(0, 1fr))` },
        opts.map((o, i) => h('button', {
          class: 'btn nav' + (o.value === value ? ' on' : ''), role: 'radio', 'aria-checked': o.value === value ? 'true' : 'false',
          'data-k': k + ':' + i, disabled: o.disabled, style: height ? `min-height: ${height}px` : null,
          onclick: () => onPick(o.value)
        }, o.label)));
    },
    // Vertical list of choices with a check on the selected one.
    list(k, opts, value, onPick, height) {
      return h('div', { class: 'section', role: 'radiogroup', style: 'gap: 6px' },
        opts.map((o, i) => h('button', {
          class: 'btn left nav' + (o.value === value ? ' on' : ''), role: 'radio', 'aria-checked': o.value === value ? 'true' : 'false',
          'data-k': k + ':' + i, style: height ? `min-height: ${height}px` : null, disabled: o.disabled, onclick: () => onPick(o.value)
        }, h('span', null, o.label), o.value === value ? icon('check', 18, 2) : (o.chev ? icon('chev', 16, 1.8) : null))));
    },
    button(k, label, onClick, opts = {}) {
      return h('button', { class: 'btn nav' + (opts.on ? ' on' : '') + (opts.sm ? ' sm' : ''), 'data-k': k, disabled: opts.disabled,
        style: opts.style, 'aria-label': opts.aria, onclick: onClick }, opts.icon ? icon(opts.icon, 18) : null, label);
    },
    tabs(names, sel, onPick) {
      return h('div', { class: 'tabs', role: 'tablist' }, h('span', { class: 'glyph' }, 'LB'),
        names.map((n, i) => h('button', { class: 'tab' + (i === sel ? ' sel' : ''), role: 'tab', 'aria-selected': i === sel ? 'true' : 'false', onclick: () => onPick(i) }, n)),
        h('span', { class: 'spacer' }), h('span', { class: 'glyph' }, 'RB'));
    },
    foot(extra) {
      const items = [['A', 'Select'], ['B', 'Back']].concat(extra || []);
      return h('div', { class: 'foot' }, items.map(([g, t]) => h('span', null, h('span', { class: 'bg' + (g.length > 1 ? ' wide' : '') }, g), t)));
    },
    tile(k, name, sub, ic, onClick, opts = {}) {
      return h('div', { class: 'cell' },
        h('button', { class: 'btn nav' + (opts.on ? ' on' : ''), 'aria-label': name, 'data-k': k, onclick: onClick, disabled: opts.disabled }, icon(ic), opts.chev ? icon('chev', 16, 1.8) : null),
        h('div', { class: 'name' }, name), sub ? h('div', { class: 'sub' }, sub) : null);
    }
  };

  // ---------------------------------------------------------------- views, dialogs and focus
  // A view: { build() -> [elements], onBack(), onTab(dir) }. Screens push views; nested panels push more.
  let stack = [], modal = null, focused = null, active = false, toastTimer = null;

  function topEl() { return modal ? modal.el : (stack.length ? stack[stack.length - 1].el : null); }
  function render(view, keepFocus) {
    const key = keepFocus && focused && focused.dataset ? focused.dataset.k : null;
    const oldScroll = view.el && view.el.querySelector('.scroll') ? view.el.querySelector('.scroll').scrollTop : 0;
    const el = h('div', { class: 'view' }, view.build());
    if (view.el) view.el.replaceWith(el); else panel.append(el);
    view.el = el;
    const sc = el.querySelector('.scroll'); if (sc && keepFocus) sc.scrollTop = oldScroll;
    if (view === stack[stack.length - 1] && !modal) {
      const again = key ? el.querySelector(`[data-k="${CSS.escape(key)}"]`) : null;
      // A slider that was selected stays selected when the screen redraws (its value settling can redraw it).
      const keepAdjust = adjusting && again && again.type === 'range' && adjusting.dataset.k === key ? adjustFrom : null;
      setFocus(again && visible(again) ? again : firstNav(el, true));
      if (keepAdjust != null && focused === again) { adjusting = again; adjustFrom = keepAdjust; again.classList.add('adjust'); adjustHints(true); }
    }
  }
  function refresh() { const v = stack[stack.length - 1]; if (v) render(v, true); }
  function pushView(view) {
    if (stack.length) stack[stack.length - 1].el.hidden = true;
    stack.push(view); render(view, false);
  }
  function popView() {
    if (stack.length <= 1) return false;
    const v = stack.pop(); v.el.remove(); if (v.onClose) v.onClose();
    const top = stack[stack.length - 1]; top.el.hidden = false; render(top, true);
    if (top.focusKey) { const el = top.el.querySelector(`[data-k="${CSS.escape(top.focusKey)}"]`); if (el) setFocus(el); }
    return true;
  }
  function clearViews() { stopAdjust(); stack.forEach(v => { if (v.el) v.el.remove(); if (v.onClose) try { v.onClose(); } catch (e) { /* none */ } }); stack = []; closeModal(); }

  // Confirm dialog: resolves true / false.
  function confirmBox(message, okText, cancelText) {
    return new Promise(resolve => {
      const done = (v) => { closeModal(); resolve(v); };
      const box = h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true' },
        h('div', { class: 'msg' }, message),
        h('div', { class: 'acts' },
          h('button', { class: 'btn nav', 'data-k': 'm:cancel', onclick: () => done(false) }, cancelText || 'Cancel'),
          h('button', { class: 'btn on nav', 'data-k': 'm:ok', onclick: () => done(true) }, okText || 'Confirm')));
      openModal(h('div', { class: 'modal' }, box), () => done(false));
    });
  }
  // Menu: choose one of several options in a dialog. Resolves the chosen value or undefined.
  function chooseBox(title, opts, value) {
    return new Promise(resolve => {
      const done = (v) => { closeModal(); resolve(v); };
      const box = h('div', { class: 'box', role: 'dialog', 'aria-modal': 'true' }, h('div', { class: 'label' }, title),
        h('div', { class: 'scroll', style: 'max-height: 520px' }, UI.list('m', opts, value, (v) => done(v))));
      openModal(h('div', { class: 'modal' }, box), () => done(undefined));
    });
  }
  function openModal(el, onB) {
    closeModal(); modal = { el, onB, prevFocus: focused }; panel.append(el);
    setFocus(el.querySelector('.btn.on.nav') || firstNav(el, true));
  }
  function closeModal() {
    if (!modal) return; const m = modal; modal = null; m.el.remove();
    if (m.prevFocus && document.body.contains(m.prevFocus)) setFocus(m.prevFocus); else { const t = topEl(); if (t) setFocus(firstNav(t)); }
  }
  function toast(text) {
    if (!text) return;
    panel.querySelectorAll('.toast').forEach(x => x.remove());
    const t = h('div', { class: 'toast', role: 'status' }, text); panel.append(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.remove(), 2600);
  }

  const visible = (el) => el.offsetParent !== null && !el.disabled;
  function navItems(root) { return Array.from((root || topEl() || panel).querySelectorAll('.nav')).filter(visible); }
  function firstNav(root, skipBack) {
    const items = navItems(root);
    return (skipBack ? items.find(e => e.dataset.k !== 'back') : null) || items[0] || null;
  }
  // A slider moves only while selected: A selects it (square frame on the handle), then left/right adjust it.
  // A or up/down keep the value; B puts back the value from before A. The hints at the bottom say so meanwhile.
  let adjusting = null, adjustFrom = null;
  function adjustHints(on) {
    panel.querySelectorAll('.foot').forEach((f) => {
      if (on) { if (!f.__orig) f.__orig = Array.from(f.childNodes); f.replaceChildren(...[['◀▶', 'Adjust'], ['A', 'Done'], ['B', 'Cancel']].map(([g, t]) => h('span', null, h('span', { class: 'bg' + (g.length > 1 ? ' wide' : '') }, g), t))); }
      else if (f.__orig) { f.replaceChildren(...f.__orig); f.__orig = null; }
    });
  }
  function stopAdjust() { if (adjusting) adjusting.classList.remove('adjust'); adjusting = null; adjustFrom = null; adjustHints(false); }
  function setFocus(el) {
    if (adjusting && el !== adjusting) stopAdjust();
    if (focused) focused.classList.remove('focus');
    focused = el || null;
    if (focused) { focused.classList.add('focus'); focused.scrollIntoView({ block: 'nearest' }); }
  }
  function move(dir) {
    const items = navItems();
    if (!focused || !items.includes(focused)) { setFocus(items[0]); return; }
    const a = focused.getBoundingClientRect();
    let best = null, bestScore = Infinity;
    for (const el of items) {
      if (el === focused) continue;
      const b = el.getBoundingClientRect();
      const xGap = Math.max(0, b.left - a.right, a.left - b.right), yGap = Math.max(0, b.top - a.bottom, a.top - b.bottom);
      const dy = (b.top + b.height / 2) - (a.top + a.height / 2);
      let main, cross;
      if (dir === 'up') { if (b.bottom > a.top + 2) continue; main = a.top - b.bottom; cross = xGap; }
      if (dir === 'down') { if (b.top < a.bottom - 2) continue; main = b.top - a.bottom; cross = xGap; }
      if (dir === 'left') { if (b.right > a.left + 2 || yGap > 0) continue; main = a.left - b.right; cross = Math.abs(dy); }
      if (dir === 'right') { if (b.left < a.right - 2 || yGap > 0) continue; main = b.left - a.right; cross = Math.abs(dy); }
      const score = main + cross * 3;
      if (score < bestScore) { bestScore = score; best = el; }
    }
    if (best) { setFocus(best); play('move'); } else play('hitwall');
  }
  function direction(dir) {
    // Left/right change a slider only while it is selected (A); otherwise they move the focus, e.g. to the > beside volume.
    if (focused && focused.type === 'range' && adjusting === focused && (dir === 'left' || dir === 'right')) {
      focused.__set(Number(focused.value) + (dir === 'right' ? focused.__step : -focused.__step)); return;
    }
    if (adjusting) stopAdjust();
    move(dir);
  }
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
  function back() {
    play('cancel');
    if (modal) { modal.onB(); return; }
    const v = stack[stack.length - 1];
    if (v && v.onBack) v.onBack(); else if (!popView()) closeScreen();
  }

  const EV = { A: 2300, B: 2301, X: 2302, Y: 2303, LB: 2304, RB: 2306 };
  const DIR_PRESS = { 2400: 'up', 2401: 'down', 2402: 'left', 2403: 'right', 2501: 'up', 2502: 'down', 2503: 'left', 2504: 'right', 2506: 'up', 2507: 'down', 2508: 'left', 2509: 'right' };
  const DIR_RELEASE = new Set([2404, 2405, 2406, 2407, 2500, 2505]);
  function onHandled(ev) {
    if (!ev || !active) return;
    const t = ev.type;
    if (DIR_PRESS[t]) return pressDir(DIR_PRESS[t]);
    if (DIR_RELEASE.has(t)) return releaseDir();
    if (t === EV.A) {
      if (!focused) return;
      if (focused.type === 'range') {
        if (focused.disabled) return;
        stopHold(); play('confirm');
        if (adjusting === focused) stopAdjust(); else { adjusting = focused; adjustFrom = Number(focused.value); focused.classList.add('adjust'); adjustHints(true); }
        return;
      }
      play('confirm'); focused.click(); return;
    }
    if (t === EV.B) {
      stopHold();
      if (adjusting) { const el = adjusting, v = adjustFrom; stopAdjust(); play('cancel'); if (v != null && v !== Number(el.value)) el.__set(v); return; }
      return back();
    }
    if ((t === EV.LB || t === EV.RB) && !modal) {
      const v = stack[stack.length - 1]; if (v && v.onTab) { play('move'); v.onTab(t === EV.RB ? 1 : -1); }
    }
  }
  // A on a whole row toggles its switch: make rows clickable when touched too.
  panel.addEventListener('click', (e) => {
    const row = e.target.closest('.row');
    if (row && !e.target.closest('button')) { const sw = row.querySelector('.switch'); if (sw) sw.click(); }
  });

  // ---------------------------------------------------------------- screens
  const SCREENS = {};           // key -> function(payload) that pushes its first view
  let current = null;           // { key, close() }
  function closeScreen() { if (current && current.close) current.close(); }

  function show(payload) {
    clearViews();
    const key = String(payload && payload.contentKey || '').replace(/^qsSecondaryWindow:content:/i, '');
    const make = SCREENS[key];
    current = { key };
    document.body.classList.toggle('dialog', /Software$/.test(key)); fit();
    if (!make) { console.warn('gx: no screen for', key); return; }
    make(payload || {}, current);
    active = true; document.body.classList.remove('out');
  }

  window.__gxSub = { h, UI, icon, send, sendSync, invoke, later, pushView, popView, refresh, render, confirmBox, chooseBox, toast, SCREENS, setFocus, get stack() { return stack; }, play };

  if (ipc) {
    ipc.on('show', (e, dur, payload) => show(payload));
    ipc.on('hide', () => { active = false; stopHold(); stopAdjust(); document.body.classList.add('out'); setTimeout(() => { if (!active) clearViews(); }, 320); });
    ipc.on('HANDLED', (e, ev) => onHandled(ev));
    ipc.on('globalOperateMute', (e, m) => { muted = !!m; });
    // Pushes for individual screens are registered by the screens (see sub-screens.js) through window.__gxSub.on.
  }
  const listeners = {};
  window.__gxSub.on = function (ch, fn) {
    if (!listeners[ch]) { listeners[ch] = []; if (ipc) ipc.on(ch, (e, ...a) => listeners[ch].forEach(f => { try { f(...a); } catch (err) { console.error(err); } })); }
    listeners[ch].push(fn);
  };
})();
