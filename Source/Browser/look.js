// SPDX-License-Identifier: MIT
// Shared interface behaviour for every Jago studio: dials, segments, thumbnails, menus and Find.
// It only presents a studio's own controls. Edit this copy, then run sync.cjs.
window.JagoLook=(()=>{
const all=(q,root=document)=>[...root.querySelectorAll(q)];
const icon=d=>`<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
// A studio sets these so one drag is one Undo step. With commit on, typed numbers apply on Enter or blur.
const hooks={start(){},end(){},commit:false};

/* ---------- Dials: a slider, a value and a label in one row ---------- */
function range(input){const soft=input.dataset.soft?.split(',').map(Number);return soft||[Number(input.min||0),Number(input.max||100)]}
function dress(root=document){for(const input of all('label>input[type=number]:not([data-free])',root))input.parentElement.classList.add('dial')}
function fill(root=document){for(const label of all('.dial',root)){const input=label.querySelector('input'),[a,b]=range(input),p=Math.round(Math.max(0,Math.min(1,(Number(input.value)-a)/((b-a)||1)))*1000)/10;if(label._p!==p){label._p=p;label.style.setProperty('--p',p)}}}
const send=(e,type)=>e.dispatchEvent(new Event(type,{bubbles:true}));
let scrub=null,skipClick=false;
addEventListener('pointerdown',e=>{skipClick=false;const label=e.target.closest?.('.dial');if(!label||e.button)return;const input=label.querySelector('input');if(input.disabled||document.activeElement===input)return;scrub={label,input,x:e.clientX,from:Number(input.value),id:e.pointerId,live:false}});
addEventListener('pointermove',e=>{
 if(!scrub)return;const {label,input}=scrub,dx=e.clientX-scrub.x;
 if(!scrub.live){if(Math.abs(dx)<4)return;scrub.live=true;try{label.setPointerCapture(scrub.id)}catch{}hooks.start(input)}
 let [lo,hi]=range(input);lo=Math.min(lo,scrub.from);hi=Math.max(hi,scrub.from);
 const grain=Number(input.step)||1,v=Math.max(lo,Math.min(hi,scrub.from+dx/label.clientWidth*(hi-lo)*(e.shiftKey?.2:1))),next=String(Number((Math.round(v/grain)*grain).toFixed(3)));
 if(next!==scrub.last){scrub.last=next;input.value=next;send(input,'input');fill(label.parentElement)}
});
function endScrub(){if(!scrub)return;const s=scrub;scrub=null;if(!s.live)return;skipClick=true;send(s.input,'change');hooks.end(s.input)}
addEventListener('pointerup',endScrub);addEventListener('pointercancel',endScrub);
addEventListener('click',e=>{if(skipClick&&e.target.closest?.('.dial')){skipClick=false;e.preventDefault();e.stopPropagation()}},true);
const field=e=>e.target.matches?.('.fields input[type=number]');
addEventListener('focusin',e=>{if(field(e)){e.target._was=e.target.value;e.target.select()}});
addEventListener('keydown',e=>{if(e.key==='Enter'&&field(e))e.target.blur()});
// Half-typed numbers never reach the artwork; the finished one is kept within its limits.
addEventListener('input',e=>{if(hooks.commit&&e.isTrusted&&field(e)&&!/^Arrow/.test(e.target._key||''))e.stopImmediatePropagation()},true);
addEventListener('keydown',e=>{if(field(e))e.target._key=e.key},true);
addEventListener('change',e=>{
 if(!hooks.commit||!e.isTrusted||!field(e))return;const i=e.target;
 if(i.value===''){i.value=i._was??i.min;e.stopImmediatePropagation();return}
 if(i.min!==''&&+i.value<+i.min)i.value=i.min;if(i.max!==''&&+i.value>+i.max)i.value=i.max;
 i._was=i.value;send(i,'input');fill();
},true);

/* ---------- Sliders: a studio's own range input, drawn as the same row ---------- */
// The range keeps its events and Undo. An <output data-own> is written by the studio; any other is written here.
const percent=r=>+r.max<=1&&+r.min>=-1;
const reading=r=>percent(r)?Math.round(r.value*100)+'%':Number(r.value).toFixed((+r.step||1)<1?+r.step<.1?2:1:0);
function paint(r){const label=r.parentElement;let out=label.querySelector(':scope>output');if(!out)label.append(out=document.createElement('output'));if(!out.hasAttribute('data-own')){const text=reading(r);if(out.textContent!==text)out.textContent=text}const p=(r.value-r.min)/(r.max-r.min||1)*100;if(label._p!==p){label._p=p;label.style.setProperty('--p',p)}}
function slides(root=document){for(const r of all('.fields label>input[type=range]:not([data-plain])',root)){r.parentElement.classList.add('slide');paint(r)}}
addEventListener('input',e=>{if(e.target.type==='range'&&e.target.closest('.slide'))paint(e.target)});
// Double-click a slider to type its value.
addEventListener('dblclick',e=>{
 const label=e.target.closest?.('.slide'),r=label?.querySelector('input[type=range]');if(!r||r.disabled||label.querySelector('.typed'))return;
 const k=percent(r)?100:1,typed=document.createElement('input');let over=false;Object.assign(typed,{className:'typed',type:'number',value:Number((r.value*k).toFixed(3))});typed.dataset.free='';typed.setAttribute('aria-label',own(label));
 const done=keep=>{if(over)return;over=true;const v=Number(typed.value)/k;typed.remove();if(!keep||!Number.isFinite(v))return;r.value=v;send(r,'input');send(r,'change')};
 typed.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')done(true);else if(e.key==='Escape'){e.preventDefault();done(false)}};typed.onblur=()=>done(true);typed.onchange=typed.oninput=e=>e.stopPropagation();
 label.append(typed);typed.focus();typed.select();
});

function choose(select,value){if(select.value===value)return;select.value=value;send(select,'input');send(select,'change')}
// <select data-seg> becomes a row of buttons; the select keeps the value.
const segs=[];
function segments(root=document){for(const select of all('select[data-seg]',root)){const box=document.createElement('div');box.className='seg';box.setAttribute('role','group');box.setAttribute('aria-label',select.getAttribute('aria-label'));for(const o of select.options){const b=document.createElement('button');b.type='button';b.textContent=o.dataset.short||o.textContent;b.title=o.textContent;b.dataset.value=o.value;b.onclick=()=>choose(select,o.value);box.append(b)}select.hidden=true;select.before(box);segs.push({select,box})}}
function syncSegments(){for(const {select,box}of segs)for(const b of box.children){b.setAttribute('aria-pressed',b.dataset.value===select.value);b.disabled=select.disabled}}
function pick(name,draw,w,h){const b=document.createElement('button'),c=document.createElement('canvas'),g=c.getContext('2d');b.type='button';b.className='pick';c.width=w*2;c.height=h*2;g.scale(2,2);if(draw)draw(g,w,h);b.append(c,name);return b}

/* ---------- Menus and the parts the suite bridge adds ---------- */
function menus(){for(const menu of all('[popover]')){
 menu.addEventListener('beforetoggle',e=>{if(e.newState!=='open')return;const by=all(`[popovertarget="${menu.id}"]`).find(b=>b.offsetParent)||all(`[popovertarget="${menu.id}"]`)[0];if(!by)return;const r=by.getBoundingClientRect(),up=r.top>innerHeight/2;Object.assign(menu.style,{left:Math.max(8,Math.min(innerWidth-272,r.left))+'px',top:up?'auto':r.bottom+6+'px',bottom:up?innerHeight-r.top+10+'px':'auto',maxHeight:Math.max(200,(up?r.top:innerHeight-r.bottom)-22)+'px'})});
 if(!menu.hasAttribute('data-stay'))menu.addEventListener('click',e=>{if(e.target.closest('button'))menu.hidePopover()});
}
 all('[data-press]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.press)?.click());
}
// The bridge adds Send and Resources to the app menu; Send earns a place in the bar.
function placeSend(){const by=id=>document.getElementById(id),put=()=>{const send=by('sendToStudio');if(send&&send.parentElement!==by('sendSlot')){send.textContent='Send…';send.title='Send to another Jago studio';by('sendSlot').append(send)}const help=by('helpBtn')||by('help');if(help)help.textContent='Help and shortcuts'};requestAnimationFrame(()=>requestAnimationFrame(put));setTimeout(put,800)}

/* ---------- Find anything ---------- */
const own=e=>[...e.childNodes].filter(c=>c.nodeType===3).map(c=>c.textContent).join(' ').replace(/\s+/g,' ').trim().replace(/…$/,'');
function flash(e){for(let d=e.closest('details');d;d=d.parentElement.closest('details'))d.open=true;const box=e.closest('label')||e;box.scrollIntoView({block:'center'});box.classList.remove('flash');void box.offsetWidth;box.classList.add('flash');(e.matches('label')?e.querySelector('input,select,textarea'):e)?.focus({preventScroll:true})}
// collect(add) lists what can be found: add(name, where, run).
function finder(collect,blocked=()=>false){
 const dlg=document.createElement('dialog');dlg.id='finder';dlg.setAttribute('aria-label','Find anything');dlg.innerHTML='<input id="finderQuery" placeholder="What do you want to do?" aria-label="Find an action or setting" autocomplete="off"><div id="finderResults"></div>';document.body.append(dlg);
 const query=dlg.firstChild,results=dlg.lastChild;let entries=[],at=0;
 function show(){
  const words=query.value.toLowerCase().split(/\s+/).filter(Boolean),score=e=>{const name=e.name.toLowerCase(),text=name+' '+e.where.toLowerCase();return words.every(w=>text.includes(w))?name.startsWith(words[0]||'')?0:name.includes(words[0]||'')?1:2:9};
  const hits=entries.map(e=>[score(e),e]).filter(([s])=>s<9).sort((a,b)=>a[0]-b[0]).slice(0,40).map(([,e])=>e);at=0;
  results.replaceChildren(...hits.map((e,i)=>{const b=document.createElement('button'),w=document.createElement('small');b.append(e.name,w);w.textContent=e.where;b.className=i?'':'at';b.onclick=()=>{dlg.close();e.run()};return b}));if(!hits.length)results.innerHTML='<p>Nothing matches. Try a shorter word.</p>';
 }
 function open(){if(document.querySelector('dialog:modal')||blocked())return;entries=[];collect((name,where,run)=>{if(name&&!entries.some(x=>x.name===name&&x.where===where))entries.push({name,where,run})});query.value='';dlg.showModal();show();query.focus()}
 query.oninput=show;dlg.onclick=e=>{if(e.target===dlg)dlg.close()};
 dlg.onkeydown=e=>{const rows=[...results.querySelectorAll('button')];if(!rows.length)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();rows[at].className='';at=(at+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;rows[at].className='at';rows[at].scrollIntoView({block:'nearest'})}else if(e.key==='Enter'){e.preventDefault();rows[at].click()}};
 addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'){e.preventDefault();e.stopImmediatePropagation();dlg.open?dlg.close():open()}},true);
 return open;
}
/* ---------- Questions ---------- */
// sure() asks before something is replaced or removed; ask() asks for a name. Both wait for an answer.
function question(text,ok,value){return new Promise(done=>{
 const dlg=document.createElement('dialog'),form=document.createElement('form'),words=document.createElement('p'),row=document.createElement('div'),yes=document.createElement('button'),no=document.createElement('button'),box=value===undefined?null:document.createElement('input');
 dlg.className='lookAsk';form.method='dialog';words.textContent=text;words.id='lookAskText';dlg.setAttribute('aria-labelledby',words.id);row.className='lookAskRow';yes.className='primary';yes.textContent=ok;yes.value='yes';no.type='button';no.textContent='Cancel';no.onclick=()=>dlg.close('');
 if(box){box.value=value;box.setAttribute('aria-labelledby',words.id);box.autocomplete='off'}
 row.append(no,yes);form.append(words,...(box?[box]:[]),row);dlg.append(form);document.body.append(dlg);
 for(const type of ['keydown','keyup'])dlg.addEventListener(type,e=>e.stopPropagation());
 dlg.onclose=()=>{const agreed=dlg.returnValue==='yes';dlg.remove();done(box?agreed?box.value:null:agreed)};dlg.showModal();(box||yes).focus();box?.select();
})}
const sure=(text,ok='Continue')=>question(text,ok),ask=(text,value='',ok='Save')=>question(text,ok,value);
return {all,sure,ask,icon,hooks,range,dress,fill,slides,paint,choose,segments,syncSegments,pick,menus,placeSend,own,flash,finder};
})();
