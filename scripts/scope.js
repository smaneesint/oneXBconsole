// Resolve each identifier used by our inserted code to its declaration.
const fs=require('fs'),acorn=require('acorn'),es=require('eslint-scope');
const src=fs.readFileSync(process.argv[2],'utf8');
const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'script',ranges:true});
const sm=es.analyze(ast,{ecmaVersion:2022,sourceType:'script'});
// regions of our code: find markers
const marks=[];for(const m of ['Oe.checkHIDStatus().then','H.setLevel(__gxLv','globalThis.__gxPM=n.powerMonitor','o.default.onBatteryPower=globalThis.__gxPM','Qe.setTdp(t)).then','(r.tdp!=t||a)','r.fanMode=0)','fanMode:r.fanMode','Hl.fseIsEnabled()','r(85200).keyTap','k.A.error(e)}};[80']){const i=src.indexOf(m);marks.push([m,i]);}
const want={'Oe.checkHIDStatus().then':['Oe','k'],'H.setLevel(__gxLv':['H','o','k'],'globalThis.__gxPM=n.powerMonitor':['n'],'o.default.onBatteryPower=globalThis.__gxPM':['o'],'Qe.setTdp(t)).then':['Qe','t','k','a'],'(r.tdp!=t||a)':['a','r','t'],'r.fanMode=0)':['r','ft'],'fanMode:r.fanMode':['r'],'Hl.fseIsEnabled()':['Hl'],'r(85200).keyTap':['r'],'k.A.error(e)}};[80':['k']};
for(const sc of sm.scopes)for(const ref of sc.references){const p=ref.identifier.range[0];for(const [m,i] of marks){if(p>=i&&p<i+m.length+5&&want[m].includes(ref.identifier.name)){const v=ref.resolved;const d=v&&v.defs[0];const dp=d?d.name.range[0]:-1;console.log(m.padEnd(42),ref.identifier.name.padEnd(3),'->',v?v.scope.type:'GLOBAL?',dp,JSON.stringify(src.slice(dp,dp+50)), (v&&dp>p&&v.scope.block.range[0]<p&&d.kind!=='var'&&d.type==='Variable'&&d.parent&&d.parent.kind!=='var')?'TDZ?':'');want[m]=want[m].filter(x=>x!==ref.identifier.name)}}}
