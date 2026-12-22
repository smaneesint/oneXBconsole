# OneXConsole (GraphiteUltra build) fixes, v3. Python port of onex-fixes.js (the device has no Node).
# Usage: python -I onex_fixes.py <background|qs> <in> <out> [--v2]
#   --v2 applies only the v2 patches with their v2 text (used to prove this port matches the installed v2).
# Every anchor must match exactly once or nothing is written.
import sys

V2_BACKGROUND = [
    dict(
        id='resume: re-check controller + restore vibration',
        anchor='Ne.markReload();var e=await C.A.load();if(Qe.resumeReset(),',
        replace=(
            'Ne.markReload();'
            'try{[600,2e3,4500,8e3].forEach(d=>setTimeout(()=>{Oe.checkHIDStatus().then(()=>console.log("gx: hid recheck",d)).catch(x=>k.A.error(x))},d))}catch(x){k.A.error(x)}'
            'var e=await C.A.load();'
            'try{if(o.default.supportFunc.vibration&&null!=e.vibrationLevel){const __gxLv=e.vibrationLevel;'
            '[6e3,12e3].forEach(d=>setTimeout(async()=>{try{await H.setLevel(__gxLv,!1);console.log("gx: vibration restored ->",__gxLv)}catch(x){k.A.error(x)}},d))}}catch(x){k.A.error(x)}'
            'if(Qe.resumeReset(),'
        ),
    ),
    dict(
        id='resume: restart monitor loop sooner',
        anchor='await Zn.stop(),setTimeout(async function(){await Zn.run()},5e3)',
        replace='await Zn.stop(),setTimeout(async function(){await Zn.run()},2e3)',
    ),
    dict(
        id='power source: keep a handle to powerMonitor',
        anchor='n.powerMonitor.on("on-ac",()=>{',
        replace='globalThis.__gxPM=n.powerMonitor,n.powerMonitor.on("on-ac",()=>{',
    ),
    dict(
        id='power source: read real state every loop',
        anchor='if(null!=o.default.adjustMaxTdpType&&await ut.adjustMaxTdp(!1),o.default.supportFunc.enableGamePresets){let e=null;',
        replace=(
            'try{globalThis.__gxPM&&(o.default.onBatteryPower=globalThis.__gxPM.isOnBatteryPower())}catch(x){}'
            'if(null!=o.default.adjustMaxTdpType&&await ut.adjustMaxTdp(!1),o.default.supportFunc.enableGamePresets){let e=null;'
        ),
    ),
    dict(
        id='presets: queue instead of dropping',
        anchor='if(pr)return void i();pr=!0;',
        replace='for(let __w=0;pr&&__w<150;__w++)await new Promise(q=>setTimeout(q,100));pr=!0;',
    ),
    dict(
        id='presets: always re-send TDP on plug/unplug',
        anchor='r.tdp!=t&&(await Qe.setTdp(t),r.tdp=t)',
        replace='(r.tdp!=t||a)&&(await Qe.setTdp(t),r.tdp=t,a&&setTimeout(()=>{Promise.resolve().then(()=>Qe.setTdp(t)).then(()=>console.log("gx: tdp re-sent",t)).catch(x=>k.A.error(x))},4e3))',
    ),
    dict(
        id='presets: save fan Auto mode',
        anchor='0==t?await ft.automate(!0):1!=t&&2!=t||(await ft.automate(!1),r.fanMode=t)',
        replace='0==t?(await ft.automate(!0),r.fanMode=0):1!=t&&2!=t||(await ft.automate(!1),r.fanMode=t)',
    ),
    dict(
        id='presets: tell the panel the fan mode',
        anchor='o.default.QuickSettingWindow.setCurrentSetting({tdp:r.tdp,tffMode:r.tffMode,rgbEnable:r.rgbEnable',
        replace='o.default.QuickSettingWindow.setCurrentSetting({tdp:r.tdp,fanMode:r.fanMode,tffMode:r.tffMode,rgbEnable:r.rgbEnable',
    ),
    dict(
        id='focus: helper',
        anchor='const hy={win:()=>ty,',
        replace=(
            'globalThis.__gxForceFg=function(w){try{if(!w||w.isDestroyed())return;'
            'let fse=globalThis.__gxFseOn;'
            'if(void 0===fse){Hl.fseIsEnabled().then(v=>{globalThis.__gxFseOn=!!v}).catch(()=>{});fse=!1}'
            'const go=n=>{try{if(w.isDestroyed()||!w.isVisible()||w.isFocused())return;'
            'if(globalThis.__gxFseOn){try{r(85200).keyTap("shift")}catch(e){}}'
            'w.setAlwaysOnTop(!0,"screen-saver");w.show();w.moveTop();w.focus();w.webContents.focus();'
            'setTimeout(()=>{try{w.isDestroyed()||w.setAlwaysOnTop(!1)}catch(e){}},400);'
            'console.log("gx: forced foreground attempt",n,"fse=",!!globalThis.__gxFseOn)}catch(e){k.A.error(e)}};'
            '[80,600,1500].forEach((d,i)=>setTimeout(()=>go(i+1),d))}catch(e){k.A.error(e)}};'
            'const hy={win:()=>ty,'
        ),
    ),
    dict(
        id='focus: call helper after show',
        anchor='ty.setContentSize(ey,Qf),ty.show();',
        replace='ty.setContentSize(ey,Qf),ty.show(),globalThis.__gxForceFg&&globalThis.__gxForceFg(ty);',
    ),
]

