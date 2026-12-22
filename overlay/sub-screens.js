// The individual sub-screens. Each one sends the same messages as the stock OneXConsole screen it replaces.
'use strict';
(function () {
  const G = window.__gxSub;
  const { h, UI, icon, send, sendSync, invoke, later, pushView, popView, refresh, confirmBox, chooseBox, toast, SCREENS } = G;
  const scroll = (...kids) => h('div', { class: 'scroll' }, kids);
  const onOff = (b) => b ? 'On' : 'Off';
  // Each screen keeps its state in S[key]; pushes from the main process update it and refresh if it is showing.
  const S = {};
  let currentKey = '';
  const isCur = (k) => currentKey === k;
  const origShow = G.SCREENS;
  function screen(key, make) { SCREENS[key] = (p, cur) => { currentKey = key; make(p, cur); }; }

  // ======================================================================== HandyKit
  const MSG = {
    trainerLocalNotExists: 'Local data has been lost', trainerLocalAttachmentNotExists: 'This trainer is no longer on the device. Download it again.',
    trainerServerNotExists: 'This trainer is not available on the server.', trainerDowloadError: "Couldn't download the trainer. Check your internet connection.",
    trainerUnknowError: 'Unrecognised trainer file type.', trainerDowloadSuccess: 'Trainer downloaded.', trainerTriggerHotkeySuccess: 'Hotkey sent.'
  };
  const msgText = (m) => (m && typeof m === 'object') ? (MSG[m.localeStrKey] || m.localeStrKey || '') : String(m || '');

  screen('handyKit', (p) => {
    const st = S.handyKit = {
      sf: p.supportFunc || {}, tab: 0, resolutions: p.resolutions || [], res: (p.resolutions || [])[0] || null,
      recording: !!p.isVideoRecording, soundVib: false, handlePower: false, joycon: false, winUpdateOff: false, tabletOff: false,
      touch: true, fse: false, fseKey: false, fseChanged: false, download: false, downloadAfter: S.handyKit ? S.handyKit.downloadAfter : 0,
      mic: true, stereoMix: true, opt: {}, sleepHib: 0
    };
    const close = () => send('HandyKitWindowClose');
    const view = {
      build() {
        const tiles = st.tab === 0 ? commonTiles() : windowsTiles();
        return [UI.header('HandyKit', close), UI.tabs(['Common', 'Windows'], st.tab, (i) => { st.tab = i; G.render(view, false); }),
          scroll(st.tab === 1 ? [
            UI.toggle('upd', 'Pause Windows Update', st.winUpdateOff, (v) => { st.winUpdateOff = v; send('handyKit_enableWindowsUpdate', !v); refresh(); }),
            UI.toggle('tab', 'Turn off tablet mode', st.tabletOff, (v) => { st.tabletOff = v; send('handyKit_enableWindowsTabletMode', !v); refresh(); })] : null,
          h('div', { class: 'tiles' }, tiles),
          UI.hint('Some tiles only show on devices that support them.')),
          UI.foot([['LB', 'Tab']])];
      },
      onBack: close,
      onTab(d) { st.tab = (st.tab + d + 2) % 2; G.render(view, false); }
    };
    function commonTiles() {
      return [
        UI.tile('c1', 'Show desktop', null, 'desk', () => send('handyKit_backToDesktop')),
        UI.tile('c2', 'Minimise window', null, 'min', () => send('handyKit_minimizeTopWindow')),
        UI.tile('c3', 'Close window', null, 'close', () => send('handyKit_closeTopWindow')),
        st.sf.enableProgramHandle ? UI.tile('c4', 'Controller power', onOff(st.handlePower), 'gamepad', () => { st.handlePower = !st.handlePower; send('handyKit_setHandlePower', st.handlePower); refresh(); }, { on: st.handlePower }) : null,
        UI.tile('c5', 'Sound and vibration', onOff(st.soundVib), 'vib', () => { st.soundVib = !st.soundVib; send('handyKit_soundVibration', st.soundVib); refresh(); }, { on: st.soundVib }),
        UI.tile('c6', 'Controller keyboard', null, 'kb', () => send('handyKit_showHandleKeyboard')),
        UI.tile('c7', 'Windows keyboard', null, 'kb', () => send('handyKit_showWindowsKeyboard')),
        st.sf.gpuHotSwap ? UI.tile('c15', 'Safely remove OCuLink', null, 'eject', openOculink, { chev: true }) : null,
        UI.tile('c9', 'Joy-Con', onOff(st.joycon), 'joycon', async () => {
          if (!await invoke('checkViGEmBusExistState')) return;
          st.joycon = !st.joycon; send(st.joycon ? 'handyKit_joycon_start' : 'handyKit_joycon_stop'); refresh();
        }, { on: st.joycon }),
        UI.tile('c10', 'Joy-Con settings', null, 'joyset', async () => {
          if (!await invoke('checkViGEmBusExistState')) return;
          openJoycon(await invoke('handyKit_joycon_list'));
        }, { chev: true }),
        UI.tile('c11', 'Download mode', onOff(st.download), 'down', openDownload, { on: st.download, chev: true }),
        UI.tile('c12', 'Screen recording', st.recording ? 'Recording' : null, 'rec', openRecording, { on: st.recording, chev: true }),
        UI.tile('c13', 'Power options', null, 'info', openPower, { chev: true })
      ];
    }
    function windowsTiles() {
      return [
        UI.tile('w10', 'System optimisation', null, 'spark', openOptimizer, { chev: true }),
        UI.tile('w8', 'Touchscreen', onOff(st.touch), 'touch', () => { st.touch = !st.touch; send('handyKit_touchscreen', st.touch); refresh(); }, { on: st.touch }),
        st.sf.xboxFseOnOff ? UI.tile('w9', 'Xbox full screen experience', null, 'tv', openFse, { chev: true }) : null,
        st.sf.sleepToHibernate !== false ? UI.tile('w11', 'Sleep, then hibernate', st.sleepHib ? 'After ' + st.sleepHib + ' min' : 'Off', 'moon', openSleepHib, { on: !!st.sleepHib, chev: true }) : null,
        UI.tile('w1', 'Task Manager', null, 'chart', () => send('handyKit_showTaskManager')),
        UI.tile('w2', 'Task view', null, 'stack', () => send('handyKit_showMultiTasking')),
        UI.tile('w3', 'Device Manager', null, 'chip', () => send('handyKit_showDeviceManager')),
        UI.tile('w4', 'Control Panel', null, 'sliders', () => send('handyKit_showControlPannel')),
        UI.tile('w5', 'File Explorer', null, 'folder', () => send('handyKit_showExplorer')),
        UI.tile('w6', 'Screenshot', null, 'crop', () => send('handyKit_screenshotSystem')),
        UI.tile('w7', 'Screenshots folder', null, 'images', () => send('handyKit_openScreenshotSystemFold'))
      ];
    }
    function sub(title, buildBody, extra) {
      const v = Object.assign({ build: () => [UI.header(title, () => popView()), scroll(buildBody()), UI.foot()], onBack: () => popView(), focusKey: null }, extra || {});
      pushView(v); return v;
    }
    async function openPower() {
      const v = await chooseBox('Power options', [
        { label: 'Sleep', value: 'sleep' }, { label: 'Hibernate', value: 'hibernate' }, { label: 'Turn screen off', value: 'monitoroff' },
        { label: 'Restart', value: 'restart' }, { label: 'Shut down', value: 'shutdown' }], null);
      if (v) invoke('system-command', v);
    }
    function openJoycon(list) {
      st.joyList = list;
      sub('Joy-Con settings', () => {
        const items = Array.isArray(st.joyList) ? st.joyList.filter(j => j.type === 1) : [];
        if (Array.isArray(st.joyList) && !items.length) return [h('div', { class: 'empty' }, 'No Joy-Con connected.')];
        if (!Array.isArray(st.joyList)) return [h('div', { class: 'empty' }, "Couldn't read the Joy-Con list.")];
        return items.map((j, i) => h('div', { class: 'row' },
          h('div', { class: 'txt' }, h('div', { class: 't1' }, j.handle && j.handle2 ? 'Joy-Con pair (used together)' : 'Single Joy-Con')),
          UI.button('j' + i, j.handle && j.handle2 ? 'Use separately' : 'Use together', async () => {
            st.joyList = await invoke('handyKit_joycon_setBundle', j.handle, !j.handle || !j.handle2); refresh();
          }, { sm: true })));
      });
    }
    function openDownload() {
      let poll = null; const info = { speed: '', progress: 0 };
      const AFTER = [['Never', 0], ['5 min', 300000], ['15 min', 900000], ['30 min', 1800000], ['1 hour', 3600000]];
      sub('Download mode', () => [
        UI.button('dl', st.download ? 'Stop download mode' : 'Start download mode', () => {
          st.download = !st.download; send('handyKit_switch_downloadmode', st.download, st.downloadAfter); refresh();
        }, { on: st.download }),
        st.download && st.downloadAfter ? UI.section(UI.label('Download speed', info.speed || '…'), h('div', { class: 'bar' }, h('i', { style: `width: ${info.progress}%` })),
          UI.hint('The bar fills while downloads are idle; the device shuts down when it is full.')) : null,
        UI.hint('Download mode turns the screen off, lowers power use and volume, and watches the download speed. When downloads finish, the device can shut itself down.'),
        UI.hint('Leave time for the game to install after it downloads.'),
        UI.section('Shut down after downloads finish', UI.seg('after', AFTER.map(([l, v]) => ({ label: l, value: v })), st.downloadAfter, (v) => {
          st.downloadAfter = v; if (st.download) send('handyKit_switch_downloadmode', st.download, v); refresh();
        }, 3))
      ], {
        onClose: () => clearInterval(poll)
      });
      poll = setInterval(async () => {
        const r = await invoke('handyKit_downloadmodeon_status');
        if (r) { info.speed = r.speedLabel || ''; info.progress = Number(r.progress) || 0; if (st.download && st.downloadAfter) refresh(); }
      }, 2000);
    }
    async function openOculink() {
      st.gpu = await invoke('getMatchGPUDevice');
      sub('Safely remove OCuLink', () => {
        const g = st.gpu;
        return [
          UI.section('Current device', h('div', { class: 'row' }, h('div', { class: 'txt' },
            h('div', { class: 't1' }, g && g.friendlyName ? g.friendlyName : 'No OCuLink device found'),
            g ? h('div', { class: 't2' }, g.enabled ? (g.needRestart ? 'Restart the computer to finish' : 'Driver on') : 'Driver off') : null))),
          UI.button('gpu', !g ? 'Not available' : (g.enabled ? 'Turn driver off' : 'Turn driver on'), async () => {
            if (!g) return;
            if (g.enabled && !await confirmBox('Removing an OCuLink device while it is running can damage hardware or lose data. Turn the driver off?', 'Turn driver off')) return;
            const want = !g.enabled; G.toast('Working…');
            const r = await invoke('handyKit_toggle_gpudevice_enable', want);
            if (r && r.success) { g.enabled = want; if (r.message) toast(r.message); } else if (r && r.message) toast(r.message);
            refresh();
          }, { disabled: !g }),
          UI.hint('OCuLink is not built for hot-swapping. Only use this in an emergency, and at your own risk.', true),
          UI.hint('1. Make sure the external GPU is idle: no games, rendering or other work.'),
          UI.hint('2. Turn the driver off and wait until it says it is done.'),
          UI.hint('3. Unplug the OCuLink cable.'),
          UI.hint('To use it again: plug the cable in, turn the driver on, then restart the computer.')
        ];
      });
    }
    function openRecording() {
      sub('Screen recording', () => [
        h('div', { class: 'grid', style: 'grid-template-columns: 1fr 1fr' },
          UI.button('rec', st.recording ? 'Stop recording' : 'Start recording', async () => {
            if (st.recording) { send('stopVideoRecord'); st.recording = false; popView(); return; }
            await detectStereoMix();
            if (!st.mic || !st.stereoMix) {
              const opts = [{ label: 'Record anyway', value: 'go' }];
              if (!st.mic) opts.push({ label: 'Allow microphone access', value: 'mic' });
              if (!st.stereoMix) opts.push({ label: 'Turn on Stereo Mix', value: 'mix' });
              const c = await chooseBox('Sound may not be recorded: ' + (!st.mic ? 'microphone access is off. ' : '') + (!st.stereoMix ? 'Stereo Mix is off, so game sound will be missing.' : ''), opts, null);
              if (c === 'mic') { popView(); return send('toGrandMicrophoneAccess'); }
              if (c === 'mix') { popView(); return send('toEnableStereoMix'); }
              if (c !== 'go') return;
            }
            popView(); send('startVideoRecord', st.res && st.res.w, st.res && st.res.h); st.recording = true;
          }, { on: !st.recording }),
          UI.button('dir', 'Open folder', () => send('openVideoDir'), { icon: 'folder' })),
        UI.section('Video size', UI.seg('size', st.resolutions.map((r, i) => ({ label: r.w + ' × ' + r.h, value: i })), st.resolutions.indexOf(st.res), (i) => { st.res = st.resolutions[i]; refresh(); }, 3)),
        UI.hint('To record sound, Windows needs microphone access turned on and the Stereo Mix device enabled.'),
        h('div', { class: 'grid', style: 'grid-template-columns: 1fr 1fr' },
          UI.button('mic', 'Microphone access', () => { popView(); send('toGrandMicrophoneAccess'); }, { sm: true }),
          UI.button('mix', 'Stereo Mix', () => { popView(); send('toEnableStereoMix'); }, { sm: true }))
      ]);
    }
    async function detectStereoMix() {
      try {
        const devs = await navigator.mediaDevices.enumerateDevices();
        st.stereoMix = devs.some(d => d.kind === 'audioinput' && /立体声混音|Stereo Mix|音频|声音|mix/i.test(d.label || ''));
      } catch (e) { st.stereoMix = true; }
    }
    function openOptimizer() {
      const GAME = [['01', 'TDR delay fix', "Gives the graphics driver more time before Windows resets it, which can stop some crashes."],
        ['02', 'Turn off Multi-Plane Overlay (MPO)', 'Can fix flicker, black screens or stutter on some GPUs. May cause problems in portrait mode.', true],
        ['03', 'Multimedia scheduling', 'Frees idle resources and removes Windows network limits for background tasks, which helps online games.'],
        ['04', 'Game task priority', 'Gives game processes a higher share of system resources.'],
        ['05', 'Turn off Delivery Optimization', 'Stops peer-to-peer update sharing. Downloads may be slower, but less runs in the background.'],
        ['06', 'Turn off hardware GPU scheduling', 'More stable on some GPUs; peak frame rate may drop slightly.']];
      const UIX = [['07', 'Bigger icon cache', 'Icons reload faster in folders with many files.'],
        ['08', 'Shorter hover delay', 'File and folder tooltips appear after 20 ms.'],
        ['09', 'Fewer animations and effects', 'Makes Windows respond faster.'],
        ['10', 'Compact File Explorer', 'Denser layout that scrolls and loads faster.'],
        ['11', 'No menu delay', 'Right-click menus and submenus open instantly.']];
      const v = sub('System optimisation', () => [
        UI.tabs(['Games', 'Windows'], st.optTab || 0, (i) => { st.optTab = i; G.render(v, false); }),
        ((st.optTab || 0) === 0 ? GAME : UIX).map(([id, t, d, warn]) => UI.toggle('o' + id, t, !!st.opt[id], async (want) => {
          const ok = await invoke('toSwitchWindowsOptimizerItemState', id, want);
          if (ok) { st.opt[id] = want; refresh(); } else toast("Couldn't change this setting.");
        }, { sub: warn ? d + ' Use with care.' : d, state: false }))
      ], { onTab(dir) { st.optTab = ((st.optTab || 0) + dir + 2) % 2; G.render(v, false); } });
    }
    function openFse() {
      const sf = st.sf;
      sub('Xbox full screen experience', () => [
        h('div', { class: 'row' }, h('div', { class: 'txt' }, h('div', { class: 't1' }, 'Full screen experience patch'),
          h('div', { class: 't2' }, st.fseChanged ? 'Restart the computer to finish.' : (st.fse ? 'On' : 'Off'))),
        UI.button('fse', st.fseChanged ? 'Restart needed' : (st.fse ? 'Turn off' : 'Turn on'), async () => {
          if (st.fseChanged) return;
          if (st.fse) { if (await invoke('handyKit_fseSetEnable', false)) { st.fseChanged = true; st.fse = false; } refresh(); return; }
          const ok = await confirmBox(sf.xboxFseOnOffNecessary
            ? 'Turn on the Xbox full screen experience? This is a beta feature; use it with care.'
            : 'This version of Windows already has the Xbox full screen experience. Turn it on with the patch anyway? This is a beta feature.', 'Turn on');
          if (ok && await invoke('handyKit_fseSetEnable', true)) { st.fseChanged = true; st.fse = true; }
          refresh();
        }, { sm: true, disabled: st.fseChanged })),
        UI.hint(sf.xboxFseOnOffNecessary
          ? 'Adds the full screen experience on Windows versions that do not have it. Restart afterwards; the setting is under Settings > Gaming.'
          : 'This version of Windows already supports the full screen experience, so the patch is not needed.'),
        UI.toggle('fsek', 'Start + left stick acts as the Xbox button', st.fseKey, (v) => { st.fseKey = v; invoke('handyKit_enableXboxFseKeySimulate', v); refresh(); },
          { sub: 'For devices without an Xbox button. Press to open the menu; hold to switch apps.' })
      ]);
    }
    function openSleepHib() {
      sub('Sleep, then hibernate', () => [
        UI.slider('sh', 'Hibernate after sleeping for', { min: 0, max: 120, step: 1, keyStep: 5, value: st.sleepHib,
          fmt: (x) => x ? x + ' min' : 'Off', ticks: ['Off', '30', '60', '90', '120 min'], delay: 500,
          onChange: (x) => { st.sleepHib = x; send('sleepToHibernateValueChanged', x); } }),
        UI.hint('If the device stays asleep this long, it hibernates: it saves your work to the drive and powers off, so a flat battery cannot lose it.')
      ]);
    }
    pushView(view);
    // Current state.
    invoke('checkOtherStateInfo').then((r) => {
      if (!r || !isCur('handyKit')) return;
      Object.assign(st, {
        soundVib: !!r.soundVibrationEnable, handlePower: !!r.isHandlePowerOn, joycon: !!r.isJoyconOn, download: !!r.downloadModeOn,
        winUpdateOff: !r.enableWindowsUpdate, tabletOff: !r.enableWindowsTabletMode, touch: r.isTouchScreenEnable !== false && r.isTouchScreenEnable !== 0,
        fse: !!r.fseIsEnabled, fseKey: !!r.xboxFseKeySimulate, mic: !!r.isMicrophoneAccessGranded, sleepHib: Number(r.sleepHibernateTimeout) || 0
      });
      ['isTdrDelayEnabled', 'isMpoDisabled', 'isSystemSchedulingOptimized', 'isGameTaskOptimized', 'isDeliveryOptimizationDisabled', 'isHagsDisabled',
        'isIconCacheExtended', 'isMouseHoverDelayReduced', 'isVisualEffectsOptimized', 'isCompactModeEnabled', 'isMenuHoverDelayDisabled']
        .forEach((k, i) => { st.opt[String(i + 1).padStart(2, '0')] = !!r[k]; });
      refresh();
    }).catch(() => {});
  });

  // ======================================================================== Game trainer
  G.on('setFoundProcessApplication', (list, cur) => {
    S.trainerFound = { list: list || null, cur: cur || null };
    if (isCur('trainerSetting')) refresh();
  });
  G.on('showSuccessMsg', (m) => toast(msgText(m)));
  G.on('showWarningMsg', (m) => toast(msgText(m)));
  G.on('refreshLocalPA', () => { if (S.trainer) { trainerRefreshLocal(); if (isCur('trainerSetting')) refresh(); } });
  const parseKeys = (pa) => { try { return (pa && JSON.parse(pa.flingHotKeysJson || '[]')) || []; } catch (e) { return []; } };
  function trainerRefreshLocal() {
    const st = S.trainer;
    st.local = sendSync('listLocalProcessApplication') || [];
    if (!st.local.length) { st.current = null; st.keys = []; }
    else if (!st.current) {
      const run = st.local.find(x => x._isRunning);
      if (run) { st.current = sendSync('getProcessApplication', run.id) || null; st.keys = parseKeys(st.current); } else st.keys = [];
    }
  }
  screen('trainerSetting', (p) => {
    const st = S.trainer = { using: !!p.trainerUsing, local: [], current: null, keys: [], busy: false };
    const close = () => send('TrainerSettingWindowClose');
    const found = () => (S.trainerFound && st.using) ? S.trainerFound : { list: null, cur: null };
    const view = {
      build() {
        const f = found();
        const hotkeys = [];
        st.keys.forEach((k, i) => {
          if (k.isStandAlone) (k.keyCodes || []).forEach((c, j) => hotkeys.push(h('div', { class: 'row' },
            h('span', { class: 'key' }, String(c)), h('div', { class: 'txt' }, h('div', { class: 't1' }, k.funcDesc || '')),
            UI.button('hk' + i + '_' + j, 'Send', () => send('trainerTriggerHotKey', JSON.stringify([c])), { sm: true }))));
          else hotkeys.push(h('div', { class: 'row' },
            h('span', { class: 'key' }, k.keyLabel || ''), h('div', { class: 'txt' }, h('div', { class: 't1' }, k.funcDesc || ''), k.funcTips ? h('div', { class: 't2' }, k.funcTips) : null),
            UI.button('hk' + i, 'Send', () => { if ((k.keyCodes || []).length) send('trainerTriggerHotKey', JSON.stringify(k.keyCodes)); }, { sm: true })));
        });
        return [UI.header('Game trainer', close), scroll(
          UI.toggle('use', 'Detect games automatically', st.using, (v) => { st.using = v; if (!v) { st.keys = st.current ? st.keys : []; } sendSync('trainerSetUsing', v); refresh(); }),
          !st.using ? UI.hint('Turn this on to find trainers for the game you are playing.') : null,
          st.using ? UI.section('Detected game',
            !f.cur ? UI.hint('Looking for a running game that has a trainer. When one is found, you can download its trainer here.')
              : h('div', { class: 'row' }, h('div', { class: 'txt' }, h('div', { class: 't1' }, f.cur.title || f.cur.processName || 'Game')),
                f.list && f.list.length > 1 ? UI.button('chg', 'Change', async () => {
                  const id = await G.chooseBox('Which game?', f.list.map(x => ({ label: x.title || x.processName, value: x.id })), f.cur.id);
                  if (id != null && id !== f.cur.id) { sendSync('changeFoundProcessApplication', id); S.trainerFound.cur = f.list.find(x => x.id === id); refresh(); }
                }, { sm: true }) : null,
                UI.button('dl', st.busy ? 'Downloading…' : 'Download trainer', () => {
                  st.busy = true; refresh();
                  setTimeout(() => { const ok = sendSync('downloadTrainer', f.cur.id); st.busy = false; if (ok) trainerRefreshLocal(); refresh(); }, 50);
                }, { sm: true, on: true, disabled: st.busy })),
            f.cur && f.cur.flingAttachmentReadmeLocalPath ? UI.hint('This trainer may need extra setup. Read readme.txt in its folder first.') : null) : null,
          UI.section('Downloaded trainers', st.local.length ? st.local.map((pa, i) => h('div', { class: 'row' },
            h('div', { class: 'txt' }, h('div', { class: 't1' }, pa.title || pa.processName)),
            UI.button('of' + i, 'Open folder', () => send('openTrainerLocalPath', pa.id), { sm: true }),
            UI.switchEl('run' + i, !!pa._isRunning, 'Run ' + (pa.title || ''), (want) => {
              pa._isRunning = want; refresh();
              const ok = sendSync('setTrainerRunning', pa.id, want);
              if (!ok) { pa._isRunning = !want; refresh(); return; }
              if (want) {
                toast('Starting the trainer…');
                setTimeout(() => { st.current = sendSync('getProcessApplication', pa.id) || null; st.keys = parseKeys(st.current); if (isCur('trainerSetting')) refresh(); }, 7000);
              } else { st.current = null; st.keys = []; refresh(); }
            }))) : h('div', { class: 'empty' }, 'None yet.')),
          UI.section(UI.label('Hotkeys', st.current ? st.current.title : 'No trainer running'),
            hotkeys.length ? hotkeys : h('div', { class: 'empty' }, 'Start a trainer to see its hotkeys.'),
            hotkeys.length ? UI.hint('Press A on a hotkey to send it to the game.') : null)
        ), UI.foot()];
      },
      onBack: close
    };
    trainerRefreshLocal();
    pushView(view);
  });

  // ======================================================================== shared bits
  const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
  const two = (...kids) => h('div', { class: 'grid', style: 'grid-template-columns: 1fr 1fr' }, kids);
  const PRESETS = [['Monster woke', 13, '#ff3d00,#7a00ff'], ['Flowing light', 3, '#00c6ff,#0072ff'], ['Sunset afterglow', 11, '#ff7e5f,#feb47b'],
    ['Colorful neon', 5, '#f72585,#4cc9f0'], ['Dreamy', 7, '#c471f5,#fa71cd'], ['Cyberpunk', 9, '#fcee0a,#00f0ff'],
    ['Colourful', 12, '#ff0000,#00ff00,#0000ff'], ['Aurora', 2, '#00f5a0,#00d9f5'], ['Warm sun', 8, '#f9d423,#ff4e50'], ['AOK classic', 14, '#e52d27,#b31217']];
  const PURE = [[28, 2, 2], [244, 67, 54], [24, 1, 30], [115, 6, 142], [2, 3, 58], [4, 47, 125], [2, 37, 46], [7, 125, 154],
    [1, 45, 7], [5, 130, 52], [48, 57, 1], [149, 155, 61], [65, 21, 2], [220, 74, 10], [249, 206, 29], [255, 87, 34]];
  function presetGrid(k, sel, onPick) {
    return h('div', { class: 'grid', style: 'grid-template-columns: repeat(2, minmax(0, 1fr))' }, PRESETS.map(([n, id, g]) =>
      UI.button(k + id, [h('span', { style: `width: 26px; height: 26px; border-radius: 6px; flex: none; background: linear-gradient(135deg, ${g})` }), n],
        () => onPick(id), { on: sel === id, style: 'justify-content: flex-start; padding: 0 10px; min-height: 46px' })));
  }
  function swatchGrid(k, sel, onPick) {
    return h('div', { class: 'swatches' }, PURE.map(([r, g, b], i) => h('button', {
      class: 'swatch nav' + (sel === i + 1 ? ' on' : ''), 'data-k': k + (i + 1), 'aria-label': `Colour ${r}, ${g}, ${b}`,
      style: `background: rgb(${r},${g},${b})`, onclick: () => onPick(i + 1, { r, g, b })
    })));
  }
  const simple = (title, close, body, extra) => Object.assign({ build: () => [UI.header(title, close), scroll(body()), UI.foot()], onBack: close }, extra || {});

  // ======================================================================== Display
  screen('resolutionSel', (p) => {
    const sf = p.supportFunc || {}, cb = p.selectCallbackEvent, list = p.resolutions || [];
    const st = { hdr: !!p.HDRState, vib: num(p.screenVibranceValue), bri: num(p.screenBrightnessValue), con: num(p.screenContrastValue),
      paper: !!p.screenPaperMode, paperV: num(p.screenPaperValue) };
    const cur = list.findIndex(r => p.resolution && r.w === p.resolution.w && r.h === p.resolution.h);
    const close = () => send('resolutionClose');
    const T = ['−100', '0', '100'];
    pushView({
      build: () => [UI.header('Display', close), scroll(h('div', { class: 'grid', style: 'grid-template-columns: 220px minmax(0, 1fr); gap: 28px; align-items: start' },
        UI.section('Resolution', UI.list('res', list.map((r, i) => ({ label: r.w + ' × ' + r.h, value: i })), cur, (i) => {
          const json = JSON.stringify(list[i]); if (cb) send(cb, json); send('resolutionSelected', json);
        })),
        h('div', { class: 'section', style: 'gap: 18px' },
          p.HDRSupportState ? UI.toggle('hdr', 'HDR', st.hdr, (v) => { st.hdr = v; send('hdrOnChanged', v); refresh(); }) : null,
          sf.amdVibrance ? UI.slider('vib', 'Screen vibrance', { min: -100, max: 100, value: st.vib, keyStep: 5, ticks: T, delay: 500,
            onChange: (x) => { st.vib = x; send('resolutionSel:screenVibranceChanged', x); } }) : null,
          UI.slider('bri', 'Enhanced brightness', { min: -100, max: 100, value: st.bri, keyStep: 5, ticks: T, delay: 500,
            onChange: (x) => { st.bri = x; send('resolutionSel:screenBrightnessChanged', x, st.con, 0); } }),
          UI.slider('con', 'Screen contrast', { min: -100, max: 100, value: st.con, keyStep: 5, ticks: T, delay: 500,
            onChange: (x) => { st.con = x; send('resolutionSel:screenContrastChanged', st.bri, x, 0); } }),
          UI.button('rst', 'Restore defaults', () => {
            if (sf.amdVibrance) { st.vib = 0; send('resolutionSel:screenVibranceChanged', 0); }
            st.bri = 0; send('resolutionSel:screenBrightnessChanged', 0, st.con, 0);
            st.con = 0; send('resolutionSel:screenContrastChanged', 0, 0, 0); refresh();
          }, { style: 'align-self: flex-start' }),
          UI.toggle('pe', 'Paper eye protection', st.paper, (v) => { st.paper = v; send('paperEyeOnChanged', v, st.paperV); refresh(); }, { sub: 'Adds a paper-like texture to the screen' }),
          st.paper ? UI.slider('pev', 'Paper effect', { min: 0, max: 100, step: 10, value: st.paperV, fmt: (x) => x + '%', ticks: ['0', '50', '100'], delay: 500,
            onChange: (x) => { st.paperV = x; send('resolutionSel:screenPaperEyeOpacityChanged', x); } }) : null))), UI.foot()],
      onBack: close
    });
  });

  // ======================================================================== RGB lighting
  screen('rgbSel', (p) => {
    const sf = p.supportFunc || {}, cb = p.selectCallbackEvent;
    const st = S.rgb = Object.assign({ mode: 1, sel: null, selPure: null }, S.rgb || {}, { enable: !!p.rgbEnable, level: num(p.rgbLightLevel), mid: !!p.rgbPlace0304Enable });
    if (!sf.rgbPlace0304) st.mode = 1;
    const close = () => send('rgbSelectionClose');
    const levels = sf.rgbLightLevel ? [['Off', 'off'], ['Low', 1], ['Medium', 3], ['High', 4]]
      : [['Off', 'off']].concat(sf.rgbLightAuto ? [['Automatic', 101]] : [], [['On', 0]]);
    const view = {
      build: () => [UI.header('RGB lighting', close),
        sf.rgbPlace0304 ? UI.tabs(['Handle light', 'Middle light'], st.mode - 1, (i) => { st.mode = i + 1; G.render(view, false); }) : null,
        scroll(
          st.mode === 1 && sf.rgbPreset ? UI.section('Effects', presetGrid('pr', st.sel, (id) => {
            const json = JSON.stringify({ mode: 1, rgbId: id, rgbValue: id }); if (cb) send(cb, json); send('rgbSelected', json); st.sel = id; st.selPure = null; refresh();
          })) : null,
          st.mode === 2 ? UI.toggle('mid', 'Middle light', st.mid, (v) => { st.mid = v; send('rgbPlace0405SetOpen', v); refresh(); }) : null,
          UI.section('Solid colour', swatchGrid('pu', st.mode === 1 ? st.selPure : st.selMid, (id, rgb) => {
            const place = st.mode === 2, json = JSON.stringify({ mode: 2, rgbId: id, rgbValue: rgb });
            if (!place && cb) send(cb, json); send('rgbSelected', json, place);
            if (place) st.selMid = id; else { st.selPure = id; st.sel = null; } refresh();
          })),
          st.mode === 1 ? UI.section('Brightness', UI.seg('lv', levels.map(([l, v]) => ({ label: l, value: v })), st.enable ? st.level : 'off', (v) => {
            if (v === 'off') { st.enable = false; send('toDisableRgb'); } else { st.enable = true; st.level = v; send('rgbSetLightLevel', v); }
            refresh();
          })) : null),
        UI.foot(sf.rgbPlace0304 ? [['LB', 'Tab']] : [])],
      onBack: close,
      onTab: sf.rgbPlace0304 ? () => { st.mode = st.mode === 1 ? 2 : 1; G.render(view, false); } : null
    };
    pushView(view);
  });

  const ZONE = { rgbPartition_left_stick: 'Left stick', rgbPartition_right_stick: 'Right stick', rgbPartition_v: 'V zone', rgbPartition_kb: 'Keyboard',
    rgbPartition_back: 'Back', rgbPartition_gkey: 'G key', rgbPartition_top: 'Top', rgbPartition_controller_connector: 'Controller connector' };
  screen('rgbSelByPartial', (p) => {
    const list = p.rgbPartitionList || [];
    const st = { enable: !!p.rgbEnable, idx: Math.min(S.rgbPartIdx || 0, Math.max(0, list.length - 1)) };
    const close = () => send('rgbSelectionByPartialClose');
    const go = (i) => { st.idx = S.rgbPartIdx = (i + list.length) % list.length; G.render(view, false); };
    const view = {
      build() {
        const z = list[st.idx];
        return [UI.header('RGB lighting', close, UI.switchEl('all', st.enable, 'RGB lighting', (v) => { st.enable = v; send('rgbPartitionSwitchAll', v); refresh(); })),
          list.length > 1 ? UI.tabs(list.map(x => ZONE[x.i18nKey] || x.id), st.idx, go) : null,
          scroll(!z ? h('div', { class: 'empty' }, 'No lighting zones found.') : [
            z.supportRgbPreset ? UI.section('Effects', presetGrid('pr', z.rgbMode === 1 ? z.rgbValue : null, (id) => {
              send('rgbPartitionSelected', z.id, JSON.stringify({ mode: 1, rgbId: id, rgbValue: id })); z.rgbMode = 1; z.rgbValue = id; refresh();
            })) : null,
            UI.section('Solid colour', swatchGrid('pu', z.rgbMode === 2 ? num(z.rgbValue) : null, (id, rgb) => {
              send('rgbPartitionSelected', z.id, JSON.stringify({ mode: 2, rgbId: id, rgbValue: rgb })); z.rgbMode = 2; z.rgbValue = id; refresh();
            })),
            z.supportRgbPureBreathing ? UI.toggle('br', 'Breathing effect', !!z.rgbPureBreathing, (v) => { z.rgbPureBreathing = v; send('rgbPartitionSetPureBreathing', z.id, v); refresh(); }) : null,
            UI.section('Brightness', UI.seg('lv', [['Off', 'off'], ['Low', 1], ['Medium', 3], ['High', 4]].map(([l, v]) => ({ label: l, value: v })),
              z.rgbEnable === false ? 'off' : (z.rgbLightLevel || 4), (v) => {
                if (v === 'off') { z.rgbEnable = false; send('rgbPartitionDisable', z.id); } else { z.rgbEnable = true; z.rgbLightLevel = v; send('rgbPartitionSetLightLevel', z.id, v); }
                refresh();
              })),
            h('div', { class: 'row' }, h('div', { class: 'txt' }, h('div', { class: 't1' }, 'Use this zone’s settings everywhere')),
              UI.button('all2', 'Apply to all', () => { send('toApplySettingsToAll', z.id); toast('Applied to every zone.'); }, { sm: true }))]),
          UI.foot(list.length > 1 ? [['LB', 'Zone']] : [])];
      },
      onBack: close,
      onTab: (d) => { if (list.length > 1) go(st.idx + d); }
    };
    pushView(view);
  });

  screen('rgbSelRogAura', (p) => {
    const st = { mode: p.rogAuraMode != null ? num(p.rogAuraMode) : 3, c1: num(p.rgbAuraColor1Value, 1), c2: num(p.rgbAuraColor2Value, 5),
      speed: p.rgbAuraSpeed != null ? num(p.rgbAuraSpeed) : 245, dir: num(p.rgbAuraDirection), bright: p.rogAuraBrightnessPercent != null ? num(p.rogAuraBrightnessPercent) : 100, which: 1 };
    const close = () => send('rgbSelectionRogAuraClose');
    const sw = (n) => { const c = PURE[(n === 1 ? st.c1 : st.c2) - 1] || [0, 0, 0]; return h('span', { style: `width: 22px; height: 22px; border-radius: 5px; flex: none; border: 1px solid var(--line); background: rgb(${c})` }); };
    pushView(simple('RGB lighting', close, () => [
      UI.section('Effect', UI.seg('m', [['Steady', 0], ['Breathe', 1], ['Strobe', 10], ['Cycle', 2], ['Rainbow', 3]].map(([l, v]) => ({ label: l, value: v })), st.mode,
        (v) => { st.mode = v; st.which = 1; send('set_rogAuraMode', v); refresh(); }, 3)),
      [0, 1, 10].includes(st.mode) ? UI.section('Colour',
        st.mode === 1 ? two(UI.button('w1', [sw(1), 'Colour 1'], () => { st.which = 1; refresh(); }, { on: st.which === 1 }),
          UI.button('w2', [sw(2), 'Colour 2'], () => { st.which = 2; refresh(); }, { on: st.which === 2 })) : null,
        swatchGrid('pu', st.which === 1 ? st.c1 : st.c2, (id, { r, g, b }) => {
          const d = `[${r},${g},${b}]`;
          if (st.which === 2 && st.mode === 1) { st.c2 = id; send('set_rgbAuraColor2', id, d); } else { st.c1 = id; send('set_rgbAuraColor1', id, d); }
          refresh();
        })) : null,
      st.mode === 3 ? UI.section('Direction', UI.seg('d', [{ label: 'Left', value: 0 }, { label: 'Right', value: 1 }], st.dir, (v) => { st.dir = v; send('set_rgbAuraDirection', v); refresh(); })) : null,
      [1, 2, 3].includes(st.mode) ? UI.section('Speed', UI.seg('s', [{ label: 'Slow', value: 235 }, { label: 'Medium', value: 245 }, { label: 'Fast', value: 225 }], st.speed,
        (v) => { st.speed = v; send('set_rgbAuraSpeed', v); refresh(); })) : null,
      UI.slider('b', 'Brightness', { min: 0, max: 100, value: st.bright, keyStep: 5, fmt: (x) => x + '%', ticks: ['0%', '50%', '100%'], delay: 500,
        onChange: (x) => { st.bright = x; send('set_rogAuraBrightnessPercent', x); } })
    ]));
  });

  // ======================================================================== Performance overlay
  const THEME = { DefaultTheme: 'Default horizontal', DefaultThemeV: 'Default vertical', DefaultThemeMH: 'Middle horizontal', ReservedBlank: 'Not used' };
  screen('osdSetting', (p) => {
    const sf = p.supportFunc || {};
    const st = { type: num(p.selectedOsdTypeValue, 1) || 1, layout: num(p.selectedOsdWindowThemeValue, 1) || 1, themes: p.themes || [], rtss: p.themeName,
      frame: num(p.frameValue), zoom: num(p.zoomRatioValue, 2) || 2, trans: num(p.osdWindowTransparentLevel, 3) || 3, tff: num(p.tffMode), click: !(p.osdWindowClickThrough == 0) };
    const close = () => send('homeOSDSettingClose');
    const hasTff = sf.tffGpuMode || sf.tffTdpMode;
    pushView(simple('Performance overlay', close, () => [
      UI.slider('fr', 'Frame-rate limit', { min: 0, max: 240, value: st.frame, keyStep: 5, delay: 1000, fmt: (x) => x ? x + ' fps' : 'Off',
        ticks: ['Off', '30', '90', '150', '210', '240'], snap: (x, prev) => (x > 0 && x < 30) ? (x > prev ? 30 : 0) : x,
        onChange: (x) => { const was = st.frame; st.frame = x; send('selectRTSSFrame', x); if (hasTff && (!was) !== (!x)) refresh(); } }),
      hasTff ? UI.section('Automatic power limit',
        UI.list('tff', [{ label: 'Off', value: 0 }].concat(sf.tffTdpMode ? [{ label: 'Follow frame rate (adjusts power)', value: 2 }] : [],
          sf.tffGpuMode ? [{ label: 'Power cap, dynamic GPU', value: 1 }] : []).map(o => Object.assign(o, { disabled: !st.frame })), st.tff,
          (v) => { if (!st.frame) return; st.tff = v; send('setTdpFollowFramerate', v); refresh(); }),
        !st.frame ? UI.hint('Set a frame-rate limit to use this.') : null,
        sf.gpuClkOptimizer ? UI.hint('Automatic power limit can make the graphics driver crash in a few games.', true) : null) : null,
      UI.rule(),
      UI.section('Show overlay', UI.seg('ty', [{ label: 'Everywhere', value: 1 }, { label: 'Only in games', value: 2 }], st.type, (v) => { st.type = v; send('selectOsdType', v); refresh(); })),
      st.type === 1 ? [
        UI.section('Layout', UI.seg('ly', [{ label: 'Horizontal', value: 1 }, { label: 'Vertical', value: 2 }, { label: 'Frame rate only', value: 10 }], st.layout,
          (v) => { st.layout = v; send('selectOsdWindowTheme', v); refresh(); })),
        UI.toggle('ct', 'Click through', st.click, (v) => { st.click = v; send('clickThroughEnableChanged', v); refresh(); }, { sub: 'Touches and clicks pass through the overlay' }),
        UI.section('Transparency', UI.seg('tr', [1, 2, 3, 4, 5].map(n => ({ label: String(n), value: n })), st.trans, (v) => { st.trans = v; send('to_set_osdWindowTransparentLevel', v); refresh(); }))
      ] : [
        UI.section('Overlay style', st.themes.length ? UI.list('th', st.themes.map(t => ({ label: THEME[t.name] || (String(t.label || '').startsWith('rtsstheme_') ? t.name : (t.label || t.name)), value: t.name })), st.rtss,
          (v) => { if (!v) return; st.rtss = v; send('selectRTSSTheme', v); refresh(); }) : h('div', { class: 'empty' }, 'No RTSS styles found.')),
        UI.section('Size', UI.seg('zm', [1, 2, 3].map(n => ({ label: n + '×', value: n })), st.zoom, (v) => { st.zoom = v; send('selectZoomRatio', v); refresh(); }))
      ]
    ]));
  });

  // ======================================================================== "Software missing" dialogs
  const SOFT = {};
  G.on('checkSettingEvent', (d) => { Object.assign(SOFT, d || {}); if (/Software$/.test(currentKey)) refresh(); });
  function softwareScreen(key, title, items, closeCh) {
    screen(key, () => {
      const close = () => send(closeCh);
      pushView(simple(title, close, () => [
        UI.hint('This feature needs free apps from other developers. Download and install them, then open this screen again.'),
        items.map(([name, desc, k, ch]) => {
          const has = !!SOFT[k + 'Exists'], path = SOFT[k + 'BasePath'];
          return h('div', { class: 'row' }, h('div', { class: 'txt' }, h('div', { class: 't1' }, name),
            h('div', { class: 't2' }, desc + (has ? '' : ' Not installed.')), path ? h('div', { class: 't2' }, 'Installs to: ' + path) : null),
            UI.button('dl' + k, has ? 'Installed' : 'Download', () => send(ch), { sm: true, on: !has, disabled: has, icon: has ? 'check' : 'down' }));
        }),
        UI.hint('Install with the default settings. Some apps ask you to restart the computer afterwards.'),
        UI.button('cl', 'Close', close, { style: 'align-self: flex-end' })
      ]));
    });
  }
  softwareScreen('osdSoftware', 'Overlay needs two apps', [
    ['RTSS (RivaTuner Statistics Server)', 'Draws the overlay inside games and limits the frame rate.', 'RTSS', 'downloadRTSS'],
    ['HWiNFO', 'Reads temperatures, power and other sensors for the overlay.', 'HWiNFO', 'downloadHWiNFO']], 'osdSoftwareHide');
  softwareScreen('gyroscopeSoftware', 'Controller emulation needs two apps', [
    ['HidHide', 'Hides the built-in controller from games, so they only see the virtual one.', 'HidHide', 'downloadHidHide'],
    ['ViGEmBus', 'Creates the virtual Xbox or DS4 controller.', 'ViGEmBus', 'downloadViGEmBus']], 'gyroscopeSoftwareHide');
  softwareScreen('soundSoftware', 'Sound boost needs FxSound', [
    ['FxSound', 'Makes the speakers sound fuller and louder.', 'FxSound', 'downloadFxSound']], 'soundSoftwareHide');

  // ======================================================================== Turbo and CPU
  screen('cpuSetting', (p) => {
    const sf = p.supportFunc || {};
    const gmin = num(p.minGpuClk, 400), gmax = num(p.maxGpuClk, 1500);
    const st = { boost: !!p.cpuBoost, mask: !!p.smallProcessorMask, dirty: false, maxOn: !!p.enableCpuMaxClock, max: Math.min(6000, Math.max(1000, num(p.cpuMaxClock, 3000))),
      prio: num(p.cpuCorePriority, 1) || 1, gpuOn: !!p.enableGpuClk, gpu: Math.min(gmax, Math.max(gmin, num(p.gpuClk, gmin))) };
    const canPrio = sf.cpuCorePriority && p.allowCpuCorePriority, canGpu = sf.gpuClk && p.allowGpuClk;
    const close = () => send('CPUSettingsWindowClose');
    pushView({
      build: () => [UI.header('Turbo and CPU', close, UI.button('rst', 'Restore defaults', () => {
        send('cpuReset'); st.boost = true; st.maxOn = false; if (canPrio) st.prio = 1; if (canGpu) st.gpuOn = false; refresh(); toast('Defaults restored.');
      }, { sm: true })), scroll(
        UI.toggle('bo', 'CPU boost', st.boost, (v) => { st.boost = v; send('cpuBoostChanged', v); refresh(); }, { sub: 'Lets the CPU run above its base speed' }),
        sf.smallProcessorMask ? UI.toggle('mk', 'Ignore P-core / E-core scheduling', st.mask, (v) => { st.mask = v; st.dirty = true; send('smallProcessorMaskChanged', v); refresh(); },
          { sub: st.dirty ? 'Saved. Restart the device to apply it.' : 'Needs a restart' }) : null,
        UI.toggle('mx', 'Limit CPU top speed', st.maxOn, (v) => { st.maxOn = v; send('setEnableCpuMaxClock', v); refresh(); }, { onText: st.max + ' MHz' }),
        st.maxOn ? UI.slider('mxv', 'CPU top speed', { min: 1000, max: 6000, step: 100, value: st.max, delay: 1000, fmt: (x) => x + ' MHz',
          ticks: ['1000', '2000', '3000', '4000', '5000', '6000'], onChange: (x) => { st.max = x; send('cpuMaxClockChanged', x); } }) : null,
        canPrio ? UI.section('Which cores to use', UI.seg('pr', ['All cores', 'P-cores only', 'E-cores only', 'Prefer P-cores', 'Prefer E-cores'].map((l, i) => ({ label: l, value: i + 1 })),
          st.prio, (v) => { st.prio = v; send('setCpuCorePriority', v); refresh(); }, 3, 40)) : null,
        canGpu ? [UI.rule(),
          UI.toggle('gp', 'Fixed GPU speed', st.gpuOn, (v) => { st.gpuOn = v; send('setEnableGpuClk', v); refresh(); }, { sub: 'Keeps the GPU at one speed. Steadier, but uses more power.' }),
          st.gpuOn ? UI.slider('gpv', 'GPU speed', { min: gmin, max: gmax, step: 50, value: st.gpu, delay: 1000, fmt: (x) => x + ' MHz',
            ticks: [String(gmin), String(50 * Math.floor((gmax - gmin) / 2 / 50) + gmin), String(gmax)], onChange: (x) => { st.gpu = x; send('gpuClkChanged', x); } }) : null] : null
      ), UI.foot()],
      onBack: close
    });
  });

  // ======================================================================== Gyroscope
  const toUnit = (e) => (e == 1 || !(e > 0)) ? 0 : Math.min(200, parseInt(e / 100, 10));
  const fromUnit = (u) => u == 0 ? 1 : 100 * u;
  const toUnit2 = (e) => (e >= 32767 || !(e >= 20000)) ? 128 : Math.min(128, Math.round((e - 20000) / 100));
  const fromUnit2 = (u) => u >= 128 ? 32767 : 100 * u + 20000;
  screen('gyroscopeSetting', (p) => {
    const sf = p.supportFunc || {};
    const st = { on: !!p.gyroEnable, auto: !!p.gyroAutoStartup, mode: p.gyroControllerMode || 'MOUSE', native: String(p.gyroUnderlyingNative),
      axis: p.gyroAxisMode || 'XY', steer: p.gyroSteeringMode || 'RACING', angX: num(p.gyroXboxMaxSteeringXAngle, 45), angY: num(p.gyroXboxMaxSteeringYAngle, 45),
      trig: p.gyroTriggerMode || 'ALWAYS', adapt: p.gyroAdaptiveTriggerMode || 'PRESS', rocker: p.gyroSimulateRockerMode || 'RIGHT',
      hRev: p.gyroHorizontalReverse != 0, vRev: p.gyroVerticalReverse != 0, rRev: p.gyroRollReverse != 0,
      minX: toUnit(p.gyroXboxMinThumbXValue), minY: toUnit(p.gyroXboxMinThumbYValue), maxX: toUnit2(p.gyroXboxMaxThumbXValue), maxY: toUnit2(p.gyroXboxMaxThumbYValue),
      rate: {
        MOUSE: { h: num(p.gyroMouseHorizontalRate, 50), v: num(p.gyroMouseVerticalRate, 50), lh: num(p.gyroMouseLightHorizontalRate, 50), lv: num(p.gyroMouseLightVerticalRate, 50) },
        XBOX360: { h: num(p.gyroXboxHorizontalRate, 50), v: num(p.gyroXboxVerticalRate, 50), lh: num(p.gyroXboxLightHorizontalRate, 50), lv: num(p.gyroXboxLightVerticalRate, 50) }
      } };
    const close = () => send('GyroscopeSettingWindowClose');
    const isX = () => st.mode === 'XBOX360', isSteer = () => isX() && st.axis === 'STEERING', isAir = () => isSteer() && st.steer === 'AIRCRAFT';
    const adaptOk = () => !isSteer() && ['LT', 'RT', 'LTRT'].includes(st.trig);
    const isNative = () => st.native === '1' || st.native === 'true';
    function fix() {
      if (!isX() && st.axis === 'STEERING') { st.axis = 'XY'; send('gyroSetAxisMode', 'XY'); }
      if (isAir() && st.trig === 'ALWAYS') { st.trig = 'LT'; send('gyroSetTriggerMode', 'LT'); }
    }
    function setMode(m) {
      if (m === st.mode) return;
      if (m !== 'MOUSE' && !sendSync('checkHidHideAndViGEmBusExistState')) return;
      if (m === 'MOUSE') { send('gyroSetGyroMouseHorizontalRate', st.rate.MOUSE.h); send('gyroSetGyroMouseVerticalRate', st.rate.MOUSE.v); }
      if (m === 'XBOX360') { send('gyroSetGyroXboxHorizontalRate', st.rate.XBOX360.h); send('gyroSetGyroXboxVerticalRate', st.rate.XBOX360.v); }
      send('gyroSetControllerMode', m); st.mode = m; fix(); refresh();
    }
    const tog = (k, name, key, ch, sub) => UI.toggle(k, name, st[key], (v) => { st[key] = v; send(ch, v); refresh(); }, { sub, state: false });
    const reverses = () => [tog('rh', 'Reverse horizontal', 'hRev', 'gyroSetHorizontalReverse'), tog('rv', 'Reverse vertical', 'vRev', 'gyroSetVerticalReverse'),
      tog('rr', 'Reverse roll', 'rRev', 'gyroSetRollReverse')];
    const rateSlider = (k, name, field, chPart) => UI.slider(k, name, { min: 0, max: 100, value: st.rate[isX() ? 'XBOX360' : 'MOUSE'][field], keyStep: 2, delay: 500, ticks: ['0', '50', '100'],
      onChange: (x) => { const m = isX() ? 'XBOX360' : 'MOUSE'; st.rate[m][field] = x; send((m === 'XBOX360' ? 'gyroSetGyroXbox' : 'gyroSetGyroMouse') + chPart, x); } });
    const HINT = { MOUSE: 'Tilt the device to move the mouse pointer.',
      XBOX360: sf.gyroUnderlyingNative ? 'Tilt the device to move a joystick, on the built-in controller or a virtual Xbox controller.' : 'Tilt the device to move a joystick on a virtual Xbox controller.',
      DS4: 'Acts as a DS4 controller with motion sensing. Games that support DS4 motion read the tilt directly.' };
    const TRIG = [['Always', 'ALWAYS'], ['Off', 'NONE'], ['LT', 'LT'], ['RT', 'RT'], ['LT or RT', 'LTRT'], ['LB', 'LB'], ['RB', 'RB'], ['LB or RB', 'LBRB']];
    pushView(simple('Gyroscope', close, () => {
      const twoS = adaptOk() && st.adapt === 'TWO_SENSI';
      return [
        h('div', { class: 'section', style: 'gap: 8px' }, tog('on', 'Gyroscope', 'on', 'gyroSetGyroEnable'), tog('au', 'Start with OneXConsole', 'auto', 'gyroSetGyroAutoStartup')),
        UI.section('Acts as', UI.seg('md', [['Mouse', 'MOUSE'], ['Xbox controller', 'XBOX360'], ['DS4 controller', 'DS4']].map(([l, v]) => ({ label: l, value: v })), st.mode, setMode), UI.hint(HINT[st.mode])),
        sf.gyroUnderlyingNative && isX() ? UI.section('Send tilt to', UI.seg('nt', [{ label: 'Built-in controller', value: '1' }, { label: 'Virtual controller', value: '0' }],
          isNative() ? '1' : '0', (v) => { st.native = v; send('gyroSetUnderlyingNative', v); refresh(); })) : null,
        st.on && isX() && !(sf.gyroUnderlyingNative && isNative()) ? h('div', { class: 'row' },
          h('div', { class: 'txt' }, h('div', { class: 't1' }, 'Game ignores the virtual controller?'), h('div', { class: 't2' }, 'Make a running game detect it')),
          UI.button('fr', 'Force recognition', openForce, { sm: true })) : null,
        st.mode === 'DS4' ? reverses() : [
          UI.section('Motion', UI.seg('ax', [['Tilt (X/Y)', 'XY'], ['Turn (X/Z)', 'XZ']].concat(isX() ? [['Steering', 'STEERING']] : []).map(([l, v]) => ({ label: l, value: v })), st.axis,
            (v) => { st.axis = v; send('gyroSetAxisMode', v); fix(); refresh(); })),
          isSteer() ? [
            UI.section('Steering style', UI.seg('sm', [{ label: 'Racing', value: 'RACING' }, { label: 'Aircraft', value: 'AIRCRAFT' }], st.steer, (v) => { st.steer = v; send('gyroSetSteeringMode', v); fix(); refresh(); })),
            UI.slider('ax1', 'Maximum tilt, left and right', { min: 10, max: 80, value: st.angX, delay: 500, fmt: (x) => x + '°', ticks: ['10°', '45°', '80°'], onChange: (x) => { st.angX = x; send('gyroSetGyroXboxMaxSteeringXAngle', x); } }),
            isAir() ? UI.slider('ax2', 'Maximum tilt, forward and back', { min: 10, max: 80, value: st.angY, delay: 500, fmt: (x) => x + '°', ticks: ['10°', '45°', '80°'], onChange: (x) => { st.angY = x; send('gyroSetGyroXboxMaxSteeringYAngle', x); } }) : null
          ] : null,
          UI.section('Active when', UI.seg('tg', TRIG.filter(([, v]) => !(isAir() && v === 'ALWAYS')).map(([l, v]) => ({ label: l, value: v })), st.trig,
            (v) => { st.trig = v; send('gyroSetTriggerMode', v); refresh(); }, 4, 38)),
          adaptOk() ? UI.section('Trigger press', UI.seg('ad', [['Press', 'PRESS'], ['Full press', 'FULL_PRESS'], ['Half or full', 'TWO_SENSI']].map(([l, v]) => ({ label: l, value: v })), st.adapt,
            (v) => { st.adapt = v; send('gyroSetAdaptiveTriggerMode', v); refresh(); }), st.adapt === 'TWO_SENSI' ? UI.hint('Half press and full press each get their own sensitivity.') : null) : null,
          !isSteer() ? [rateSlider('sh', (twoS ? 'Full press: ' : '') + 'Horizontal sensitivity', 'h', 'HorizontalRate'),
            rateSlider('sv', (twoS ? 'Full press: ' : '') + 'Vertical sensitivity', 'v', 'VerticalRate')] : null,
          twoS ? [rateSlider('slh', 'Half press: horizontal sensitivity', 'lh', 'LightHorizontalRate'), rateSlider('slv', 'Half press: vertical sensitivity', 'lv', 'LightVerticalRate')] : null,
          isX() ? UI.section('Joystick', UI.seg('rk', [{ label: 'Left stick', value: 'LEFT' }, { label: 'Right stick', value: 'RIGHT' }], st.rocker, (v) => { st.rocker = v; send('gyroSetSimulateRockerMode', v); refresh(); })) : null,
          !isSteer() ? reverses() : null,
          isX() ? [UI.rule(),
            UI.slider('mnx', 'Smallest stick movement, X', { min: 0, max: 200, value: st.minX, keyStep: 5, delay: 500, fmt: (u) => String(fromUnit(u)), ticks: ['1', '5k', '10k', '15k', '20k'], onChange: (u) => { st.minX = u; send('gyroSetGyroXboxMinThumbXValue', fromUnit(u)); } }),
            UI.slider('mny', 'Smallest stick movement, Y', { min: 0, max: 200, value: st.minY, keyStep: 5, delay: 500, fmt: (u) => String(fromUnit(u)), ticks: ['1', '5k', '10k', '15k', '20k'], onChange: (u) => { st.minY = u; send('gyroSetGyroXboxMinThumbYValue', fromUnit(u)); } }),
            UI.slider('mxx', 'Largest stick movement, X', { min: 0, max: 128, value: st.maxX, keyStep: 4, delay: 500, fmt: (u) => u >= 128 ? 'No limit' : String(fromUnit2(u)), ticks: ['20k', '25k', '30k', 'No limit'], onChange: (u) => { st.maxX = u; send('gyroSetGyroXboxMaxThumbXValue', fromUnit2(u)); } }),
            UI.slider('mxy', 'Largest stick movement, Y', { min: 0, max: 128, value: st.maxY, keyStep: 4, delay: 500, fmt: (u) => u >= 128 ? 'No limit' : String(fromUnit2(u)), ticks: ['20k', '25k', '30k', 'No limit'], onChange: (u) => { st.maxY = u; send('gyroSetGyroXboxMaxThumbYValue', fromUnit2(u)); } }),
            UI.hint('Smallest movement helps games that ignore tiny stick input. Largest movement caps how far the stick goes.')] : null
        ]
      ];
    }));
    async function openForce() {
      const list = (await invoke('xInputPlusListProcess')) || [];
      pushView(simple('Force recognition', () => popView(), () => [
        UI.hint('Some games only look for built-in controllers. Pick the running game to make it see the virtual Xbox controller.'),
        list.length ? list.map((pr, i) => h('div', { class: 'row' },
          pr.icon ? h('img', { src: pr.icon, alt: '', width: 24, height: 24, style: 'flex: none' }) : null,
          h('div', { class: 'txt' }, h('div', { class: 't1' }, pr.name || pr.exePath || 'App')),
          UI.button('in' + i, 'Force recognition', async () => {
            const r = await invoke('xInputPlusInjectProcess', pr.processId);
            toast(r && r.success ? 'Done. The game should now see the controller.' : ((r && r.msg) || "Couldn't do it."));
          }, { sm: true }))) : h('div', { class: 'empty' }, 'No running apps found.')
      ], { onBack: () => popView() }));
    }
  });

  // ======================================================================== Fan presets
  const FAN_T = [45, 55, 65, 75, 85], FAN_DEF = [35, 45, 60, 75, 85];
  function fanChart(id, speeds, editing) {
    const W = 484, H = 200, x0 = 34, y0 = 10, cw = 440, ch = 160;
    const X = (t) => x0 + (t - 35) / 60 * cw, Y = (s) => y0 + ch - (Math.max(30, s) - 30) / 70 * ch;
    const pts = FAN_T.map((t, i) => [X(t), Y(speeds[i])]);
    const poly = pts.map(([x, y]) => x.toFixed(1) + ',' + y.toFixed(1)).join(' ');
    const svg = [30, 50, 70, 100].map(s => `<line x1="${x0}" x2="${x0 + cw}" y1="${Y(s)}" y2="${Y(s)}" stroke="#3d3f44"/><text x="${x0 - 6}" y="${Y(s) + 4}" fill="#a8abb2" font-size="11" text-anchor="end">${s}%</text>`).join('') +
      [35, 45, 55, 65, 75, 85, 95].map(t => `<text x="${X(t)}" y="${y0 + ch + 18}" fill="#a8abb2" font-size="11" text-anchor="middle">${t}°</text>`).join('') +
      `<polygon points="${pts[0][0]},${y0 + ch} ${poly} ${pts[4][0]},${y0 + ch}" fill="${editing ? '#3a8f3f' : '#5b5e65'}" fill-opacity="0.35"/>` +
      `<polyline points="${poly}" fill="none" stroke="#fff" stroke-width="2"/>` + pts.map(([x, y]) => `<rect x="${x - 6}" y="${y - 12}" width="12" height="24" rx="6" fill="#fff"/>`).join('');
    const el = h('div', { id, role: 'img', 'aria-label': 'Fan curve: ' + FAN_T.map((t, i) => `${t} °C ${speeds[i]}%`).join(', ') });
    el.innerHTML = `<svg width="100%" viewBox="0 0 ${W} ${H}" style="display:block">${svg}</svg>`;
    return el;
  }
  screen('fanPreSetting', (p) => {
    const F = S.fan = S.fan || { s: [FAN_DEF.slice(), FAN_DEF.slice()], edit: [false, false] };
    [p.fanPreset1, p.fanPreset2].forEach((pr, n) => {
      if (Array.isArray(pr) && pr.length === 5 && pr[0][0] != 40) F.s[n] = pr.map(x => Math.round(Math.min(100, Math.max(30, num(x[1], 0.3) * 100)) / 5) * 5);
    });
    F.edit = [false, false];
    const close = () => send('fanPreSetting_set', JSON.stringify(FAN_T.map((t, i) => [t, F.s[0][i] / 100])), JSON.stringify(FAN_T.map((t, i) => [t, F.s[1][i] / 100])));
    const block = (n) => [
      h('div', { class: 'label', style: 'display: flex; align-items: center; gap: 8px' }, h('span', { style: 'flex: 1; font-size: 15px; font-weight: 600; color: #fff' }, 'Preset ' + (n + 1)),
        UI.button('ed' + n, F.edit[n] ? 'Done' : 'Edit', () => { F.edit[n] = !F.edit[n]; refresh(); }, { sm: true, on: F.edit[n] }),
        UI.button('rs' + n, 'Reset', () => { F.s[n] = FAN_DEF.slice(); refresh(); }, { sm: true, disabled: !F.edit[n] })),
      fanChart('fc' + n, F.s[n], F.edit[n]),
      F.edit[n] ? FAN_T.map((t, i) => UI.slider('f' + n + i, t + ' °C', { min: 30, max: 100, step: 5, value: F.s[n][i], fmt: (x) => x + '%', delay: 0,
        onInput: (x) => { F.s[n][i] = x; const c = document.getElementById('fc' + n); if (c) c.replaceWith(fanChart('fc' + n, F.s[n], true)); } })) : null
    ];
    pushView(simple('Fan presets', close, () => [
      UI.hint('Fan speed at each temperature. Choose Edit, then change the speed for each temperature. Both presets are saved when you close this screen.'),
      UI.section(null, block(0)), UI.rule(), UI.section(null, block(1))
    ]));
  });

  // ======================================================================== Sound
  screen('soundSetting', (p) => {
    const st = { on: !!p.soundEffectEnable, eff: p.soundEffectValue, dev: p.outputDeviceId };
    const EFF = { 'Classic Processing': 'Classic processing' };
    pushView({
      build: () => [UI.header('Sound', () => send('HomeSoundSettingClose')), scroll(
        UI.toggle('bo', 'Boost sound', st.on, (v) => { st.on = v; send('setSoundEffect', v); refresh(); }, { sub: 'Uses FxSound to make speakers fuller and louder' }),
        UI.section('Sound effect', UI.list('ef', (p.soundEffects || []).map(e => ({ label: EFF[e.value] || e.label || e.value, value: e.value })), st.eff,
          (v) => { st.eff = v; send('selectSoundEffect', v); refresh(); })),
        UI.section('Output device', (p.outputDevices || []).length ? UI.list('dv', p.outputDevices.map(d => ({ label: d.name, value: d.id })), st.dev,
          (v) => { st.dev = v; send('selectOutputDevice', v); refresh(); }) : h('div', { class: 'empty' }, 'No output devices found.')),
        UI.hint('Changes apply when you close this screen.')), UI.foot()],
      onBack: () => send('closeSoundSetting')
    });
  });

  // ======================================================================== Fridge
  const gb = (b) => (num(b) / 1073741824).toFixed(1) + ' GB';
  screen('fridgeSetting', () => {
    const st = { mem: null, procs: null };
    const close = () => invoke('FridgeSettingWindowClose');
    const hib = async (ch, msg) => { if (await confirmBox(msg, 'Hibernate')) invoke(ch); };
    pushView(simple('Fridge', close, () => {
      const m = st.mem, total = m ? num(m.totalMemory) : 0, used = m ? total - num(m.availMemory) : 0;
      let pct = total ? Math.floor(used / total * 100) : 0; if (total && used > 0 && pct < 1) pct = 1;
      return [
        UI.hint('Freeze an app to pause it and free up the processor. Frozen apps pick up where they left off.'),
        UI.section('Hibernate with one press', two(
          UI.button('h1', [h('span', null, 'Freeze this app, then hibernate'), h('span', { class: 't2' }, 'The game in front')],
            () => hib('fridgeTmpSuspendTopmostProcessThenHibernate', 'Freeze the app in front and hibernate the device now?'), { style: 'flex-direction: column; align-items: flex-start; gap: 2px; min-height: 64px; padding: 0 14px' }),
          UI.button('h2', [h('span', null, 'Freeze all apps, then hibernate'), h('span', { class: 't2' }, 'Every open window')],
            () => hib('fridgeTmpSuspendAllProcessThenHibernate', 'Freeze every open app and hibernate the device now?'), { style: 'flex-direction: column; align-items: flex-start; gap: 2px; min-height: 64px; padding: 0 14px' }))),
        UI.section(UI.label('Memory', m ? gb(used) + ' of ' + gb(total) + ' used' : '…'), h('div', { class: 'bar' }, h('i', { style: `width: ${pct}%` }))),
        UI.section('Apps', st.procs == null ? h('div', { class: 'empty' }, 'Loading…') : (!st.procs.length ? h('div', { class: 'empty' }, 'No apps to freeze.') :
          st.procs.map((pr, i) => h('div', { class: 'row' },
            pr.icon ? h('img', { src: pr.icon, alt: '', width: 24, height: 24, style: 'flex: none' }) : null,
            h('div', { class: 'txt' }, h('div', { class: 't1' }, pr.name || pr.exePath)),
            UI.button('p' + i, pr.suspending ? 'Frozen' : 'Running', async () => {
              const want = !pr.suspending; pr.suspending = want; refresh();
              const ok = await invoke(want ? 'fridgeSuspendProcess' : 'fridgeResumeProcess', pr.processId);
              if (!ok) { pr.suspending = !want; refresh(); toast("Couldn't change that app."); }
            }, { sm: true, on: !!pr.suspending, style: 'min-width: 86px' })))))
      ];
    }));
    invoke('fridgeGetMemoryStatusInfo').then(r => { st.mem = r || null; if (isCur('fridgeSetting')) refresh(); });
    invoke('fridgeListProcess').then(r => { st.procs = Array.isArray(r) ? r : []; if (isCur('fridgeSetting')) refresh(); });
  });

  // ======================================================================== Presets
  function presetsScreen(p) {
    const cb = p.selectCallbackEvent, st = { list: null, sel: null };
    const close = () => send('gamePresetsWindowClose');
    pushView(simple('Presets', close, () => [
      UI.hint('Choose a preset to apply. A preset sets power limit, fan and other settings in one go.'),
      st.list == null ? h('div', { class: 'empty' }, 'Loading…') : (st.list.length
        ? UI.list('ps', st.list.map(x => ({ label: x.title || ('Preset ' + x.id), value: x.id })), st.sel, (id) => { st.sel = id; if (cb) send(cb, id); send('gamePresetSelected', id); }, 52)
        : h('div', { class: 'empty' }, 'No presets yet.')),
      UI.button('add', 'Add preset', () => send('toCheckOrSetGamePresets'), { icon: 'plus', style: 'align-self: flex-start' })
    ]));
    invoke('listGameSettingPreset').then(r => {
      st.list = Array.isArray(r) ? r : [];
      if (!isCur('gamePresetsSel') && !isCur('gamesettingpresets')) return;
      refresh(); const first = document.querySelector('#panel .view:not([hidden]) [data-k="ps:0"]'); if (first) G.setFocus(first);
    });
  }
  screen('gamePresetsSel', presetsScreen);
  screen('gamesettingpresets', presetsScreen);

  // ======================================================================== Battery care
  G.on('set_chargeLimit_success', () => { if (S.battery) S.battery.prev = S.battery.limit; });
  G.on('set_chargeLimit_failure', () => { if (S.battery) { S.battery.limit = S.battery.prev; if (isCur('batteryProtection')) refresh(); } });
  G.on('operationFailure', () => toast("That didn't work. Try again."));
  screen('batteryProtection', (p) => {
    const lim = Math.min(100, Math.max(50, num(p.chargeLimit, 100)));
    const st = S.battery = { limit: lim, prev: lim, by: num(p.byPassPowerMode), on: num(p.byPassPowerMode) !== 0 };
    const close = () => send('BatteryProtectionWindowClose');
    pushView(simple('Battery care', close, () => [
      UI.slider('cl', 'Charge limit', { min: 50, max: 100, step: 5, value: st.limit, delay: 500, fmt: (x) => x + '%', ticks: ['50%', '75%', '100%'],
        onChange: (x) => { st.limit = x; send('chargeLimitChanged', x); } }),
      UI.hint('Stopping at a lower charge helps the battery last longer.'), UI.rule(),
      UI.toggle('bp', 'Bypass charging', st.on, async (v) => {
        const ok = await invoke('byPassPowerModeChanged', v ? (st.by || 1) : 0);
        if (ok) { st.on = v; if (v && !st.by) st.by = 1; refresh(); }
      }, { sub: 'Runs straight from the charger without charging the battery' }),
      st.on ? UI.section('Bypass charging is on', UI.list('bm', [{ label: 'Except when asleep or shut down', value: 1 }, { label: 'Always', value: 2 }], st.by,
        async (v) => { if (await invoke('byPassPowerModeChanged', v)) { st.by = v; refresh(); } }),
        UI.hint('Bypass charging needs a charger strong enough to power the device on its own.')) : null
    ]));
  });

  // ======================================================================== Settings
  const K12 = { k12BackToVolume: 'X1 and X2 keys control volume', k12BackToVolume2: 'Volume keys act as function keys' };
  screen('funcSetting', (p) => {
    const sf = p.supportFunc || {};
    const b = (v) => v == 1;
    const st = { startOnPower: b(p.bStartOnPower), mgr: p.bStartOnPowerMgr == null ? null : b(p.bStartOnPowerMgr), pnp: b(p.bIntelPnPPowerMode), turbo: b(p.bIntelTurboBoost),
      mute: b(p.bOperateMute), kb: b(p.bActiveHandlerKeyboard), kbSize: num(p.bActiveHandlerKeyboardSizeLevel, 3) || 3, mouse: b(p.bActiveMouseSimulate),
      rsr: p.bOneKeyRSR == null ? null : b(p.bOneKeyRSR), app: b(p.bOneKeyApp), k12: p.bK12BackToVolume == null ? null : b(p.bK12BackToVolume),
      vk: b(p.bCloseControllerToVKMapping), proxy: b(p.disableNetworkProxy), fs: b(p.bOneKeyFullscreen), fsKeep: b(p.bFsKeep), fsMode: p.fullscreenMode || 'PULLING' };
    const close = () => send('funcSettingWindowClose');
    const t = (k, name, ch) => UI.toggle(k, name, st[k], () => { st[k] = !st[k]; send(ch); refresh(); }, { state: false });
    pushView(simple('Settings', close, () => [
      h('div', { class: 'section', style: 'gap: 6px' },
        t('startOnPower', 'Start with Windows', 'to_set_startonpower'),
        st.mgr != null ? t('mgr', 'Open game library at start-up', 'to_set_startOnPowerMgr') : null,
        sf.intelPnPPowerMode ? t('pnp', 'Intel dynamic performance mode', 'to_set_intelPnPPowerMode') : null,
        sf.intelTurboBoost ? t('turbo', 'Intel Turbo Boost', 'to_set_intelTurboBoost') : null,
        t('mute', 'Mute interface sounds', 'to_set_operateMute'),
        t('kb', 'Controller keyboard', 'to_set_activeHandlerKeyboard'),
        st.kb ? UI.section('Keyboard size', UI.seg('kbs', [1, 2, 3, 4, 5].map(n => ({ label: String(n), value: n })), st.kbSize, (v) => { st.kbSize = v; send('to_set_activeHandlerKeyboardSizeLevel', v); refresh(); })) : null,
        t('mouse', 'Mouse mode hotkey (Back + Start)', 'to_set_activeMouseSimulate'),
        st.rsr != null ? t('rsr', 'AMD RSR hotkey (D-pad left + Start)', 'to_set_oneKeyRSR') : null,
        t('app', 'App key (Back + X)', 'to_set_oneKeyApp'),
        st.k12 != null ? t('k12', K12[p.k12BackToVolumeLabelKey] || K12.k12BackToVolume, 'to_set_k12BackToVolume') : null,
        t('vk', 'Stop the controller from driving Windows menus', 'to_set_closeControllerToVKMapping'),
        t('proxy', 'Disable network proxy', 'to_set_disableNetworkProxy')),
      UI.section('Full screen', p.lsFullscreenShortcut ? UI.hint('On this device the full-screen hotkey is used by Lossless Scaling.') : [
        UI.hint('Stretches a windowed game to fill the screen.'),
        t('fs', 'Full-screen hotkey (D-pad up + Start)', 'to_set_oneKeyFullscreen'),
        UI.seg('fsm', [['Stretch window', 'PULLING'], ['FSR / RSR', 'RSR'], ['Integer', 'INTEGER']].map(([l, v]) => ({ label: l, value: v })), st.fsMode,
          (v) => { st.fsMode = v; send('to_set_fullscreenmode', v); refresh(); }),
        t('fsKeep', 'Stay in full screen', 'to_set_fullscreenkeep')])
    ]));
  });

  G.screen = screen; G.S = S; G.scroll = scroll; G.onOff = onOff; G.isCur = isCur; G.msgText = msgText;
  void origShow;
})();
