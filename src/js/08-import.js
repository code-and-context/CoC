function chooseRows(book,filename){
 return new Promise(resolve=>{
 const d=mk('dialog',null,'excel-import-dialog');const form=mk('form');d.append(form);document.body.append(d);
 form.append(mk('h2',uiText('Excelの取り込み方')));
 const lines=mk('p',filename,'sub');form.append(lines);
 const options=mk('fieldset',null,'excel-mode');options.append(mk('legend',uiText('取り込み単位')));
 const option=(name,value)=>{const l=mk('label'),i=mk('input');i.type='radio';i.name='excelMode';i.value=value;l.append(i,mk('span',name));options.append(l);return i;};
 const byRow=option(uiText('行ごとに1件'),'rows'),whole=option(uiText('ファイル全体を1件'),'file');byRow.checked=true;form.append(options);
 const rowFields=mk('div');form.append(rowFields);
 const field=(title,el)=>{const l=mk('label',title);l.append(el);rowFields.append(l);return el;};
 const sheet=field(uiText('シート'),mk('select'));form.insertBefore(sheet.parentElement,rowFields);
 const setSheets=all=>{const old=sheet.value;sheet.replaceChildren();
  if(all&&book.sheets.length>1){const o=mk('option',uiText('すべてのシート'));o.value='all';sheet.append(o);}
  for(let i=0;i<book.sheets.length;i++){const o=mk('option',book.sheets[i].name);o.value=i;sheet.append(o);}
  if([...sheet.options].some(o=>o.value===old))sheet.value=old;
 };setSheets(false);
 const h=mk('input');h.type='checkbox';h.checked=true;const hl=mk('label',uiText('先頭のデータ行を見出しとして使う'),'inline');hl.prepend(h);form.insertBefore(hl,rowFields);
 const body=field(uiText('本文の列'),mk('select')), title=field(uiText('テキスト名の列（任意）'),mk('select'));
 const fileCols=mk('div',null,'excel-import-steps');fileCols.hidden=true;form.append(fileCols);
 const filePreview=mk('div',null,'excel-import-preview');filePreview.hidden=true;form.append(filePreview);
 const p=mk('div',null,'memo');p.setAttribute('role','status');form.append(p);
 const actions=mk('div',null,'inline excel-import-actions');const submit=mk('button',uiText('取り込む'),'primary');submit.type='submit';actions.append(button(uiText('キャンセル'),()=>d.close()),submit);form.append(actions);
 let current, stamp=0, chosen,selectedCols=new Set(),codingCols=new Set(),referenceCols=new Set(),fileIndices=[],headers=new Map(),sampleRows=[],columnControls=new Map();
 const candidates=()=>{const c=Number(body.value);return current&&body.value!==''?current.rows.slice(h.checked?1:0).filter(r=>r.cells.has(c)):[]};
 function refreshPreview(){
  if(!current)return;
  const found=candidates();submit.disabled=!found.length; p.replaceChildren(mk('p',bidi(found.length+'件を取り込みます。','Will import '+countLabel(found.length,'件','data item')+'.')));if(found.length){const s=found[0].cells.get(Number(body.value));p.append(mk('p',bidi('プレビュー：','Preview: ')+s.slice(0,150)+(s.length>150?'…':''),'sub'));}
 }
 function columns(){
  const chooseBody=body.value,chooseTitle=title.value;
  body.replaceChildren();title.replaceChildren();
  const opt=(s,v)=>{const o=mk('option',s);o.value=v;return o};
  title.append(opt(uiText('行番号を使う'),''));
  const r=h.checked?current.rows[0]:null;
  for(const i of current.cols){const label=col(i)+uiText('列')+(r?.cells.has(i)?bidi('：',': ')+r.cells.get(i).replace(/\s+/g,' ').slice(0,60):'');body.append(opt(label,i));title.append(opt(label,i))}
  if([...body.options].some(x=>x.value===chooseBody)){body.value=chooseBody}else if(r){const guess=[...body.options].find(x=>/自由記述|回答|コメント|本文|発話|感想|response|comment|transcript/i.test(x.textContent));if(guess)body.value=guess.value;}
  if([...title.options].some(x=>x.value===chooseTitle))title.value=chooseTitle;
  refreshPreview();
 }
 async function switchSheet(){
  const token=++stamp;current=null;body.replaceChildren();title.replaceChildren();submit.disabled=true;p.textContent=uiText('読み込み中…');
  try{const r=await book.rowsFor(Number(sheet.value));if(token===stamp){current=r;columns()}}catch(e){if(token===stamp)p.textContent=e.message;}
 }
 function columnLabel(c){
  return col(c)+uiText('列')+(h.checked&&headers.has(c)?bidi('：',': ')+headers.get(c).replace(/\s+/g,' ').slice(0,65):'');
 }
 function updateFileSelection(){
  selectedCols=new Set([...codingCols,...referenceCols]);
  const n=selectedCols.size,k=codingCols.size;
  for(const [c,control] of columnControls){
   control.code.checked=codingCols.has(c);
   control.ref.checked=referenceCols.has(c);
   control.ref.disabled=codingCols.has(c);
   control.codeLabel.textContent=columnLabel(c);
   control.refLabel.textContent=columnLabel(c)+(codingCols.has(c)?uiText('（コード付与対象）'):'');
  }
  submit.disabled=!k||n>50;
  p.textContent=n>50?uiText('列は一度に50列まで選べます。'):!k?uiText('コードを付ける列を1つ以上選んでください。'):bidi('コードを付ける列 '+k+'列・参照する列 '+referenceCols.size+'列',k+' for coding · '+referenceCols.size+' for reference');
  filePreview.replaceChildren(mk('strong',uiText('プレビュー')));
  filePreview.hidden=!k;
  if(!k)return;
  const allSamples=sampleRows.flatMap(s=>s.rows.slice(h.checked?1:0));
  const sample=allSamples.find(r=>[...codingCols].some(c=>r.cells.has(c)))||allSamples[0];
  if(!sample){filePreview.append(mk('p',uiText('プレビューできるデータがありません。'),'sub'));return;}
  const show=c=>{const v=sample.cells.get(c)||'—';return columnLabel(c)+bidi('：',': ')+v.slice(0,150)+(v.length>150?'…':'');};
  if(referenceCols.size)filePreview.append(mk('p',uiText('参考情報')+bidi('：',': ')+[...referenceCols].sort((a,b)=>a-b).map(show).join(' / '),'sub'));
  for(const c of [...codingCols].sort((a,b)=>a-b))filePreview.append(mk('p',show(c)));
 }
 async function chooseFileColumns(){
  const token=++stamp;const baseline=sheet.value;
  selectedCols=new Set();codingCols=new Set();referenceCols=new Set();columnControls=new Map();sampleRows=[];
  fileCols.replaceChildren();filePreview.hidden=true;submit.disabled=true;p.textContent=uiText('列を確認中…');
  fileIndices=baseline==='all'?book.sheets.map((_,i)=>i):[Number(baseline)];
  const found=new Set(),names=new Map();
  try{
   if(fileIndices.length>100)throw Error(uiText('シートが100枚を超えています。1枚ずつ選んでください。'));
   for(const i of fileIndices){
    const t=await book.rowsFor(i,false);if(token!==stamp)return;
    for(const c of t.cols){found.add(c);if(!names.has(c)&&t.rows[0]?.cells.has(c))names.set(c,t.rows[0].cells.get(c));}
    if(t.rows.length)sampleRows.push({rows:t.rows.slice(0,6)});
   }
   headers=names;
   function section(heading,help,id){
    const section=mk('section',null,'excel-import-step'),title=mk('h3',uiText(heading)),grid=mk('div',null,'excel-choice-grid');
    title.id=id;section.setAttribute('aria-labelledby',id);section.append(title,mk('p',uiText(help),'sub'),grid);fileCols.append(section);return grid;
   }
   const codeGrid=section('Step 1　コードを付ける列を選ぶ','分析したいテキストが入っている列を選択してください。','excelCodeHeading');
   const refGrid=section('Step 2　一緒に参照する列を選ぶ（任意）','選んだ列は参考情報として表示され、コーディングの対象にはなりません。','excelReferenceHeading');
   function choice(grid,c){const label=mk('label',null,'excel-choice'),input=mk('input'),span=mk('span',columnLabel(c));input.type='checkbox';input.value=c;label.append(input,span);grid.append(label);return {input,span};}
   for(const c of [...found].sort((a,b)=>a-b)){
    const a=choice(codeGrid,c),b=choice(refGrid,c);
    a.input.dataset.codeColumn='true';b.input.dataset.referenceColumn='true';
    columnControls.set(c,{code:a.input,ref:b.input,codeLabel:a.span,refLabel:b.span});
    a.input.onchange=()=>{if(a.input.checked){codingCols.add(c);referenceCols.delete(c);}else codingCols.delete(c);updateFileSelection();};
    b.input.onchange=()=>{if(b.input.checked&&!codingCols.has(c))referenceCols.add(c);else referenceCols.delete(c);updateFileSelection();};
   }
   updateFileSelection();
  }catch(e){if(token===stamp)p.textContent=e.message;}
 }
 sheet.onchange=()=>whole.checked?chooseFileColumns():switchSheet();
 h.onchange=()=>{if(whole.checked)updateFileSelection();else if(current)columns();};
 body.onchange=refreshPreview;
 whole.onchange=()=>{d.classList.add('is-table-import');rowFields.hidden=true;fileCols.hidden=false;setSheets(true);chooseFileColumns();};
 byRow.onchange=()=>{d.classList.remove('is-table-import');rowFields.hidden=false;fileCols.hidden=true;filePreview.hidden=true;setSheets(false);switchSheet();};
 d.addEventListener('close',()=>{stamp++;d.remove();resolve(chosen??null)},{once:true});
 form.onsubmit=async e=>{e.preventDefault();if(submit.disabled)return;
 if(whole.checked){
  const controls=[byRow,whole,sheet,h,...fileCols.querySelectorAll('input')];controls.forEach(e=>{e.disabled=true;});
  submit.disabled=true;p.textContent=uiText('表を読み込み中…');
  try{
   const result=await workbookTable(book,fileIndices,[...selectedCols].sort((a,b)=>a-b),h.checked,codingCols);
   if(d.open){chosen=[{id:uid(),title:filename.replace(/\.xlsx$/i,'').slice(0,200)||'Excel',...result}];d.close();}
  }catch(err){if(d.open){p.textContent=err.message;controls.forEach(e=>{e.disabled=!!e.dataset.referenceColumn&&codingCols.has(Number(e.value));});submit.disabled=!codingCols.size||selectedCols.size>50;}}
  return;
 }
 if(!current)return;const b=Number(body.value), t=title.value, list=candidates();
 if(list.length>2000){p.textContent=uiText('1回につき2,000行までです。シートを分割してください。');return}
 chosen=list.map(r=>({id:uid(),title:((t!==''?r.cells.get(Number(t))?.trim():null)||filename.replace(/\.xlsx$/i,'')+' / '+book.sheets[Number(sheet.value)].name+' / '+r.n+'行').slice(0,200),text:r.cells.get(b)}));d.close();};
 d.showModal();switchSheet();
 });
}
async function workbookTable(book,indices,columns,hasHeader,coding){
 const parts=[],sheetList=[];let size=0,totalRows=0;
 const add=s=>{parts.push(s);size+=s.length;if(size>1000000)throw Error(uiText('表の本文は100万文字までです。列を減らすか、ファイルを分けてください。'));};
 for(const i of indices){
  const {rows}=await book.rowsFor(i,false);
  if(!rows.length)continue;
  const header=hasHeader?rows[0]:null,body=rows.slice(hasHeader?1:0).filter(r=>columns.some(c=>r.cells.has(c)));
  if(!body.length)continue;
  const mapped={name:book.sheets[i].name,columns:columns.map(c=>{const label=header?.cells.get(c)?.trim();return label?(col(c)+'列：'+label.slice(0,200)):col(c)+'列';}),coding:columns.map(c=>coding.has(c)),rows:[]};
  for(const row of body){
   if(++totalRows>2000)throw Error(uiText('表として取り込める行は合計2,000行までです。ファイルを分けてください。'));
   const cells=[];
   for(let j=0;j<columns.length;j++){
    if(j>0)add('\t');else if(parts.length)add('\n');
    const start=size;add(row.cells.get(columns[j])??'');cells.push([start,size]);
   }
   mapped.rows.push({n:row.n,cells});
  }
  sheetList.push(mapped);
 }
 if(!sheetList.length)throw Error(uiText('選んだ列に本文がありません。見出しや取り込む列を確認してください。'));
 return {text:parts.join(''),table:{sheets:sheetList}};
}
const fileDropPanel=$('textPanel');
const carriesFiles=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
const canDropFiles=()=>!!key&&mode==='read'&&!$('dlg').open&&!$('loadText').disabled;
function clearFileDrop(){fileDropPanel.classList.remove('file-drag-active');}
for(const type of ['dragenter','dragover'])fileDropPanel.addEventListener(type,e=>{
 if(!carriesFiles(e))return;
 e.preventDefault();e.dataTransfer.dropEffect=canDropFiles()?'copy':'none';
 fileDropPanel.classList.toggle('file-drag-active',canDropFiles());
});
fileDropPanel.addEventListener('dragleave',e=>{if(!fileDropPanel.contains(e.relatedTarget))clearFileDrop();});
fileDropPanel.addEventListener('drop',e=>{
 if(!carriesFiles(e))return;
 e.preventDefault();clearFileDrop();if(canDropFiles())void importTextFiles(Array.from(e.dataTransfer.files));
});
document.addEventListener('dragover',e=>{if(key&&carriesFiles(e)&&!fileDropPanel.contains(e.target)){e.preventDefault();e.dataTransfer.dropEffect='none';clearFileDrop();}});
document.addEventListener('drop',e=>{if(key&&carriesFiles(e)){e.preventDefault();clearFileDrop();}});
$('loadText').onclick=()=>$('txt').click();
$('txt').onchange=e=>{const files=Array.from(e.target.files);e.target.value='';void importTextFiles(files);};
async function importTextFiles(f){
 const epoch=sessionEpoch;if(!canDropFiles()||!f.length)return;
 $('loadText').disabled=true;
 const out=[], errors=[];
 try{for(const file of f){
 try{
 if(file.size>25*1024*1024)throw Error(uiText('25 MB以下のファイルを選んでください。'));
 const ext=file.name.split('.').pop().toLowerCase(), name=file.name.replace(/\.[^.]+$/,'');
 if(ext==='xlsx'){
 const book=await readWorkbook(file);if(epoch!==sessionEpoch)return;const selected=await chooseRows(book,file.name);if(selected?.length)out.push(...selected);continue;
 }
 let s;if(ext==='docx'){const read=await officeZip(file);const word=await read('word/document.xml');if(!word)throw Error(uiText('Wordの本文が見つかりません。'));s=wordBody(word);}
 else if(ext==='rtf')s=rtfBody(await file.arrayBuffer());
 else if(ext==='txt'){try{s=flat(utf.decode(await file.arrayBuffer()));}catch{throw Error(uiText('UTF-8のテキストを選んでください。'));}}
 else throw Error(uiText('.txt、.rtf、.docx、.xlsxに対応しています。'));
 if(!s.trim())throw Error(uiText('本文に取り込める文字がありません。'));
 out.push({id:uid(),title:name.slice(0,200)||file.name,text:s});
 }catch(e){errors.push(file.name+'：'+e.message);}
 }
 if(epoch!==sessionEpoch||!key)return;
 if(out.length){data.docs.push(...out);switchDoc(out[0].id);save(bidi(out.length+'件のテキストを追加しました。','Added '+countLabel(out.length,'件','data item')+'.')+(errors.length?uiText(' 取り込めなかったファイル：')+errors.join(' ／ '):''));}
 else if(errors.length)tell(errors.join(' ／ '));else tell(uiText('読み込みをキャンセルしました。'));
 }finally{$('loadText').disabled=false;}
};

