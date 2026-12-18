/* ================= scene ================= */
const NS='http://www.w3.org/2000/svg';
const TCOL={PullRequestReviewEvent:'var(--c1)',PullRequestReviewCommentEvent:'var(--c3)',IssueCommentEvent:'var(--c2)',PullRequestEvent:'var(--c7)',PushEvent:'var(--c4)',ForkEvent:'var(--c5)',WatchEvent:'var(--c8)',IssuesEvent:'var(--c6)',bad:'var(--bad)'};
const MACH=[ // id, station index, x, y, w, h
 ['gh',0,40,150,230,190],['ing',0,320,360,200,150],['tank',1,570,330,180,260],['fac',2,815,380,200,170],
 ['fct',3,1060,290,170,84],['drp',3,1060,430,170,84],['dac',3,1060,570,170,84],['vault',4,1290,150,250,250],['tests',5,1290,450,250,170],['dash',7,1290,640,250,110],['air',6,560,30,640,120]];
const M=Object.fromEntries(MACH.map(([id,i,x,y,w,h])=>[id,{i,x,y,w,h,cx:x+w/2,cy:y+h/2}]));
const PATHS={
 gh_ing:'M200 330 C 230 420, 280 430, 330 435',ing_tank:'M515 440 C 545 440, 560 400, 600 395',
 req:'M330 420 C 280 380, 240 360, 210 320',back:'M210 320 C 240 380, 280 400, 330 425',
 tank_fac:'M745 470 C 775 470, 790 465, 825 465',
 fac_fct:'M1005 440 C 1030 420, 1035 335, 1065 332',fac_drp:'M1005 465 C 1030 465, 1040 472, 1065 472',fac_dac:'M1005 490 C 1030 520, 1035 610, 1065 612',
 drp_vault:'M1225 470 C 1260 470, 1260 360, 1300 330',fct_dash:'M1225 330 C 1265 330, 1255 690, 1295 695',bounce:'M660 345 C 660 300, 690 290, 720 300'
};
function buildScene(){
 const sv=$('#scene');
 const mach=(id,inner)=>{const m=M[id];return`<g class="stn" data-m="${id}" tabindex="0" role="button" aria-label="${esc(ST[m.i].n)}: ${esc(id)}"><rect class="hit" x="${m.x-6}" y="${m.y-6}" width="${m.w+12}" height="${m.h+12}"/>${inner}</g>`};
 const box=(id,r=16)=>{const m=M[id];return`<rect class="frame" x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" rx="${r}"/>`};
 sv.innerHTML=`<defs>
  <clipPath id="tankclip"><rect x="590" y="370" width="140" height="190" rx="6"/></clipPath>
  <linearGradient id="liq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--g4)"/><stop offset="1" stop-color="var(--g1)"/></linearGradient>
  <linearGradient id="cloud" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--panel2)"/><stop offset="1" stop-color="var(--panel)"/></linearGradient></defs>
 ${Object.values(PATHS).slice(0,2).concat([PATHS.tank_fac,PATHS.fac_fct,PATHS.fac_drp,PATHS.fac_dac,PATHS.drp_vault,PATHS.fct_dash]).map(d=>`<path class="pipe" d="${d}"/><path class="pipe2" d="${d}"/>`).join('')}
 <g id="beams"></g>
 ${mach('gh',`<path d="M70 300 C 30 300, 30 240, 75 238 C 72 195, 130 180, 150 210 C 170 160, 250 170, 245 225 C 285 228, 285 300, 245 300 Z" fill="url(#cloud)" class="frame"/><text class="lbl" x="155" y="258" text-anchor="middle">GitHub API</text><text class="sub" x="155" y="280" text-anchor="middle" id="ghsub">apache/spark · 300 events</text><g id="ghgrid"></g><text class="sub mono" x="155" y="342" text-anchor="middle" id="ghetag" font-family="JetBrains Mono">ETag —</text>`)}
 ${mach('ing',`${box('ing')}<text class="lbl" x="420" y="392" text-anchor="middle">ingest_events.py</text><text class="sub" x="420" y="412" text-anchor="middle">ETag + checkpoint</text>
   <g id="shield" transform="translate(342 430)"><path d="M0 0 L22 -8 L44 0 L44 22 C44 40, 22 50, 22 50 C22 50, 0 40, 0 22 Z" fill="var(--panel2)" stroke="var(--edge2)" stroke-width="2"/><text x="22" y="25" text-anchor="middle" font-size="10.5" font-weight="800" fill="var(--ink2)">ETag</text></g>
   <rect x="400" y="432" width="104" height="54" rx="10" fill="var(--sunk)" stroke="var(--edge)"/><text x="452" y="452" text-anchor="middle" class="sub" font-family="JetBrains Mono" font-size="11">last_event_id</text><text x="452" y="474" text-anchor="middle" font-family="JetBrains Mono" font-size="12.5" font-weight="700" fill="var(--ink)" id="ckpt">none</text>`)}
 ${mach('tank',`<rect class="frame" x="570" y="330" width="180" height="260" rx="22"/><ellipse cx="660" cy="368" rx="70" ry="12" fill="var(--sunk)" stroke="var(--edge2)"/><g clip-path="url(#tankclip)"><rect id="liquid" x="590" y="560" width="140" height="0" fill="url(#liq)" opacity=".9"/></g><rect x="590" y="370" width="140" height="190" rx="6" fill="none" stroke="var(--edge2)"/>
   <rect id="pkgate" x="618" y="338" width="84" height="18" rx="5" fill="var(--panel2)" stroke="var(--edge2)"/><text x="660" y="351" text-anchor="middle" font-size="11" font-weight="800" fill="var(--ink2)" font-family="JetBrains Mono">PK event_id</text>
   <text class="num" x="660" y="470" text-anchor="middle" id="rawn">0</text><text class="lbl" x="660" y="610" text-anchor="middle">DuckDB</text><text class="sub" x="660" y="630" text-anchor="middle">raw_github_events</text>`)}
 ${mach('fac',`<path class="frame" d="M815 550 V420 L855 395 V420 L895 395 V420 L935 395 V420 L975 395 V420 L1015 395 V550 Z"/><text class="lbl" x="915" y="448" text-anchor="middle">dbt run</text><text class="sub" x="915" y="468" text-anchor="middle">stg_github_events (view)</text><g id="factory"><line class="belt" x1="835" y1="520" x2="995" y2="520" stroke="var(--g4)" stroke-width="6" stroke-linecap="round"/><line x1="835" y1="532" x2="995" y2="532" stroke="var(--edge2)" stroke-width="2"/></g>`)}
 ${['fct','drp','dac'].map((id,k)=>mach(id,`${box(id,12)}<text class="lbl" x="${M[id].x+14}" y="${M[id].y+32}" font-size="15">${['fct_events','dim_repos','dim_actors'][k]}</text><text class="sub" x="${M[id].x+14}" y="${M[id].y+54}">table · rows</text><text font-family="JetBrains Mono" font-weight="800" font-size="24" fill="var(--g4)" x="${M[id].x+M[id].w-14}" y="${M[id].y+58}" text-anchor="end" id="${id}n">–</text>`)).join('')}
 ${mach('vault',`${box('vault',18)}<text class="lbl" x="1310" y="182">Snapshot vault</text><text class="sub" x="1310" y="202">repos_snapshot · SCD Type 2</text><g id="cards"></g>`)}
 ${mach('tests',`${box('tests',18)}<text class="lbl" x="1310" y="482">dbt test</text><text class="sub" x="1530" y="482" text-anchor="end" id="testsum">not run</text>${Array.from({length:12},(_,i)=>`<circle id="b${i}" cx="${1325+(i%6)*38}" cy="${525+Math.floor(i/6)*48}" r="14" fill="var(--sunk)" stroke="var(--edge2)" stroke-width="2"/>`).join('')}`)}
 ${mach('dash',`${box('dash',18)}<text class="lbl" x="1310" y="670" font-size="15">dashboard.html</text><g id="dashk"></g><g id="dashb"></g>`)}
 ${mach('air',`<rect class="frame" x="560" y="30" width="640" height="120" rx="22"/><circle cx="625" cy="90" r="40" fill="var(--sunk)" stroke="var(--edge2)" stroke-width="3"/>${Array.from({length:12},(_,i)=>`<line x1="625" y1="56" x2="625" y2="62" stroke="var(--mute)" stroke-width="2" transform="rotate(${i*30} 625 90)"/>`).join('')}<line id="hand" x1="625" y1="90" x2="625" y2="62" stroke="var(--acc)" stroke-width="4" stroke-linecap="round"/><circle cx="625" cy="90" r="5" fill="var(--acc)"/>
   <text class="lbl" x="685" y="66">Airflow DAG</text><text class="sub" x="685" y="86">github_activity_warehouse · @daily · retries 1</text>
   ${['ingest_events','dbt_run','dbt_snapshot','dbt_test'].map((t,i)=>`<g transform="translate(${685+i*128} 102)"><rect id="pill${i}" width="118" height="30" rx="15" fill="var(--sunk)" stroke="var(--edge2)" stroke-width="2"/><text x="59" y="20" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink2)" font-family="JetBrains Mono" id="pillt${i}">${t}</text></g>`).join('')}`)}
 ${Object.entries(PATHS).map(([k,d])=>`<path id="p_${k}" d="${d}" fill="none" stroke="none"/>`).join('')}
 <g id="tiles"></g><g id="floats"></g>`;
 sv.querySelectorAll('.stn').forEach(g=>{const go=()=>{selStation(M[g.dataset.m].i,g.dataset.m);setTab('learn');const r=$('#insp').getBoundingClientRect();if(r.top>innerHeight-120)$('#insp').scrollIntoView({behavior:RM?'auto':'smooth',block:'start'})};g.addEventListener('click',go);g.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go()}})});
}
/* flights */
const flights=[];let rafOn=false;
const ease=t=>t<.5?2*t*t:1-((-2*t+2)**2)/2;
function fly(path,{color='var(--g4)',delay=0,dur=900,w=16,h=16,onEnd}={}){
 if(RM){onEnd&&onEnd();return}
 const p=$('#p_'+path),el=document.createElementNS(NS,'rect');
 el.setAttribute('width',w);el.setAttribute('height',h);el.setAttribute('rx',3.5);el.setAttribute('x',-w/2);el.setAttribute('y',-h/2);el.setAttribute('fill',color);el.setAttribute('stroke','var(--panel)');el.setAttribute('stroke-width','1.5');el.style.opacity=0;
 $('#tiles').appendChild(el);flights.push({el,p,len:p.getTotalLength(),t0:performance.now()+delay,dur,onEnd});
 if(!rafOn){rafOn=true;requestAnimationFrame(loop)}
}
function loop(now){
 for(let i=flights.length-1;i>=0;i--){const f=flights[i],t=(now-f.t0)/f.dur;
  if(t<0)continue;if(t>=1){f.el.remove();flights.splice(i,1);f.onEnd&&f.onEnd();continue}
  const pt=f.p.getPointAtLength(ease(t)*f.len);f.el.style.opacity=1;f.el.setAttribute('transform',`translate(${pt.x} ${pt.y})`)}
 if(flights.length)requestAnimationFrame(loop);else rafOn=false;
}
function floatText(x,y,text,color='var(--g4)'){
 const t=document.createElementNS(NS,'text');t.setAttribute('x',x);t.setAttribute('y',y);t.setAttribute('text-anchor','middle');t.setAttribute('class','floaty');t.setAttribute('fill',color);t.textContent=text;$('#floats').appendChild(t);
 if(RM){setTimeout(()=>t.remove(),1600);return}
 const t0=performance.now();const step=now=>{const k=(now-t0)/1400;if(k>=1){t.remove();return}t.setAttribute('y',y-k*46);t.style.opacity=1-k*k;requestAnimationFrame(step)};requestAnimationFrame(step);
}
function flash(id,color,ms=700){let el=document.getElementById(id)||document.querySelector(`[data-m="${id}"] .frame`);if(el&&el.tagName==='g')el=el.querySelector('path,rect');if(!el)return;const o=el.getAttribute('stroke');el.setAttribute('stroke',color);el.setAttribute('stroke-width','4');setTimeout(()=>{el.setAttribute('stroke',o);el.setAttribute('stroke-width','2')},ms)}
const sleep=ms=>new Promise(r=>setTimeout(r,RM?0:ms));
let shownRaw=0;
function countTo(n){const a=shownRaw,t0=performance.now();if(RM){shownRaw=n;$('#rawn').textContent=n;level();return}
 const st=now=>{const k=Math.min(1,(now-t0)/700);shownRaw=Math.round(a+(n-a)*k);$('#rawn').textContent=shownRaw;level();if(k<1)requestAnimationFrame(st)};requestAnimationFrame(st)}
