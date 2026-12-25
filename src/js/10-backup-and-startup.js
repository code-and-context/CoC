const blankAnalysis=()=>({v:1,docs:[],codes:[],clips:[],categories:[]});
const projectFileName=()=>analysisName.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').slice(0,70)||'Code-and-Context';
const hasWork=()=>!!(data.docs.length||data.codes.length||data.clips.length||data.categories?.some(Boolean));
const validEntry=p=>typeof p?.name==='string'&&!!p.name.trim()&&p.name.length<=150&&valid(p.data);
const showName=()=>{const b=$('currentProjectName');const name=lastRaw===null&&analysisName==='未タイトルの分析'?uiText('未タイトルの分析'):analysisName;b.textContent=name;b.setAttribute('aria-label',uiText('プロジェクト名：')+' '+name+uiText('（クリックして変更）'));};
function backup(){
 if(loadIssue)return false;
 try{
  dl(JSON.stringify({format:WORKSPACE,v:1,name:analysisName,data},null,2),'application/octet-stream',projectFileName()+'.coc');
  return true;
 }catch{tell(uiText('バックアップを保存できませんでした。'));return false;}
}
$('backup').onclick=()=>{if(backup())tell(uiText('バックアップ（.coc）を保存しました。'));};
$('restore').onclick=()=>$('json').click();
const deleteAnalysisDialog=$('deleteAnalysisDialog');
let deleteEpoch=-1;
$('deleteAnalysis').onclick=()=>{
 if($('deleteAnalysis').disabled||deleteAnalysisDialog.open)return;
 deleteEpoch=sessionEpoch;$('deleteAnalysisName').textContent=loadIssue?uiText('読み出せない保存データ'):analysisName;
 $('deleteAnalysisBackup').hidden=loadIssue;$('deleteAnalysisStatus').textContent='';
 deleteAnalysisDialog.showModal();
};
$('deleteAnalysisCancel').onclick=()=>deleteAnalysisDialog.close();
$('deleteAnalysisBackup').onclick=()=>{if(backup())$('deleteAnalysisStatus').textContent=uiText('バックアップ（.coc）をダウンロードしました。');};
$('deleteAnalysisConfirm').onclick=()=>{
 if(!deleteAnalysisDialog.open||deleteEpoch!==sessionEpoch)return;
 try{
  if(localStorage.getItem(key)!==lastRaw)throw Error(uiText('別のタブで分析が更新されたため、削除していません。ページを再読み込みしてください。'));
  localStorage.removeItem(key);
 }catch(e){$('deleteAnalysisStatus').textContent=e.message.startsWith(uiText('別のタブ'))?e.message:uiText('保存データを削除できませんでした。');return;}
 lastRaw=null;sessionEpoch++;analysisName='未タイトルの分析';data=blankAnalysis();loadIssue=false;dirty=false;
 analysisReturn=null;analysisView='code';analysisDoc='';matrixCode='';filter='';showName();clearHistory();
 $('storageState').textContent='';$('backup').disabled=false;
 deleteAnalysisDialog.close();switchDoc('');tell(uiText('この分析を削除しました。'));$('newAnalysis').focus();
};
const replaceDialog=$('replaceAnalysisDialog'), choice=$('backupChoice');
let replacement=null,entries=[];
function replaceAnalysis(entry){
 let next;
 try{
  if(localStorage.getItem(key)!==lastRaw)throw Error();
  next=JSON.stringify({format:WORKSPACE,v:1,name:entry.name,data:entry.data});
  localStorage.setItem(key,next);
 }catch{return false;}
 lastRaw=next;sessionEpoch++;analysisName=entry.name;data=entry.data;loadIssue=false;dirty=false;clearHistory();
 analysisReturn=null;analysisView='code';analysisDoc='';matrixCode='';filter='';showName();
 $('storageState').textContent='';$('backup').disabled=false;
 switchDoc(data.docs[0]?.id??'');return true;
}
function requestReplacement(entry){
 if(!loadIssue&&!hasWork()&&!dirty){
  if(replaceAnalysis(entry))tell(bidi('「'+entry.name+'」を開きました。','Opened “'+entry.name+'”.'));
  else tell(uiText('このブラウザに保存できません。空き容量や、別のタブで開いていないかを確認してください。'));
  return;
 }
 replacement=entry;
 $('replaceAnalysisNote').textContent=loadIssue?bidi('ブラウザ内の分析を読み出せません。続けると、読み出せなかった保存データを「'+entry.name+'」で置き換えます。','Continuing will replace the unreadable analysis with “'+entry.name+'”.'):bidi('「'+analysisName+'」を「'+entry.name+'」で置き換えます。今の分析を残すには、先にバックアップを保存してください。','Replace “'+analysisName+'” with “'+entry.name+'”? Save a backup first if you want to keep the current analysis.');
 $('replaceBackup').hidden=loadIssue;
 $('replaceAnalysisStatus').textContent='';replaceDialog.showModal();
}
$('replaceBackup').onclick=()=>{if(backup())$('replaceAnalysisStatus').textContent=uiText('今の分析のバックアップをダウンロードしました。');};
$('replaceCancel').onclick=()=>replaceDialog.close();
$('replaceConfirm').onclick=()=>{
 if(!replacement||!replaceDialog.open)return;
 if(!replaceAnalysis(replacement)){$('replaceAnalysisStatus').textContent=uiText('保存できなかったため、現在の分析は変更していません。空き容量や、別のタブで開いていないかを確認してください。');return;}
 replaceDialog.close();tell(bidi('「'+analysisName+'」を開きました。','Opened “'+analysisName+'”.'));$('currentProjectName').focus();
};
$('newAnalysis').onclick=()=>openDialog(uiText('新しい分析'),[{id:'name',label:uiText('分析名'),val:'',placeholder:uiText('例：授業後の自由記述'),max:150,required:true}],v=>{
 const name=v.name.trim();if(!name)return false;setTimeout(()=>requestReplacement({name,data:blankAnalysis()}),0);
});
$('currentProjectName').onclick=()=>openDialog(uiText('プロジェクト名を変更'),[{id:'name',label:uiText('プロジェクト名'),val:lastRaw===null&&analysisName==='未タイトルの分析'?uiText('未タイトルの分析'):analysisName,max:150,required:true}],v=>{
 const name=v.name.trim();if(!name)return false;
 const old=analysisName,wasDirty=dirty;analysisName=name;dirty=true;
 if(!persistAnalysis()){analysisName=old;dirty=wasDirty;tell(uiText('分析名を保存できませんでした。'));return false;}
 showName();recordEdit();tell(uiText('分析名を変更しました。'));
});
$('json').onchange=async e=>{
 const f=e.target.files[0],epoch=sessionEpoch;e.target.value='';if(!f)return;
 try{
  if(f.size>30*1024*1024)throw Error();
  const p=JSON.parse((await f.text()).replace(/^\uFEFF/,''));
  if(epoch!==sessionEpoch)return;
  if(p?.format===WORKSPACE&&p.v===1&&validEntry(p)){requestReplacement({name:p.name.trim(),data:p.data});return;}
  if(valid(p)){requestReplacement({name:f.name.replace(/(?:-backup)?\.(?:coc|json)$/i,'').trim().slice(0,150)||'読み込んだ分析',data:p});return;}
  if(p?.format==='code-and-context-projects'&&p.v===1&&Array.isArray(p.projects)&&p.projects.length&&p.projects.every(validEntry)){
   entries=p.projects;
   $('backupEntries').replaceChildren(...entries.map((entry,i)=>{const option=mk('option',entry.name);option.value=String(i);return option;}));
   choice.showModal();return;
  }
  throw Error();
 }catch{tell(uiText('読み込めませんでした。Code & Contextで保存したバックアップファイルを選んでください。'));}
};
$('backupChoiceCancel').onclick=()=>choice.close();
$('backupChoiceForm').onsubmit=e=>{e.preventDefault();const entry=entries[Number($('backupEntries').value)];choice.close();if(entry)requestReplacement(entry);};
window.addEventListener('beforeunload',e=>{if(dirty&&!persistAnalysis()){e.preventDefault();e.returnValue='';}});
window.addEventListener('storage',e=>{
 if((e.key===key||e.key===null)&&localStorage.getItem(key)!==lastRaw){
  $('storageState').textContent=uiText('別のタブで分析が更新されました');
  tell(dirty?uiText('現在の編集をバックアップしてから再読み込みしてください。'):uiText('続きは、このページを再読み込みしてから編集してください。'));
 }
});
try{
 lastRaw=localStorage.getItem(key);
 if(lastRaw!==null){
  const p=JSON.parse(lastRaw);if(p?.format!==WORKSPACE||p.v!==1||!validEntry(p))throw Error();
  analysisName=p.name;data=p.data;activeDoc=data.docs[0]?.id??'';
 }
}catch{loadIssue=true;$('storageState').textContent=uiText('保存済みの分析を読み出せません');$('backup').disabled=true;tell(uiText('元のブラウザデータは上書きしていません。バックアップを読み込むか、新しい分析を作成できます。'));}
function setUiLanguage(locale){
 if(locale===uiLanguage)return;
 uiLanguage=locale;
 let remembered=true;
 try{localStorage.setItem(uiLanguageKey,uiLanguage);}catch{remembered=false;}
 hideCodeMenu();finishCardDrag();endCodingDrag();
 window.getSelection()?.removeAllRanges();selection=null;
 displayLanguage();showName();render();
 if(loadIssue){
  $('storageState').textContent=uiText('保存済みの分析を読み出せません');
  tell(uiText('元のブラウザデータは上書きしていません。バックアップを読み込むか、新しい分析を作成できます。'));
 }else if($('storageState').textContent){$('storageState').textContent=uiText('別のタブで分析が更新されました');tell(dirty?uiText('現在の編集をバックアップしてから再読み込みしてください。'):uiText('続きは、このページを再読み込みしてから編集してください。'));}
 else if(!remembered)tell(bidi('表示言語は切り替わりました。このブラウザには設定を保存できません。','Language changed, but this browser could not remember the setting.'));
 else tell('');
}
$('langJa').onclick=()=>setUiLanguage('ja');
$('langEn').onclick=()=>setUiLanguage('en');
showName();
render();
clearHistory();
