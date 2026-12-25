function defaultCodingColumn(label){
 return !/(^|[^a-z])id([^a-z]|$)|番号|識別子|学籍|氏名|名前|name(\b|$)|属性|所属|所属先|クラス|学年|性別|年齢|日時|タイムスタンプ|timestamp/i.test(label);
}
function isCodingColumn(sheet,i){return sheet.coding?.[i]??defaultCodingColumn(sheet.columns[i]);}
function tableCellForRange(d,start,end){
 if(!d?.table)return null;
 for(const sheet of d.table.sheets)for(const row of sheet.rows){
  if(start<row.cells[0][0]||start>=row.cells.at(-1)[1])continue;
  const i=row.cells.findIndex(([a,b])=>a<=start&&start<b);
  if(i>=0){const bounds=row.cells[i];if(isCodingColumn(sheet,i)&&end<=bounds[1])return bounds;}
  return null;
 }
 return null;
}
function capture(){
 if(mode!=='read')return;
 const sel=getSelection(), box=$('surface');if(!sel||sel.rangeCount!==1||sel.isCollapsed)return;
 const r=sel.getRangeAt(0);if(!box.contains(r.startContainer)||!box.contains(r.endContainer))return;
 const d=docBy(activeDoc);if(!d)return;
 if(d.table){
  const cellOf=n=>(n.nodeType===1?n:n.parentElement)?.closest('td[data-table-cell]');
  const first=cellOf(r.startContainer),last=cellOf(r.endContainer);
  if(!first||first!==last||first.dataset.tableCell!=='coding'){selection=null;return false;}
 }
 function offset(n,p){
  const a=document.createRange();a.selectNodeContents(box);a.setEnd(n,p);
  if(!d.table)return a.toString().length;
  const f=a.cloneContents();f.querySelectorAll('[data-table-ui]').forEach(e=>e.remove());return f.textContent.length;
 }
 let start=offset(r.startContainer,r.startOffset),end=offset(r.endContainer,r.endOffset);
 if(end>d.text.length)return;
 const raw=d.text.slice(start,end);start+=raw.length-raw.trimStart().length;end-=raw.length-raw.trimEnd().length;
 if(end>start){selection={doc:activeDoc,start,end};return true;}
}
function applyCode(id,s){
 const c=codeBy(id);if(!s||s.doc!==activeDoc||!c){tell(uiText('本文を選択してからコードを選んでください。'));return false}
 let start=s.start,end=s.end;
 const source=docBy(s.doc),cell=tableCellForRange(source,start,end);
 if(!source||(source.table&&!cell)){tell(uiText('コードを付ける列の、1つのセル内で範囲を選んでください。'));return false;}
 const same=data.clips.filter(x=>x.doc===s.doc&&x.code===c.id&&(!cell||(x.start>=cell[0]&&x.end<=cell[1])));
 const hit=new Set();let changed=true;
 while(changed){
  changed=false;
  for(const x of same)if(!hit.has(x)&&x.start<end&&x.end>start){
   hit.add(x);start=Math.min(start,x.start);end=Math.max(end,x.end);changed=true;
  }
 }
 const joined=same.filter(x=>hit.has(x));
 if(joined.length===1&&joined[0].start===start&&joined[0].end===end){tell(uiText('その範囲には同じコードが付いています。'));return false;}
 const notes=[...new Set(joined.map(clipMemo).filter(Boolean))].join('\n\n');
 const x={id:joined[0]?.id||uid(),doc:s.doc,code:c.id,start,end,interp:'',memo:notes};
 if(joined.length){data.clips=data.clips.flatMap(a=>a===joined[0]?[x]:hit.has(a)?[]:[a]);}
 else data.clips.push(x);
 selection=null;getSelection()?.removeAllRanges();focusClip='';render();
 save(joined.length?bidi('「'+c.name+'」の重複する範囲を1件に統合しました。','Merged overlapping “'+c.name+'” excerpts.'):bidi('「'+c.name+'」を付与しました。','Applied “'+c.name+'”.'));return true;
}
document.addEventListener('selectionchange',()=>{
 const d=docBy(activeDoc),sel=getSelection();
 if(mode==='read'&&d?.table&&sel&&!sel.isCollapsed&&sel.anchorNode&&sel.focusNode){
  const anchor=(sel.anchorNode.nodeType===1?sel.anchorNode:sel.anchorNode.parentElement)?.closest('td[data-table-cell]');
  if(anchor?.dataset.tableCell==='coding'&&!anchor.contains(sel.focusNode)&&typeof sel.setBaseAndExtent==='function'){
   const range=document.createRange();range.selectNodeContents(anchor);
   const last=range.comparePoint(sel.focusNode,sel.focusOffset)>0,segments=anchor.querySelectorAll('span[data-start]:not([hidden])');
   const node=(last?segments[segments.length-1]:segments[0])?.firstChild;
   if(node)sel.setBaseAndExtent(sel.anchorNode,sel.anchorOffset,node,last?node.textContent.length:0);
  }
 }
 capture();
});
$('surface').addEventListener('pointerdown',e=>{
 const sel=getSelection();let inside=false;
 if(sel&&sel.rangeCount===1&&!sel.isCollapsed){
  const r=sel.getRangeAt(0);
  inside=$('surface').contains(r.startContainer)&&$('surface').contains(r.endContainer)&&Array.from(r.getClientRects()).some(q=>q.width>0&&e.clientX>=q.left&&e.clientX<=q.right&&e.clientY>=q.top&&e.clientY<=q.bottom);
 }
 if(inside&&(e.button===2||(e.button===0&&e.ctrlKey))){capture();return;}
 if(inside&&e.pointerType==='mouse'&&e.button===0){capture();if(!selection)return;e.preventDefault();pointerDrag={id:e.pointerId,x:e.clientX,y:e.clientY,sel:{...selection},moved:false};$('surface').setPointerCapture(e.pointerId);return;}
 if(!inside){selection=null;}
});
$('surface').addEventListener('pointerup',()=>{if(!dragSelection&&getSelection()?.isCollapsed){selection=null;}else capture()});
const cardCenters=()=>new Map(Array.from(document.querySelectorAll('.code-card[data-card-id]'),e=>[e.dataset.cardId,e.getBoundingClientRect()]));
function moveCodeCard(id,category,targetId='',after=false,landing=null,positions=null){
 const c=codeBy(id);if(!c||id===targetId)return false;
 const previous=c.cat, before=positions||cardCenters(), groups=new Map(categoryNames().map(c=>[c,[]]));
 for(const code of data.codes){if(!groups.has(code.cat))groups.set(code.cat,[]);if(code.id!==id)groups.get(code.cat).push(code);}
 if(!groups.has(category))groups.set(category,[]);
 const target=groups.get(category),k=target.findIndex(x=>x.id===targetId);
 target.splice(k<0?target.length:k+Number(after),0,c);c.cat=category;
 const next=[...groups.values()].flat();
 if(previous===category&&next.every((x,i)=>x.id===data.codes[i]?.id))return false;
 data.codes=next;data.categories=[...groups.keys()];render();
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const cards=[...document.querySelectorAll('#codes .code-card[data-card-id]')];
  const end=cards.map(e=>[e,e.getBoundingClientRect()]);
  for(const [e,b] of end){
   const moved=e.dataset.cardId===id,a=(moved&&landing)||before.get(e.dataset.cardId);
   if(!a||!b.width||!b.height)continue;
   const dx=a.x-b.x,dy=a.y-b.y;
   if(Math.abs(dx)+Math.abs(dy)<1)continue;
   if(moved)e.classList.add('card-settling');
   const animation=e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],
    {duration:moved?240:210,easing:'cubic-bezier(.16,1,.3,1)'});
   if(moved)animation.finished.then(()=>e.classList.remove('card-settling'),()=>e.classList.remove('card-settling'));
  }
 }
 save(previous===category?uiText('コードを並べ替えました。'):bidi('「'+c.name+'」を「'+(category||'未分類')+'」に移動しました。','Moved “'+c.name+'” to '+(category||'Uncategorized')+'.'));
 return true;
}
let cardDrag=null,cardFrame=0;
const cardGhost=mk('div',null,'drag-ghost');cardGhost.hidden=true;document.body.append(cardGhost);
function bindCardMove(row,b,c){
 b.title=(mode==='read'?uiText('クリックでコード名を変更。'):uiText('クリックで抜粋を表示。'))+uiText(' ドラッグで移動。上下キーで並べ替え、Option＋上下キーでカテゴリ移動。');
 let ignoreClick=false;
 row.addEventListener('click',e=>{if(ignoreClick){e.preventDefault();e.stopImmediatePropagation();ignoreClick=false;}},true);
 row.onpointerdown=e=>{
  if(e.button!==0||cardDrag||e.target.closest?.('.card-edit,.code-inline-name'))return;
  ignoreClick=false;
  const captureTarget=e.target.closest?.('.code-drop')||row;captureTarget.setPointerCapture(e.pointerId);
  const bounds=row.getBoundingClientRect();
  cardDrag={id:c.id,ptr:e.pointerId,ox:e.clientX,oy:e.clientY,x:e.clientX,y:e.clientY,
   grabX:e.clientX-bounds.left,grabY:e.clientY-bounds.top,width:bounds.width,height:bounds.height,row,started:false};
 };
 row.onpointermove=e=>{
  if(!cardDrag||cardDrag.ptr!==e.pointerId)return;
  const d=cardDrag;d.x=e.clientX;d.y=e.clientY;
  if(!d.started&&Math.hypot(d.x-d.ox,d.y-d.oy)>5){
   d.started=true;ignoreClick=true;d.gap=mk('div',null,'code-insert-gap');d.gap.setAttribute('aria-hidden','true');
   d.gap.style.height=d.height+'px';d.gapTarget={group:row.closest('[data-card-category]'),cat:c.cat,target:c.id,after:false};
   row.before(d.gap);document.body.classList.add('card-dragging');row.classList.add('moving');cardGhost.textContent=c.name;cardGhost.classList.add('code-drag-preview');
   cardGhost.style.width=Math.min(d.width,innerWidth-8)+'px';cardGhost.style.maxWidth='none';
   cardGhost.style.setProperty('--preview-edge',getComputedStyle(row).getPropertyValue('--card-edge'));
   cardGhost.style.setProperty('--preview-tint',getComputedStyle(row).getPropertyValue('--card-tint'));
   cardGhost.hidden=false;
   const empty=$('codes').querySelector('.uncategorized-target');if(empty)empty.hidden=false;
   cardFrame=requestAnimationFrame(scrollCardDrag);
  }
  if(d.started)paintCardTarget(d);
 };
 row.onpointerup=e=>{
  if(!cardDrag||cardDrag.ptr!==e.pointerId)return;
  const d=cardDrag, dest=d.started?cardDropAt(e.clientX,e.clientY,d.id):null;
  let landing=null,positions=null;
  if(dest){d.x=e.clientX;d.y=e.clientY;positionCardGhost(d);landing=cardGhost.getBoundingClientRect();positions=cardCenters();}
  finishCardDrag();
  if(dest&&moveCodeCard(d.id,dest.cat,dest.target,dest.after,landing,positions))focusGrip(d.id);
 };
 row.onpointercancel=finishCardDrag;row.onlostpointercapture=finishCardDrag;
 b.onkeydown=e=>{
  const here=c.cat, same=data.codes.filter(x=>x.cat===here),idx=same.findIndex(x=>x.id===c.id);
  if(e.key==='Escape'&&cardDrag){e.preventDefault();finishCardDrag();return}
  if(!e.altKey&&(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))){
   e.preventDefault();const delta=(e.key==='ArrowLeft'||e.key==='ArrowUp')?-1:1,other=same[idx+delta];if(other&&moveCodeCard(c.id,here,other.id,delta>0))focusGrip(c.id);
  }else if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){
   e.preventDefault();const cats=categoryNames();if(!cats.includes(''))cats.push('');
   const to=cats[cats.indexOf(here)+(e.key==='ArrowUp'?-1:1)];
   if(to!==undefined&&moveCodeCard(c.id,to))focusGrip(c.id);
  }
 };
}
function inlineRenameCode(code,row,trigger){
 if(row.querySelector('.code-inline-name'))return;
 hideCodeMenu();
 const input=mk('input',null,'code-inline-name');input.type='text';input.value=code.name;input.maxLength=150;
 input.setAttribute('aria-label',uiText('コード名を変更'));input.title=uiText('Enterで保存、Escapeでキャンセル');
 trigger.hidden=true;row.insertBefore(input,trigger);
 function cancel(restoreFocus){
  input.remove();trigger.hidden=false;if(restoreFocus)trigger.focus({preventScroll:true});
 }
 input.addEventListener('blur',()=>cancel(false),{once:true});
 input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');});
 input.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'){e.preventDefault();cancel(true);return;}
  if(e.key!=='Enter')return;
  e.preventDefault();
  const name=input.value.trim();
  if(!name||data.codes.some(c=>c.id!==code.id&&c.cat===code.cat&&c.name===name)){
   input.setAttribute('aria-invalid','true');tell(!name?uiText('コード名を入力してください。'):uiText('このカテゴリに同じコード名があります。'));return;
  }
  if(name===code.name){cancel(true);return;}
  code.name=name;render();save(bidi('コード名を「'+name+'」に変更しました。','Renamed the code to “'+name+'”.'));focusGrip(code.id);
 });
 input.focus({preventScroll:true});input.select();
}
function focusGrip(id){[...document.querySelectorAll('.code-card')].find(e=>e.dataset.cardId===id)?.querySelector('.code-drop')?.focus({preventScroll:true});}
function cardDropAt(x,y,id){
 const under=document.elementFromPoint(x,y),group=under?.closest('[data-card-category]');
 if(under===cardDrag?.gap)return cardDrag.gapTarget;

 if(!group)return null;
 const card=under.closest('[data-card-id]');
 if(card?.dataset.cardId===id)return null;
 const r=card?.getBoundingClientRect();
 return {group,card,cat:group.dataset.cardCategory,target:card?.dataset.cardId,after:r?y>r.top+r.height/2:false};
}
function positionCardGhost(d){
 cardGhost.style.left=Math.max(4,Math.min(d.x-d.grabX,innerWidth-cardGhost.offsetWidth-4))+'px';
 cardGhost.style.top=Math.max(4,Math.min(d.y-d.grabY,innerHeight-cardGhost.offsetHeight-4))+'px';
}
function paintCardTarget(d){
 positionCardGhost(d);
 const k=cardDropAt(d.x,d.y,d.id),prior=d.gapTarget;
 for(const e of document.querySelectorAll('.card-destination'))if(e!==k?.group)e.classList.remove('card-destination');
 k?.group.classList.add('card-destination');
 // Keep the current opening when the pointer is between adjacent cards. Only move it on a new placement.
 if(!k||k===prior||k.target===d.id||!d.gap)return;
 const grid=k.group.querySelector('.code-card-grid')||k.group;
 const candidates=[...grid.children].filter(e=>e.matches('.code-card:not(.moving)'));
 const index=k.card?candidates.indexOf(k.card)+Number(k.after):candidates.length;
 const next=candidates[index]||null;
 if(d.gap.parentElement===grid){
  const following=[...grid.children].slice([...grid.children].indexOf(d.gap)+1).find(e=>e.matches('.code-card:not(.moving)'))||null;
  if(following===next){d.gapTarget=k;return;}
 }
 const before=cardCenters();grid.insertBefore(d.gap,next);d.gapTarget=k;
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const cards=[...document.querySelectorAll('#codes .code-card:not(.moving)')];
 for(const e of cards){e.getAnimations().forEach(a=>a.cancel());}
 const end=cards.map(e=>[e,e.getBoundingClientRect()]);
 for(const [e,b] of end){
  const a=before.get(e.dataset.cardId);if(!a)continue;
  const dx=a.x-b.x,dy=a.y-b.y;
  if(Math.abs(dx)+Math.abs(dy)>1)e.animate([{transform:'translate('+dx+'px,'+dy+'px)'},{transform:'translate(0,0)'}],{duration:170,easing:'cubic-bezier(.16,1,.3,1)'});
 }
}
function scrollCardDrag(){
 const d=cardDrag;if(!d?.started)return;
 const k=d.y<45?-13:d.y>innerHeight-45?13:0;
 if(k){window.scrollBy(0,k);paintCardTarget(d);}
 cardFrame=requestAnimationFrame(scrollCardDrag);
}
function finishCardDrag(){
 cardDrag?.gap?.remove();cardDrag=null;cancelAnimationFrame(cardFrame);cardGhost.hidden=true;document.body.classList.remove('card-dragging');
 for(const e of document.querySelectorAll('.moving,.card-destination,.insert-before,.insert-after'))e.classList.remove('moving','card-destination','insert-before','insert-after');
 const empty=$('codes').querySelector('.uncategorized-target');if(empty)empty.hidden=true;
 for(const e of document.querySelectorAll('#codes .code-card'))e.getAnimations().forEach(a=>a.cancel());
}
const rangeDragType='application/x-qual-note-selection';
let dragSelection=null,pointerDrag=null;
const surface=$('surface'),ghost=mk('div',null,'drag-ghost');ghost.hidden=true;document.body.append(ghost);
const dropUnder=e=>document.elementFromPoint(e.clientX,e.clientY)?.closest('.code-card');
surface.addEventListener('pointermove',e=>{
 const p=pointerDrag;if(!p||p.id!==e.pointerId)return;
 if(!p.moved&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<5)return;
 if(!p.moved){hideCodeMenu();p.moved=true;document.body.classList.add('coding-drag');ghost.hidden=false;ghost.textContent=docBy(p.sel.doc).text.slice(p.sel.start,p.sel.end).slice(0,28);}
 ghost.style.left=Math.min(e.clientX+13,innerWidth-237)+'px';ghost.style.top=Math.min(e.clientY+16,innerHeight-38)+'px';
 const b=dropUnder(e);document.querySelectorAll('.text-drop-over').forEach(x=>{if(x!==b)x.classList.remove('text-drop-over')});b?.classList.add('text-drop-over');
});
surface.addEventListener('pointerup',e=>{
 const p=pointerDrag;if(!p||p.id!==e.pointerId)return;
 const b=p.moved?dropUnder(e):null;pointerDrag=null;ghost.hidden=true;endCodingDrag();
 if(b)applyCode(b.dataset.codeId,p.sel);
 else if(!p.moved){getSelection()?.removeAllRanges();selection=null;}
});
surface.addEventListener('lostpointercapture',()=>{pointerDrag=null;ghost.hidden=true;endCodingDrag();});

