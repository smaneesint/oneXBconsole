// On-screen keyboard in the quick-settings style. OneXConsole's main process sizes and shows the window
// (it never takes focus, so keys go to the app in front). Keys are sent the same way as the stock keyboard:
// ipc "keyboardSendKey"(KeyName, 1 down | 2 up | 0 tap). Clipboard history comes from the "gxClip" handler
// that the patcher adds to the main process.
'use strict';
(function () {
  const ipc = (typeof require === 'function') ? require('electron').ipcRenderer : window.__kbFakeIpc;
  const root = document.getElementById('kb');

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const ICON = {
    back: '<path d="M21 5H9l-6 7 6 7h12z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>',
    enter: '<path d="M19 6v5a3 3 0 0 1-3 3H5"/><path d="M9 10l-4 4 4 4"/>',
    shift: '<path d="M12 4l8 8h-4.5v7h-7v-7H4z"/>',
    caps: '<path d="M12 4l8 8h-4.5v4h-7v-4H4z"/><path d="M8.5 20h7"/>',
    left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', up: '<path d="M6 15l6-6 6 6"/>', down: '<path d="M6 9l6 6 6-6"/>',
    win: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
    clip: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4.5V3h6v1.5M9 10h6M9 14h6M9 18h3"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    pin: '<path d="M9 4h6l-1 6 3 3H7l3-3z"/><path d="M12 16v5"/>'
  };
  function icon(name, size = 18) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('width', size); s.setAttribute('height', size); s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.7');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = ICON[name] || ''; return s;
  }
  const glyph = (g) => h('i', { class: 'g' + (g.length > 1 ? ' w' : '') }, g);

  function send(ch, ...a) { if (ipc) ipc.send(ch, ...a); }
  async function invoke(ch, ...a) { try { return ipc ? await ipc.invoke(ch, ...a) : undefined; } catch (e) { return undefined; } }
  const key = (name, mode) => send('keyboardSendKey', name, mode);

  // sounds: the app's own keyboard sounds
  const SOUNDS = { hit: '../media/keyboard_hit.39b743d8.mp3', enter: '../media/keyboard_enter.c5404fc1.mp3', space: '../media/keyboard_space.414e0a7e.mp3',
    move: '../media/keyboard_move.424344a7.mp3', cancel: '../media/cancel.f44a59b4.mp3', wall: '../media/hitwall.11e04a8e.mp3' };
  const audio = {};
  let muted = false;
  function play(n) {
    if (muted || !SOUNDS[n]) return;
    try { const a = audio[n] || (audio[n] = new Audio(SOUNDS[n])); a.volume = 0.6; a.currentTime = 0; a.play().catch(() => {}); } catch (e) { /* none */ }
  }

  // scale the 1200 x 441 design to the window (sizes 1-5 keep the same shape)
  function fit() { document.body.style.zoom = String(Math.min(window.innerWidth / 1200, window.innerHeight / 441) || 1); }
  window.addEventListener('resize', fit); fit();

  // ---------------------------------------------------------------- layout (WPF key names, as the stock keyboard sends)
  const C = (code, label, shift, o) => Object.assign({ code, label, shift, w: 1, type: 'char', repeat: true }, o || {});
  const M = (code, label, w, o) => Object.assign({ code, label, w, type: 'mod', repeat: false }, o || {});
  const L = (ch) => C(ch.toUpperCase(), ch, null, { letter: true });
  const ROWS = [
    [M('Escape', 'Esc', 1.3)].concat(Array.from({ length: 12 }, (_, i) => M('F' + (i + 1), 'F' + (i + 1), 1)), [M('Delete', 'Del', 1.3, { repeat: true })]),
    [C('OemTilde', '`', '~'), C('D1', '1', '!'), C('D2', '2', '@'), C('D3', '3', '#'), C('D4', '4', '$'), C('D5', '5', '%'), C('D6', '6', '^'),
      C('D7', '7', '&'), C('D8', '8', '*'), C('D9', '9', '('), C('D0', '0', ')'), C('OemMinus', '-', '_'), C('OemPlus', '=', '+'),
      M('Back', '', 2.1, { icon: 'back', glyph: 'X', repeat: true, name: 'Backspace' })],
    [M('Tab', 'Tab', 1.6, { wide: true })].concat('qwertyuiop'.split('').map(L), [C('OemOpenBrackets', '[', '{'), C('OemCloseBrackets', ']', '}'), C('OemPipe', '\\', '|')]),
    [M('CapsLock', 'Caps', 1.9, { icon: 'caps', glyph: 'L3', act: 'caps', wide: true })].concat('asdfghjkl'.split('').map(L),
      [C('OemSemicolon', ';', ':'), C('OemQuotes', "'", '"'), M('Enter', 'Enter', 2.2, { icon: 'enter', glyph: 'RT', wide: true, sound: 'enter' })]),
    [M('LeftShift', 'Shift', 2.4, { icon: 'shift', glyph: 'LT', act: 'shift', wide: true })].concat('zxcvbnm'.split('').map(L),
      [C('OemComma', ',', '<'), C('OemPeriod', '.', '>'), C('OemQuestion', '/', '?'), M('RightShift', 'Shift', 2.6, { icon: 'shift', act: 'shift', wide: true })]),
    [M('LeftCtrl', 'Ctrl', 1.25, { act: 'sticky' }), M('LWin', '', 1.25, { icon: 'win', act: 'sticky', name: 'Windows' }), M('LeftAlt', 'Alt', 1.25, { act: 'sticky' }),
      C('Space', '', null, { w: 6.6, glyph: 'Y', sound: 'space', name: 'Space' }),
      M('Left', '', 1, { icon: 'left', repeat: true, name: 'Left' }), M('Up', '', 1, { icon: 'up', repeat: true, name: 'Up' }),
      M('Down', '', 1, { icon: 'down', repeat: true, name: 'Down' }), M('Right', '', 1, { icon: 'right', repeat: true, name: 'Right' })]
  ];
  const byCode = {};
  ROWS.forEach(r => r.forEach(k => { byCode[k.code] = byCode[k.code] || k; }));

  // ---------------------------------------------------------------- key state
  const st = { shiftTouch: false, shiftPad: false, shiftSent: false, caps: false, sticky: {}, down: new Map() };
  const shiftOn = () => st.shiftTouch || st.shiftPad;
  function syncShift() {
    const want = shiftOn();
    if (want !== st.shiftSent) { key('LeftShift', want ? 1 : 2); st.shiftSent = want; }
    paint();
  }
  function press(k) {
    if (!k) return;
    if (k.act === 'sticky') { const on = !st.sticky[k.code]; st.sticky[k.code] = on; key(k.code, on ? 1 : 2); play('hit'); paint(); return; }
    if (k.act === 'shift') { st.shiftTouch = !st.shiftTouch; play('hit'); syncShift(); return; }
    if (k.act === 'caps') { key('CapsLock', 0); st.caps = !st.caps; play('hit'); paint(); return; }
    if (st.down.has(k.code)) return;
    key(k.code, 1); play(k.sound || 'hit');
    const d = { timer: null };
    if (k.repeat) d.timer = setTimeout(function rep() { key(k.code, 1); d.timer = setTimeout(rep, 40); }, 350);
    st.down.set(k.code, d);
    if (k.el) k.el.classList.add('down');
  }
  function release(k) {
    if (!k || !st.down.has(k.code)) return;
    const d = st.down.get(k.code); clearTimeout(d.timer); st.down.delete(k.code);
    key(k.code, 2);
    if (k.el) k.el.classList.remove('down');
    // a Shift tapped on screen applies to the next character only
    if (k.type === 'char' && k.code !== 'Space' && st.shiftTouch) { st.shiftTouch = false; syncShift(); }
  }
  function releaseAll() {
    for (const code of Array.from(st.down.keys())) release(byCode[code]);
    for (const code in st.sticky) if (st.sticky[code]) { st.sticky[code] = false; key(code, 2); }
    st.shiftTouch = false; st.shiftPad = false; syncShift();
    if (st.caps) { key('CapsLock', 0); st.caps = false; }
    paint();
  }

  // ---------------------------------------------------------------- drawing
  let view = 'keys', clipItems = [], clipOk = true, clipTimer = null;
  const nav = { r: 3, c: 4, x: null, i: 0 };       // keys: row/column (starts on F); clipboard: index
  let focusEl = null;

  function setFocusEl(el) { if (focusEl) focusEl.classList.remove('focus'); focusEl = el || null; if (focusEl) { focusEl.classList.add('focus'); focusEl.scrollIntoView({ block: 'nearest' }); } }

  function keyEl(k, r, c) {
    const el = h('button', { class: 'key' + (k.type === 'mod' ? ' mod' : '') + (k.wide ? ' wide' : ''), style: null, 'aria-label': k.name || k.label || k.code });
    el.style.flex = k.w + ' 1 0';
    k.el = el; k.r = r; k.c = c;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* none */ } nav.r = r; nav.c = c; nav.x = null; focusKeys(); press(k); });
    const up = () => release(k);
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    return el;
  }
  function paintKey(k) {
    const el = k.el; if (!el) return;
    el.textContent = '';
    if (k.icon) el.append(icon(k.icon, k.type === 'char' ? 20 : 20));
    if (k.letter) el.append(h('span', null, shiftOn() !== st.caps ? k.label.toUpperCase() : k.label));
    else if (k.shift) { el.append(h('span', { class: 'sub' }, shiftOn() ? k.label : k.shift), h('span', null, shiftOn() ? k.shift : k.label)); }
    else if (k.label) el.append(h('span', null, k.label));
    if (k.glyph) el.append(h('span', { class: 'gl' }, glyph(k.glyph)));
    const on = (k.act === 'shift' && shiftOn()) || (k.act === 'caps' && st.caps) || (k.act === 'sticky' && st.sticky[k.code]);
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function paint() { if (view === 'keys') ROWS.forEach(r => r.forEach(paintKey)); }

  function bar(extra, title) {
    return h('div', { class: 'bar' },
      h('button', { class: 'chip icon', 'aria-label': 'Close keyboard', onclick: closeKb }, icon('close', 16)),
      title ? h('span', { class: 'title' }, title) : null,
      h('div', { class: 'grip', title: 'Drag to move' }, h('span')),
      extra);
  }
  function hints(items) { return h('div', { class: 'hints' }, items.map(([g, t]) => h('span', null, glyph(g), t))); }
  function clipChip(on) {
    return h('button', { class: 'chip' + (on ? ' on' : ''), 'data-k': 'clipchip', onclick: () => setView(view === 'clip' ? 'keys' : 'clip') }, icon('clip', 16), 'Clipboard', glyph('LB'));
  }

  function drawKeys() {
    root.textContent = '';
    const keys = h('div', { class: 'keys' }, ROWS.map((row, r) => h('div', { class: 'krow' + (r === 0 ? ' fn' : '') }, row.map((k, c) => keyEl(k, r, c)))));
    root.append(bar(clipChip(false)), keys,
      hints([['A', 'Press'], ['B', 'Close'], ['X', 'Backspace'], ['Y', 'Space'], ['RT', 'Enter'], ['LT', 'Hold for Shift'], ['L3', 'Caps'], ['LB', 'Clipboard']]));
    paint(); focusKeys();
  }
  function focusKeys() { const row = ROWS[nav.r]; nav.c = Math.min(nav.c, row.length - 1); setFocusEl(row[nav.c].el); }

  function ago(t) {
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'Just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + (s < 7200 ? ' hour ago' : ' hours ago');
    return Math.floor(s / 86400) < 2 ? 'Yesterday' : Math.floor(s / 86400) + ' days ago';
  }
  let clipEls = [];
  function drawClip() {
    root.textContent = '';
    const clear = h('button', { class: 'chip', 'data-k': 'clear', onclick: clearClip }, 'Clear all');
    const list = h('div', { class: 'clip' });
    clipEls = [clear];
    if (!clipOk) list.append(h('p', { class: 'empty' }, 'Clipboard history isn’t available. Reinstall the patch to turn it on.'));
    else if (!clipItems.length) list.append(h('p', { class: 'empty' }, 'Nothing copied yet. Text you copy appears here.'));
    clipItems.forEach((it, i) => {
      const el = h('button', { class: 'item', 'aria-label': (it.pinned ? 'Pinned: ' : '') + it.text, onclick: () => { nav.i = i + 1; setFocusEl(el); paste(it); } },
        it.pinned ? icon('pin', 16) : null, h('span', { class: 't' }, it.text.replace(/\s+/g, ' ')), h('span', { class: 'w' }, it.pinned ? 'Pinned' : ago(it.t)));
      el.__item = it; list.append(el); clipEls.push(el);
    });
    if (clipOk) list.append(h('p', { class: 'note' }, 'Paste puts the item into the app in front (Ctrl + V). Copies from password managers are left out.'));
    root.append(bar([clipItems.some(x => !x.pinned) ? clear : null, clipChip(true)], 'Clipboard'), list,
      hints([['A', 'Paste'], ['Y', 'Pin'], ['X', 'Delete'], ['LB', 'Back to keys'], ['B', 'Close']]));
    if (!clipEls[0].isConnected) clipEls.shift(), nav.i = Math.max(0, nav.i - 1);
    nav.i = Math.max(0, Math.min(nav.i, clipEls.length - 1));
    setFocusEl(clipEls[nav.i] || null);
  }
  async function loadClip() {
    const r = await invoke('gxClip', 'list');
    clipOk = Array.isArray(r); const items = clipOk ? r.filter(x => x && x.type !== 'image' && typeof x.text === 'string') : [];
    const sig = JSON.stringify(items.map(x => [x.id, x.pinned])) + clipOk;
    if (view === 'clip' && sig !== loadClip.sig) {
      const cur = clipEls[nav.i] && clipEls[nav.i].__item ? clipEls[nav.i].__item.id : null;
      const first = loadClip.sig == null;
      clipItems = items; loadClip.sig = sig; drawClip();
      if (first) { const j = clipEls.findIndex(e => e.__item); if (j >= 0) { nav.i = j; setFocusEl(clipEls[j]); } }
      else if (cur != null) { const j = clipEls.findIndex(e => e.__item && e.__item.id === cur); if (j >= 0) { nav.i = j; setFocusEl(clipEls[j]); } }
    }
  }
  async function paste(it) {
    const ok = await invoke('gxClip', 'paste', it.id);
    if (!ok) { play('wall'); return; }
    play('enter');
    key('LeftCtrl', 1); key('V', 1); key('V', 2); if (!st.sticky.LeftCtrl) key('LeftCtrl', 2);
    setView('keys');
  }
  async function clearClip() { await invoke('gxClipClear'); play('hit'); loadClip.sig = null; loadClip(); }
  async function pinFocused() { const it = clipEls[nav.i] && clipEls[nav.i].__item; if (!it) return; await invoke('gxClip', 'pin', it.id); play('hit'); loadClip(); }
  async function deleteFocused() { const it = clipEls[nav.i] && clipEls[nav.i].__item; if (!it) return; await invoke('gxClip', 'delete', it.id); play('hit'); loadClip(); }

  function setView(v) {
    view = v; clearInterval(clipTimer); clipTimer = null;
    if (v === 'clip') { for (const code of Array.from(st.down.keys())) release(byCode[code]); nav.i = 1; clipItems = []; loadClip.sig = null; drawClip(); loadClip(); clipTimer = setInterval(loadClip, 1000); }
    else drawKeys();
    play('move');
  }

  // ---------------------------------------------------------------- controller
  let active = false, aKey = null, moveTimer = null;
  // Keyboard-and-mouse mode (switched in the controller by holding the keyboard button): the app still gets the
  // D-pad but not A, which clicks the mouse instead. So the mouse pointer follows the focused key after each D-pad
  // move, and A's click presses it. As soon as a real A press arrives (normal mode) it stops following.
  // The main process moves the pointer ("gxKbPointer") and puts it back when the keyboard closes.
  let follow = true, pointerMoved = false;
  function pointTo(el) {
    if (!follow || !el || !ipc) return;
    const r = el.getBoundingClientRect(), w = window.innerWidth, h = window.innerHeight;
    if (!w || !h) return;
    send('gxKbPointer', Math.min(1, Math.max(0, (r.left + r.width / 2) / w)), Math.min(1, Math.max(0, (r.top + r.height / 2) / h)));
    pointerMoved = true;
  }
  function center(el) { const b = el.getBoundingClientRect(); return [b.left, b.right, (b.left + b.right) / 2]; }
  function moveKeys(dir) {
    const cur = ROWS[nav.r][nav.c];
    if (aKey) { release(aKey); aKey = null; }
    if (dir === 'left' || dir === 'right') {
      const n = ROWS[nav.r].length; nav.c = (nav.c + (dir === 'right' ? 1 : -1) + n) % n; nav.x = null;
    } else {
      const x = nav.x != null ? nav.x : center(cur.el)[2]; nav.x = x;
      nav.r = (nav.r + (dir === 'down' ? 1 : -1) + ROWS.length) % ROWS.length;
      let best = 0, bd = Infinity;
      ROWS[nav.r].forEach((k, i) => { const [l, r, m] = center(k.el); const d = (x >= l - 3 && x <= r + 3) ? -1 : Math.abs(m - x); if (d < bd) { bd = d; best = i; } });
      nav.c = best;
    }
    focusKeys(); play('move'); pointTo(focusEl);
  }
  function moveClip(dir) {
    if (dir !== 'up' && dir !== 'down') return;
    const n = clipEls.length; if (!n) return;
    const j = nav.i + (dir === 'down' ? 1 : -1);
    if (j < 0 || j >= n) { play('wall'); if (focusEl) { focusEl.classList.remove('bump'); void focusEl.offsetWidth; focusEl.classList.add('bump'); } return; }
    nav.i = j; setFocusEl(clipEls[j]); play('move'); pointTo(focusEl);
  }
  const moveDir = (d) => (view === 'keys' ? moveKeys(d) : moveClip(d));
  function startMove(d) {
    stopMove(); moveDir(d);
    let gap = 300;
    moveTimer = setTimeout(function rep() { moveDir(d); gap = Math.max(100, gap - 50); moveTimer = setTimeout(rep, gap); }, gap);
  }
  function stopMove() { clearTimeout(moveTimer); moveTimer = null; }
  function closeKb() { play('cancel'); send('keyboardHide'); }

  const DIR_PRESS = { 2400: 'up', 2401: 'down', 2402: 'left', 2403: 'right', 2506: 'up', 2507: 'down', 2508: 'left', 2509: 'right' };
  const DIR_RELEASE = new Set([2404, 2405, 2406, 2407, 2505]);
  function onHandled(ev) {
    if (!ev || !active) return;
    const t = ev.type;
    if (t === 2300) follow = false;
    if (DIR_PRESS[t]) return startMove(DIR_PRESS[t]);
    if (DIR_RELEASE.has(t)) return stopMove();
    switch (t) {
      case 2301: stopMove(); return closeKb();                                   // B
      case 2304: return setView(view === 'clip' ? 'keys' : 'clip');              // LB
      case 2305: st.shiftPad = true; return syncShift();                         // LT down
      case 2313: st.shiftPad = false; return syncShift();                        // LT up
    }
    if (view === 'clip') {
      if (t === 2300 && focusEl) focusEl.click();
      else if (t === 2303) pinFocused();
      else if (t === 2302) deleteFocused();
      return;
    }
    switch (t) {
      case 2300: { const k = ROWS[nav.r][nav.c]; if (k.act) press(k); else { aKey = k; press(k); } return; }   // A
      case 2308: if (aKey) { release(aKey); aKey = null; } return;
      case 2302: return press(byCode.Back);      case 2310: return release(byCode.Back);      // X
      case 2303: return press(byCode.Space);     case 2311: return release(byCode.Space);     // Y
      case 2307: return press(byCode.Enter);     case 2315: return release(byCode.Enter);     // RT
      case 2550: case 2551: return press(byCode.CapsLock);                                    // stick clicks
    }
  }

  function show() { active = true; follow = true; pointerMoved = false; send('gxKbPointer', 'warm'); fit(); document.body.classList.remove('out'); if (view !== 'keys') setView('keys'); else { paint(); focusKeys(); } }
  function hide() { send('gxKbPointer', null, null); pointerMoved = false; active = false; stopMove(); aKey = null; releaseAll(); clearInterval(clipTimer); clipTimer = null; view = 'keys'; document.body.classList.add('out'); setTimeout(() => { if (!active) drawKeys(); }, 300); }

  drawKeys();
  window.__gxKb = { onHandled, show, hide, state: st, get view() { return view; }, get nav() { return nav; } };
  // Debug log, written by the main process to gx-debug-<date>.log (patch "keyboard: send keys in order ...").
  let logged = 0;
  const dbg = (m) => { try { if (ipc) ipc.send('gxKbLog', m); } catch (e) { /* none */ } };
  const where = () => { const k = ROWS[nav.r] && ROWS[nav.r][nav.c]; return 'active=' + active + ' view=' + view + ' focus=' + (view === 'keys' ? (k ? k.code : '?') : nav.i) + ' outline=' + !!(focusEl && focusEl.isConnected && focusEl.classList.contains('focus')); };
  window.addEventListener('error', (e) => dbg('error ' + e.message + ' @' + e.lineno));
  dbg('loaded ' + location.href.slice(0, 60));
  if (ipc) {
    ipc.on('show', () => { logged = 0; try { show(); } catch (err) { dbg('show error ' + err); } dbg('show -> ' + where() + ' size=' + innerWidth + 'x' + innerHeight); });
    ipc.on('hide', () => { dbg('hide'); hide(); });
    ipc.on('HANDLED', (e, ev) => {
      try { onHandled(ev); } catch (err) { dbg('HANDLED error ' + err); }
      if (++logged <= 30) dbg('HANDLED ' + (ev && ev.type) + ' -> ' + where());
    });
    ipc.on('globalOperateMute', (e, m) => { muted = !!m; });
  }
})();
