const fs=require('fs'),{execFileSync}=require('child_process'),{anchors}=require('./links.js');
const A=JSON.parse(fs.readFileSync('data/auto.json')).items,n={},o=[];
for(const x of A){if(x.u!==x.su||x.sn==='GG.deals')continue;if((n[x.sn]=(n[x.sn]||0)+1)>(/Software|Keyslo/.test(x.sn)?5:3))continue;
 let h='';try{h=execFileSync('curl',['-sSL','-m','20','-A','san-deal-bot/1.0 (+https://github.com/al1103/San-deal)',x.su],{maxBuffer:3e7}).toString()}catch{}
 const t=h.replace(/<(script|style)[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ');
 const k=[...t.matchAll(/license key|giveaway page|get (your|the|a) free|how to get|registration code|promo code/gi)].slice(0,40).map(m=>t.slice(Math.max(0,m.index-60),m.index+140));
 o.push({sn:x.sn,n:x.n,su:x.su,k:k.filter((_,i)=>i%4===0).slice(0,9),a:anchors(h).filter(a=>/^http/.test(a.u)&&!a.u.includes(new URL(x.su).hostname)).slice(0,30),host:x.sn==='HotUKDeals'?[...h.matchAll(/"(?:linkHost|merchantUrl|cpcLink|dealUri|link)"\s*:\s*"?[^,]{0,120}/g)].slice(0,6).map(m=>m[0]):undefined})}
fs.writeFileSync('data/probe.json',JSON.stringify(o,null,1));