function endCodingDrag(){
 dragSelection=null;document.body.classList.remove('coding-drag');
 document.querySelectorAll('.drop-over,.text-drop-over').forEach(e=>e.classList.remove('drop-over','text-drop-over'));
}
function startCodingDrag(e){
 if(e.currentTarget===$('surface')){
  const sel=getSelection();
  if(!sel||sel.isCollapsed||!sel.rangeCount||!$('surface').contains(sel.anchorNode)||!$('surface').contains(sel.focusNode)){e.preventDefault();return}
  capture();
 }
 if(!selection||selection.doc!==activeDoc||!e.dataTransfer){e.preventDefault();return}
 dragSelection={...selection};e.dataTransfer.clearData();
 e.dataTransfer.setData(rangeDragType,'range');e.dataTransfer.effectAllowed='copy';
 document.body.classList.add('coding-drag');
}
function enableCodeDrop(b,id){
 b.dataset.codeId=id;
 const accept=e=>!!dragSelection&&dragSelection.doc===activeDoc&&Array.from(e.dataTransfer?.types||[]).includes(rangeDragType);
 b.addEventListener('dragover',e=>{if(!accept(e))return;e.preventDefault();e.dataTransfer.dropEffect='copy';b.classList.add('drop-over')});
 b.addEventListener('dragleave',e=>{if(!b.contains(e.relatedTarget))b.classList.remove('drop-over')});
 b.addEventListener('drop',e=>{if(!accept(e))return;e.preventDefault();const sel=dragSelection;endCodingDrag();applyCode(id,sel)});
}
$('surface').addEventListener('dragstart',startCodingDrag);
document.addEventListener('dragend',endCodingDrag);
function removeClip(x){
 const c=codeBy(x.code);if(!c||!data.clips.some(a=>a.id===x.id))return false;
 if(clipMemo(x)&&!confirm(bidi('この箇所から「'+c.name+'」を外しますか？ この付与に紐づく解釈・メモも削除されます。','Remove “'+c.name+'” from this passage? Its interpretation or memo will also be deleted.')))return false;
 data.clips=data.clips.filter(a=>a.id!==x.id);if(focusClip===x.id)focusClip='';render();
 save(bidi('この箇所から「'+c.name+'」を外しました。','Removed “'+c.name+'” from this passage.'));return true;
}
const cm=$('contextCode');
let cmRange=null,cmPos=null,cmDelete=[],cmAuto=false,cmReturn=null;
function hideCodeMenu(refocus=false){
 if(cm.hidden)return;
 const oldTarget=cmReturn;cm.hidden=true;cm.replaceChildren();cmRange=null;cmPos=null;cmDelete=[];cmAuto=false;cmReturn=null;
 if(refocus)(oldTarget||surface).focus({preventScroll:true});
}
function positionCodeMenu(){
 const {x,y}=cmPos;
 cm.style.left='0px';cm.style.top='0px';
 const r=cm.getBoundingClientRect();
 cm.style.left=Math.max(6,Math.min(x,innerWidth-r.width-8))+'px';
 const above=cmPos.above;
 cm.style.top=Math.max(6,Math.min(y+r.height>innerHeight-8&&above!==undefined&&above-r.height>6?above-r.height:y,innerHeight-r.height-8))+'px';
}
function menuAction(label,fn){
 const b=button(label,fn);b.setAttribute('role','menuitem');b.tabIndex=-1;return b;
}
function drawCodeMenu(view='main',takeFocus=true){
 cm.replaceChildren();
 cm.setAttribute('aria-label',view==='apply'?uiText('付与するコードを選ぶ'):view==='remove'?uiText('削除するコード付与を選ぶ'):uiText('選択した本文の操作'));
 if(view==='main'){
  if(cmAuto)cm.append(mk('div',uiText('コードを付与'),'selection-title'));
  if(cmRange){
   cm.append(menuAction(uiText('新規コードを付与'),()=>{const range=cmRange;hideCodeMenu();codeEdit(null,id=>applyCode(id,range));}));
  }
  if(cmDelete.length&&!cmAuto){
   const ids=[...new Set(cmDelete.map(x=>x.code))];
   const colors=menuAction(uiText('コードの色を変更'),()=>ids.length===1?drawQuickColors(ids[0]):drawCodeMenu('color'));
   colors.setAttribute('aria-haspopup','menu');cm.append(colors);
  }
  if(cmDelete.length){
   const b=menuAction(uiText('コードを削除'),()=>{if(cmDelete.length===1){const clip=cmDelete[0];hideCodeMenu();removeClip(clip);surface.focus({preventScroll:true});}else drawCodeMenu('remove');});
   if(cmDelete.length>1)b.setAttribute('aria-haspopup','menu');
   cm.append(b);
  }
 }else if(view==='color'){
  cm.setAttribute('aria-label',uiText('色を変更するコードを選ぶ'));
  cm.append(menuAction(uiText('戻る'),()=>drawCodeMenu()));
  for(const id of new Set(cmDelete.map(x=>x.code))){
   const c=codeBy(id);if(!c)continue;
   const b=menuAction(c.name,()=>drawQuickColors(id));b.prepend(dot(paletteColor(c.color)));cm.append(b);
  }
 }else if(view==='remove'){
  cm.append(menuAction(uiText('戻る'),()=>drawCodeMenu()));
  for(const x of cmDelete){
   const c=codeBy(x.code),d=docBy(x.doc),q=d.text.slice(x.start,x.end).replace(/\s+/g,' ');
   const b=menuAction(c.name,()=>{hideCodeMenu();removeClip(x);surface.focus({preventScroll:true});});
   b.classList.add('remove-choice');b.prepend(dot(paletteColor(c.color)));
   b.append(mk('span',q.slice(0,55)+(q.length>55?'…':''),'menu-preview'));cm.append(b);
  }
 }
 if(view==='main'&&cmRange){
  const groups=new Map();
  for(const c of data.codes){if(!groups.has(c.cat))groups.set(c.cat,[]);groups.get(c.cat).push(c)}
  for(const [cat,items] of groups){
   const g=mk('div');g.setAttribute('role','group');g.setAttribute('aria-label',cat||uiText('未分類'));
   g.append(mk('div',cat||uiText('未分類'),'group'));
   for(const c of items){
    const b=menuAction(c.name,()=>{const range=cmRange;hideCodeMenu();applyCode(c.id,range);surface.focus({preventScroll:true});});
    b.prepend(dot(paletteColor(c.color)));g.append(b);
   }
   cm.append(g);
  }
  if(!data.codes.length)cm.append(mk('p',uiText('コードはまだありません。'),'sub'));
 }
 cm.hidden=false;positionCodeMenu();
 const buttons=cm.querySelectorAll('[role="menuitem"]');
 if(takeFocus)(buttons[view!=='main'&&buttons.length>1?1:0])?.focus({preventScroll:true});
}
function drawQuickColors(id){
 const c=codeBy(id);if(!c)return;
 cm.replaceChildren();cm.setAttribute('aria-label',bidi('「'+c.name+'」の色を変更','Change color: '+c.name));
 cm.append(mk('div',bidi(c.name+'の色','Color for '+c.name),'selection-title'),mk('div',uiText('同じコードのすべての箇所に反映'),'sub'));
 const grid=mk('div',null,'code-color-grid');
 for(const [name,color] of CODE_PALETTE){
  const b=menuAction('',()=>{
   hideCodeMenu();if(paletteColor(c.color)!==color){c.color=color;render();save(bidi('「'+c.name+'」の色を変更しました。','Changed the color of “'+c.name+'”.'));}surface.focus({preventScroll:true});
  });
  b.title=uiText(name);b.setAttribute('aria-label',uiText(name));b.setAttribute('aria-current',String(paletteColor(c.color)===color));b.append(dot(color));grid.append(b);
 }
 cm.append(grid,menuAction(uiText('戻る'),()=>drawCodeMenu()));positionCodeMenu();
 (grid.querySelector('[aria-current="true"]')||grid.firstElementChild)?.focus({preventScroll:true});
}
function menuForSelection(e,byKey=false){
 if(mode!=='read')return;
 const sel=getSelection(),within=sel&&!sel.isCollapsed&&sel.rangeCount===1&&surface.contains(sel.anchorNode)&&surface.contains(sel.focusNode);
 const rects=within?Array.from(sel.getRangeAt(0).getClientRects()).filter(r=>r.width>0):[];
 const r=byKey?rects[0]:rects.find(r=>e.clientX>=r.left-2&&e.clientX<=r.right+2&&e.clientY>=r.top-2&&e.clientY<=r.bottom+2);
 if(r){
  if(!capture()||selection.doc!==activeDoc)return;
  cmRange={...selection};
  cmDelete=data.clips.filter(x=>x.doc===activeDoc&&x.start<cmRange.end&&x.end>cmRange.start);
 }else if(!byKey){
  const hit=e.target.closest?.('[data-segment-clips]');if(!hit)return;
  const ids=new Set(JSON.parse(hit.dataset.segmentClips));
  cmRange=null;cmDelete=data.clips.filter(x=>ids.has(x.id));
  if(!cmDelete.length)return;
 }else return;
 e.preventDefault();cmAuto=false;cmPos=byKey?{x:r.left,y:r.bottom+6,above:r.top-6}:{x:e.clientX+4,y:e.clientY+4};drawCodeMenu();
}
surface.addEventListener('contextmenu',e=>menuForSelection(e));
function showQuickCode(){
 if(mode!=='read'||pointerDrag||dragSelection||$('dlg').open||!capture())return;
 const rects=Array.from(getSelection().getRangeAt(0).getClientRects()).filter(r=>r.width>0);
 const scrollBox=$('readerScroll').getBoundingClientRect();
 const visible=rects.filter(r=>r.bottom>Math.max(0,scrollBox.top)&&r.top<Math.min(innerHeight,scrollBox.bottom));
 if(!visible.length)return;
 const first=visible[0],last=visible.at(-1);
 cmRange={...selection};cmDelete=data.clips.filter(x=>x.doc===activeDoc&&x.start<cmRange.end&&x.end>cmRange.start);
 cmAuto=true;cmPos={x:last.left,y:Math.min(last.bottom,scrollBox.bottom)+6,above:Math.max(first.top,scrollBox.top)-6};
 drawCodeMenu('main',false);
}
let pressedText=false,lastSelectionInput='',touchTimer=0;
surface.addEventListener('pointerdown',e=>{
 if(e.button===0&&!e.ctrlKey){pressedText=true;lastSelectionInput=e.pointerType;}
});
document.addEventListener('pointerup',e=>{
 const wasText=pressedText,isDrag=!!pointerDrag||!!dragSelection;pressedText=false;
 if(wasText&&!isDrag&&e.button===0&&e.pointerType!=='touch')requestAnimationFrame(showQuickCode);
},true);
surface.addEventListener('dblclick',()=>requestAnimationFrame(showQuickCode));
document.addEventListener('pointercancel',()=>{pressedText=false;});
document.addEventListener('selectionchange',()=>{
 const sel=getSelection();
 if(cmAuto&&!cm.contains(document.activeElement)&&!pressedText&&sel?.isCollapsed){hideCodeMenu();selection=null;}
 if(lastSelectionInput!=='touch'||!cm.hidden&&cm.contains(document.activeElement))return;
 clearTimeout(touchTimer);
 if(sel&&!sel.isCollapsed&&surface.contains(sel.anchorNode)&&surface.contains(sel.focusNode))touchTimer=setTimeout(showQuickCode,400);
});
surface.addEventListener('keyup',e=>{if(e.shiftKey&&/^(Arrow|End|Home|Page)/.test(e.key))showQuickCode();});
document.addEventListener('keydown',e=>{
 if(!cmAuto||cm.hidden||cm.contains(document.activeElement))return;
 if(e.key==='Escape')hideCodeMenu();
 if(e.key==='Tab'&&!e.shiftKey&&surface.contains(document.activeElement)){
  const first=cm.querySelector('[role="menuitem"]');if(first){e.preventDefault();first.focus({preventScroll:true});}
 }
});
document.addEventListener('scroll',e=>{if(cmAuto&&!cm.contains(e.target))hideCodeMenu();},true);
new ResizeObserver(()=>{cancelAnimationFrame(marginFrame);marginFrame=requestAnimationFrame(positionMargin);}).observe(surface);
surface.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.key==='F10'&&e.shiftKey))menuForSelection(e,true);});
document.addEventListener('pointerdown',e=>{if(!cm.hidden&&!cm.contains(e.target))hideCodeMenu();},true);
document.addEventListener('focusin',e=>{if(!cm.hidden&&!cm.contains(e.target))hideCodeMenu();});
cm.addEventListener('keydown',e=>{
 const items=Array.from(cm.querySelectorAll('[role="menuitem"]')),i=items.indexOf(document.activeElement);
 if(e.key==='Escape'){e.preventDefault();hideCodeMenu(true);return}
 const next={ArrowDown:(i+1)%items.length,ArrowUp:(i-1+items.length)%items.length,Home:0,End:items.length-1}[e.key];
 if(next!==undefined){e.preventDefault();items[next]?.focus();}
});
window.addEventListener('resize',()=>{if(!cm.hidden)positionCodeMenu();});
$('tabRead').onclick=()=>switchDoc(activeDoc);$('allClips').onclick=()=>showResults();