# v3: the same patches, with the wake-related log lines written to the app's log file
# (C:\Windows\OEM\gz_log\<date>.log) instead of the console, so the timing can be checked on the device.
def _v3_edit(p):
    p = dict(p)
    p['replace'] = (p['replace']
        .replace('console.log("gx: hid recheck",d)', 'k.A.info("gx: hid recheck resume "+d)')
        .replace('console.log("gx: vibration restored ->",__gxLv)', 'k.A.info("gx: vibration restored -> "+__gxLv)'))
    return p

V3_NEW = [
    dict(
        id='controller: shared reconnect helper, run it on unlock',
        why='Bug: wake from hibernation, leave it on the lock screen until the screen turns off, then power on and unlock. '
            'This device uses Modern Standby, so the screen turning off puts it into standby again; the second wake does not '
            'reliably raise the "resume" event, so the wake fix never ran. Unlocking now always reconnects the controller.',
        anchor='n.powerMonitor.on("unlock-screen",async()=>{console.log("unlock-screen")})',
        replace=(
            'globalThis.__gxHidKick=async function(why,clear){try{k.A.info("gx: hid kick "+why);'
            'if(clear){try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload()}'
            '[300,1500,3500,7e3].forEach(d=>setTimeout(()=>{Oe.checkHIDStatus().then(()=>k.A.info("gx: hid recheck "+why+" "+d)).catch(x=>k.A.error(x))},d))'
            '}catch(e){k.A.error(e)}},'
            'n.powerMonitor.on("lock-screen",()=>{k.A.info("gx: lock-screen")}),'
            'n.powerMonitor.on("unlock-screen",async()=>{console.log("unlock-screen");globalThis.__gxHidKick("unlock",!0)})'
        ),
    ),
    dict(
        id='controller: reconnect quickly when devices change',
        why='When the controller re-appears (e.g. leaving Modern Standby), the app waited 4s, cleared the link, then left the '
            'actual reconnect to the next monitor-loop pass, about 10s in all. Now 1.5s, then reconnect straight away.',
        anchor='a=setTimeout(async function(){try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload(),a=null},4e3)',
        replace=(
            'a=setTimeout(async function(){if(a=null,globalThis.__gxHidKick)return void await globalThis.__gxHidKick("devchange",!0);'
            'try{await Ne.clearAll()}catch(e){k.A.error(e)}Ne.markReload()},1500)'
        ),
    ),
    dict(
        id='log: suspend to the log file',
        anchor='console.log("system suspend")',
        replace='console.log("system suspend"),k.A.info("gx: system suspend")',
    ),
    dict(
        id='log: resume to the log file',
        anchor='console.log("system resume")',
        replace='console.log("system resume"),k.A.info("gx: system resume")',
    ),
]

V3_BACKGROUND = [_v3_edit(p) for p in V2_BACKGROUND] + V3_NEW

QS = [
    dict(
        id='panel: move fan toggle on live updates',
        anchor='null!=i.tffMode&&(e.tffMode=i.tffMode),',
        replace='null!=i.fanMode&&(e.fanMode=i.fanMode),null!=i.tffMode&&(e.tffMode=i.tffMode),',
    ),
]


def apply(src, patches):
    for p in patches:
        c = src.count(p['anchor'])
        if c != 1:
            raise SystemExit(f"{p['id']}: anchor found {c} times (expected 1), so not patching")
    for p in patches:
        src = src.replace(p['anchor'], p['replace'], 1)
    return src


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--v2']
    v2 = '--v2' in sys.argv
    if len(args) != 3 or args[0] not in ('background', 'qs'):
        raise SystemExit('usage: python -I onex_fixes.py background|qs <in> <out> [--v2]')
    key, inp, out = args
    patches = QS if key == 'qs' else (V2_BACKGROUND if v2 else V3_BACKGROUND)
    src = open(inp, 'rb').read().decode('utf-8')
    open(out, 'wb').write(apply(src, patches).encode('utf-8'))
    for p in patches:
        print('applied:', p['id'])