function level(){const h=Math.min(190,shownRaw/330*190);$('#liquid').setAttribute('y',560-h);$('#liquid').setAttribute('height',h)}
/* animations for each operation */
async function animate(op,ok){
 if(op==='ingest'){const L=S.last;
  if(L.hit304){fly('req',{color:'var(--mute)',w:20,h:12,dur:700});await sleep(700);flash('shield','var(--g4)');floatText(155,150,'304 Not Modified','var(--g4)');fly('back',{color:'var(--mute)',w:20,h:12,dur:700});await sleep(750);return}
  const n=Math.min(L.fetched,34),inV=L.fetched?Math.max(L.inserted?1:0,Math.round(L.inserted/L.fetched*n)):0,before=S.raw.size-L.inserted;let got=0;S.animTank=true;shownRaw=before;$('#rawn').textContent=before;level();
  if(!n){floatText(420,350,'0 new events','var(--mute)');await sleep(600);return}
  if(L.lost)floatText(420,350,'no checkpoint: fetch all 300','var(--warn)');
  for(let i=0;i<n;i++){const c=TCOL[L.types[i%L.types.length]]||'var(--g4)';
   fly('gh_ing',{color:c,delay:i*45,dur:650,onEnd:()=>fly('ing_tank',{color:c,dur:520,onEnd:()=>{if(i<inV){got++;countTo(before+Math.round(L.inserted*got/inV))}else{fly('bounce',{color:c,dur:420});if(i%6===0)floatText(700,318,'IGNORED','var(--warn)');flash('pkgate','var(--warn)',300)}}})})}
  await sleep(n*45+1250);S.animTank=false;countTo(S.raw.size);if(L.inserted)floatText(660,420,'+'+L.inserted,'var(--g4)');return}
 if(op==='run'){if(!ok){floatText(915,380,'no raw table yet','var(--bad)');await sleep(700);return}
  $('#factory').classList.add('run');for(let i=0;i<10;i++)fly('tank_fac',{color:'var(--g4)',delay:i*60,dur:500});
  await sleep(1000);['fct','drp','dac'].forEach((id,k)=>{for(let i=0;i<4;i++)fly('fac_'+id,{color:['var(--g4)','var(--c3)','var(--plum)'][k],delay:i*70,dur:550})});
  await sleep(900);$('#factory').classList.remove('run');paint();['fct','drp','dac'].forEach(id=>flash(id,'var(--g4)'));return}
 if(op==='snap'){if(!ok){floatText(1415,140,'run dbt run first','var(--bad)');await sleep(700);return}
  fly('drp_vault',{color:'var(--plum)',dur:800,w:22,h:14});await sleep(820);paint();flash('vault','var(--plum)');const c=S.snap.filter(r=>r.to==null&&r.from===S.clock).length;floatText(1415,140,c&&S.snap.length>1?'old row closed · new current row':c?'first version':'no change','var(--plum)');await sleep(500);return}
 if(op==='test'){if(!S.tests){floatText(1415,440,'run dbt run first','var(--bad)');await sleep(700);return}
  for(let i=0;i<12;i++){$('#b'+i).setAttribute('fill','var(--sunk)')}
  for(let i=0;i<12;i++){await sleep(70);$('#b'+i).setAttribute('fill',S.tests[i]?'var(--good)':'var(--bad)')}
  paint();floatText(1415,440,ok?'PASS=12':'FAIL: '+S.tests.filter(x=>!x).length+' tests',ok?'var(--good)':'var(--bad)');await sleep(400);return}
}
/* static paint of the live state */
function paint(){
 if(!S)return;const feed=[...S.feed].reverse().slice(0,40);
 $('#ghgrid').innerHTML=feed.map((e,i)=>`<rect x="${74+(i%20)*8.2}" y="${308+Math.floor(i/20)*9}" width="6.5" height="6.5" rx="1.5" fill="${e.actor==null?'var(--acc)':S.raw.has(e.id)?'var(--g4)':'var(--edge2)'}"/>`).join('');
 $('#ghsub').textContent=`apache/spark · ${S.feed.length} events`;
 const st=S.state['apache/spark'];$('#ghetag').textContent='ETag '+etag();
 $('#ckpt').textContent=st&&st.last_event_id?String(st.last_event_id):'none';
 if(!S.animTank){shownRaw=S.raw.size;$('#rawn').textContent=shownRaw;level()}
 const Mm=S.marts,stale=Mm&&S.martV<S.rawV;
 $('#fctn').textContent=Mm?Mm.fct.length:'–';$('#drpn').textContent=Mm?Mm.repos.length:'–';$('#dacn').textContent=Mm?Mm.actors.length:'–';
 ['fct','drp','dac'].forEach(id=>$('#'+id+'n').setAttribute('fill',stale?'var(--warn)':'var(--g4)'));
 const cards=S.snap.slice(-4).reverse();
 $('#cards').innerHTML=cards.length?cards.map((r,k)=>`<g transform="translate(1306 ${216+k*44})" opacity="${r.to?.6:1}"><rect width="218" height="38" rx="10" fill="${r.to?'var(--sunk)':'var(--panel2)'}" stroke="${r.to?'var(--edge)':'var(--plum)'}" stroke-width="2"/><text x="10" y="17" font-size="12" font-weight="700" fill="var(--ink)" font-family="JetBrains Mono">${r.total} events · ${r.actors} actors</text><text x="10" y="31" font-size="10.5" fill="var(--mute)" font-family="JetBrains Mono">${fmt(r.from).slice(5)} → ${r.to?fmt(r.to).slice(5):'current'}</text>${r.to?'':`<rect x="160" y="10" width="50" height="18" rx="9" fill="var(--acc)"/><text x="185" y="23" text-anchor="middle" font-size="10" font-weight="800" fill="var(--on-acc)">NULL</text>`}</g>`).join(''):`<text x="1415" y="290" text-anchor="middle" class="sub">empty: run dbt snapshot</text>`;
 for(let i=0;i<12;i++)$('#b'+i).setAttribute('fill',S.tests?(S.tests[i]?'var(--good)':'var(--bad)'):'var(--sunk)');
 $('#testsum').textContent=S.tests?`${S.tests.filter(Boolean).length} / 12 pass`:'not run';
 if(Mm){const types=Object.entries(Mm.fct.reduce((a,r)=>(a[r.event_type]=(a[r.event_type]||0)+1,a),{})).sort((a,b)=>b[1]-a[1]).slice(0,4),pk=types[0][1];
  $('#dashk').innerHTML=`<text x="1310" y="692" font-family="JetBrains Mono" font-size="13" fill="var(--g4)" font-weight="700">${Mm.fct.length} ev · ${new Set(Mm.fct.map(r=>r.actor_login).filter(x=>x!=null)).size} actors</text>`;
  $('#dashb').innerHTML=types.map(([t,n],k)=>`<rect x="1310" y="${702+k*11}" width="${Math.max(3,n/pk*210)}" height="8" rx="3" fill="${['var(--g4)','var(--g3)','var(--c3)','var(--plum)'][k]}"/>`).join('')}
 else{$('#dashk').innerHTML=`<text x="1310" y="696" class="sub">waits for dbt run</text>`;$('#dashb').innerHTML=''}
 const dagC={queued:'var(--edge2)',running:'var(--warn)',success:'var(--g4)',failed:'var(--bad)',up_for_retry:'var(--warn)',upstream_failed:'var(--bad)'};
 for(let i=0;i<4;i++){const d=S.dag&&S.dag[i];$('#pill'+i).setAttribute('stroke',d?dagC[d.s]:'var(--edge2)');$('#pill'+i).setAttribute('fill',d&&d.s==='success'?'var(--g1)':d&&/fail/.test(d.s)?'var(--bad-soft)':'var(--sunk)')}
 const run=S.dag?S.dag.findIndex(d=>d.s==='running'||d.s==='up_for_retry'):-1;
 const tgt=[['ing','tank'],['fac','fct','drp','dac'],['vault'],['tests']];
 $('#beams').innerHTML=run>=0?tgt[run].map(id=>`<line x1="625" y1="130" x2="${M[id].cx}" y2="${M[id].y}" stroke="var(--warn)" stroke-width="2" stroke-dasharray="6 8" opacity=".8"/>`).join(''):'';
 $('#clockchip').textContent='Simulated time '+fmt(S.clock)+' UTC';
 $('#console').innerHTML=S.log.map(([k,t])=>`<span class="${k}">${esc(t)}</span>`).join('\n');$('#console').scrollTop=1e9;
 missions();refreshInsp();
}
function draw(){paint()}
function logOnly(){$('#console').innerHTML=S.log.map(([k,t])=>`<span class="${k}">${esc(t)}</span>`).join('\n');$('#console').scrollTop=1e9}
let handA=0,handRaf=0;
function spin(on){cancelAnimationFrame(handRaf);if(!on||RM)return;const st=()=>{handA=(handA+4)%360;$('#hand').setAttribute('transform',`rotate(${handA} 625 90)`);handRaf=requestAnimationFrame(st)};handRaf=requestAnimationFrame(st)}

