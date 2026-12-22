// OneXConsole (GraphiteUltra build) fixes, v2 + v3 entries.
// NOTE: v3 was built with patch/onex_fixes.py (the device has no Node). That file is the source of truth;
// it also rewrites the two v2 "gx: hid recheck" / "gx: vibration restored" console.log calls to k.A.info.
// Usage: node onex-fixes.js <file-key> <in> <out>      file-key: background | qs
// Every anchor must match exactly once or nothing is written.
'use strict';
const fs = require('fs');

const BACKGROUND = [
  {
    id: 'resume: re-check controller + restore vibration',
    why: 'After wake the app clears its controller (HID) link and only re-checks it once, ~10s+ later, from the monitor loop. ' +
         'Re-check it right away and a few more times. Also re-send the saved vibration level, which the wake handler never restored.',
    anchor: 'Ne.markReload();var e=await C.A.load();if(Qe.resumeReset(),',
    replace:
      'Ne.markReload();' +
      'try{[600,2e3,4500,8e3].forEach(d=>setTimeout(()=>{Oe.checkHIDStatus().then(()=>console.log("gx: hid recheck",d)).catch(x=>k.A.error(x))},d))}catch(x){k.A.error(x)}' +
      'var e=await C.A.load();' +
      'try{if(o.default.supportFunc.vibration&&null!=e.vibrationLevel){const __gxLv=e.vibrationLevel;' +
      '[6e3,12e3].forEach(d=>setTimeout(async()=>{try{await H.setLevel(__gxLv,!1);console.log("gx: vibration restored ->",__gxLv)}catch(x){k.A.error(x)}},d))}}catch(x){k.A.error(x)}' +
      'if(Qe.resumeReset(),',
  },
  {
    id: 'resume: restart monitor loop sooner',
    why: 'The monitor loop (presets, fan curve, controller checks) was restarted 5s after the wake work finished, then waited 3s more.',
    anchor: 'await Zn.stop(),setTimeout(async function(){await Zn.run()},5e3)',
    replace: 'await Zn.stop(),setTimeout(async function(){await Zn.run()},2e3)',
  },
  {
    id: 'power source: keep a handle to powerMonitor',
    why: 'Needed so the monitor loop can read the real plugged/battery state.',
    anchor: 'n.powerMonitor.on("on-ac",()=>{',
    replace: 'globalThis.__gxPM=n.powerMonitor,n.powerMonitor.on("on-ac",()=>{',
  },
  {
    id: 'power source: read real state every loop',
    why: 'Plugged/battery state only came from on-ac/on-battery events, which can be missed (e.g. plugging in while asleep), leaving the wrong preset.',
    anchor: 'if(null!=o.default.adjustMaxTdpType&&await ut.adjustMaxTdp(!1),o.default.supportFunc.enableGamePresets){let e=null;',
    replace:
      'try{globalThis.__gxPM&&(o.default.onBatteryPower=globalThis.__gxPM.isOnBatteryPower())}catch(x){}' +
      'if(null!=o.default.adjustMaxTdpType&&await ut.adjustMaxTdp(!1),o.default.supportFunc.enableGamePresets){let e=null;',
  },
  {
    id: 'presets: queue instead of dropping',
    why: 'If a preset was still being applied when you plugged/unplugged, the new request was silently dropped and never retried.',
    anchor: 'if(pr)return void i();pr=!0;',
    replace: 'for(let __w=0;pr&&__w<150;__w++)await new Promise(q=>setTimeout(q,100));pr=!0;',
  },
  {
    id: 'presets: always re-send TDP on plug/unplug',
    why: 'TDP was skipped when the saved value already matched, even if the hardware had reset its limit on the power change. ' +
         'On a power change, always send it, and again 4s later.',
    anchor: 'r.tdp!=t&&(await Qe.setTdp(t),r.tdp=t)',
    replace: '(r.tdp!=t||a)&&(await Qe.setTdp(t),r.tdp=t,a&&setTimeout(()=>{Promise.resolve().then(()=>Qe.setTdp(t)).then(()=>console.log("gx: tdp re-sent",t)).catch(x=>k.A.error(x))},4e3))',
  },
  {
    id: 'presets: save fan Auto mode',
    why: 'Switching to Auto turned on auto control but never saved fanMode=0, so the manual fan curve kept running and the toggle stayed on manual.',
    anchor: '0==t?await ft.automate(!0):1!=t&&2!=t||(await ft.automate(!1),r.fanMode=t)',
    replace: '0==t?(await ft.automate(!0),r.fanMode=0):1!=t&&2!=t||(await ft.automate(!1),r.fanMode=t)',
  },
  {
    id: 'presets: tell the panel the fan mode',
    why: 'The quick settings panel was sent TDP etc. after a preset change, but not the fan mode.',
    anchor: 'o.default.QuickSettingWindow.setCurrentSetting({tdp:r.tdp,tffMode:r.tffMode,rgbEnable:r.rgbEnable',
    replace: 'o.default.QuickSettingWindow.setCurrentSetting({tdp:r.tdp,fanMode:r.fanMode,tffMode:r.tffMode,rgbEnable:r.rgbEnable',
  },
  {
    id: 'focus: helper',
    why: 'Pull the full-screen app to the front when Windows (esp. Xbox FSE) refuses to give it focus.',
    anchor: 'const hy={win:()=>ty,',
    replace:
      'globalThis.__gxForceFg=function(w){try{if(!w||w.isDestroyed())return;' +
      'let fse=globalThis.__gxFseOn;' +
      'if(void 0===fse){Hl.fseIsEnabled().then(v=>{globalThis.__gxFseOn=!!v}).catch(()=>{});fse=!1}' +
      'const go=n=>{try{if(w.isDestroyed()||!w.isVisible()||w.isFocused())return;' +
      'if(globalThis.__gxFseOn){try{r(85200).keyTap("shift")}catch(e){}}' +
      'w.setAlwaysOnTop(!0,"screen-saver");w.show();w.moveTop();w.focus();w.webContents.focus();' +
      'setTimeout(()=>{try{w.isDestroyed()||w.setAlwaysOnTop(!1)}catch(e){}},400);' +
      'console.log("gx: forced foreground attempt",n,"fse=",!!globalThis.__gxFseOn)}catch(e){k.A.error(e)}};' +
      '[80,600,1500].forEach((d,i)=>setTimeout(()=>go(i+1),d))}catch(e){k.A.error(e)}};' +
      'const hy={win:()=>ty,',
  },
  {
    id: 'focus: call helper after show',
    why: 'Run it right after the full-screen app window is shown.',
    anchor: 'ty.setContentSize(ey,Qf),ty.show();',
    replace: 'ty.setContentSize(ey,Qf),ty.show(),globalThis.__gxForceFg&&globalThis.__gxForceFg(ty);',
  },
  // ---- v3 ----
  {
    id: 'controller: shared reconnect helper, run it on unlock',
    why: 'Wake from hibernation, wait on the lock screen until the screen turns off (Modern Standby), then power on and unlock: ' +
         'the second wake does not reliably raise "resume", so the wake fix never ran. Unlocking now always reconnects the controller.',
    anchor: 'n.powerMonitor.on("unlock-screen",async()=>{console.log("unlock-screen")})',
    replace:
      'globalThis.__gxHidKick=async function(why,clear){try{k.A.info("gx: hid kick "+why);' +
      'if(clear){try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload()}' +
      '[300,1500,3500,7e3].forEach(d=>setTimeout(()=>{Oe.checkHIDStatus().then(()=>k.A.info("gx: hid recheck "+why+" "+d)).catch(x=>k.A.error(x))},d))' +
      '}catch(e){k.A.error(e)}},' +
      'n.powerMonitor.on("lock-screen",()=>{k.A.info("gx: lock-screen")}),' +
      'n.powerMonitor.on("unlock-screen",async()=>{console.log("unlock-screen");globalThis.__gxHidKick("unlock",!0)})',
  },
  {
    id: 'controller: reconnect quickly when devices change',
    why: 'On device change the app waited 4s, cleared the link, then left the reconnect to the next monitor-loop pass (~10s). Now 1.5s, then reconnect at once.',
    anchor: 'a=setTimeout(async function(){try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload(),a=null},4e3)',
    replace:
      'a=setTimeout(async function(){if(a=null,globalThis.__gxHidKick)return void await globalThis.__gxHidKick("devchange",!0);' +
      'try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload()},1500)',
  },
  { id: 'log: suspend to the log file', anchor: 'console.log("system suspend")', replace: 'console.log("system suspend"),k.A.info("gx: system suspend")' },
  { id: 'log: resume to the log file',  anchor: 'console.log("system resume")',  replace: 'console.log("system resume"),k.A.info("gx: system resume")' },
];

