function dot(color){const e=mk('span',null,'dot');e.style.backgroundColor=color;return e}
function switchDoc(id,clip=''){hideCodeMenu();if(activeDoc!==id)$('readerScroll').scrollTop=0;activeDoc=id;mode='read';focusClip=clip;selection=null;getSelection()?.removeAllRanges();render();if(clip){$('surface').querySelector('[data-focused]')?.scrollIntoView({block:'nearest'});}}
let analysisReturn=null,analysisView='code',analysisDoc='',matrixCode='';
function showResults(id='',view='code'){analysisReturn=null;focusClip='';hideCodeMenu();mode='results';filter=id;analysisView=view;selection=null;render();}
const analysisTabs={code:'byCode',data:'byData',matrix:'byMatrix'};
function setAnalysisView(view){
 if(analysisReturn?.view===view){returnToAnalysis();return;}
 if(view==='data')matrixCode='';
 showResults(filter,view);$(analysisTabs[view]).focus({preventScroll:true});
}
$('byCode').onclick=()=>setAnalysisView('code');
$('byData').onclick=()=>setAnalysisView('data');
$('byMatrix').onclick=()=>setAnalysisView('matrix');
function viewSourceFromAnalysis(clip){
 analysisReturn={clipId:clip.id,filter,view:analysisView,doc:analysisDoc,matrixCode,top:window.scrollY,left:$('clips').querySelector('.excerpt-scroll')?.scrollLeft||0};
 switchDoc(clip.doc,clip.id);
 $('backToAnalysis').focus({preventScroll:true});
}
function returnToAnalysis(){
 const previous=analysisReturn;
 if(!previous){showResults(filter,analysisView);return;}
 analysisDoc=previous.doc;matrixCode=previous.matrixCode;showResults(previous.filter,previous.view);
 const table=$('clips').querySelector('.excerpt-scroll');
 const origin=Array.from($('clips').querySelectorAll('[data-source-clip]')).find(b=>b.dataset.sourceClip===previous.clipId);
 if(table)table.scrollLeft=previous.left;
 window.scrollTo({top:previous.top,behavior:'instant'});
 (origin||$(analysisTabs[previous.view])).focus({preventScroll:true});
}
$('backToAnalysis').onclick=returnToAnalysis;
function render(){
 $('backToAnalysis').hidden=mode!=='read'||!analysisReturn;
 if(analysisReturn)$('backToAnalysis').textContent=bidi('← '+$(analysisTabs[analysisReturn.view]).textContent+'に戻る','← Back to '+$(analysisTabs[analysisReturn.view]).textContent);
 const byData=mode==='results'&&analysisView==='data';
 const wide=mode==='results'&&analysisView==='matrix';
 $('analysisSidebar').hidden=wide;$('analysisLayout').classList.toggle('analysis-wide',wide);
 $('reading').hidden=mode!=='read';$('results').hidden=mode!=='results';$('textPanel').hidden=mode==='results'&&!byData;$('codePanel').hidden=byData;
 for(const id of ['addDoc','textDrop'])$(id).hidden=byData;
 if(byData&&!docBy(analysisDoc))analysisDoc=docBy(activeDoc)?activeDoc:(data.docs[0]?.id??'');
 $('tabRead').setAttribute('aria-pressed',String(mode==='read'));
 for(const [view,id] of Object.entries(analysisTabs))$(id).setAttribute('aria-pressed',String(mode==='results'&&analysisView===view));
 $('allClips').hidden=mode!=='results';$('addCategory').hidden=mode!=='read';
 $('codeListHint').textContent=(mode==='read'?uiText('コード名をクリックして変更（Enterで保存）。'):uiText('コード名をクリックして抜粋を表示。'))+uiText(' カードはドラッグで移動できます。');
 $('allClips').setAttribute('aria-pressed',String(mode==='results'&&!filter));
 const demo=demoTargets();$('removeDemo').hidden=byData||(!demo.docs.size&&!demo.codes.size);
 $('docs').replaceChildren();
 for(const d of data.docs){
  const selected=d.id===(byData?analysisDoc:activeDoc);
  const row=mk('div',null,'row data-row'+(selected?' is-active':''));
  const b=button(d.title,()=>{if(byData){analysisDoc=d.id;matrixCode='';render();focusAnalysisData();}else switchDoc(d.id);},selected?'active':'');
  b.dataset.dataId=d.id;b.setAttribute('aria-pressed',String(selected));row.append(b);
  row.addEventListener('contextmenu',e=>openDocMenu(e,d,b));
  b.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.key==='F10'&&e.shiftKey))openDocMenu(e,d,b,true);});
  if(!byData){const e=button('…',()=>docEdit(d),'data-settings');e.setAttribute('aria-label',bidi(d.title+'の設定','Settings for '+d.title));row.append(e);}
  $('docs').append(row);
 }
 if(!data.docs.length)$('docs').append(mk('div',uiText('テキストはまだありません。'),'empty'));
 $('codes').replaceChildren();const groups=new Map(categoryNames().map(c=>[c,[]]));
 for(const c of data.codes){if(!groups.has(c.cat))groups.set(c.cat,[]);groups.get(c.cat).push(c)}
 for(const [cat,list] of groups){
  const section=mk('section',null,'code-group'),grid=mk('div',null,'code-card-grid');
  const heading=mk('h3',null,'group');
  if(mode==='read')heading.append(mk('span',cat||uiText('未分類'),'category-label'));
  else{const catButton=button(cat||uiText('未分類'),()=>showResults(categoryFilter(cat)),'category-label');catButton.setAttribute('aria-pressed',String(filter===categoryFilter(cat)));heading.append(catButton);}
  section.dataset.cardCategory=cat;section.append(heading,grid);$('codes').append(section);
  if(!list.length)grid.append(mk('div',uiText('コードなし'),'empty-category'));
  for(const c of list){
   const row=mk('div',null,'row code-card');
   row.dataset.cardId=c.id;row.style.setProperty('--card-tint',paletteColor(c.color)+'60');row.style.setProperty('--card-edge',paletteColor(c.color)+'d0');
   const b=button(c.name+' ('+data.clips.filter(t=>t.code===c.id).length+')',()=>{if(mode==='read')inlineRenameCode(c,row,b);else showResults(codeFilter(c.id));},(mode==='results'&&(codeFilter(c.id)===filter||categoryFilter(c.cat)===filter)?'active':''));
   b.classList.add('code-drop');b.prepend(dot(paletteColor(c.color)));enableCodeDrop(row,c.id);const e=button('…',()=>codeEdit(c));e.setAttribute('aria-label',bidi(c.name+'の編集','Edit '+c.name));e.classList.add('card-edit');row.append(b,e);bindCardMove(row,b,c);grid.append(row);
  }
 }
 if(!data.codes.length)$('codes').append(mk('div',uiText('コードはまだありません。'),'empty'));
 if(data.codes.length&&!groups.has('')){const u=mk('div',uiText('ここにドロップして未分類にする'),'code-group uncategorized-target');u.dataset.cardCategory='';u.hidden=true;$('codes').append(u);}
 if(mode==='read')drawText();else drawResults();
 
}
function tableColumnWidths(d,sheet){
 return sheet.columns.map((_,i)=>{
  const refs=!isCodingColumn(sheet,i),sizes=[];
  const stride=Math.max(1,Math.floor(sheet.rows.length/100));
  for(let j=0;j<sheet.rows.length;j+=stride){
   const [start,end]=sheet.rows[j].cells[i];if(start===end)continue;
   let len=0;
   for(const ch of d.text.slice(start,Math.min(end,start+100))){
    if(ch==='\n'){len=100;break;}len+=ch.charCodeAt(0)>255?2:1;
   }
   sizes.push(len);
  }
  sizes.sort((a,b)=>a-b);
  const estimated=sizes[Math.floor(sizes.length*.9)]||0;
  if(estimated>(refs?24:12))return null;
  return Math.min(refs?164:128,Math.max(72,Math.ceil(estimated*7+18)));
 });
}
function drawText(){
 const d=docBy(activeDoc), box=$('surface'), margin=$('codeMargin'), scroll=$('readerScroll'), keep=scroll.scrollTop;
 box.replaceChildren();margin.replaceChildren();margin.style.minHeight='';$('docNotes').replaceChildren();const bar=$('sheetRoleBar');bar.replaceChildren();bar.hidden=!d?.table;$('docTitle').textContent=d?.title||uiText('テキストを追加');
 scroll.hidden=!d;margin.hidden=true;$('readerBody').classList.remove('has-codes');
 if(!d){box.hidden=true;$('docNotes').append(mk('p',uiText('左の「本文を貼り付け」から入力するか、テキスト（TXT・RTF）・Word・Excelのファイルを読み込めます。'),'empty'));return}
 box.hidden=false;const clips=data.clips.filter(x=>x.doc===d.id),points=[...new Set([0,d.text.length,...clips.flatMap(x=>[x.start,x.end])])].sort((a,b)=>a-b);
 const coversByInterval=new Map();
 function appendSegments(target,start,end){
  let lo=0,hi=points.length-1;
  while(lo<hi){const m=(lo+hi)>>1;if(points[m+1]<=start)lo=m+1;else hi=m;}
  for(let i=lo;i<points.length-1&&points[i]<end;i++){
   const s=Math.max(start,points[i]),e=Math.min(end,points[i+1]);if(e<=s)continue;
   if(!coversByInterval.has(i))coversByInterval.set(i,clips.filter(x=>x.start<=points[i]&&x.end>=points[i+1]));
   const covers=coversByInterval.get(i),node=mk('span',d.text.slice(s,e));node.dataset.start=s;node.dataset.end=e;
   if(covers.length){const colors=[...new Set(covers.map(x=>paletteColor(codeBy(x.code).color)))].map(c=>'color-mix(in srgb, '+c+' 48%, white)');node.style.backgroundColor=colors[0];if(colors.length>1)node.style.backgroundImage='linear-gradient(to bottom,'+colors.map((c,i)=>c+' '+i/colors.length*100+'% '+(i+1)/colors.length*100+'%').join(',')+')';node.style.borderRadius='3px';node.dataset.segmentClips=JSON.stringify(covers.map(x=>x.id));node.title=covers.map(x=>codeBy(x.code).name).join(' / ');if(covers.some(x=>x.id===focusClip)){node.dataset.focused='1';node.style.outline='2px solid #2850af'}}
   target.append(node);
  }
 }
 if(d.table){
  const help=mk('div',null,'table-column-controls');
  help.append(button(uiText('コードを付ける列'),()=>editTableRoles(d)),mk('span',uiText('参照用の列にはコードを付けられません。'),'sub'));
  bar.append(help);
  let cursor=0;
  const skip=node=>{node.dataset.tableUi='true';return node;};
  for(const sheet of d.table.sheets){
   const wrap=mk('div',null,'sheet-table-scroll'),table=mk('table',null,'sheet-source-table'),tr=mk('tr'),head=mk('thead'),body=mk('tbody');
   const widths=tableColumnWidths(d,sheet),cols=mk('colgroup'),indexCol=mk('col');
   indexCol.style.width='44px';cols.append(indexCol);
   let minimum=44,flexible=false;
   for(const w of widths){
    const col=mk('col');
    if(w){col.style.width=w+'px';minimum+=w;}
    else{minimum+=180;flexible=true;}
    cols.append(col);
   }
   table.style.minWidth=Math.max(110,minimum)+'px';
   if(!flexible)table.style.width=minimum+'px';
   table.append(cols);
   const th=mk('th',uiText('行'),'sheet-row-no');th.scope='col';tr.append(th);
   for(const [i,label] of sheet.columns.entries()){
    const cell=mk('th'), labelSpan=mk('span',label,'sheet-column-name');cell.scope='col';cell.title=label;
    if(widths[i])labelSpan.classList.add('compact');
    cell.append(labelSpan);
    cell.append(mk('span',isCodingColumn(sheet,i)?uiText('コード付与'):uiText('参照用'),'column-use'));tr.append(cell);
   }
   head.append(tr);table.append(skip(mk('caption',sheet.name)),skip(head),body);wrap.append(table);
   for(const row of sheet.rows){
    const tr=mk('tr'),n=skip(mk('th',String(row.n),'sheet-row-no'));n.scope='row';tr.append(n);
    for(const [i,[start,end]] of row.cells.entries()){
     const allowed=isCodingColumn(sheet,i),td=mk('td',null,allowed?'':'ref-only');
     td.dataset.tableCell=allowed?'coding':'reference';
     if(cursor<start){const sep=mk('span',d.text.slice(cursor,start));sep.hidden=true;sep.dataset.start=cursor;sep.dataset.end=start;td.append(sep);}
     appendSegments(td,start,end);cursor=end;tr.append(td);
    }
    body.append(tr);
   }
   box.append(wrap);
  }
 }else appendSegments(box,0,d.text.length);
 drawCodeMargin(d,clips);scroll.scrollTop=keep;
}
let marginFrame=0;
function positionMargin(){
 const rail=$('codeMargin');
 if(rail.hidden||!rail.getClientRects().length||matchMedia('(max-width:850px)').matches){rail.style.minHeight='';return;}
 const base=rail.getBoundingClientRect().top, spans=Array.from($('surface').querySelectorAll('span[data-start][data-end]'));
 if(!spans.length)return;
 function nodeAt(offset,isEnd){
  let lo=0,hi=spans.length-1;
  while(lo<hi){const m=(lo+hi)>>1;const end=Number(spans[m].dataset.end);if(offset<end||(isEnd&&offset===end))hi=m;else lo=m+1;}
  const s=spans[lo];return [s.firstChild,offset-Number(s.dataset.start)];
 }
 let next=3;
 const lanes=[0,0,0,0];
 for(const mark of rail.querySelectorAll('.margin-mark')){
  const line=mark.nextElementSibling,b=line.nextElementSibling,range=document.createRange();
  range.setStart(...nodeAt(Number(mark.dataset.start),false));range.setEnd(...nodeAt(Number(mark.dataset.end),true));
  const rects=Array.from(range.getClientRects()).filter(x=>x.width>0);
  const bounds=range.getBoundingClientRect(), first=rects[0]??bounds, last=rects.at(-1)??bounds;
  const start=Math.max(2,first.top-base), end=Math.max(start+8,last.bottom-base);
  let lane=lanes.findIndex(a=>a<=start);if(lane<0)lane=lanes.indexOf(Math.min(...lanes));lanes[lane]=end;
  const mid=(start+end)/2,top=Math.max(next,mid-11),h=end-start,m=h/2,k=Math.min(8,m*0.75),tx=2+lane*3;
  mark.style.setProperty('--lane',tx+'px');mark.style.top=start+'px';mark.style.height=h+'px';
  mark.firstChild.setAttribute('d','M1 0 Q6 0 6 '+k+' V'+(m-k)+' Q6 '+m+' 11 '+m+' Q6 '+m+' 6 '+(m+k)+' V'+(h-k)+' Q6 '+h+' 1 '+h);
  const cy=Math.max(0,mid),dy=top+11,offset=Math.min(cy,dy);
  line.style.top=offset+'px';line.style.height=(Math.abs(cy-dy)+2)+'px';
  line.firstChild.setAttribute('d','M'+(tx+11)+' '+(cy-offset)+' H'+(24+lane)+' V'+(dy-offset)+' H30');
  // Show the bracket at the actual text range; space labels below one another when codes overlap.
  b.style.top=top+'px';next=top+27;
 }
 rail.style.minHeight=(next+2)+'px';
}
function drawCodeMargin(d,clips){
 const rail=$('codeMargin');
 rail.hidden=!clips.length;$('readerBody').classList.toggle('has-codes',!!clips.length);
 const sorted=[...clips].sort((a,b)=>a.start-b.start||b.end-a.end);
 for(const x of sorted){
  const c=codeBy(x.code),q=d.text.slice(x.start,x.end).replace(/\s+/g,' ');
  const svgCls=cls=>{const e=document.createElementNS('http://www.w3.org/2000/svg','svg');e.classList.add(cls);e.append(document.createElementNS(e.namespaceURI,'path'));return e};
  const mark=svgCls('margin-mark'),line=svgCls('margin-link');
  mark.dataset.start=x.start;mark.dataset.end=x.end;
  mark.setAttribute('aria-hidden','true');line.setAttribute('aria-hidden','true');
  const b=button(c.name,()=>{
   focusClip=x.id;
   for(const n of $('surface').querySelectorAll('[data-segment-clips]')){
    const hit=JSON.parse(n.dataset.segmentClips).includes(x.id);
    if(hit)n.dataset.focused='1';else delete n.dataset.focused;
    n.style.outline=hit?'2px solid #2850af':'';
   }
   for(const item of rail.querySelectorAll('.margin-label'))item.setAttribute('aria-pressed',String(item===b));
   const target=$('surface').querySelector('[data-focused]');
   if(target&&matchMedia('(max-width:850px)').matches)target.scrollIntoView({block:'nearest'});
  },'margin-label');
  b.title=c.name+'：'+q+uiText('（右クリックでコードの操作）');
  b.setAttribute('aria-haspopup','menu');b.dataset.clipId=x.id;
  b.addEventListener('contextmenu',e=>openMarginMenu(e,x,b));
  b.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||(e.shiftKey&&e.key==='F10'))openMarginMenu(e,x,b,true);});
  b.setAttribute('aria-label',c.name+'：'+q.slice(0,80));b.setAttribute('aria-pressed',String(x.id===focusClip));
  b.append(mk('span',q,'margin-snippet'));
  for(const e of [mark,line,b])e.style.setProperty('--ink','color-mix(in srgb,'+paletteColor(c.color)+' 50%, #274260)');
  b.style.setProperty('--tint',paletteColor(c.color)+'60');rail.append(mark,line,b);
 }
 cancelAnimationFrame(marginFrame);if(clips.length)marginFrame=requestAnimationFrame(positionMargin);
}
function clearFocusedClip(){
 if(!focusClip)return;
 focusClip='';
 for(const n of $('surface').querySelectorAll('[data-focused]')){delete n.dataset.focused;n.style.outline='';}
 for(const label of $('codeMargin').querySelectorAll('.margin-label[aria-pressed=true]'))label.setAttribute('aria-pressed','false');
 $('docNotes').replaceChildren();
}
document.addEventListener('click',e=>{
 if(focusClip&&!e.target.closest('.margin-label,#docNotes,dialog,#contextCode,[data-source-clip]'))clearFocusedClip();
});
function openMarginMenu(event,clip,target,byKey=false){
 event.preventDefault();hideCodeMenu();
 const rect=target.getBoundingClientRect();
 cmReturn=target;
 cmPos=byKey?{x:rect.left,y:rect.bottom+5,above:rect.top-5}:{x:event.clientX+4,y:event.clientY+4};
 cm.setAttribute('aria-label',uiText('この箇所のコード操作'));
 const color=menuAction(uiText('色を変更'),()=>{hideCodeMenu(true);editCodeColor(clip.code);});
 const memo=menuAction(uiText('解釈・メモを編集'),()=>{hideCodeMenu(true);clipEdit(clip);});
 const remove=menuAction(uiText('この箇所のコードを削除'),()=>{hideCodeMenu();if(removeClip(clip))surface.focus({preventScroll:true});else target.focus({preventScroll:true});});
 remove.classList.add('remove-choice');cm.append(color,memo,remove);
 cm.hidden=false;positionCodeMenu();color.focus({preventScroll:true});
}
function editCodeColor(id){
 const c=codeBy(id);if(!c||$('dlg').open)return;
 hideCodeMenu();
 openDialog(bidi('「'+c.name+'」の色を変更','Change color: '+c.name),[{id:'color',type:'palette',val:c.color}],({color})=>{
  if(color===paletteColor(c.color))return;
  c.color=color;render();save(bidi('「'+c.name+'」の色を変更しました。','Changed the color of “'+c.name+'”.'));
 });
}
