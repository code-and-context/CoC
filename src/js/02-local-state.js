const $=id=>document.getElementById(id), mk=(tag,s,cl)=>{const e=document.createElement(tag);if(s!=null)e.textContent=s;if(cl)e.className=cl;return e}, button=(s,fn,cl)=>{const e=mk('button',s,cl);e.type='button';e.onclick=fn;return e};
const key='code-and-context:local-workspace-v1', WORKSPACE='code-and-context-workspace';
let sessionEpoch=0,dirty=false,loadIssue=false,lastRaw=null,analysisName='未タイトルの分析';
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11), flat=s=>s.replace(/\r\n?/g,'\n');
const sample=()=>{
 const docs=[{id:'d1',title:'例：授業後の自由記述 A',text:'最初は何を言えばいいか分からず、しばらく黙ってしまった。\n\nペアの相手が先に例を言ってくれて、自分も似た表現で話し始められた。'}, {id:'d2',title:'例：授業後の自由記述 B',text:'考える時間があったので、最初の一文を準備できた。\n\nでも、相手に聞き返されたときは、日本語で言い直してしまった。'}];
 const codes=[{id:'c1',name:'話し始めの難しさ',cat:'つまずき',color:'#f8ce87',memo:'話す前に、内容や表現が浮かばない場面。'},{id:'c2',name:'話し始めを支えるもの',cat:'支え',color:'#a8dec7',memo:''}];
 const clip=(di,ci,q,interp)=>({id:uid(),doc:docs[di].id,code:codes[ci].id,start:docs[di].text.indexOf(q),end:docs[di].text.indexOf(q)+q.length,interp,memo:''});
 return {v:1,docs,codes,clips:[clip(0,0,'何を言えばいいか分からず','発話前の内容・表現の選択に難しさがあった可能性。'),clip(0,1,'ペアの相手が先に例を言ってくれて','相手の先行例が手がかり。'),clip(1,1,'考える時間があった','計画時間が初発を支えたと本人が報告。')]};
};
function valid(p){
 const is=(o,keys)=>o&&keys.every(k=>typeof o[k]==='string'), arr=(a,keys)=>Array.isArray(a)&&a.every(x=>is(x,keys))&&new Set(a.map(x=>x.id)).size===a.length;
 if(p?.matrixPreviews!==undefined&&(!Array.isArray(p.matrixPreviews)||!p.matrixPreviews.every(x=>typeof x==='string')))return false;
 if(p?.categories!==undefined&&(!Array.isArray(p.categories)||!p.categories.every(x=>typeof x==='string')))return false;
 if(!p||p.v!==1||!arr(p.docs,['id','title','text'])||!p.docs.every(d=>d.table===undefined||validSourceTable(d))||!arr(p.codes,['id','name','cat','color','memo'])||!arr(p.clips,['id','doc','code','interp','memo']))return false;
 const docs=new Map(p.docs.map(x=>[x.id,x])), codes=new Set(p.codes.map(x=>x.id)); return p.codes.every(x=>/^#[a-fA-F0-9]{6}$/.test(x.color))&&p.clips.every(x=>codes.has(x.code)&&docs.has(x.doc)&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&0<=x.start&&x.end>x.start&&x.end<=docs.get(x.doc).text.length);
}
function validSourceTable(d){
 const table=d.table;if(!table||!Array.isArray(table.sheets)||!table.sheets.length||table.sheets.length>100)return false;
 let cursor=0,total=0;
 for(const sheet of table.sheets){
  if(!sheet||typeof sheet.name!=='string'||!Array.isArray(sheet.columns)||!sheet.columns.length||sheet.columns.length>50||
     !sheet.columns.every(x=>typeof x==='string')||(sheet.coding!==undefined&&(!Array.isArray(sheet.coding)||sheet.coding.length!==sheet.columns.length||!sheet.coding.every(x=>typeof x==='boolean')))||!Array.isArray(sheet.rows)||!sheet.rows.length)return false;
  for(const row of sheet.rows){
   if(!row||!Number.isSafeInteger(row.n)||row.n<1||!Array.isArray(row.cells)||row.cells.length!==sheet.columns.length||++total>2000)return false;
   for(const t of row.cells){if(!Array.isArray(t)||t.length!==2||!t.every(Number.isInteger)||t[0]<cursor||t[1]<t[0]||t[1]>d.text.length)return false;cursor=t[1];}
  }
 }
 return true;
}
let data={v:1,docs:[],codes:[],clips:[],categories:[]},activeDoc='',filter='',mode='read',selection=null,focusClip='';
function tell(s){$('msg').textContent=s;}
function persistAnalysis(){
 if(loadIssue)return false;
 try{
  if(localStorage.getItem(key)!==lastRaw)return false;
  const next=JSON.stringify({format:WORKSPACE,v:1,name:analysisName,data});
  localStorage.setItem(key,next);lastRaw=next;dirty=false;return true;
 }catch{return false;}
}
const undoStack=[],redoStack=[];
let currentSnapshot='',lastHistoryGroup=null;
const snapshot=()=>JSON.stringify({name:analysisName,data});
function drawHistory(){
 $('undoAnalysis').disabled=!undoStack.length;
 $('redoAnalysis').disabled=!redoStack.length;
 $('deleteAnalysis').disabled=lastRaw===null&&!dirty&&!loadIssue;
}
function clearHistory(){
 undoStack.length=redoStack.length=0;currentSnapshot=snapshot();lastHistoryGroup=null;drawHistory();
}
function recordEdit(group=null){
 const next=snapshot();
 if(next===currentSnapshot)return;
 if(currentSnapshot&&(!group||lastHistoryGroup!==group))undoStack.push(currentSnapshot);
 redoStack.length=0;currentSnapshot=next;lastHistoryGroup=group;
 let chars=0;
 for(let i=undoStack.length-1;i>=0;i--){
  chars+=undoStack[i].length;
  if(i<undoStack.length-1&&(chars>6000000||undoStack.length-i>30)){undoStack.splice(0,i+1);break;}
 }
 drawHistory();
}
function navigateHistory(undo){
 const from=undo?undoStack:redoStack,to=undo?redoStack:undoStack;
 if(!from.length)return;
 const previous={data,analysisName,dirty}, candidate=JSON.parse(from[from.length-1]);
 data=candidate.data;analysisName=candidate.name;dirty=true;
 if(!persistAnalysis()){
  data=previous.data;analysisName=previous.analysisName;dirty=previous.dirty;
  tell(uiText('変更を保存できなかったため、編集を切り替えていません。'));return;
 }
 from.pop();to.push(currentSnapshot);currentSnapshot=snapshot();lastHistoryGroup=null;sessionEpoch++;
 hideCodeMenu();finishCardDrag();endCodingDrag();getSelection()?.removeAllRanges();
 focusClip='';selection=null;analysisReturn=null;
 if(!docBy(activeDoc))activeDoc=data.docs[0]?.id??'';
 if(!docBy(analysisDoc))analysisDoc=activeDoc;
 showName();render();drawHistory();tell(undo?uiText('直前の編集を元に戻しました。'):uiText('編集をやり直しました。'));
}
$('undoAnalysis').onclick=()=>navigateHistory(true);
$('redoAnalysis').onclick=()=>navigateHistory(false);
function save(s){dirty=true;if(persistAnalysis())tell(s);else tell(s+uiText(' 自動保存できません。バックアップを保存してください。'));recordEdit();}
const docBy=id=>data.docs.find(x=>x.id===id), codeBy=id=>data.codes.find(x=>x.id===id);
const demoBase=sample();
function categoryNames(){
 const names=Array.from(new Set([...(data.categories||[]),...data.codes.map(c=>c.cat)]));
 data.categories=names;
 return names;
}
const categoryFilter=cat=>'cat:'+cat;
const codeFilter=id=>'code:'+id;
function demoTargets(){
 const docs=new Set(data.docs.filter(d=>demoBase.docs.some(x=>x.id===d.id&&x.text===d.text)).map(d=>d.id));
 const used=new Set(data.clips.filter(x=>!docs.has(x.doc)).map(x=>x.code));
 const codes=new Set(data.codes.filter(c=>!used.has(c.id)&&demoBase.codes.some(x=>x.id===c.id&&x.name===c.name&&x.cat===c.cat&&x.color===c.color&&x.memo===c.memo)).map(c=>c.id));
 return {docs,codes};
}
$('removeDemo').onclick=()=>{
 const {docs,codes}=demoTargets();if(!docs.size&&!codes.size)return;
 if(!confirm(uiText('デモのテキストと、そのテキストの抜粋・メモを削除します。自分で追加したテキストやコードは残します。続けますか？')))return;
 data.docs=data.docs.filter(x=>!docs.has(x.id));data.codes=data.codes.filter(x=>!codes.has(x.id));
 data.clips=data.clips.filter(x=>!docs.has(x.doc)&&!codes.has(x.code));
 if(filter.startsWith('code:')&&codes.has(filter.slice(5)))filter='';
 if(docs.has(activeDoc))activeDoc=data.docs[0]?.id??'';
 focusClip='';selection=null;getSelection()?.removeAllRanges();render();save(uiText('デモデータだけを削除しました。'));
};
