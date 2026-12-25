const CODE_PALETTE=[
 ['ブルー','#A0BDFF'],['スカイ','#A0DFFF'],['アクア','#88E6E8'],['ミント','#9CE8C4'],['ライム','#C9ED9D'],
 ['イエロー','#FFE798'],['ピーチ','#FFC6A0'],['コーラル','#FFAEAD'],['ピンク','#F8B5DE'],['ラベンダー','#D6C0FC']
];
const previousPalette=['#6487da','#59add2','#3ca9ab','#5aaa81','#91ae52','#e0b83d','#e79251','#da7774','#ce78a7','#9a83d6'];
const paletteColor=color=>CODE_PALETTE[previousPalette.indexOf(color.toLowerCase())]?.[1]||color;
function makePalette(initial){
 const field=mk('fieldset',null,'palette-field'), swatches=mk('div',null,'swatches'),input=mk('input');input.type='hidden';
 input.value=initial?paletteColor(initial):CODE_PALETTE[0][1];field.append(mk('legend',uiText('色')),swatches,input);
 const items=CODE_PALETTE.some(x=>x[1].toLowerCase()===input.value.toLowerCase())?CODE_PALETTE:[...CODE_PALETTE,[uiText('現在の色'),input.value]];
 for(const [name,color] of items){
  const b=button('',()=>{input.value=color;refresh();},'swatch');
  b.title=uiText(name);b.setAttribute('aria-label',uiText(name));b.style.setProperty('--swatch',color);b.dataset.color=color;swatches.append(b);
 }
 function refresh(){
  for(const b of swatches.children){const active=b.dataset.color.toLowerCase()===input.value.toLowerCase();b.setAttribute('aria-pressed',String(active));b.textContent=active?'✓':'';}
 }
 refresh();return {field,input};
}
// Keep suggestions inside the dialog so a click on a swatch is never eaten by a native autocomplete popup.
function categoryEntry(label,input,values){
 const categories=[...new Set(values)].filter(Boolean);label.append(input);
 if(!categories.length)return label;
 const field=mk('div',null,'category-entry'), list=mk('div',null,'category-suggestions');
 list.id='code-category-options';list.hidden=true;list.setAttribute('role','listbox');list.setAttribute('aria-label',uiText('既存のカテゴリ'));
 input.autocomplete='off';input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
 const toggle=button('▾',()=>{if(!list.hidden){close();return;}input.focus();show(true);},'category-suggestions-toggle');
 toggle.setAttribute('aria-label',uiText('既存のカテゴリを表示'));toggle.setAttribute('aria-controls',list.id);toggle.setAttribute('aria-expanded','false');
 field.append(label,toggle,list);let matches=[],active=-1;
 function close(){list.hidden=true;input.setAttribute('aria-expanded','false');toggle.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');active=-1;}
 function choose(value){input.value=value;input.focus({preventScroll:true});close();}
 function show(all=false){
  const query=input.value.trim().toLocaleLowerCase();
  matches=categories.filter(v=>all||v.toLocaleLowerCase().includes(query));active=-1;
  if(!matches.length){close();return;}
  input.removeAttribute('aria-activedescendant');
  list.replaceChildren(...matches.map((v,i)=>{
   const option=mk('div',v,'category-option');option.id=list.id+'-'+i;option.setAttribute('role','option');option.setAttribute('aria-selected','false');
   option.onmousedown=e=>e.preventDefault();option.onclick=()=>choose(v);return option;
  }));
  list.hidden=false;input.setAttribute('aria-expanded','true');toggle.setAttribute('aria-expanded','true');
 }
 field.addEventListener('focusout',e=>{if(!field.contains(e.relatedTarget))close();});
 input.addEventListener('input',e=>{if(!e.isComposing)show();});
 input.addEventListener('compositionend',()=>show());
 input.addEventListener('keydown',e=>{
  if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Escape'&&!list.hidden){e.preventDefault();e.stopPropagation();close();return;}
  if(e.key==='Enter'&&!list.hidden&&active>=0){e.preventDefault();choose(matches[active]);return;}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  if(list.hidden)show(true);
  if(list.hidden)return;
  e.preventDefault();
  const delta=e.key==='ArrowDown'?1:-1;
  active=active<0?(delta===1?0:matches.length-1):(active+delta+matches.length)%matches.length;
  [...list.children].forEach((option,i)=>option.setAttribute('aria-selected',String(i===active)));
  const option=list.children[active];input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});
 });
 return field;
}
function openDialog(title,fields,onSave,onRemove){
 const box=$('dlg');$('dlgTitle').textContent=title;$('fields').replaceChildren();const controls={};
 for(const f of fields){
  if(f.type==='palette'){const {field,input}=makePalette(f.val);$('fields').append(field);controls[f.id]=input;continue;}
  if(f.type==='checkbox'){
   const label=mk('label',null,'project-sync-choice'),input=mk('input'),hint=mk('p',f.hint,'sub project-sync-help');
   input.type='checkbox';input.disabled=!!f.disabled;hint.id='dialog-hint-'+f.id;
   input.setAttribute('aria-describedby',hint.id);label.append(input,mk('span',f.label));
   $('fields').append(label,hint);controls[f.id]=input;continue;
  }
  const label=mk('label',f.label), input=mk(f.type==='area'?'textarea':'input');
  if(f.type!=='area')input.type=f.type||'text';input.value=f.val||'';input.required=!!f.required;if(f.max)input.maxLength=f.max;
  input.readOnly=!!f.readonly; if(f.placeholder)input.placeholder=f.placeholder;
  if(f.list)$('fields').append(categoryEntry(label,input,f.list));
  else{label.append(input);$('fields').append(label);}
  controls[f.id]=input;
 }
 $('remove').hidden=!onRemove;$('remove').onclick=()=>{if(onRemove&&onRemove())box.close()};
 $('form').onsubmit=e=>{e.preventDefault();if(onSave(Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.type==='checkbox'?v.checked:v.value])))!==false)box.close()};box.showModal();
}
$('cancel').onclick=()=>$('dlg').close();
function editTableRoles(d){
 if(!d?.table)return;
 const dialog=mk('dialog',null,'table-role-settings'),form=mk('form'),groups=[];
 dialog.append(form);document.body.append(dialog);
 const title=mk('h2',uiText('コードを付ける列'));title.id='tableRoleSettingsTitle';dialog.setAttribute('aria-labelledby',title.id);
 form.append(title,mk('p',uiText('チェックを外すと参照用になります。付与済みのコードは削除されません。'),'sub'));
 for(const sheet of d.table.sheets){
  const field=mk('fieldset',null,'sheet-col-picker');field.append(mk('legend',sheet.name));form.append(field);
  groups.push(sheet.columns.map((name,i)=>{
   const input=mk('input'),label=mk('label');input.type='checkbox';input.checked=isCodingColumn(sheet,i);label.append(input,mk('span',name));field.append(label);return input;
  }));
 }
 const buttons=mk('div',null,'inline'),saveButton=mk('button',uiText('保存'),'primary');saveButton.type='submit';
 buttons.append(button(uiText('キャンセル'),()=>dialog.close()),saveButton);form.append(buttons);
 dialog.addEventListener('close',()=>{dialog.remove();$('sheetRoleBar').querySelector('button')?.focus({preventScroll:true});},{once:true});
 form.onsubmit=e=>{e.preventDefault();if(!data.docs.includes(d)){dialog.close();return;}
  d.table.sheets.forEach((sheet,i)=>{sheet.coding=groups[i].map(check=>check.checked);});
  selection=null;getSelection()?.removeAllRanges();dialog.close();render();save(uiText('コードを付ける列を保存しました。'));
 };
 dialog.showModal();
}
function docEdit(d){
 const used=d&&(d.table||data.clips.some(x=>x.doc===d.id));
 openDialog(d?uiText('テキストの設定'):uiText('テキストを追加'),[{id:'title',label:uiText('テキスト名'),val:d?.title,required:true,max:200},{id:'text',label:d?.table?uiText('本文（Excelの表は読み取り専用）'):used?uiText('本文（コード付与済みのため変更不可）'):uiText('本文'),val:d?.text,type:'area',required:true,readonly:used}],v=>{
 if(!v.title.trim()||!v.text.trim()){tell(uiText('テキスト名と本文を入力してください。'));return false}
 if(d){d.title=v.title.trim();if(!used)d.text=flat(v.text);switchDoc(d.id)}else{const id=uid();data.docs.push({id,title:v.title.trim(),text:flat(v.text)});switchDoc(id)}save(uiText('テキストを保存しました。'));
 },d?()=>removeDoc(d):null);
}
function removeDoc(d,fromList=false,confirmed=false){
 if(!data.docs.includes(d))return false;
 if(!confirmed&&!confirm(bidi('「'+d.title+'」と、このデータに付けたコード・抜粋メモを削除しますか？ コード一覧のコード自体は残ります。','Delete “'+d.title+'” and its coded excerpts and memos? The codes themselves will remain.')))return false;
 const index=data.docs.indexOf(d), clips=new Set(data.clips.filter(x=>x.doc===d.id).map(x=>x.id));
 data.docs=data.docs.filter(x=>x!==d);data.clips=data.clips.filter(x=>!clips.has(x.id));
 if(data.matrixPreviews)data.matrixPreviews=data.matrixPreviews.filter(id=>!clips.has(id));
 const next=(data.docs[Math.min(index,data.docs.length-1)]?.id??'');
 if(activeDoc===d.id)activeDoc=next;
 if(analysisDoc===d.id)analysisDoc=next;
 analysisReturn=null;focusClip='';selection=null;render();save(bidi('「'+d.title+'」を削除しました。','Deleted “'+d.title+'”.'));
 if(fromList){const selected=[...$('docs').querySelectorAll('[data-data-id]')].find(b=>b.dataset.dataId===next);(selected||$('tabRead')).focus({preventScroll:true});}
 return true;
}
const docDelete=$('docDeleteDialog');
let pendingDocDelete=null;
$('docDeleteCancel').onclick=()=>docDelete.close();
$('docDeleteConfirm').onclick=()=>{
 if(!docDelete.open||!pendingDocDelete)return;
 const {d,epoch}=pendingDocDelete;docDelete.close();
 if(epoch===sessionEpoch)removeDoc(d,true,true);
};
function openDocMenu(e,d,target,keys=false){
 e.preventDefault();hideCodeMenu();cmReturn=target;
 const b=target.getBoundingClientRect();cmPos=keys?{x:b.left,y:b.bottom+5}:{x:e.clientX+4,y:e.clientY+4};
 cm.setAttribute('aria-label',uiText('データの操作'));
 const remove=menuAction(uiText('削除'),()=>{hideCodeMenu(true);pendingDocDelete={d,epoch:sessionEpoch};$('docDeleteName').textContent=d.title;docDelete.showModal();});
 remove.classList.add('remove-choice');cm.append(remove);cm.hidden=false;positionCodeMenu();remove.focus({preventScroll:true});
}
function codeEdit(c,afterCreate){
 openDialog(c?uiText('コードの編集'):afterCreate?uiText('新規コードを付与'):uiText('コードを追加'),[{id:'name',label:uiText('コード名'),val:c?.name,max:150,required:true},{id:'cat',label:uiText('カテゴリ（既存のカテゴリも選択可）'),val:c?.cat,max:150,list:categoryNames()},{id:'color',label:uiText('色'),type:'palette',val:c?.color},{id:'memo',label:uiText('コード全体のメモ・定義'),type:'area',val:c?.memo}],v=>{
 v.name=v.name.trim();v.cat=v.cat.trim();if(!v.name)return false;
 if(data.codes.some(x=>x.name===v.name&&x.cat===v.cat&&x.id!==c?.id)){tell(uiText('このカテゴリに同じコード名があります。'));return false}
 if(c)Object.assign(c,v);else{const id=uid();data.codes.push({id,...v});if(afterCreate){if(!afterCreate(id)){render();save(uiText('コードを保存しました。'));}return;}}render();save(uiText('コードを保存しました。'));
 },c?()=>{if(!confirm(uiText('このコードと、これを付与した抜粋のメモを削除しますか？ 原文は残ります。')))return false;data.codes=data.codes.filter(x=>x.id!==c.id);data.clips=data.clips.filter(x=>x.code!==c.id);render();save(uiText('コードを削除しました。'));return true}:null);
}
function clipEdit(x){
 openDialog(uiText('抜粋の解釈・メモ'),[{id:'memo',label:uiText('解釈・メモ'),type:'area',val:clipMemo(x)}],v=>{x.interp='';x.memo=v.memo;focusClip=x.id;render();save(uiText('抜粋の解釈・メモを保存しました。'))},()=>removeClip(x));
}
$('addDoc').onclick=()=>docEdit();$('addCode').onclick=()=>codeEdit();
$('addCategory').onclick=()=>openDialog(uiText('新規カテゴリ'),[{id:'name',label:uiText('カテゴリ名'),required:true,max:150}],v=>{
 const name=v.name.trim();if(!name)return false;
 if(categoryNames().includes(name)){tell(uiText('そのカテゴリはすでにあります。'));return false;}
 data.categories.push(name);render();save(bidi('カテゴリ「'+name+'」を追加しました。コードカードをこのカテゴリへ移動できます。','Added the category “'+name+'”. You can move code cards into it.'));
});