/* ================= actions ================= */
const OPS={
 ingest:{k:'i',l:'Ingest',s:'python ingest_events.py',c:'var(--acc)',f:()=>{ingest();return true},a:'ingest'},
 run:{k:'r',l:'Build models',s:'dbt run',c:'var(--blue)',f:()=>dbtRun(),a:'run'},
 snap:{k:'s',l:'Snapshot',s:'dbt snapshot',c:'var(--plum)',f:()=>dbtSnapshot(),a:'snap'},
 test:{k:'t',l:'Test',s:'dbt test',c:'var(--amber)',f:()=>dbtTest(),a:'test'},
 news:{k:'n',l:'New activity',s:'events happen on GitHub',c:'var(--mute)',f:()=>{newActivity();floatText(155,150,'+ new events','var(--c3)');return true}},
 lost:{k:'x',l:'Lose the checkpoint',s:'rm data/state.json',c:'var(--mute)',f:()=>{lostState();floatText(420,350,'state.json deleted','var(--warn)');return true}},
 bad:{k:'b',l:'Break it',s:'event with no actor',c:'var(--mute)',f:()=>{badEvent();floatText(155,150,'actor: null','var(--acc)');return true}},
 reset:{k:'0',l:'Reset',s:'start over',c:'var(--mute)',f:()=>{resetSim();S.lastOp='reset';return true}}
};
async function doOp(k){
 if(S.busy)return;const o=OPS[k];S.busy=true;lockBtns(true);
 const ok=o.f();S.lastOp=k;logOnly();if(o.a)await animate(o.a,ok);
 S.busy=false;lockBtns(false);paint();
}
async function dag(){if(S.busy)return;lockBtns(true);spin(true);S.dagOk=false;await runDag();S.dagOk=S.dag.every(d=>d.s==='success');spin(false);lockBtns(false);paint()}
function lockBtns(on){document.querySelectorAll('#controls .cbtn').forEach(b=>b.setAttribute('aria-disabled',on))}
function controls(){
 $('#controls').innerHTML=`<button class="cbtn big" id="op-dag"><span class="ic">▶</span><span><b>Run a day with Airflow</b><small>all 4 tasks</small></span><kbd>D</kbd></button><span class="lab">Steps</span>
 ${['ingest','run','snap','test'].map(k=>`<button class="cbtn" data-op="${k}"><span class="ic" style="background:${OPS[k].c}">${OPS[k].k.toUpperCase()}</span><span><b>${OPS[k].l}</b><small>${OPS[k].s}</small></span><kbd>${OPS[k].k.toUpperCase()}</kbd></button>`).join('')}<span class="lab">Make things happen</span>
 ${['news','lost','bad','reset'].map(k=>`<button class="cbtn" data-op="${k}"><span class="ic" style="background:var(--edge2);color:var(--ink)">${OPS[k].k.toUpperCase()}</span><span><b>${OPS[k].l}</b><small>${OPS[k].s}</small></span><kbd>${OPS[k].k.toUpperCase()}</kbd></button>`).join('')}`;
 $('#op-dag').onclick=dag;document.querySelectorAll('#controls [data-op]').forEach(b=>b.onclick=()=>doOp(b.dataset.op));
}

