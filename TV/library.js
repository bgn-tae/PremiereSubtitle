'use strict';
const el=id=>document.getElementById(id);
const fs=()=>tizen.filesystem;
let root,files={},books=[],active='',rows=[],pos=0,back=null,busy=false,run=0,request=null;
const noop=()=>{};
const call=f=>new Promise((ok,no)=>f(ok,no));
const read=file=>call((ok,no)=>file.readAsText(ok,no,'UTF-8'));
async function writeText(dir,name,str){
 const file=dir.createFile(name);
 if(!file)throw Error(t('파일 생성 실패'));
 try{
  const stream=await call((ok,no)=>file.openStream('w',ok,no,'UTF-8'));
  try{stream.write(str)}finally{stream.close()}
  if((await read(file)).replace(/^\uFEFF/,'')!==str)throw Error(t('저장 검증 실패'));
  return file;
 }catch(e){try{await call((ok,no)=>dir.deleteFile(file.fullPath,ok,no))}catch(_){} throw e}
}
async function write(name,obj){files[name]=await writeText(root,name,JSON.stringify(obj))}
const remove=file=>call((ok,no)=>root.deleteFile(file.fullPath,ok,no));
const json=async file=>JSON.parse((await read(file)).replace(/^\uFEFF/,''));
const get=k=>localStorage.getItem('pl.'+k)||'';
const put=(k,v)=>localStorage.setItem('pl.'+k,v);
function remember(){
 if(!active)return;
 try{
  put('offset.'+active,offset);
  if(bdConnected&&bdState!==0)put('time.'+active,bdTime);
 }catch(e){loadStatus=t('위치 저장 실패')}
}
function paint(){
 const box=el('rows');box.textContent='';
 const max=el('msg').textContent.includes('\n')?8:9,first=Math.max(0,Math.min(pos-4,rows.length-max));
 el('panel').querySelector('footer').textContent=t('▲ ▼ 이동　 ')+(rows[pos]&&rows[pos].adjust?t('◀ ▶ 값 조절'):t('OK 선택'))+t('　 RETURN 뒤로')+(rows.length>max?'　　'+(pos+1)+' / '+rows.length:'');
 rows.slice(first,first+max).forEach((r,i)=>{
  let node=r.field||document.createElement('div');
  if(!r.field)node.textContent=r[0];
  node.className='row'+(first+i===pos?' on':'');
  node.onclick=()=>{pos=first+i;if(!r.field)choose()};
  box.appendChild(node);
 });
}
const langLabels={DUAL:'한영 함께',KO:'한글만',EN:'영어만'};
function modes(id){
 const en=!!files[id+'-en.json'],ko=!!files[id+'-ko.json'];
 return en&&ko?['DUAL','KO','EN']:ko?['KO']:['EN'];
}
function preferred(id){
 const options=modes(id),saved=get('lang.'+id);
 return options.includes(saved)?saved:options[0];
}
function languages(b,exit){
 const options=modes(b.id),mode=preferred(b.id);
 screen(t('자막 언어'),b.label+(options.length===1?t('\n저장된 자막이 한 언어뿐입니다.'):t('　·　영화별로 기억합니다.')),
 options.map(m=>[(mode===m?'✓  ':'　 ')+t(langLabels[m]),()=>{
  if(options.length>1)put('lang.'+b.id,m);
  if(active===b.id && loaded && (m==='EN'?subtitlesEN.length:m==='KO'?subtitlesKO.length:subtitlesEN.length&&subtitlesKO.length)){
   subtitleMode=m;closePanel();renderSubtitles();return;
  }
  details(b);
 }]),exit,options.indexOf(mode));
}
const offsetText=()=>t('{0}초',(offset>0?'+':'')+offset.toFixed(1));
function playMenu(){playMenuAt(0)}
function playMenuAt(at){
 const options=modes(active),setOffset=(v,row)=>{offset=roundOffset(v);remember();playMenuAt(row)};
 const sync=[t('싱크 보정　·　◀  ')+offsetText()+'  ▶',()=>playMenuAt(1)];
 sync.adjust=d=>setOffset(offset+d,1);
 const clock=syncMode==='MANUAL'?[[t('자막 시계　·　')+(paused?t('멈춤'):t('흐르는 중')),()=>{toggleManualPlay();playMenuAt(6)}]]:[];
 screen(t('재생 메뉴'),currentMovie+t('\n영상을 보면서　◀ ▶ 0.1초　▲ ▼ 1초씩 싱크를 맞출 수 있습니다.'),[
 [t('계속 보기'),closePanel],
 sync,
 [t('싱크 보정 초기화　·　0초로'),()=>setOffset(0,2)],
 [t('자막 언어　·　')+t(langLabels[subtitleMode])+(options.length>1?'':t(' (한 언어만 저장됨)')),()=>{
  if(options.length>1){subtitleMode=options[(options.indexOf(subtitleMode)+1)%options.length];put('lang.'+active,subtitleMode)}
  playMenuAt(3);
 }],
 [t('자막 모양　·　크기, 위치, 배경색'),()=>lookMenu(()=>playMenuAt(4))],
 [t('싱크 방식　·　')+(syncMode==='AUTO'?t('자동 (UB420에 맞춤)'):t('수동 (직접 재생·정지)')),()=>{toggleSyncMode();playMenuAt(5)}]
 ].concat(clock,[
 [t('상태 표시　·　')+(showStatus?t('켜짐'):t('꺼짐')),()=>{showStatus=!showStatus;playMenuAt(6+clock.length)}],
 [t('메인 메뉴로'),home]
 ]),closePanel,at);
}
const STYLE={size:100,bottom:6,color:0,alpha:60};
const COLORS=[['없음',null],['검정','0,0,0'],['회색','70,70,70'],['남색','12,28,72'],['초록','10,60,35'],['자주','80,14,40']];
const LIMITS={size:[60,200,10],bottom:[0,40,2],alpha:[20,100,10]};
function validLook(saved){
 const result=Object.assign({},STYLE);
 for(const k of Object.keys(LIMITS))if(saved[k]>=LIMITS[k][0]&&saved[k]<=LIMITS[k][1])result[k]=Number(saved[k]);
 if(COLORS[saved.color])result.color=Number(saved.color);
 return result;
}
let look=Object.assign({},STYLE);
try{look=validLook(JSON.parse(get('style')||'{}'))}catch(e){}
function applyLook(){
 const rgb=COLORS[look.color][1],sub=el('sub').style;
 sub.fontSize=(2.6*look.size/100).toFixed(2)+'vw';sub.bottom=look.bottom+'%';
 for(const k of ['subtitle-en','subtitle-ko'])el(k).style.backgroundColor=rgb?'rgba('+rgb+','+look.alpha/100+')':'transparent';
}
applyLook();
function lookMenu(exit,at){
 const save=row=>{put('style',JSON.stringify(look));applyLook();lookMenu(exit,row)};
 const item=(label,step)=>{const r=[label,()=>step(1)];r.adjust=d=>step(d>0?1:-1);return r};
 const range=k=>d=>{const [min,max,by]=LIMITS[k];look[k]=Math.max(min,Math.min(max,look[k]+d*by));save({size:0,bottom:1,alpha:3}[k])};
 screen(t('자막 모양'),t('견본 자막을 보면서 조절하세요. 모든 영화에 적용됩니다.'),[
 item(t('크기　·　◀  ')+look.size+'%  ▶',range('size')),
 item(t('위치　·　◀  아래에서 ')+look.bottom+'%  ▶',range('bottom')),
 item(t('배경색　·　◀  ')+t(COLORS[look.color][0])+'  ▶',d=>{look.color=(look.color+d+COLORS.length)%COLORS.length;save(2)}),
 item(t('배경 진하기　·　')+(look.color?'◀  '+look.alpha+'%  ▶':t('배경색을 먼저 고르세요')),d=>{if(look.color)range('alpha')(d)}),
 [t('처음 모양으로 되돌리기'),()=>{look=Object.assign({},STYLE);save(4)}],
 [t('완료'),exit]
 ],exit,at);
 previewSubtitles=true;renderSubtitles();
}
function screen(title,msg,options,exit,at){
 previewSubtitles=cancellable=false;
 menuOpen=true;el('panel').style.display='block';
 el('status').style.visibility='hidden';
 el('panel').querySelector('h1').textContent=title;
 el('msg').textContent=msg;rows=options;pos=at||0;back=exit;paint();
}
function field(label,value,hidden){
 let node=document.createElement('input');node.placeholder=label;node.value=value||'';
 node.type=hidden?'password':'text';node.maxLength=180;
 let row=[label,()=>node.focus()];row.field=node;
 row.val=()=>node.value.trim();return row;
}
function choose(){if(rows[pos])task(rows[pos][1])}
async function task(fn){
 if(busy)return;
 busy=true;const id=++run;
 try{await fn(id)}catch(e){
 if(id===run)screen(t('작업 중단'),t(String(e.message||e)).slice(0,240),[[t('메인 메뉴로'),home],[t('HDMI만 보기 · RETURN으로 복귀'),watch],[t('완전 종료'),quit]],home);
 }finally{if(id===run)busy=false}
}
let cancellable=false;
function wait(msg,cancel){screen(t('자막 준비 중'),msg,[],home);cancellable=!!cancel}
function closePanel(){
 menuOpen=false;el('panel').style.display='none';el('status').style.visibility='visible';renderSubtitles();
}
function quit(){remember();tizen.application.getCurrentApplication().exit()}
function setLanguage(value){ui=value;put('ui',ui);document.documentElement.lang=ui}
async function scan(){
 remember();wait(t('내장 저장소 확인 중'));
 root=await call((ok,no)=>fs().resolve('wgt-private',ok,no,'rw'));
 const all=await call((ok,no)=>root.listFiles(ok,no));
 files={};books=[];let bad=0;
 for(const f of all)if(/^pl-.*\.json$/.test(f.name))files[f.name]=f;
 for(const name of Object.keys(files).filter(n=>n.endsWith('-info.json'))){
  try{let b=await json(files[name]);if(!files[b.id+'-en.json']&&!files[b.id+'-ko.json'])throw Error();books.push(b)}
  catch(e){bad++}
 }
 books.sort((a,b)=>a.label.localeCompare(b.label));
 return bad;
}
const summary=bad=>t('저장된 자막 {0}편',books.length)+'　·　'+(bdConnected?t('UB420 연결됨'):t('UB420 연결 대기'))+(bad?t('　읽기 오류 ')+bad:'');
async function home(){
 const bad=await scan();
 screen(t('메인 메뉴'),summary(bad),[
 [t('자막 선택　·　내장 보관함'),shelf],
 [t('온라인 자막 검색'),searchForm],
 [t('USB 자막 복사　·　USB → 내장 보관함'),usbCopyMenu],
 [t('USB에 백업　·　내장 보관함 → USB'),usbBackupMenu],
 [t('자막 모양　·　크기, 위치, 배경색'),()=>lookMenu(home)],
 [t('HDMI만 보기 · RETURN으로 복귀'),watch],
 [t('연결 설정'),settings],
 ['언어 / Language　·　'+(ui==='ko'?'한국어':'English'),async()=>{setLanguage(ui==='ko'?'en':'ko');await home();pos=7;paint()}],
 [t('완전 종료'),quit]
 ],loaded?closePanel:watch);
}
// Only subtitles already stored in wgt-private are listed here.
async function shelf(){
 const bad=await scan();
 if(!books.length)return screen(t('저장된 자막 없음'),t('온라인 자막 검색 또는 USB 자막 복사로 먼저 자막을 저장하세요.')+(bad?t('\n읽기 오류 ')+bad:''),[[t('메인 메뉴로'),home]],home);
 screen(t('자막 선택'),summary(bad),books.map(b=>[(b.source==='local'?t('[내 파일]  '):'')+b.label+'　'+(files[b.id+'-ko.json']?t(langLabels[preferred(b.id)]):t('영어 · 번역 가능'))+(get('time.'+b.id)?'　'+formatBDTime(+get('time.'+b.id)):''),()=>details(b)]),home,Math.max(0,books.findIndex(b=>b.id===active)));
}
// Import sources are read-only. The private index is committed last.
const BACKUP='PremiereBackup';
async function pickUsb(next,retry){
 wait(t('USB 확인 중'));
 const devices=(await call((ok,no)=>fs().listStorages(ok,no))).filter(d=>d.type==='EXTERNAL'&&d.state==='MOUNTED');
 if(!devices.length)return screen(t('USB 연결 확인'),t('프로젝터에 USB를 연결하고 다시 시도하세요.'),[[t('다시 확인'),retry],[t('메인 메뉴로'),home]],home);
 if(devices.length===1)return next(devices[0]);
 screen(t('USB 선택'),t('사용할 USB를 선택하세요.'),devices.map(d=>[d.label,()=>next(d)]),home);
}
const usbCopyMenu=()=>pickUsb(usbCopy,usbCopyMenu);
const usbBackupMenu=()=>{
 if(!books.length)return screen(t('USB에 백업'),t('백업할 자막이 없습니다.'),[[t('메인 메뉴로'),home]],home);
 return pickUsb(usbBackup,usbBackupMenu);
};
async function usbCopy(d){
 const base=await call((ok,no)=>fs().resolve(d.label,ok,no,'r'));
 const list=await call((ok,no)=>base.listFiles(ok,no));
 const dirs=['Subtitles',BACKUP].map(n=>list.find(f=>f.isDirectory&&f.name.toLowerCase()===n.toLowerCase())).filter(Boolean);
 if(!dirs.length)return screen(t('USB 자막 복사'),t('USB 최상위에 Subtitles 폴더를 만들고 SRT 파일을 넣으세요.\n예시　영화명.en.srt  +  영화명.ko.srt　또는　영화명.srt'),[[t('다시 확인'),usbCopyMenu],[t('메인 메뉴로'),home]],home);
 const again=()=>usbCopy(d);
 const open=(f,exit)=>browseSrt(d.label+'/'+f.name,'USB · '+f.name,exit);
 if(dirs.length===1)return open(dirs[0],home);
 screen(t('USB 자막 복사'),t('복사할 폴더를 선택하세요.'),dirs.map(f=>[f.name+(f.name.toLowerCase()===BACKUP.toLowerCase()?t('　·　백업에서 복원'):t('　·　내 자막')),()=>open(f,again)]),home);
}
function usbBackup(d){
 const again=()=>usbBackup(d);
 screen(t('USB에 백업'),t('자막과 싱크 보정값, 자막 모양을 USB의 {0} 폴더에 저장합니다. 기존 자막은 덮어쓰지 않습니다.',BACKUP),[
 [t('전체 백업　·　{0}편',books.length),id=>backupBooks(books.slice(),d,id,again)]
 ].concat(books.map(b=>[b.label,id=>backupBooks([b],d,id,again)])),home);
}
function srtTime(sec){
 const ms=Math.round(sec*1000),two=n=>String(n).padStart(2,'0');
 return two(Math.floor(ms/3600000))+':'+two(Math.floor(ms/60000)%60)+':'+two(Math.floor(ms/1000)%60)+','+String(ms%1000).padStart(3,'0');
}
// Blank lines would split a cue, so they are dropped from the text.
function toSrt(cues){
 return cues.map(c=>({start:c.start,end:c.end,text:c.text.replace(/[\u0000\ufffd]/g,'').split(/\r?\n/).filter(l=>l.trim()).join('\n')}))
 .filter(c=>c.text).map((c,i)=>(i+1)+'\n'+srtTime(c.start)+' --> '+srtTime(c.end)+'\n'+c.text+'\n').join('\n');
}
// USB file names cannot hold these characters. Full-width twins are used and mapped back on import.
const RESERVED='\\/:*?"<>|',WIDE='＼／：＊？＂＜＞｜';
const fromWide=s=>s.replace(/[＼／：＊？＂＜＞｜]/g,c=>RESERVED[WIDE.indexOf(c)]);
function fileStem(label){
 let chars=Array.from(label.trim().replace(/[\\/:*?"<>|]/g,c=>WIDE[RESERVED.indexOf(c)]).replace(/[\u0000-\u001f]/g,' ').replace(/^[.~]/,'_'));
 while(encodeURIComponent(chars.join('')).replace(/%../g,'x').length>220)chars.pop();
 return chars.join('').trim()||'subtitle';
}
// Offsets and style travel in one JSON file next to the SRT files. Connection details are never included.
const SETTINGS=/^premiere-settings-\d+\.json$/;
const MOVIE_KEYS=['offset','lang','time'];
async function readSettings(list){
 let newest={saved:0,style:null,movies:{}};const found=[];
 for(const f of list)if(f.isFile&&SETTINGS.test(f.name)){
  try{
   const d=await json(f);
   if(!(d.saved>0)||!d.movies||typeof d.movies!=='object')continue;
   found.push(f);if(d.saved>newest.saved)newest=d;
  }catch(e){}
 }
 return {data:newest,found};
}
async function backupSettings(dir,list,stems){
 const {data,found}=await readSettings(list);
 // Keep entries for movies that are not on this device now, so a backup after a reinstall loses nothing.
 const movies=Object.assign({},data.movies);
 for(const [id,stem] of stems){
  const m=Object.assign({},movies[stem]);
  for(const k of MOVIE_KEYS)if(get(k+'.'+id))m[k]=get(k+'.'+id);
  if(Object.keys(m).length)movies[stem]=m;
 }
 const style=get('style')?look:data.style;
 if(found.length===1&&JSON.stringify([data.style,data.movies])===JSON.stringify([style,movies]))return;
 const saved=Math.max(Date.now(),data.saved+1);
 await writeText(dir,'premiere-settings-'+saved+'.json',JSON.stringify({saved,style,movies}));
 for(const f of found)try{await call((ok,no)=>dir.deleteFile(f.fullPath,ok,no))}catch(e){}
}
function restoreSettings(id,m,style){
 if(m){
  const number=v=>v!==''&&isFinite(v);
  if(number(m.offset)&&Math.abs(m.offset)<36000)put('offset.'+id,roundOffset(Number(m.offset)));
  if(['DUAL','KO','EN'].includes(m.lang))put('lang.'+id,m.lang);
  if(number(m.time)&&m.time>=0)put('time.'+id,Number(m.time));
 }
 if(style&&!get('style')){look=validLook(style);put('style',JSON.stringify(look));applyLook()}
}
async function backupBook(b,dir,existing,stems){
 const texts={};
 for(const l of ['en','ko'])if(files[b.id+'-'+l+'.json'])texts[l]=toSrt(await json(files[b.id+'-'+l+'.json']));
 const base=fileStem(b.label);
 for(let n=1;;n++){
  const missing=[];let conflict=false;
  for(const l of Object.keys(texts)){
   const name=base+(n>1?' ('+n+')':'')+'.'+l+'.srt',old=existing.get(stemKey(name));
   if(!old){missing.push([name,texts[l]]);continue}
   let same=false;
   try{same=(await read(old)).replace(/^\uFEFF/,'')===texts[l]}catch(_){}
   if(!same){conflict=true;break}
  }
  if(conflict)continue;
  stems.push([b.id,stemKey(base+(n>1?' ('+n+')':''))]);
  for(const [name,text] of missing)existing.set(stemKey(name),await writeText(dir,name,text));
  return missing.length;
 }
}
async function backupBooks(list,d,id,again){
 wait(t('USB 백업 준비 중'));
 const base=await call((ok,no)=>fs().resolve(d.label,ok,no,'rw'));
 const top=await call((ok,no)=>base.listFiles(ok,no));
 const dir=top.find(f=>f.isDirectory&&f.name.toLowerCase()===BACKUP.toLowerCase())||base.createDirectory(BACKUP);
 const list0=await call((ok,no)=>dir.listFiles(ok,no)),existing=new Map(list0.map(f=>[stemKey(f.name),f]));
 let saved=0,same=0;const fail=[],stems=[];
 for(const b of list){
  if(id!==run)return;
  wait(t('백업 {0} / {1}　{2}\nUSB를 분리하지 마세요.　·　RETURN 중지',saved+same+fail.length+1,list.length,b.label),true);
  try{if(await backupBook(b,dir,existing,stems))saved++;else same++}
  catch(e){fail.push(b.label+' · '+(e.message||e.name||t('쓰기 오류')))}
 }
 if(id!==run)return;
 let note='';
 if(stems.length)try{await backupSettings(dir,list0,stems)}catch(e){note='\n'+t('싱크 보정값과 자막 모양을 저장하지 못했습니다.')+' '+(e.message||e.name||'')}
 if(id!==run)return;
 screen(t('백업 결과'),t('저장 {0}편　이미 백업됨 {1}편　실패 {2}편',saved,same,fail.length)+(fail.length?'\n'+fail[0].slice(0,120):'')+note,[[t('메인 메뉴로'),home],[t('다른 자막 백업'),again]],home);
}
function stemKey(s){return fromWide(s.normalize('NFC')).trim().toLowerCase()}
function groupSrt(list){
 const groups=new Map(),singles=[];
 for(const f of list){
  if(!f.isFile||/^[.~]/.test(f.name)||!/^.+\.srt$/i.test(f.name))continue;
  const raw=f.name.slice(0,-4).trim();
  const m=raw.match(/^(.+)\.(en|eng|ko|kor)$/i);
  const label=fromWide(m?m[1]:raw).trim();
  if(!label)continue;
  const key=stemKey(label);
  if(!m){singles.push({label,key,plain:f});continue}
  const lang=/^en/i.test(m[2])?'en':'ko';
  if(!groups.has(key))groups.set(key,{key,label});
  const g=groups.get(key);
  if(g[lang])g.duplicate=true;
  g[lang]=f;
 }
 return Array.from(groups.values()).concat(singles).sort((a,b)=>a.label.localeCompare(b.label));
}
async function browseSrt(path,title,exit){
 wait(t('SRT 목록을 읽고 있습니다.'));
 let groups;
 try{
  const dir=await call((ok,no)=>fs().resolve(path,ok,no,'r'));
  const list=await call((ok,no)=>dir.listFiles(ok,no));
  groups=groupSrt(list);
  const {data}=await readSettings(list),has=Object.prototype.hasOwnProperty;
  for(const g of groups)if(!g.plain){g.style=data.style;if(has.call(data.movies,g.key))g.saved=data.movies[g.key]}
 }catch(e){
  const hint=t('USB 연결과 폴더를 확인하세요.');
  return screen(title,hint+'\n'+(e.name||t('읽기 오류')),[[t('돌아가기'),exit]],exit);
 }
 if(!groups.length)return screen(title,t('폴더에 SRT 파일이 없습니다. 하위 폴더는 검색하지 않습니다.'),[[t('돌아가기'),exit]],exit);
 const again=()=>browseSrt(path,title,exit);
 const choices=groups.map(g=>[(g.duplicate?t('중복'):g.plain?t('언어 선택'):g.en&&g.ko?t('한영'):g.en?t('영어'):t('한글'))+'　'+g.label,()=>chooseImport(g,again)]);
 const tagged=groups.filter(g=>!g.plain&&!g.duplicate);
 if(tagged.length>1)choices.unshift([t('언어 표시된 자막 일괄 추가　·　{0}편',tagged.length),()=>screen(t('일괄 추가'),t('같은 이름의 기존 항목은 건너뜁니다. 언어 미표시 파일은 개별 선택하세요.'),[[t('가져오기'),()=>bulkImport(tagged,again)],[t('돌아가기'),again]],again)]);
 screen(title,t('선택하면 내장 보관함에 복사합니다. 원본은 그대로 유지됩니다.'),choices,exit);
}
function chooseImport(g,again){
 if(g.duplicate)return screen(t('파일 이름 중복'),t('같은 작품에 한 언어의 파일이 두 개 이상입니다. 파일명을 구분하세요.'),[[t('돌아가기'),again]],again);
 if(g.plain)return screen(t('자막 언어 선택'),g.plain.name,['ko','en'].map(lang=>[lang==='ko'?t('한글'):t('영어'),()=>chooseImport({label:g.label,key:g.key,[lang]:g.plain},again)]),again);
 const matches=books.filter(b=>stemKey(b.label)===g.key);
 if(!matches.length)return storeGroup(g);
 const b=matches[0];
 const choices=[[t('기존 항목 열기'),()=>details(b)]];
 const missing=['en','ko'].find(l=>g[l]&&!files[b.id+'-'+l+'.json']);
 if(missing)choices.push([missing==='en'?t('영어 자막만 기존 항목에 추가'):t('한글 자막만 기존 항목에 추가'),()=>storeGroup({[missing]:g[missing]},b)]);
 let n=2;
 while(books.some(x=>stemKey(x.label)===g.key+' ('+n+')'))n++;
 choices.push([t('별도 사본으로 저장'),()=>storeGroup({...g,label:g.label+' ('+n+')'})],[t('취소'),again]);
 screen(t('같은 이름이 있습니다'),g.label+t('\n기존 자막은 덮어쓰지 않습니다.'),choices,again);
}
async function localCues(f){
 if(f.fileSize>5000000)throw Error(t('5MB 이하 SRT를 사용하세요.'));
 let raw=await read(f);
 if(/[\u0000\ufffd]/.test(raw))throw Error(t('UTF-8로 변환하세요. {0}',f.name));
 const all=parseSRT(raw),cues=all.filter(x=>x.text.trim());
 if(!cues.length||all.length!==(raw.match(/^[ \t]*\d+:\d+:\d+[,.]\d+\s*-->/gm)||[]).length)throw Error(t('자막 시간 형식 확인 · {0}',f.name));
 return cues;
}
async function storeGroup(g,existing,quiet=false){
 if(!quiet)wait(t('내장 보관함에 저장 중'));
 let id='pl-local-'+Date.now();
 while(Object.keys(files).some(n=>n.startsWith(id+'-')))id+='x';
 const b=existing||{id,label:g.label,source:'local'};
 const pending=[],created=[];
 for(const l of ['en','ko']){
  if(!g[l])continue;
  const name=b.id+'-'+l+'.json';
  if(files[name])throw Error(t('이미 저장된 언어입니다.'));
  pending.push([name,await localCues(g[l])]);
 }
 if(!existing)pending.push([b.id+'-info.json',b]);
 try{
  for(const [name,value] of pending){await write(name,value);created.push(name)}
 }catch(e){
  for(const name of created){try{await remove(files[name]);delete files[name]}catch(_){}}
  throw e;
 }
 if(!existing){books.push(b);try{restoreSettings(b.id,g.saved,g.style)}catch(e){}}
 if(!quiet)details(b,t(SAVED));
}
async function bulkImport(groups,again){
 let success=0,skip=0,fail=[];
 for(const g of groups){
  if(books.some(b=>stemKey(b.label)===g.key)){skip++;continue}
  wait((success+skip+fail.length+1)+' / '+groups.length+'　'+g.label);
  try{await storeGroup(g,null,true);success++}catch(e){fail.push(g.label+' · '+(e.message||t('읽기 오류')))}
 }
 screen(t('가져오기 결과'),t('저장 {0}편　기존 {1}편　실패 {2}편',success,skip,fail.length)+(fail.length?'\n'+fail[0].slice(0,90):''),[[t('자막 선택으로'),shelf],[t('다른 파일 가져오기'),again]],home);
}
const RELAY=LOCAL.relay||'';
function settings(){
 screen(t('연결 설정'),get('host')&&get('token')?t('온라인 자막 검색이 연결되어 있습니다.'):t('온라인 자막 검색을 쓰려면 먼저 연결하세요.'),[
 [t('휴대폰으로 연결　·　QR'),pairPhone],[t('직접 입력　·　UB420 IP 변경'),manualSettings],[t('돌아가기'),home]],home);
}
function pairPhone(){
 if(!RELAY)throw Error(t('local.js에 Worker 주소(relay)를 넣고 다시 빌드하세요. 직접 입력도 쓸 수 있습니다.'));
 const code=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>('0'+n.toString(16)).slice(-2)).join('');
 const show=msg=>{
  screen(t('휴대폰으로 연결'),msg,[[t('휴대폰에서 승인했습니다'),async()=>{
   el('msg').textContent=t('확인 중…');
   let d;
   try{d=await api({code},RELAY+'/pair','')}
   catch(e){return show(t(String(e.message||e))+t('\n휴대폰에 승인 완료가 보이면 1분쯤 뒤 다시 누르세요.'))}
   put('host',RELAY);put('token',d.token);
   screen(t('연결 완료'),t('이제 온라인 자막을 검색할 수 있습니다.'),[[t('온라인 자막 검색'),searchForm],[t('메인 메뉴로'),home]],home);
  }],[t('돌아가기'),settings]],settings);
  el('msg').appendChild(drawQr(RELAY+'/pair#'+code));
 };
 show(t('1. 휴대폰 카메라로 QR을 찍습니다.\n2. 개인 연결 코드를 붙여넣고 승인합니다.\n3. 프로젝터에서 OK를 누릅니다.'));
}
function drawQr(text){
 const m=qrMatrix(text),cell=8,canvas=document.createElement('canvas');
 canvas.width=canvas.height=(m.length+8)*cell;
 const g=canvas.getContext('2d');
 g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);g.fillStyle='#000';
 m.forEach((row,y)=>row.forEach((on,x)=>{if(on)g.fillRect((x+4)*cell,(y+4)*cell,cell,cell)}));
 return canvas;
}
// Fixed QR version 5-L, mask 0: one block, up to 106 bytes of ASCII.
function qrMatrix(text){
 if(text.length>106)throw Error(t('QR 길이 초과'));
 const N=37,DATA=108,EC=26,bits=[],m=[],used=[];
 const add=(v,n)=>{for(let i=n-1;i>=0;i--)bits.push(v>>i&1)};
 add(4,4);add(text.length,8);for(const c of text)add(c.charCodeAt(0),8);add(0,4);
 const data=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(''),2));
 for(let p=0xec;data.length<DATA;p^=0xec^0x11)data.push(p);
 const mul=(a,b)=>{let r=0;for(;b;b>>=1){if(b&1)r^=a;a=a<<1^(a&128?0x11d:0)}return r};
 let gen=[1];
 for(let i=0,root=1;i<EC;i++,root=mul(root,2)){
  const next=gen.concat(0);gen.forEach((v,j)=>{next[j+1]^=mul(v,root)});gen=next;
 }
 const rem=data.concat(Array(EC).fill(0));
 for(let i=0;i<DATA;i++){const f=rem[i];gen.forEach((v,j)=>{rem[i+j]^=mul(v,f)})}
 const all=data.concat(rem.slice(DATA));
 for(let y=0;y<N;y++){m.push(Array(N).fill(0));used.push(Array(N).fill(false))}
 const set=(x,y,v)=>{if(x>=0&&y>=0&&x<N&&y<N){m[y][x]=v?1:0;used[y][x]=true}};
 for(let i=0;i<N;i++){set(i,6,i%2===0);set(6,i,i%2===0)}
 const square=(cx,cy,r,off)=>{for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)set(cx+x,cy+y,!off.includes(Math.max(Math.abs(x),Math.abs(y))))};
 square(3,3,4,[2,4]);square(N-4,3,4,[2,4]);square(3,N-4,4,[2,4]);square(30,30,2,[1]);
 const format=0b111011111000100;
 for(let i=0;i<15;i++){
  const v=format>>i&1;
  if(i<6)set(8,i,v);else if(i<8)set(8,i+1,v);else if(i===8)set(7,8,v);else set(14-i,8,v);
  if(i<8)set(N-1-i,8,v);else set(8,N-15+i,v);
 }
 set(8,N-8,1);
 let k=0;
 for(let right=N-1,up=true;right>0;right-=2,up=!up){
  if(right===6)right--;
  for(let i=0;i<N;i++){
   const y=up?N-1-i:i;
   for(let x=right;x>right-2;x--)if(!used[y][x]){
    const bit=k<all.length*8?all[k>>3]>>(7-k%8)&1:0;k++;
    m[y][x]=bit^((x+y)%2===0?1:0);
   }
  }
 }
 return m;
}
function manualSettings(){
 let host=field('https://…workers.dev',get('host')||RELAY),token=field(t('개인 연결 코드'),get('token'),true),ip=field('Panasonic IPv4',get('ip')||BD_URL.split('/')[2]);
 screen(t('직접 입력'),t('중계 주소 · 개인 연결 코드 · UB420 IP 순서입니다.\nAPI 키를 입력하지 마세요. 연결 코드는 이 앱에 저장됩니다.'),[host,token,ip,[t('저장'),()=>{
 let url=host.val().replace(/\/$/,'');
 if(url&&(!/^https:\/\/[a-z0-9.-]+$/i.test(url)||token.val()&&token.val().length<24))throw Error(t('HTTPS 주소와 24자 이상 연결 코드 확인'));
 if(!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip.val())||ip.val().split('.').some(n=>+n>255))throw Error(t('IP 주소 확인'));
 put('host',url);put('token',token.val());put('ip',ip.val());setIP();return home();
 }]],settings);
}
function setIP(){if(get('ip'))BD_URL='http://'+get('ip')+'/WAN/dvdr/dvdr_ctrl.cgi'}
setIP();
function api(payload,url=get('host')+'/',token=get('token')){
 return call((ok,no)=>{
 let x=request=new XMLHttpRequest();x.open('POST',url);x.timeout=110000;
 x.setRequestHeader('Content-Type','application/json');x.setRequestHeader('Authorization','Bearer '+token);
 x.onload=()=>{try{let d=JSON.parse(x.responseText);if(x.status!==200)throw Error(d.error||x.status);ok(d)}catch(e){no(e)}};
 x.onerror=x.ontimeout=x.onabort=()=>no(Error(t('중계 연결 실패 또는 시간 초과')));x.send(JSON.stringify(payload));
 });
}
function searchForm(){
 if(!get('host')||!get('token'))return settings();
 let title=field(t('영어 제목 예: The Sting')),year=field(t('개봉 연도 예: 1973')),cut=field(t('선택 사항 · 판본 예: Extended'));
 screen(t('자막 검색'),t('제목 · 연도 · 판본을 입력하세요.'),[title,year,cut,[t('검색'),async()=>{
 let q={title:title.val(),year:year.val(),cut:cut.val()},label=(q.title+' ('+q.year+') '+q.cut).trim();
 if(!q.title||!/^\d{4}$/.test(q.year))throw Error(t('제목과 연도 확인'));
 let b=books.find(a=>stemKey(a.label)===stemKey(label));
 if(b)return details(b);
 wait(t('한글과 영어 자막을 찾고 있습니다.'));
 let res=await api({op:'search',q});
 if(!res.en.length&&!res.ko.length)throw Error(t('일치하는 자막 없음. 영어 원제와 판본을 확인하세요.'));
 b={label,id:'pl-'+Date.now(),q};
 function pick(lang){
 let list=res[lang],next=()=>lang==='en'?pick('ko'):download(b);
 if(!list.length)return next();
 let choices=list.map(item=>[item.name,()=>{b[lang]=item;return next()}]);
 if(lang==='ko'&&b.en)choices.push([t('영어만 저장 후 번역 선택'),()=>{delete b.ko;return next()}]);
 screen(lang==='en'?t('영어 판본 선택'):t('한글 판본 선택'),label+t(' · Blu-ray 우선'),choices,home);
 }
 return pick('en');
 }]],home);
}
async function download(b){
 for(let lang of ['en','ko'])if(b[lang]&&!files[b.id+'-'+lang+'.json']){
  wait(t('{0} 자막 다운로드 중',lang.toUpperCase()));
  let r=await api({op:'download',id:b[lang].id,lang});
  let lines=parseSRT(r.srt);
  if(!lines.length)throw Error(t('SRT 형식 확인 필요'));
  await write(b.id+'-'+lang+'.json',lines);
  if(!files[b.id+'-info.json'])await write(b.id+'-info.json',b);
 }
 return details(b,t(SAVED));
}
const SAVED='내장 보관함에 저장했습니다. 다음부터 자막 선택에서 바로 쓸 수 있습니다.';
function details(b,note){
 let ko=!!files[b.id+'-ko.json'],en=!!files[b.id+'-en.json'];
 let opts=[[t('재생 시간에 맞춰 자막 표시'),async()=>{
 let a=en?await json(files[b.id+'-en.json']):[],k=ko?await json(files[b.id+'-ko.json']):[];
 remember();active=b.id;subtitlesEN=a;subtitlesKO=k;offset=Number(get('offset.'+active))||0;
 currentMovie=b.label;subtitleMode=preferred(b.id);syncMode='AUTO';loaded=true;loadStatus=currentMovie;closePanel();
 }]];
 opts.push([t('자막 언어　·　')+t(langLabels[preferred(b.id)]),()=>languages(b,()=>details(b))]);
 if(!ko&&b.ko)opts.push([t('한글 다운로드 다시 시도'),()=>download(b)]);
 if(!ko&&en)opts.push([t('영어 → 한국어 번역 / 이어서 하기'),()=>screen(t('유료 번역 확인'),t('영어 자막을 중계 서비스와 OpenAI에 보냅니다. API 비용이 발생합니다.'),[[t('취소'),()=>details(b)],[t('동의하고 번역'),id=>translateBook(b,id)]],()=>details(b))]);
 opts.push([t('보관함에서 삭제'),()=>screen(t('삭제할까요?'),b.label,[[t('취소'),()=>details(b)],[t('자막과 기록 삭제'),async()=>{
 if(active===b.id){active='';loaded=false}
 for(const f of Object.values(files))if(f.name.startsWith(b.id+'-'))await remove(f);
 localStorage.removeItem('pl.lang.'+b.id);localStorage.removeItem('pl.offset.'+b.id);localStorage.removeItem('pl.time.'+b.id);return shelf()
 }]],()=>details(b))]);
 screen(b.label,t('보정 {0}초',get('offset.'+b.id)||0)+'　·　'+(en?'EN ':'')+(ko?'KO':t('한글 없음'))+(note?'\n'+note:''),opts,shelf);
}
async function translateBook(b,id){
 let src=await json(files[b.id+'-en.json']),out=[];
 for(let i=0;i<src.length;i+=32){
  if(id!==run)return;
  wait(t('번역 {0} / {1}　·　RETURN 중지',i,src.length),true);
  let name=b.id+'-part'+i+'.json',part=src.slice(i,i+32);
  let result=files[name]?await json(files[name]):await api({op:'translate',lines:part.map(x=>x.text),context:out.slice(-2).map(x=>x.text)});
  if(id!==run)return;
  if(result.lines.length!==part.length||result.lines.some(s=>!s.trim()))throw Error(t('번역 개수 오류'));
  if(!files[name])await write(name,result);
  part.forEach((cue,j)=>out.push({start:cue.start,end:cue.end,text:result.lines[j]}));
 }
 if(id!==run)return;
 await write(b.id+'-ko.json',out);
 for(let f of Object.values(files))if(f.name.startsWith(b.id+'-part'))await remove(f);
 details(b);
}
document.addEventListener('keydown',e=>{
 const n=e.keyCode,ret=n===10009||n===27;
 if(videoOnly){
  if(ret&&!e.repeat){e.preventDefault();resumeLibrary()}
  return;
 }
 if(e.target.tagName==='INPUT'){
  if(ret||n===13||n===65376||n===65385||n===38||n===40){e.preventDefault();e.target.blur();if(n===40||n===38){pos=(pos+(n===40?1:-1)+rows.length)%rows.length;paint()}}
  return;
 }
 if(!menuOpen&&!ret){
  if(!loaded)return;
  if(n===13){e.preventDefault();if(!e.repeat)task(playMenu);return}
  playerKey(e);return;
 }
 e.preventDefault();
 if(busy){if(ret&&cancellable){run++;busy=false;if(request)request.abort();task(home)}return}
 if(ret){task(menuOpen?(back||home):loaded?playMenu:home);return}
 if(!rows.length)return;
 if((n===37||n===39)&&rows[pos].adjust){rows[pos].adjust(n===39?0.1:-0.1);return}
 if(n===13)choose();
 if(n===38||n===40){pos=(pos+(n===40?1:-1)+rows.length)%rows.length;paint()}
});
let drawTimer,saveTimer;
function watch(){
 remember();videoOnly=true;
 clearInterval(drawTimer);clearInterval(saveTimer);
 clearTimeout(pollTimer);pollTimer=null;
 if(playerRequest){const req=playerRequest;playerRequest=null;req.abort()}
 bdConnected=false;menuOpen=false;
 ['panel','sub','status'].forEach(k=>el(k).style.display='none');
 el('subtitle-en').textContent=el('subtitle-ko').textContent='';
}
function resumeLibrary(){
 if(!videoOnly)return;
 videoOnly=false;el('sub').style.display='block';
 if(syncReady)pollBluRay();
 startSubtitleEngine();
}
function startSubtitleEngine(){
 drawTimer=setInterval(renderSubtitles,subtitleInterval);
 saveTimer=setInterval(remember,10000);
 task(home);
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()});
document.documentElement.lang=ui;
el('panel').querySelector('h1').textContent=t('메인 메뉴');el('msg').textContent=t('시작 중…');paint();
