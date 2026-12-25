function drawResults(){
 if(filter&&!data.codes.some(c=>codeFilter(c.id)===filter)&&!categoryNames().some(c=>categoryFilter(c)===filter)){
  filter='';$('allClips').setAttribute('aria-pressed','true');
 }
 $('codeMemo').replaceChildren();$('clips').replaceChildren();
 $('analysisDataControls').hidden=true;$('analysisDataControls').replaceChildren();
 if(analysisView==='matrix'){drawMatrix();return;}
 if(analysisView==='data'){drawDataAnalysis();return;}
 const c=filter.startsWith('code:')?codeBy(filter.slice(5)):null;
 if(c){
  const h=mk('p',null,'inline'),title=mk('span',c.cat?c.cat+' / '+c.name:c.name,'pill');
  title.prepend(dot(paletteColor(c.color)));h.append(title);
  const block=mk('section',null,'code-memo-block'),heading=mk('h3',uiText('コードメモ'),'code-memo-heading');
  heading.id='codeMemoHeading';block.setAttribute('aria-labelledby',heading.id);
  block.append(heading,editableAnalysisMemo({label:bidi('コードメモ：','Code memo: ')+c.name,read:()=>c.memo||'',
   write:value=>{c.memo=value;},live:()=>codeBy(c.id)===c,placeholder:uiText('コードの定義や判断基準を記入')}));
  $('codeMemo').append(h,block);
 }
 const all=data.clips.filter(x=>!filter||(filter.startsWith('cat:')?codeBy(x.code).cat===filter.slice(4):x.code===filter.slice(5)));
 drawExcerptList(all);
}
function drawExcerptList(items){
 $('clips').append(mk('p',countLabel(items.length,'件の抜粋','excerpt')+(items.length?uiText('　右クリックでコードを外す'):''),'sub'));
 if(items.length)$('clips').append(clipTable(items));
 else $('clips').append(mk('p',uiText('該当する抜粋はまだありません。'),'empty'));
}
function focusAnalysisData(){
 const selected=Array.from($('docs').querySelectorAll('[data-data-id]')).find(b=>b.dataset.dataId===analysisDoc);
 (selected||$('byData')).focus({preventScroll:true});
}
function drawDataAnalysis(){
 const controls=$('analysisDataControls');
 if(!data.docs.length){$('clips').append(mk('p',uiText('データがまだありません。コーディングから追加してください。'),'empty'));return;}
 if(!docBy(analysisDoc))analysisDoc=docBy(activeDoc)?activeDoc:data.docs[0].id;
 if(matrixCode&&!codeBy(matrixCode))matrixCode='';
 controls.hidden=!matrixCode;
 if(matrixCode){
  const c=codeBy(matrixCode),badge=mk('span',bidi('コード：','Code: ')+c.name,'pill');
  badge.prepend(dot(paletteColor(c.color)));
  controls.append(badge,button(uiText('このデータの全コードを表示'),()=>{matrixCode='';drawResults();focusAnalysisData();}));
 }
 const items=data.clips.filter(x=>x.doc===analysisDoc&&(!matrixCode||x.code===matrixCode)).sort((a,b)=>a.start-b.start||a.end-b.end);
 drawExcerptList(items);
}
function matrixGroups(){
 const groups=new Map();
 for(const x of data.clips){
  if(!groups.has(x.code))groups.set(x.code,new Map());
  const m=groups.get(x.code);if(!m.has(x.doc))m.set(x.doc,[]);m.get(x.doc).push(x);
 }
 for(const docs of groups.values())for(const list of docs.values())list.sort((a,b)=>a.start-b.start||a.end-b.end);
 return groups;
}
const matrixPick=(list,chosen)=>list.find(x=>chosen.has(x.id))||list[0];
function drawMatrix(){
 const root=$('clips');
 root.append(mk('p',uiText('行はコード、列はデータ。セルには抜粋を1つ表示します。セルを押すと抜粋を比較し、表示するものを選べます。— は付与なし。'),'sub'));
 if(!data.docs.length||!data.codes.length){root.append(mk('p',uiText('データとコードを追加すると、ここに表示されます。'),'empty'));return;}
 const groups=matrixGroups(),chosen=new Set(data.matrixPreviews||[]);
 const scroller=mk('div',null,'matrix-scroll'),table=mk('table',null,'matrix-table'),thead=mk('thead'),tbody=mk('tbody'),head=mk('tr');
 scroller.tabIndex=0;scroller.setAttribute('role','region');scroller.setAttribute('aria-label',uiText('コード × データのマトリックス'));
 table.setAttribute('aria-label',uiText('コードとデータの抜粋比較'));
 for(const text of [uiText('コード'),...data.docs.map(d=>d.title)]){const th=mk('th',text);th.scope='col';head.append(th);}
 thead.append(head);
 for(const c of data.codes){
  const tr=mk('tr'),th=mk('th',c.name);th.scope='row';th.prepend(dot(paletteColor(c.color)));
  if(c.cat)th.append(mk('span',c.cat,'matrix-cat'));
  tr.style.setProperty('--row-tint','color-mix(in srgb, '+paletteColor(c.color)+' 24%, white)');tr.append(th);
  for(const d of data.docs){
   const list=groups.get(c.id)?.get(d.id)||[];
   const td=mk('td',list.length?null:'—',list.length?'has-count':'');
   if(list.length){
    const selected=matrixPick(list,chosen);
    const b=button('',()=>openMatrixChoice(c,d,list,selected,b),'matrix-preview');
    const snippet=d.text.slice(selected.start,selected.end).replace(/\s+/g,' ').trim();
    b.append(mk('span',snippet,'matrix-preview-text'),mk('span',countLabel(list.length,'件','excerpt'),'matrix-preview-count'));
    b.dataset.matrixCode=c.id;b.dataset.matrixDoc=d.id;
    b.setAttribute('aria-label',c.name+' × '+d.title+bidi('：'+list.length+'件から抜粋を選ぶ。',': choose from '+countLabel(list.length,'件','excerpt')+'. ')+Array.from(snippet).slice(0,90).join(''));
    td.append(b);
   }
   tr.append(td);
  }
  tbody.append(tr);
 }
 table.append(thead,tbody);scroller.append(table);root.append(scroller);
}
function openMatrixChoice(code,doc,clips,selected,trigger){
 const dlg=$('matrixChoice'),options=$('matrixOptions'),form=$('matrixChoiceForm');
 if(dlg.open)return;
 options.replaceChildren();
 $('matrixChoiceMeta').textContent=code.name+' ／ '+doc.title+bidi('（'+clips.length+'件）',' ('+countLabel(clips.length,'件','excerpt')+')');
 const selectedIds=new Set(clips.map(x=>x.id)),validIds=new Set(data.clips.map(x=>x.id));
 for(const [index,x] of clips.entries()){
  const label=mk('label',null,'matrix-option'),radio=mk('input'),body=mk('span',null,'matrix-option-body');
  radio.type='radio';radio.name='matrix-preview-clip';radio.value=x.id;radio.checked=x.id===selected.id;
  body.append(mk('span',doc.text.slice(x.start,x.end)));
  const memo=clipMemo(x);if(memo)body.append(mk('span',bidi('メモ：','Memo: ')+memo,'sub matrix-option-memo'));
  radio.setAttribute('aria-label',uiText('抜粋 ')+(index+1));
  label.append(radio,body);options.append(label);
 }
 $('matrixCancel').onclick=()=>dlg.close();
 $('matrixViewAll').onclick=()=>{dlg.close();analysisDoc=doc.id;matrixCode=code.id;showResults(filter,'data');focusAnalysisData();};
 form.onsubmit=e=>{
  e.preventDefault();
  const choice=options.querySelector('input:checked')?.value;
  if(!selectedIds.has(choice))return;
  dlg.close();
  if(choice===selected.id)return;
  data.matrixPreviews=[...(data.matrixPreviews||[]).filter(id=>validIds.has(id)&&!selectedIds.has(id)),choice];
  const previous=trigger.closest('.matrix-scroll'),top=previous?.scrollTop||0,left=previous?.scrollLeft||0;
  drawResults();save(uiText('マトリックスの表示を変更しました。'));
  const table=$('clips').querySelector('.matrix-scroll');if(table){table.scrollTop=top;table.scrollLeft=left;}
  const cell=Array.from($('clips').querySelectorAll('.matrix-preview')).find(b=>b.dataset.matrixCode===code.id&&b.dataset.matrixDoc===doc.id);
  cell?.focus({preventScroll:true});
 };
 dlg.showModal();options.querySelector('input:checked')?.focus();
}
function clipMemo(x){
 return [x.interp,x.memo].filter((v,i,a)=>v?.trim()&&a.indexOf(v)===i).join('\n\n');
}
function clipTable(items){
 const wrapper=mk('div',null,'excerpt-scroll'),table=mk('table',null,'excerpt-table'),head=mk('thead'),hr=mk('tr'),body=mk('tbody');
 const showDataName=analysisView==='code';
 table.classList.toggle('has-data-name',showDataName);
 table.setAttribute('aria-label',showDataName?uiText('コード別の抜粋一覧'):uiText('データ別の抜粋一覧'));
 for(const label of (showDataName?[uiText('コード名'),uiText('データ名'),uiText('抜粋'),uiText('解釈・メモ')]:[uiText('コード名'),uiText('抜粋'),uiText('解釈・メモ')])){const th=mk('th',label);th.scope='col';hr.append(th);}
 head.append(hr);table.append(head,body);wrapper.append(table);
 for(const x of items){
  const d=docBy(x.doc),c=codeBy(x.code),tr=mk('tr');
  const code=mk('td',null,'code-name-cell'),excerpt=mk('td',null,'excerpt-cell'),memo=mk('td'),name=mk('strong',c.name);
  code.style.setProperty('--code-tint',paletteColor(c.color)+'60');
  name.prepend(dot(paletteColor(c.color)));code.append(name);
  if(c.cat)code.append(mk('div',c.cat,'sub'));
  code.tabIndex=0;code.title=uiText('右クリックでコードを外す');
  tr.addEventListener('contextmenu',e=>{
   if(e.target.closest('textarea'))return;
   openAnalysisMenu(e,x,code);
  });
  code.addEventListener('keydown',e=>{
   if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))openAnalysisMenu(e,x,code,true);
  });
  const source=button(uiText('原文を見る'),()=>viewSourceFromAnalysis(x));source.dataset.sourceClip=x.id;
  excerpt.append(mk('div',d.text.slice(x.start,x.end),'excerpt'));
  memo.append(inlineMemo(x));
  tr.append(code);
  if(showDataName){const dataCell=mk('td',null,'excerpt-data-name');dataCell.append(mk('div',d.title),source);tr.append(dataCell);}
  else excerpt.append(mk('div',d.title,'sub'),source);
  tr.append(excerpt,memo);body.append(tr);
 }
 return wrapper;
}
function inlineMemo(x){
 return editableAnalysisMemo({label:bidi('解釈・メモ：','Interpretation / memo: ')+codeBy(x.code).name,read:()=>clipMemo(x),
  write:value=>{x.interp='';x.memo=value;},live:()=>data.clips.includes(x),placeholder:uiText('解釈や気づきを記入')});
}
function editableAnalysisMemo({label,read,write,live,placeholder}){
 const group=mk('div'),epoch=sessionEpoch;
 let view,box=null,timer=0,edited=false,historyGroup=null;
 function readView(focus=false){
  const note=read();
  view=button(note||uiText('クリックして記入'),enterEdit,'analysis-memo-view'+(note?'':' is-empty'));
  view.setAttribute('aria-label',bidi(label+'を編集','Edit '+label));group.replaceChildren(view);
  if(focus)view.focus({preventScroll:true});
 }
 function commit(){
  clearTimeout(timer);
  if(!edited||epoch!==sessionEpoch||!live())return;
  if(persistAnalysis()){edited=false;}
  else tell(uiText('メモを自動保存できませんでした。バックアップを保存してください。'));
 }
 function enterEdit(){
  historyGroup={};box=mk('textarea',null,'memo-inline');
  box.value=read();box.rows=Math.min(7,Math.max(2,box.value.split('\n').length));
  box.placeholder=placeholder;box.setAttribute('aria-label',label);
  group.replaceChildren(box);box.focus({preventScroll:true});box.setSelectionRange(box.value.length,box.value.length);
  box.addEventListener('input',()=>{if(epoch!==sessionEpoch||!live())return;write(box.value);dirty=true;edited=true;recordEdit(historyGroup);clearTimeout(timer);timer=setTimeout(commit,450);});
  function close(focus=false){if(!box?.isConnected)return;const old=box;box=null;commit();if(old.isConnected)readView(focus);}
  box.addEventListener('blur',()=>close());
  box.addEventListener('keydown',e=>{if(e.key==='Escape'||(e.key==='Enter'&&(e.metaKey||e.ctrlKey))){e.preventDefault();close(true);}});
 }
 readView();return group;
}
function openAnalysisMenu(e,clip,target,keys=false){
 e.preventDefault();hideCodeMenu();cmReturn=target;
 const b=target.getBoundingClientRect();
 cmPos=keys?{x:b.left,y:b.bottom+5}:{x:e.clientX+4,y:e.clientY+4};
 cm.setAttribute('aria-label',uiText('抜粋の操作'));
 cm.append(menuAction(uiText('コードを外す'),()=>{hideCodeMenu();if(!removeClip(clip))target.focus({preventScroll:true});}));
 cm.hidden=false;positionCodeMenu();cm.querySelector('button')?.focus({preventScroll:true});
}