/* ================= missions ================= */
const MIS=[
 ['Fill the warehouse','Press Ingest.',()=>S.last&&S.last.op==='ingest'&&S.last.inserted>0&&!S.last.lost,'300 events flew from the API into raw_github_events. The ingest saved an ETag and last_event_id in data/state.json.'],
 ['Make GitHub say 304','Ingest again, with no new activity.',()=>S.last&&S.last.hit304,'The stored ETag still matched, so GitHub answered 304 Not Modified and nothing was downloaded.'],
 ['Build the models','Press Build models.',()=>S.lastOp==='run'&&!!S.marts,'dbt turned raw rows into the stg_github_events view and three mart tables.'],
 ['Take a snapshot','Press Snapshot.',()=>S.snap.length>0,'The vault stored the first version of apache/spark: its total events and distinct actors.'],
 ['Pass all 12 tests','Press Test.',()=>S.tests&&S.tests.every(Boolean),'unique, not_null and relationships: all 12 passed, so the data is safe for the dashboard.'],
 ['Make history','New activity, then run a day (or ingest → models → snapshot).',()=>S.snap.some(r=>r.to),'SCD Type 2: the old row was closed (dbt_valid_to filled) and a new current row added. Nothing was overwritten.'],
 ['Prove idempotency','Lose the checkpoint, then Ingest.',()=>S.last&&S.last.op==='ingest'&&S.last.lost&&S.last.fetched>0&&S.last.inserted<S.last.fetched,'All events were fetched again, but the event_id primary key and INSERT OR IGNORE skipped every one already stored.'],
 ['Break the tests','Break it, then ingest, build models and test.',()=>S.tests&&S.tests.some(x=>!x),'A NULL actor fails not_null on stg_github_events.actor_login and dim_actors.actor_login. The relationships test ignores NULLs.'],
 ['Run a whole day','Press Run a day with Airflow.',()=>!!S.dagOk,'Airflow ran ingest_events >> dbt_run >> dbt_snapshot >> dbt_test, each only after the one before succeeded.']
];
const done=store.get('mis',{});let toastT=0;
function missions(){
 let fresh=null;MIS.forEach((m,i)=>{if(!done[i]&&S&&m[2]()){done[i]=1;fresh=fresh??i}});
 if(fresh!=null){store.set('mis',done);toast(MIS[fresh][0],MIS[fresh][3])}
 const n=Object.keys(done).length,next=MIS.findIndex((m,i)=>!done[i]);
 $('#xpn').textContent=n;$('#xpbar').style.width=n/MIS.length*100+'%';
 $('#missions').innerHTML=MIS.map((m,i)=>`<div class="mi${done[i]?' done':i===next?' next':''}"><span class="ck">${done[i]?'✓':i+1}</span><span>${esc(m[0])}<small>${esc(done[i]?m[3]:m[1])}</small></span></div>`).join('');
}
function toast(t,b){const el=$('#toast');el.innerHTML=`<b>Mission complete: ${esc(t)}</b><span>${esc(b)}</span>`;el.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('on'),5200)}