const QS = [
  {
    id: 'panel: move fan toggle on live updates',
    why: 'The quick settings panel ignored fan mode in live updates and only read it when opened.',
    anchor: 'null!=i.tffMode&&(e.tffMode=i.tffMode),',
    replace: 'null!=i.fanMode&&(e.fanMode=i.fanMode),null!=i.tffMode&&(e.tffMode=i.tffMode),',
  },
];

const SETS = { background: BACKGROUND, qs: QS };

function count(h, n) { let c = 0, i = 0; while ((i = h.indexOf(n, i)) !== -1) { c++; i += n.length; } return c; }
function apply(src, patches) {
  for (const p of patches) {
    const c = count(src, p.anchor);
    if (c !== 1) throw new Error(`${p.id}: anchor found ${c} times (expected 1), so not patching`);
  }
  for (const p of patches) src = src.replace(p.anchor, () => p.replace);
  return src;
}
module.exports = { SETS, apply };

if (require.main === module) {
  const [key, inp, out] = process.argv.slice(2);
  const set = SETS[key];
  if (!set || !inp || !out) { console.error('usage: node onex-fixes.js background|qs <in> <out>'); process.exit(2); }
  fs.writeFileSync(out, apply(fs.readFileSync(inp, 'utf8'), set));
  for (const p of set) console.log('applied:', p.id);
}
