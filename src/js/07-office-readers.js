const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
function xmlDoc(s){
 if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error(uiText('対応していないXML形式です。'));
 const d=new DOMParser().parseFromString(s,'application/xml');
 if(d.querySelector('parsererror'))throw Error(uiText('ファイルの内容を解析できません。'));
 return d;
}
const children=(el,n)=>Array.from(el?.children||[]).filter(x=>x.localName===n);
const descendants=(el,n)=>Array.from(el?.getElementsByTagNameNS('*',n)||[]);
const first=(el,n)=>children(el,n)[0];
const utf=new TextDecoder('utf-8',{fatal:true});
async function officeZip(file){
 if(file.size>25*1024*1024)throw Error(uiText('25 MB以下のファイルを選んでください。'));
 const bytes=new Uint8Array(await file.arrayBuffer()), v=new DataView(bytes.buffer);
 let p=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){p=i;break;}
 if(p<0)throw Error(uiText('パスワード付き、または対象外のファイルです。'));
 const count=v.getUint16(p+10,true), start=v.getUint32(p+16,true), end=start+v.getUint32(p+12,true);
 if(v.getUint16(p+4,true)||v.getUint16(p+6,true)||count>12000||end>p)throw Error(uiText('このZIP形式には対応していません。'));
 const entries=new Map(); let i=start;
 for(let j=0;j<count;j++){
  if(i+46>end||v.getUint32(i,true)!==0x02014b50)throw Error(uiText('ファイルの構造を読み込めません。'));
  const n=v.getUint16(i+28,true),x=v.getUint16(i+30,true),c=v.getUint16(i+32,true);
  if(i+46+n+x+c>end)throw Error(uiText('ファイルの構造を読み込めません。'));
  const name=utf.decode(bytes.subarray(i+46,i+46+n));
  entries.set(name,{offset:v.getUint32(i+42,true),size:v.getUint32(i+20,true),expanded:v.getUint32(i+24,true),flags:v.getUint16(i+8,true),method:v.getUint16(i+10,true)});
  i+=46+n+x+c;
 }
 return async function read(path){
  const a=entries.get(path);if(!a)return null;
  const i=a.offset;
  if(i+30>start||v.getUint32(i,true)!==0x04034b50||a.flags&1)throw Error(uiText('暗号化されたファイルには対応していません。'));
  const j=i+30+v.getUint16(i+26,true)+v.getUint16(i+28,true);
  if(j+a.size>start||a.expanded>24*1024*1024)throw Error(uiText('ファイル内部のデータが大きすぎるか、破損しています。'));
  const b=bytes.subarray(j,j+a.size);
  if(a.method===0){if(a.size!==a.expanded)throw Error(uiText('ファイルの一部が破損しています。')); return utf.decode(b);}
  if(a.method!==8)throw Error(uiText('未対応のファイル圧縮形式です。'));
  let stream;try{stream=new DecompressionStream('deflate-raw')}catch{throw Error(uiText('このブラウザではOfficeファイルを読み込めません。Chromeで開いてください。'))}
  const reader=new Blob([b]).stream().pipeThrough(stream).getReader(), out=new Uint8Array(a.expanded);
  let n=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;if(n+value.length>out.length)throw Error(uiText('ファイルの一部が破損しています。'));out.set(value,n);n+=value.length;}}
  finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  if(n!==out.length)throw Error(uiText('ファイルの一部が破損しています。'));
  return utf.decode(out);
 }
}
// Extract plain text from RTF. No formatting, embedded files, pictures, or external links are loaded.
function rtfBody(input){
 const src=input instanceof Uint8Array?input:new Uint8Array(input);
 let first=0;
 if(src[0]===239&&src[1]===187&&src[2]===191)first=3;
 while([9,10,13,32].includes(src[first]))first++;
 if(String.fromCharCode(...src.subarray(first,first+6))!=='{\\rtf1')throw Error(uiText('RTFの本文を読み出せません。'));
 const labels={65001:'utf-8',932:'shift_jis',936:'gbk',949:'euc-kr',950:'big5',874:'windows-874',10000:'macintosh',20866:'koi8-r',10007:'x-mac-cyrillic'};
 const charsets={77:10000,128:932,129:949,134:936,136:950,161:1253,162:1254,163:1258,177:1255,178:1256,186:1257,204:1251,222:874,238:1250};
 const skipWords=new Set(('colortbl stylesheet listtable listoverridetable listtext pntext revtbl rsidtbl info author title subject keywords company operator category comment doccomm generator pict shppict nonshppict object objdata objclass objname datastore datafield themedata colorschememapping latentstyles xmlnstbl header headerl headerr headerf footer footerl footerr footerf annotation atnauthor atnid footnote endnote fldinst xe tc tcn shp shpinst shptxt sp sn sv mmath mmathpr filetbl protusertbl fontemb fontfile private').split(' '));
 const specials={par:'\n',line:'\n',page:'\n',sect:'\n',tab:'\t',cell:'\t',row:'\n',nestcell:'\t',nestrow:'\n',emdash:'—',endash:'–',bullet:'•',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”',emspace:'\u2003',enspace:'\u2002',qmspace:'\u2005'};
 const stack=[],fonts=new Map(),decoders=new Map(),chunks=[];
 let st={cp:1252,font:null,uc:1,skip:false,star:false,fontTable:false,upr:0,allowUd:false};
 let skipFallback=0,bytes=[],outputSize=0,defaultFont=null,closed=false;
 const codepage=()=>fonts.get(st.font??defaultFont)||st.cp;
 function append(s){if(!s)return;outputSize+=s.length;if(outputSize>2500000)throw Error(uiText('RTFの本文が長すぎます。ファイルを分けてください。'));chunks.push(s);}
 function flush(){
  if(!bytes.length)return;
  const cp=codepage();
  if(!decoders.has(cp)){
   const label=labels[cp]||(cp>=1250&&cp<=1258?'windows-'+cp:null);
   if(!label&&bytes.some(b=>b>=128))throw Error(uiText('このRTFの文字コードには対応していません。Wordで .docx に保存してからお試しください。'));
   if(label)decoders.set(cp,new TextDecoder(label));
  }
  append((decoders.get(cp)||new TextDecoder('windows-1252')).decode(Uint8Array.from(bytes)));
  bytes=[];
 }
 function literal(b){if(st.skip)return;if(skipFallback){skipFallback--;return;}bytes.push(b);if(bytes.length>=16384){
  // Do not split a multibyte character at a chunk threshold.
  const decoder=decoders.get(codepage());
  if(!decoder&&codepage()===1252)flush();
 }}
 const asciiLetter=b=>(b>=65&&b<=90)||(b>=97&&b<=122),digit=b=>b>=48&&b<=57;
 const hex=b=>digit(b)?b-48:b>=65&&b<=70?b-55:b>=97&&b<=102?b-87:-1;
 for(let i=first;i<src.length&&!closed;){
  const b=src[i++];
  if(b===123){
   flush();skipFallback=0;
   if(stack.length>800)throw Error(uiText('RTFの構造が複雑すぎます。'));
   let alternative=0;if(st.upr)alternative=st.upr++;
   stack.push(st);st={...st,star:false,upr:0,allowUd:alternative===2};
   if(alternative===1)st.skip=true;
   continue;
  }
  if(b===125){
   flush();skipFallback=0;
   if(!stack.length)throw Error(uiText('RTFの構造を読み取れません。'));
   st=stack.pop();if(!stack.length)closed=true;continue;
  }
  if(b===10||b===13)continue;
  if(b!==92){literal(b);continue;}
  if(i>=src.length)break;
  const next=src[i++];
  if(next===39){
   const a=hex(src[i++]),b=hex(src[i++]);if(a<0||b<0)throw Error(uiText('RTFの文字データを読み取れません。'));
   literal(a*16+b);continue;
  }
  if(!asciiLetter(next)){
   if(next===42){flush();st.star=true;continue;}
   if(next===92||next===123||next===125){literal(next);continue;}
   const sym=next===126?'\u00a0':next===95?'‑':next===45?'\u00ad':next===10||next===13?'\n':'';
   if(!st.skip&&skipFallback)skipFallback--;
   else if(sym&&!st.skip){flush();append(sym);}
   continue;
  }
  flush();const start=i-1;while(asciiLetter(src[i]))i++;
  let word='';if(i-start<48)for(let j=start;j<i;j++)word+=String.fromCharCode(src[j]);
  let sign=1,num=null;if(src[i]===45&&digit(src[i+1])){sign=-1;i++;}
  while(digit(src[i])){num=Math.min(1000000000,(num??0)*10+src[i++]-48);}
  if(num!==null)num*=sign;
  if(src[i]===32)i++;
  if(word==='bin'){if(!Number.isSafeInteger(num)||num<0||i+num>src.length)throw Error(uiText('RTFの埋め込みデータを読み取れません。'));i+=num;if(!st.skip&&skipFallback)skipFallback--;continue;}
  if(word==='fonttbl'){st.fontTable=true;st.skip=true;st.star=false;continue;}
  if(st.fontTable){
   if(word==='f'&&num!==null)st.font=num;
   if(st.font!==null&&word==='fcharset'&&charsets[num])fonts.set(st.font,charsets[num]);
   if(st.font!==null&&word==='cpg'&&num>0)fonts.set(st.font,num);
   continue;
  }
  if(st.star){if(!(word==='ud'&&st.allowUd))st.skip=true;st.star=false;}
  if(skipWords.has(word)){st.skip=true;continue;}
  if(st.skip)continue;
  if(skipFallback){skipFallback--;continue;}
  if(word==='ansicpg'&&num>0)st.cp=num;
  else if(word==='mac')st.cp=10000;
  else if(word==='deff'&&num!==null)defaultFont=num;
  else if(word==='f'&&num!==null)st.font=num;
  else if(word==='plain')st.font=null;
  else if(word==='uc'&&num!==null)st.uc=Math.max(0,Math.min(32,num));
  else if(word==='u'&&num!==null){append(String.fromCharCode(num&65535));skipFallback=st.uc;}
  else if(word==='upr')st.upr=1;
  else if(Object.hasOwn(specials,word))append(specials[word]);
 }
 if(!closed)throw Error(uiText('RTFの末尾が壊れているため、読み込めませんでした。'));
 return chunks.join('').trim();
}

function wordBody(xml){
 const root=xmlDoc(xml), body=descendants(root,'body').find(x=>x.namespaceURI===wordNS);
 if(!body)throw Error(uiText('Wordの本文が見つかりません。'));
 const texts=[];
 const walk=(node,acc)=>{for(const x of node.children){
  const l=x.localName;
  if(l==='del'||l==='moveFrom'||l==='drawing'||l==='pict'||l==='object'||l==='AlternateContent')continue;
  if(x.namespaceURI===wordNS&&l==='p'){const content=[];walk(x,content);texts.push(content.join(''));}
  else if(acc&&x.namespaceURI===wordNS&&l==='t')acc.push(x.textContent);
  else if(acc&&x.namespaceURI===wordNS&&l==='tab')acc.push('\t');
  else if(acc&&x.namespaceURI===wordNS&&(l==='br'||l==='cr'))acc.push('\n');
  else walk(x,acc);
 }};
 walk(body,null); return flat(texts.join('\n')).trim();
}
function officePath(parent,target){
 if(!target||/[\\:?%#]/.test(target))return null;
 const p=target.startsWith('/')?[]:parent.split('/').slice(0,-1);
 for(const part of target.split('/')){if(part==='..'){if(!p.length)return null;p.pop();}else if(part&&part!=='.')p.push(part);}
 return p.join('/');
}
async function readWorkbook(file){
 const read=await officeZip(file);
 const book=await read('xl/workbook.xml'), rel=await read('xl/_rels/workbook.xml.rels');
 if(!book||!rel)throw Error(uiText('Excelファイルのシートが見つかりません。'));
 const records=new Map(descendants(xmlDoc(rel),'Relationship').filter(x=>x.getAttribute('TargetMode')!=='External').map(x=>[x.getAttribute('Id'),x]));
 const sheets=descendants(xmlDoc(book),'sheet').flatMap(x=>{
 const id=Array.from(x.attributes).find(a=>a.localName==='id')?.value,p=records.get(id),path=officePath('xl/workbook.xml',p?.getAttribute('Target'));
 return path&&p.getAttribute('Type')?.endsWith('/worksheet')?[{name:x.getAttribute('name')||'シート',path}]:[];
 });
 if(!sheets.length)throw Error(uiText('読み込めるワークシートがありません。'));
 const sharedRel=[...records.values()].find(x=>x.getAttribute('Type')?.endsWith('/sharedStrings'));
 const shared=await read(officePath('xl/workbook.xml',sharedRel?.getAttribute('Target'))||'xl/sharedStrings.xml');
 const rich=el=>Array.from(el?.children||[]).flatMap(x=>x.localName==='t'?[x.textContent]:x.localName==='r'?children(x,'t').map(y=>y.textContent):[]).join('');
 const strings=shared?descendants(xmlDoc(shared),'si').map(rich):[];
 const cache=new Map();
 async function rowsFor(index,keep=true){
 if(cache.has(index))return cache.get(index);
 const source=await read(sheets[index].path);if(!source)throw Error(uiText('指定したシートを読み込めません。'));
 const rows=[]; const cols=new Set();let running=0;
 function ci(str){let n=0;for(const c of str)n=26*n+c.charCodeAt(0)-64;return n-1;}
 const sheetData=descendants(xmlDoc(source),'sheetData')[0];
 for(const r of children(sheetData,'row')){
  const n=Number(r.getAttribute('r'))||running+1;running=n;
  const cells=new Map();let cIndex=-1;
  for(const c of children(r,'c')){
   const ref=c.getAttribute('r'), match=/^[A-Z]{1,3}/.exec(ref||'');cIndex=match?ci(match[0]):cIndex+1;
   const t=c.getAttribute('t'), raw=first(c,'v')?.textContent??'';
   const s=t==='inlineStr'?rich(first(c,'is')):t==='s'?strings[Number(raw)]??'':t==='b'?(raw==='1'?'TRUE':'FALSE'):t==='e'?'':raw;
   if(s.trim()){cells.set(cIndex,flat(s));cols.add(cIndex)}
  }
  if(cells.size)rows.push({n,cells});
 }
 const out={rows,cols:[...cols].sort((a,b)=>a-b)};if(keep)cache.set(index,out);return out;
 }
 return {sheets,rowsFor};
}