/* ================= inspector ================= */
let tab='learn',sel=0,selM='ing',stepI=0;const seen=store.get('seen',{});
function codeHTML(f,hl,tall){const lines=(FILES[f]||'').split('\n');const[a,b]=hl||[0,-1];return`<div class="code${tall?' tall':''}">${lines.map((l,i)=>`<div class="${i+1>=a&&i+1<=b?'h':''}"><span>${i+1}</span><span>${esc(l)||' '}</span></div>`).join('')}</div>`}
function scrollCode(r){r.querySelectorAll('.code').forEach(c=>{const h=c.querySelector('.h');if(h)c.scrollTop=Math.max(0,h.offsetTop-c.offsetTop-24)})}
function setTab(t){tab=t;document.querySelectorAll('.tabs button').forEach(b=>b.classList.toggle('on',b.dataset.t===t));refreshInsp(true)}
function selStation(i,m){sel=i;selM=m||selM;stepI=0;document.querySelectorAll('#scene .stn').forEach(g=>g.classList.toggle('sel',M[g.dataset.m].i===i));refreshInsp(true)}
let followId=null;
function refreshInsp(force){
 const P=$('#ipanel');if(!P)return;
 if(tab==='learn'){if(!force&&P.dataset.t==='learn'&&P.dataset.k===sel+'.'+stepI)return;
  const s=ST[sel],p=s.steps[stepI];(seen[s.id]=seen[s.id]||[]);if(!seen[s.id].includes(stepI))seen[s.id].push(stepI);store.set('seen',seen);
  const f=p.f?p:[...s.steps.slice(0,stepI+1)].reverse().find(x=>x.f)||s.steps.find(x=>x.f);const q=s.q[0];
  P.dataset.t='learn';P.dataset.k=sel+'.'+stepI;
  P.innerHTML=`<div class="row" style="justify-content:space-between"><span class="tag" style="background:${TASKC[s.task]}">${s.task==='airflow'?'Airflow + Docker':s.task==='dashboard'?'after the DAG':s.task}</span><span class="hint" style="color:var(--mute);font-size:13px">Stage ${sel+1} of 8 · ${esc(s.n)}</span></div>
  <h2>${esc(s.title)}</h2><p>${esc(s.why)}</p>
  <div class="stp">${s.steps.map((x,i)=>`<button data-s="${i}" class="${i===stepI?'on':seen[s.id].includes(i)?'seen':''}" aria-label="Step ${i+1}: ${esc(x.t)}"></button>`).join('')}</div>
  <h3 style="font-size:17px;margin:6px 0">${esc(p.t)}</h3><p>${p.p}</p><div class="plain"><b>In plain words</b>${esc(p.e)}</div>
  ${f&&f.f?`<div style="font:600 12px JetBrains Mono,monospace;color:var(--mute);margin:10px 0 6px">${esc(f.f)}${f.hl?` · lines ${f.hl[0]}–${f.hl[1]}`:''}</div>${codeHTML(f.f,f.hl)}`:''}
  <div class="row" style="margin-top:12px"><button class="btn" id="sp"${sel===0&&stepI===0?' disabled':''}>←</button><button class="btn go" id="sn" style="flex:1">${stepI<s.steps.length-1?'Next step':sel<7?'Next stage: '+esc(ST[sel+1].n):'Done'}</button></div>
  <div class="quiz card" style="margin-top:12px;padding:12px;background:var(--bg2)"><b style="font-size:14px">Quick check: ${esc(q.q)}</b><div class="opts">${q.o.map((o,i)=>`<button data-o="${i}">${esc(o)}</button>`).join('')}</div><div class="fb" id="qfb"></div></div>`;
  scrollCode(P);
  P.querySelectorAll('.stp button').forEach(b=>b.onclick=()=>{stepI=+b.dataset.s;refreshInsp(true)});
  $('#sp').onclick=()=>{if(stepI>0)stepI--;else if(sel>0){sel--;stepI=ST[sel].steps.length-1}selStation(sel);stepI=Math.max(0,stepI);refreshInsp(true)};
  $('#sn').onclick=()=>{if(stepI<s.steps.length-1)stepI++;else if(sel<7){selStation(sel+1);return}refreshInsp(true)};
  P.querySelectorAll('.quiz .opts button').forEach(b=>b.onclick=()=>{const o=+b.dataset.o;P.querySelectorAll('.quiz .opts button').forEach((x,i)=>x.className=i===q.a?'ok':i===o?'no':'');$('#qfb').textContent=(o===q.a?'Right. ':'Not quite. ')+q.w});
  return}
 P.dataset.t=tab;P.dataset.k='';
 if(tab==='follow')return follow(P);
 tables(P);
}
function follow(P){
 const feed=[...S.feed].reverse().slice(0,12);if(!followId||!S.feed.some(e=>e.id===followId))followId=feed[0].id;
 const e=S.feed.find(x=>x.id===followId),raw=S.raw.get(e.id),Mm=S.marts,inM=Mm&&Mm.fct.some(r=>r.event_id===e.id);
 const low=v=>v==null?'NULL':v.toLowerCase(),mk=(a,b)=>a===b?esc(b):`<mark>${esc(b)}</mark>`;
 const act=Mm&&e.actor!=null?Mm.actors.find(r=>r.key===e.actor.toLowerCase()):null,rep=Mm&&Mm.repos[0];
 const cur=S.snap.find(r=>r.to==null),inSnap=inM&&cur&&cur.from>=S.martClock;
 const card=(on,h,state,body)=>`<div class="jc${on?'':' off'}"><h4><span>${h}</span>${state}</h4>${body}</div>`;
 P.innerHTML=`<h2>Follow one event</h2><p>Pick an event and see what each stage does to it.</p>
 <select class="field" id="fsel" aria-label="Event to follow">${feed.map(x=>`<option value="${x.id}"${x.id===followId?' selected':''}>${x.id} · ${esc(x.type)}${x.actor==null?' · no actor':''}</option>`).join('')}</select>
 <div class="jr" style="margin-top:12px">
 ${card(true,'1 · GitHub API','<span class="pill">JSON</span>',`<pre>{ "id": "${e.id}", "type": "${esc(e.type)}",\n  "actor": { "login": ${e.actor==null?'null':'"'+esc(e.actor)+'"'} },\n  "repo": { "name": "apache/spark" },\n  "created_at": "${fmt(e.at).replace(' ','T')}:00Z" }</pre>`)}
 ${card(!!raw,'2 · raw_github_events',raw?'<span class="pill ok">loaded</span>':'<span class="pill">not yet: Ingest</span>',raw?`<pre>event_id    ${e.id}\nevent_type  ${esc(e.type)}\nactor_login ${e.actor==null?'NULL':esc(e.actor)}\ningested_at ${fmt(raw.ing)}</pre>`:'')}
 ${card(!!raw,'3 · stg_github_events (view)',raw?'<span class="pill ok">cleaned</span>':'',raw?`<pre>event_type  ${mk(e.type,low(e.type))}\nrepo_name   ${mk('apache/spark','apache/spark')}\nactor_login ${e.actor==null?'NULL':mk(e.actor,low(e.actor))}\nevent_date  ${fmt(e.at).slice(0,10)}</pre><div class="fb">Highlighted = changed by lower()</div>`:'')}
 ${card(inM,'4 · fct_events + dims',inM?'<span class="pill ok">in marts</span>':raw?'<span class="pill bad">not yet: Build models</span>':'',inM?`<pre>dim_actors  ${act?esc(act.key)+': '+act.total+' events':'NULL actor: one NULL row'}\ndim_repos   apache/spark: ${rep.total} events, ${rep.distinct} actors</pre>`:'')}
 ${card(inSnap,'5 · repos_snapshot',inSnap?'<span class="pill cur">counted</span>':inM?'<span class="pill">not yet: Snapshot</span>':'',inSnap?`<pre>current row: ${cur.total} events · ${cur.actors} actors\nvalid from ${fmt(cur.from)}</pre>`:'')}
 ${card(!!S.tests&&inM,'6 · dbt test',S.tests&&inM?(e.actor==null?'<span class="pill bad">fails 2 tests</span>':'<span class="pill ok">passes</span>'):'',S.tests&&inM?`<pre>${e.actor==null?'not_null_stg_github_events_actor_login  FAIL\nnot_null_dim_actors_actor_login         FAIL':'unique + not_null + relationships       PASS'}</pre>`:'')}
 </div>`;
 $('#fsel').onchange=ev=>{followId=+ev.target.value;follow(P)};
}
function tables(P){
 const Mm=S.marts,rows=[...S.raw.values()].slice(-6).reverse();
 P.innerHTML=`<h2>Live tables</h2><p>What is in the warehouse right now.</p>
 <h3 style="margin:12px 0 6px">raw_github_events · ${S.raw.size} rows</h3>${rows.length?`<div class="scroll"><table><tr><th>event_id</th><th>event_type</th><th>actor</th></tr>${rows.map(r=>`<tr><td>${r.id}</td><td>${esc(r.type)}</td><td>${r.actor==null?'NULL':esc(r.actor)}</td></tr>`).join('')}</table></div>`:'<p>empty</p>'}
 <h3 style="margin:14px 0 6px">dim_actors (top 6)</h3>${Mm?`<div class="scroll"><table><tr><th>actor_login</th><th>total</th><th>repos</th></tr>${[...Mm.actors].sort((a,b)=>b.total-a.total).slice(0,6).map(r=>`<tr><td>${r.key==null?'NULL':esc(r.key)}</td><td>${r.total}</td><td>${r.distinct}</td></tr>`).join('')}</table></div>`:'<p>not built</p>'}
 <h3 style="margin:14px 0 6px">repos_snapshot</h3>${S.snap.length?`<div class="scroll"><table><tr><th>events</th><th>actors</th><th>valid_from</th><th>valid_to</th></tr>${S.snap.map(r=>`<tr><td>${r.total}</td><td>${r.actors}</td><td>${fmt(r.from)}</td><td>${r.to?fmt(r.to):'NULL'}</td></tr>`).join('')}</table></div>`:'<p>empty</p>'}
 <h3 style="margin:14px 0 6px">data/state.json</h3><div class="code" style="padding:8px 12px;white-space:pre">${esc(JSON.stringify(S.state,null,2))}</div>`;
}

