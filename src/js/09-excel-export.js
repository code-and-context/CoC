function dl(bytes,mime,name){const url=URL.createObjectURL(new Blob([bytes],{type:mime}));const a=mk('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships', PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const esc=s=>String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function col(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s}
function splitCell(v){if(typeof v!=='string')return [v];const a=[];for(let i=0;i<v.length;){let e=Math.min(v.length,i+30000);if(e<v.length&&/[\uD800-\uDBFF]/.test(v[e-1]))e--;a.push(v.slice(i,e));i=e;}return a.length?a:['']}
function makeSheet(rows,widths,freezeCols=0){
 if(rows[0].length>16384)throw Error(uiText('Excelの列数上限を超えました。'));
 const safe=[rows[0]];for(const row of rows.slice(1)){const parts=row.map(splitCell), n=Math.max(...parts.map(x=>x.length));for(let j=0;j<n;j++)safe.push(parts.map((p,i)=>p[j]??(i===0?String(p[0])+uiText('（続き ')+(j+1)+'）':'')))}
 if(safe.length>1048576)throw Error(uiText('Excelの行数上限を超えました。'));
 const pane=freezeCols?'<pane xSplit="'+freezeCols+'" ySplit="1" topLeftCell="'+col(freezeCols)+'2" activePane="bottomRight" state="frozen"/>':'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>';
 return XML+'<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0">'+pane+'</sheetView></sheetViews><cols>'+widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+safe.map((row,ri)=>'<row r="'+(ri+1)+'">'+row.map((v,ci)=>{const r=col(ci)+(ri+1);return typeof v==='number'?'<c r="'+r+'" s="2"><v>'+v+'</v></c>':'<c r="'+r+'" s="'+(ri===0?'1':'2')+'" t="inlineStr"><is><t xml:space="preserve">'+esc(v)+'</t></is></c>'}).join('')+'</row>').join('')+'</sheetData><autoFilter ref="A1:'+col(rows[0].length-1)+safe.length+'"/></worksheet>';
}
function zip(files){
 const enc=new TextEncoder(), parts=[], centr=[];let off=0,clen=0;
 const ints=(size)=>{const a=new Uint8Array(size),v=new DataView(a.buffer);return [a,(p,i)=>v.setUint16(p,i,true),(p,i)=>v.setUint32(p,i,true)]};
 const tab=Array.from({length:256},(_,i)=>{for(let j=0;j<8;j++)i=(i>>>1)^((i&1)?0xedb88320:0);return i});
 for(const [path,text] of Object.entries(files)){
 const n=enc.encode(path),b=enc.encode(text);let crc=-1;for(const ch of b)crc=(crc>>>8)^tab[(crc^ch)&255];crc=(crc^-1)>>>0;
 const [h,h2,h4]=ints(30);h4(0,0x04034b50);h2(4,20);h2(12,33);h4(14,crc);h4(18,b.length);h4(22,b.length);h2(26,n.length);
 const [c,c2,c4]=ints(46);c4(0,0x02014b50);c2(4,20);c2(6,20);c2(14,33);c4(16,crc);c4(20,b.length);c4(24,b.length);c2(28,n.length);c4(42,off);
 parts.push(h,n,b);centr.push(c,n);off+=h.length+n.length+b.length;clen+=c.length+n.length;
 }
 const [tail,t2,t4]=ints(22);t4(0,0x06054b50);t2(8,centr.length/2);t2(10,centr.length/2);t4(12,clen);t4(16,off);
 const out=new Uint8Array(off+clen+22);let p=0;for(const a of [...parts,...centr,tail]){out.set(a,p);p+=a.length}return out;
}
function makeXlsx(){
 const docsById=new Map(data.docs.map((d,i)=>[d.id,{...d,order:i}]));
 const codesById=new Map(data.codes.map((c,i)=>[c.id,{...c,order:i}]));
 const docOrder=(a,b)=>docsById.get(a.doc).order-docsById.get(b.doc).order;
 const codeOrder=(a,b)=>codesById.get(a.code).order-codesById.get(b.code).order;
 const sourceOrder=(a,b)=>a.start-b.start||a.end-b.end;
 const details=x=>{const d=docsById.get(x.doc),c=codesById.get(x.code);return [d,c,d.text.slice(x.start,x.end),clipMemo(x),x.start,x.end];};
 const codeRows=[...data.clips].sort((a,b)=>codeOrder(a,b)||docOrder(a,b)||sourceOrder(a,b)).map(x=>{
  const [d,c,...rest]=details(x);return [d.title,c.cat,c.name,...rest];
 });
 const dataRows=[...data.clips].sort((a,b)=>docOrder(a,b)||sourceOrder(a,b)||codeOrder(a,b)).map(x=>{
  const [d,c,...rest]=details(x);return [d.title,c.cat,c.name,...rest];
 });
 const tail=[uiText('抜粋'),uiText('解釈・メモ'),uiText('開始（オフセット）'),uiText('終了（オフセット）')];
 const groups=matrixGroups(),chosen=new Set(data.matrixPreviews||[]);
 const matrixRows=data.codes.map(c=>[c.name,c.cat,...data.docs.map(d=>{
  const x=matrixPick(groups.get(c.id)?.get(d.id)||[],chosen);return x?d.text.slice(x.start,x.end):'—';
 })]);
 const sets=[
  [uiText('コード別分析'),[[uiText('データ'),uiText('カテゴリ'),uiText('コード'),...tail],...codeRows],[33,20,26,50,48,22,22]],
  [uiText('データ別分析'),[[uiText('データ'),uiText('カテゴリ'),uiText('コード'),...tail],...dataRows],[33,20,26,50,48,22,22]],
  [uiText('マトリックス'),[[uiText('コード'),uiText('カテゴリ'),...data.docs.map(d=>d.title)],...matrixRows],[26,20,...data.docs.map(()=>36)],2],
  [uiText('コード一覧'),[[uiText('コードID'),uiText('カテゴリ'),uiText('コード'),uiText('コード全体のメモ'),uiText('付与件数')],...data.codes.map(c=>[c.id,c.cat,c.name,c.memo,data.clips.filter(x=>x.code===c.id).length])],[22,22,28,55,12]],
  [uiText('テキスト一覧'),[[uiText('テキストID'),uiText('テキスト名'),uiText('本文')],...data.docs.map(d=>[d.id,d.title,d.text])],[22,30,90]]
 ];
 const files={
 '[Content_Types].xml':XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
 '_rels/.rels':XML+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':XML+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets>'+sets.map(([n],i)=>'<sheet name="'+esc(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
 'xl/_rels/workbook.xml.rels':XML+'<Relationships xmlns="'+PKG+'">'+sets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':XML+'<styleSheet xmlns="'+NS+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF264578"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'};
 sets.forEach(([,rows,widths,freezeCols],i)=>{files['xl/worksheets/sheet'+(i+1)+'.xml']=makeSheet(rows,widths,freezeCols)});
 return zip(files);
}
$('xlsx').onclick=()=>{try{dl(makeXlsx(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',projectFileName()+'.xlsx');tell(uiText('Excelを出力しました。3種類の分析・原文・コード一覧を収録しています。共有前に内容を確認してください。'))}catch(e){tell(uiText('Excelを出力できませんでした。')+e.message)}};
