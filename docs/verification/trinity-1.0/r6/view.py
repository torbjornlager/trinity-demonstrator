"""Generate an offline reader from the committed CSVs."""
from pathlib import Path
import csv,json,sys
root=Path(__file__).parent
recheck='--recheck' in sys.argv
if recheck:
    root=root/'recheck'
tables=[list(csv.reader((root/(name+'.csv')).open())) for name in ['comparison' if recheck else 'observations','predicates']]
out=root/'language.html' if recheck else Path('language.html')
out.write_text('''<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Trinity · Language comparison</title>
<style>
*{box-sizing:border-box}body{margin:0 auto;padding:clamp(12px,3vw,42px);font:16px/1.45 system-ui;color:#162e3e;background:#f6f7fa}
small{font-weight:bold;letter-spacing:1px;color:#245e68}h1{font-size:clamp(24px,4vw,36px);line-height:1.15;margin:8px 0}
p{max-width:92ch;margin:12px 0}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:20px 0 12px}
button,input,select{color:inherit;background:white;border:1px solid #acbcc9;border-radius:6px;padding:10px;font:inherit}
input{flex:1;min-width:170px}button{cursor:pointer}button[aria-pressed=true]{background:#143c52;color:white}output{font-variant-numeric:tabular-nums;font-weight:bold}
section{overflow:auto;max-height:62vh;border:1px solid #ccd7e0;border-radius:8px;background:white}
table{width:100%;border-spacing:0;font-size:14px;text-align:left}td,th{padding:9px 13px;border-bottom:1px solid #e4e9ef}
th{position:sticky;top:0;background:#e6edf3;z-index:2;white-space:nowrap}td:first-child,th:first-child{position:sticky;left:0;background:#f0f5f8;z-index:1;white-space:nowrap}
th:first-child{z-index:3;background:#e6edf3}td:first-child,.code{font:14px/1.5 ui-monospace,monospace}.code{min-width:300px;overflow-wrap:anywhere}
tr:hover td{background:#edf7f8}.ok{color:#196043}.err{color:#9e3f16}.diff{box-shadow:inset 4px 0 #c68222}footer{margin-top:12px;color:#526373;font-size:14px}
</style>
<small>TRINITY &nbsp; / &nbsp; R6 &nbsp; / &nbsp; SWI-PROLOG 11.0.4</small>
<h1>What changes in Web Prolog?</h1>
<nav><button id="q">Queries</button><button id="p">Inventory</button>
<select aria-label="Comparison" id="filter"></select>
<input type="search" id="search" placeholder="Find a predicate or example" aria-label="Search">
<output id="count" aria-live="polite"></output></nav>
<p id="guide"></p><section tabindex="0"><table><thead></thead><tbody></tbody></table></section>
<footer>F5 candidate · Studio 1f4d2b8 · native 991332c · browser e6f7186 · isolated local tests. The two browser modes are Worker and Main.</footer>
<script>
const data='''+json.dumps(tables,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c')+''';
const $=s=>document.querySelector(s), filter=$('#filter'), search=$('#search');
let mode=0;
const current=data[0][0].length===11;
const disagree=r=>new Set(r.slice(4,7)).size>1||new Set(r.slice(7,10)).size>1;
const rules=[
 current ? [
  ['All queries',()=>true],
  ['Runtime disagreement within a language',disagree],
  ['Portable vs Native SWI-Prolog',r=>r[4]!==r[7]],
  ['Ordinary SWI vs Native SWI-Prolog',r=>r[10]!==r[7]],
  ['Original nine discrepancies',r=>['text-26','text-27','text-43','source-8','source-9','terms-6','terms-7','extensions-9','libraries-28'].includes(r[0])],
  ['Standard library',r=>r[0].startsWith('STDLIB')]
 ] :
 [['All queries',()=>true],['Any difference',r=>new Set(r.slice(2,6)).size>1],['SWI vs native Web Prolog',r=>r[2]!==r[3]],['Native vs browser',r=>r[3]!==r[4]],['SWI chars vs native',r=>r[6]!==r[3]],['Standard library',r=>r[0].startsWith('STDLIB')]],
 [['All indicators',()=>true],['Both engines',r=>r[1]&&r[2]],['Native index or system only',r=>r[1]&&!r[2]],['Browser index or system only',r=>r[2]&&!r[1]],['Arithmetic',r=>r[3]||r[4]],['Wrappers',r=>r[8]],['Web Prolog families',r=>r[5]],['Policy patterns',r=>r[7]]]
];
if(current){
 $('h1').textContent='Two languages, three execution paths';
 $('footer').textContent='R6 recheck · 25 December 2026 · Local builds · Native ACTOR, Chrome Web Worker and Chrome main thread';
}
function draw(){
 const [headers,...rows]=data[mode], term=search.value.toLowerCase().trim();
 $('thead').replaceChildren(); $('tbody').replaceChildren();
 const head=$('thead').insertRow();
 for(const h of headers){let th=document.createElement('th');th.textContent=h;head.append(th)}
 let n=0;
 for(const r of rows){
  if(!rules[mode][filter.selectedIndex][1](r)||!r.join(' ').toLowerCase().includes(term))continue;
  const tr=$('tbody').insertRow();n++;
  r.forEach((v,i)=>{const td=tr.insertCell();td.textContent=v||'—';
   if(!mode){
    if(i===1)td.className='code';
    if(i===0&&(current?r[4]!==r[7]:new Set(r.slice(2,6)).size>1))td.className='diff';
    if(i>=2&&(current||i<=6))td.className=v==='success'?'ok':v==='failure'?'':'err';
   }
  });
 }
 $('#count').textContent=n+' of '+rows.length;
 $('section').scrollTo(0,0);
}
function choose(m){
 mode=m;filter.replaceChildren(...rules[m].map(([label])=>new Option(label)));
 $('#q').setAttribute('aria-pressed',!m);$('#p').setAttribute('aria-pressed',!!m);
 $('#guide').textContent=m?
 'System predicates and indexed library exports describe the engines. A dash means no entry in that source. Policy patterns and historical route notes need context. Neither proves a call is allowed. Scroll right for route notes.':
 current?'Gold marks a language difference. SWI and SWI chars use the original raw reader. SWI expanded applies goal expansion before calling the goal. Failure means the assertion was false. Scroll right to compare all columns.':
 'Each goal is an assertion. Failure means the assertion was false. A gold line marks different results. Native WS is an ACTOR session. SWI chars is plain SWI with double_quotes set to chars. Type or representation errors are distinct from failure.';
 draw();
}
$('#q').onclick=()=>choose(0);$('#p').onclick=()=>choose(1);filter.onchange=draw;search.oninput=draw;choose(0);
</script></html>''')