/* ================= challenges ================= */
function dragGame(root,items,answer,onCheck){
 const order=[...items].sort(()=>Math.random()-.5);const slots=answer.map(()=>null);let picked=null;
 const render=()=>{root.querySelector('.slots').innerHTML=slots.map((v,i)=>`<div class="slot${v?' fill':''}" data-slot="${i}">${i+1}. ${v?`<span class="tok" data-v="${esc(v)}">${esc(v)}</span>`:'drop here'}</div>`).join('');
  root.querySelector('.pool').innerHTML=order.filter(v=>!slots.includes(v)).map(v=>`<span class="tok" tabindex="0" role="button" data-v="${esc(v)}">${esc(v)}</span>`).join('')||'<span style="color:var(--mute);font-size:14px">All placed. Check it.</span>';bind()};
 const place=(v,i)=>{const prev=slots.indexOf(v);if(prev>=0)slots[prev]=null;slots[i]=v;picked=null;render()};
 const bind=()=>{root.querySelectorAll('.tok').forEach(t=>{
  t.onclick=()=>{if(t.closest('.slot')){const i=slots.indexOf(t.dataset.v);slots[i]=null;render();return}picked=t.dataset.v;root.querySelectorAll('.tok').forEach(x=>x.classList.toggle('pick',x===t))};
  t.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();t.click()}};
  t.onpointerdown=e=>{if(e.button!==0)return;const v=t.dataset.v,ghost=t.cloneNode(true);let moved=false;const sx=e.clientX,sy=e.clientY;
   const mv=ev=>{if(!moved&&Math.hypot(ev.clientX-sx,ev.clientY-sy)<6)return;if(!moved){moved=true;ghost.classList.add('drag');document.body.appendChild(ghost)}ghost.style.left=ev.clientX-20+'px';ghost.style.top=ev.clientY-20+'px'};
   const up=ev=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(!moved)return;ghost.remove();const s=document.elementFromPoint(ev.clientX,ev.clientY)?.closest('.slot');if(s&&root.contains(s))place(v,+s.dataset.slot)};
   addEventListener('pointermove',mv);addEventListener('pointerup',up)}});
  root.querySelectorAll('.slot').forEach(s=>s.onclick=e=>{if(picked&&!e.target.closest('.tok'))place(picked,+s.dataset.slot)})};
 root.querySelector('.chk').onclick=()=>{let ok=0;root.querySelectorAll('.slot').forEach((s,i)=>{const r=slots[i]===answer[i];if(r)ok++;s.classList.toggle('right',r);s.classList.toggle('wrong',!r)});onCheck(ok===answer.length,ok)};
 root.querySelector('.rst').onclick=()=>{slots.fill(null);render();root.querySelector('.msg').textContent=''};
 render();
}
const SCEN=[
 ['GitHub sends an event whose actor login is null.',['No test fails','not_null on actor_login fails (2 tests)','relationships fails'],1,'stg_github_events.actor_login and dim_actors.actor_login become NULL. The relationships test ignores NULLs.'],
 ['The same event is ingested twice (checkpoint lost).',['unique_fct_events_event_id fails','No test fails'],1,'INSERT OR IGNORE skipped the copy, so there is only one row to test.'],
 ['A raw row has event_id NULL.',['not_null_stg_github_events_event_id fails','No test fails'],1,'Gotcha: the staging model has WHERE event_id IS NOT NULL, so the row never reaches the tested models. (The raw PRIMARY KEY would refuse it anyway.)'],
 ['Someone deletes apache/spark from dim_repos by hand, after dbt run.',['relationships_fct_events_repo_name… fails','unique_dim_repos_repo_name fails'],0,'fct_events now has a repo_name that dim_repos does not contain: an orphan.'],
 ['Two actors differ only by case: “Alice” and “alice”.',['unique_dim_actors_actor_login fails','No test fails'],1,'Staging lower-cases actor_login, so both become “alice” and dim_actors groups them into one row.']
];
function challengesView(){
 $('#v-challenges').innerHTML=`<h1>Challenges</h1><p class="lede">Three quick games. Drag the pieces, or tap a piece and then tap a slot.</p>
 <div class="games">
  <div class="card game" id="g1"><h2>Build the DAG</h2><p>Put the four Airflow tasks in the order the DAG runs them.</p><div class="pool"></div><div class="slots"></div><div class="row"><button class="btn go chk">Check</button><button class="btn rst">Reset</button></div><div class="fb msg"></div></div>
  <div class="card game" id="g2"><h2>Which test fails?</h2><p>Five situations. Predict what dbt test says.</p><div id="sc"></div></div>
  <div class="card game" id="g3"><h2>Fix the checkpoint bug</h2><p>Order these steps of <code>main()</code> so a failed load can never lose events.</p><div class="pool"></div><div class="slots"></div><div class="row"><button class="btn go chk">Check</button><button class="btn rst">Reset</button></div><div class="fb msg"></div></div>
 </div>`;
 dragGame($('#g1'),['ingest_events','dbt_run','dbt_snapshot','dbt_test'],['ingest_events','dbt_run','dbt_snapshot','dbt_test'],(ok,n)=>{$('#g1 .msg').textContent=ok?'Correct: ingest_events >> dbt_run >> dbt_snapshot >> dbt_test. Each runs only if the one before succeeded.':`${n} of 4 in place. Raw data comes first; tests come last.`});
 dragGame($('#g3'),['fetch_new_events(...)','con = duckdb.connect(...)','load_events(con, events)','con.close()','save_state(state)'],['fetch_new_events(...)','con = duckdb.connect(...)','load_events(con, events)','con.close()','save_state(state)'],(ok,n)=>{$('#g3 .msg').innerHTML=ok?'Fixed. Save the checkpoint only after the load succeeded. In the repo today, <code>save_state</code> runs on line 130, before the load on line 133, so a failed load would skip those events next time.':`${n} of 5 in place. Where should the bookmark be written: before or after the data is safely stored?`});
 let si=0,score=0;const sc=()=>{const box=$('#sc');if(si>=SCEN.length){box.innerHTML=`<div class="fcard"><b style="font-size:20px">${score} / ${SCEN.length}</b><p style="color:var(--ink2)">${score===SCEN.length?'Perfect. You know exactly what the tests guard.':'Try the Break it button in Play to see a real failure.'}</p><button class="btn go" id="again">Play again</button></div>`;$('#again').onclick=()=>{si=0;score=0;sc()};return}
  const [t,o,a,w]=SCEN[si];box.innerHTML=`<div class="fcard"><div style="color:var(--mute);font-size:13px">${si+1} of ${SCEN.length} · score ${score}</div><b style="display:block;margin:6px 0 10px">${esc(t)}</b><div class="quiz"><div class="opts">${o.map((x,i)=>`<button data-o="${i}">${esc(x)}</button>`).join('')}</div></div><div class="fb" id="scfb"></div></div>`;
  box.querySelectorAll('.opts button').forEach(b=>b.onclick=()=>{const k=+b.dataset.o;if(k===a)score++;box.querySelectorAll('.opts button').forEach((x,i)=>{x.className=i===a?'ok':i===k?'no':'';x.disabled=true});$('#scfb').innerHTML=`${k===a?'Right.':'Not quite.'} ${esc(w)} <button class="btn" id="nxt" style="margin-top:8px;width:100%">Next</button>`;$('#nxt').onclick=()=>{si++;sc()}})};
 sc();
}

/* ================= pages ================= */
function proofView(){
 const types=[['PullRequestReviewEvent',100],['PullRequestReviewCommentEvent',84],['IssueCommentEvent',53],['PullRequestEvent',53],['PushEvent',10],['ForkEvent',2],['WatchEvent',2]];
 const img=n=>`https://github.com/Vignunath008/github-activity-warehouse/blob/main/images/${n}.png`;
 $('#v-proof').innerHTML=`<h1>Real results</h1><p class="lede">From the repository README: the first end-to-end run on <code>apache/spark</code>, 18 Dec 2026. Plus a fresh re-run of the code made while building this guide.</p>
 <div class="kpis"><div class="kpi"><b>300 → 0</b><span>rows inserted, run 1 then run 2</span></div><div class="kpi"><b>304</b><span>events</span></div><div class="kpi"><b>36</b><span>distinct actors</span></div><div class="kpi"><b>12/12</b><span>dbt tests passed</span></div><div class="kpi"><b>25 s</b><span>Airflow DAG, all green</span></div></div>
 <div class="games" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="card"><h2 style="font-size:19px;margin-bottom:12px">Events by type</h2>${types.map(([t,n])=>`<div style="display:grid;grid-template-columns:minmax(0,220px) minmax(0,1fr) 40px;gap:8px;align-items:center;font-size:13.5px;margin:5px 0"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${t}</span><b style="display:block;height:12px;border-radius:4px;background:var(--g3);width:${n}%"></b><span style="text-align:right;font-weight:700">${n}</span></div>`).join('')}<p style="color:var(--mute);font-size:13.5px">22 events on 17 Dec, 282 on 18 Dec · top actor heartsavior (57)</p></div>
 <div class="card"><h2 style="font-size:19px;margin-bottom:12px">SCD Type 2 history</h2><div class="jc off"><h4><span>300 events · 35 actors</span><span class="pill">closed</span></h4></div><div class="jc" style="margin-top:8px"><h4><span>304 events · 36 actors</span><span class="pill cur">current</span></h4></div>
 <h2 style="font-size:19px;margin:18px 0 8px">Re-run while building this guide</h2><div class="console" style="height:auto;margin:0">$ python ingest_events.py --demo  → inserted 3, then 0
$ dbt run       <span class="c">PASS=4</span>   $ dbt snapshot <span class="c">PASS=1</span>
$ dbt test      <span class="c">PASS=12 WARN=0 ERROR=0</span>
+1 event → snapshot: 3/2 closed, 4/3 current
<span class="d">dbt-core 1.12.8 · dbt-duckdb 1.12.0 · DuckDB 2.0.1 · demo mode (no GitHub API here)</span></div></div></div>
 <h2 style="font-size:19px;margin:22px 0 10px">Screenshots</h2><div class="row">${[['airflow-dag-success','Airflow DAG all green'],['airflow-dags-list','DAGs list'],['dashboard-overview','Dashboard overview'],['dashboard-scd-history','Dashboard SCD history']].map(([f,t])=>`<a class="btn" href="${img(f)}">${t} ↗</a>`).join('')}</div>`;
}
function notesView(){
 $('#v-notes').innerHTML=`<h1>Review notes</h1><p class="lede">Found while reading and running the code. The pipeline works and all 12 tests pass; these are the gaps a reviewer could raise.</p>
 ${NOTES.map(([sv,c,t,p,fix,f,hl])=>`<div class="note"><span class="sev" style="background:${c==='var(--mute)'?'var(--mute)':c}">${sv}</span><div><h3>${t}</h3><p>${p}</p><p><b>Fix:</b> ${fix}</p>${f?`<details><summary style="cursor:pointer;color:var(--mute)">Show ${esc(f)}, lines ${hl[0]}–${hl[1]}</summary><div style="margin-top:8px">${codeHTML(f,hl)}</div></details>`:''}</div></div>`).join('')}`;
 $('#v-notes').querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>scrollCode(d)));
}
let curFile='ingest_events.py';
function codeView(){
 $('#v-code').innerHTML=`<h1>Code</h1><p class="lede">The repository’s files exactly as they are at commit e38ac9f.</p><div class="ftabs">${Object.keys(FILES).map(f=>`<button data-f="${esc(f)}" class="${f===curFile?'on':''}">${esc(f.split('/').pop())}</button>`).join('')}</div><div class="card"><div style="font:600 13px JetBrains Mono,monospace;margin-bottom:8px">${esc(curFile)}</div>${codeHTML(curFile,null,true)}</div>`;
 $('#v-code').querySelectorAll('.ftabs button').forEach(b=>b.onclick=()=>{curFile=b.dataset.f;codeView()});
}

/* ================= boot ================= */
const _dbtRun=dbtRun;dbtRun=function(){const r=_dbtRun();if(r)S.martClock=S.clock;return r};
const VIEWS=['play','challenges','proof','notes','code'];
function route(){
 const h=location.hash.slice(1);const v=VIEWS.includes(h)?h:'play';
 VIEWS.forEach(x=>{$('#v-'+x).hidden=x!==v;$('#n-'+x).classList.toggle('on',x===v)});
 if(v==='challenges')challengesView();if(v==='proof')proofView();if(v==='notes')notesView();if(v==='code')codeView();
 if(v!=='play')scrollTo(0,0);
}
document.querySelectorAll('.tabs button').forEach(b=>b.onclick=()=>setTab(b.dataset.t));
document.addEventListener('keydown',e=>{if($('#v-play').hidden||e.target.closest('input,select,textarea')||e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();if(k==='d'){dag();return}const op=Object.keys(OPS).find(x=>OPS[x].k===k);if(op)doOp(op)});
addEventListener('hashchange',route);
resetSim();buildScene();controls();selStation(0,'ing');paint();route();
