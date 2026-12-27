// Mock tests for the TV app. Run from this folder: node test-tv.cjs
const vm=require('node:vm'),{readFileSync}=require('node:fs'),assert=require('node:assert/strict');
const SRT=t=>'1\n00:00:01,000 --> 00:00:03,500\n'+t+'\n';
// disk maps a full path to text, or to null for a directory. store is localStorage.
function make(disk,store={},usb=true,language='ko-KR'){
 const elements={};
 const node=()=>({tagName:'DIV',style:{},kids:{},appendChild(){},focus(){},blur(){},getContext:()=>({fillRect(){}}),querySelector(q){return this.kids[q]??=node()}});
 const localStorage={getItem:k=>store[k]??null,setItem(k,v){store[k]=String(v)},removeItem(k){delete store[k]}};
 const listeners={};
 const document={documentElement:{},createElement:node,addEventListener(n,f){listeners[n]=f},getElementById:k=>elements[k]??=node()};
 const modes=[];
 function file(path,mode){
  const guard=()=>{if(mode==='r')throw Error('read only: '+path)};
  return {name:path.split('/').pop(),fullPath:path,isFile:disk[path]!==null,isDirectory:disk[path]===null,fileSize:(disk[path]||'').length,
   listFiles(ok){ok(Object.keys(disk).filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).map(p=>file(p,mode)))},
   createFile(n){guard();const p=path+'/'+n;if(p in disk)throw Error('exists');assert.ok(!/[\\/:*?"<>|]/.test(n),n);disk[p]='';return file(p,mode)},
   createDirectory(n){guard();const p=path+'/'+n;if(p in disk)throw Error('exists');disk[p]=null;return file(p,mode)},
   deleteFile(p,ok){guard();delete disk[p];ok()},
   openStream(m,ok){guard();ok({write(s){if(disk.full&&path.startsWith('usb1'))throw Error('USB full');disk[path]=s},close(){}})},
   readAsText(ok){ok(disk[path])}};
 }
 const tizen={tvwindow:{show(){}},filesystem:{
  resolve(p,ok,no,mode){modes.push([p,mode]);disk[p]===null?ok(file(p,mode)):no(Error('NotFound '+p))},
  listStorages(ok){ok([{label:'wgt-private',type:'INTERNAL',state:'MOUNTED'}].concat(usb?[{label:'usb1',type:'EXTERNAL',state:'MOUNTED'}]:[]))}}};
 const c=vm.createContext({console,navigator:{language},crypto:globalThis.crypto,document,localStorage,tizen,setInterval,clearInterval,setTimeout,clearTimeout});c.window=c;c.PL_LOCAL={relay:'https://example.workers.dev',playerIp:'192.0.2.1'};
 for(const p of ['TV/lang.js','TV/player.js','TV/library.js'])vm.runInContext(readFileSync(p,'utf8'),c);
 const go=s=>vm.runInContext(s,c);
 return {c,go,modes,
  title:()=>elements.panel.kids.h1.textContent,msg:()=>elements.msg.textContent,rows:()=>go('rows.map(r=>r[0])'),
  key:n=>listeners.keydown({keyCode:n,target:{tagName:'DIV'},preventDefault(){}}),
  async pick(t){const i=this.rows().findIndex(r=>r.includes(t));assert.ok(i>=0,t+' not in '+this.rows());await go('task(rows['+i+'][1])')}};
}
const base=()=>({'wgt-private':null,usb1:null});
const tests={
 async 'menu and empty shelf'(){
  const t=make(base());await t.go('task(home)');
  assert.deepEqual(Array.from(t.rows().slice(0,4),r=>r.split('　')[0]),['자막 선택','온라인 자막 검색','USB 자막 복사','USB에 백업']);
  await t.pick('자막 선택');assert.equal(t.title(),'저장된 자막 없음');
  await t.go('task(home)');await t.pick('USB에 백업');assert.match(t.msg(),/없습니다/);
 },
 async 'online download is stored, translated and played'(){
  const disk=base(),store={};let t=make(disk,store);
  await t.go(`(async()=>{await home();count=0;api=async x=>{if(x.op==='download')return {srt:Array.from({length:34},(_,i)=>(i+1)+'\\n00:00:01,000 --> 00:00:03,000\\nTest').join('\\n\\n')};
   count++;if(count===2)throw Error('interrupt');return {lines:x.lines.map(()=>'안녕')}};
   await download({id:'pl-123',label:'Test',en:{id:1}})})()`);
  assert.match(t.msg(),/저장했습니다/);
  await t.go('task(shelf)');assert.equal(t.rows().length,1);
  await assert.rejects(t.go('translateBook(books[0],run)'),/interrupt/);
  await t.go('translateBook(books[0],run)');assert.equal(t.go('count'),3);
  await t.go('rows[0][1]()');t.go('offset=0.7;remember()');
  t=make(disk,store);await t.go('task(home)');await t.pick('자막 선택');await t.pick('Test');await t.pick('재생 시간');
  t.go('bdConnected=true;bdTime=2;bdState=2;renderSubtitles()');
  assert.equal(t.go('offset'),0.7);assert.equal(t.go("el('subtitle-ko').textContent"),'안녕');
 },
 async 'USB copy, shelf keys, delete'(){
  const disk={...base(),'usb1/Subtitles':null,'usb1/Subtitles/A.en.srt':SRT('Hi')+'\n2\n00:00:04,000 --> 00:00:05,000\n\n\n3\n00:00:06,000 --> 00:00:07,000\nBye\n','usb1/Subtitles/A.ko.srt':SRT('안녕'),'usb1/Subtitles/B.srt':SRT('비')};
  const t=make(disk);await t.go('task(home)');await t.pick('USB 자막 복사');
  assert.equal(t.rows().length,2);await t.pick('한영');assert.match(t.msg(),/저장했습니다/);
  assert.equal(t.go('books.length'),1);
  assert.ok(t.modes.filter(m=>m[0].startsWith('usb1')).every(m=>m[1]==='r'));
  for(const k of Object.keys(disk))if(k.startsWith('usb1/Subtitles/'))delete disk[k];
  await t.go('task(shelf)');assert.equal(t.title(),'자막 선택');
  t.key(37);t.key(39);assert.equal(t.title(),'자막 선택');
  await t.pick('A');await t.pick('재생 시간');assert.equal(t.go('subtitlesEN.length'),2);
  await t.go('task(shelf)');await t.pick('A');await t.pick('삭제');await t.pick('자막과 기록 삭제');
  assert.equal(t.title(),'저장된 자막 없음');
 },
 async 'backup and restore round trip'(){
  const disk=base(),store={};const t=make(disk,store);await t.go('task(home)');
  await t.go(`(async()=>{for(const [id,label] of [['pl-1','What? 1/2: "X"'],['pl-2','나의 영화']]){
   await write(id+'-en.json',[{start:1.001,end:3.5,text:'a\\n\\nb'},{start:3661.25,end:3662,text:'c'}]);
   await write(id+'-ko.json',[{start:1,end:2,text:'가'}]);await write(id+'-info.json',{id,label})}})()`);
  const all=async()=>{await t.go('task(home)');await t.pick('USB에 백업');await t.pick('전체 백업')};
  await all();assert.match(t.msg(),/저장 2편.*실패 0편/);
  const made=Object.keys(disk).filter(k=>k.startsWith('usb1/PremiereBackup/')&&k.endsWith('.srt'));assert.equal(made.length,4);
  assert.equal(disk['usb1/PremiereBackup/나의 영화.en.srt'],'1\n00:00:01,001 --> 00:00:03,500\na\nb\n\n2\n01:01:01,250 --> 01:01:02,000\nc\n');
  await all();assert.match(t.msg(),/이미 백업됨 2편/);
  disk['usb1/PremiereBackup/나의 영화.ko.srt']='changed';
  await all();assert.equal(disk['usb1/PremiereBackup/나의 영화.ko.srt'],'changed');
  assert.ok('usb1/PremiereBackup/나의 영화 (2).ko.srt' in disk&&'usb1/PremiereBackup/나의 영화 (2).en.srt' in disk);
  await t.go('task(home)');await t.pick('USB 자막 복사');await t.pick('What?');assert.equal(t.title(),'같은 이름이 있습니다');
  for(const k of Object.keys(disk))if(k.startsWith('wgt-private/')||k.includes('나의'))delete disk[k];
  const r=make(disk);await r.go('task(home)');await r.pick('USB 자막 복사');await r.pick('한영');
  assert.equal(r.title(),'What? 1/2: "X"');await r.pick('재생 시간');
  assert.equal(r.go('subtitlesEN[1].start'),3661.25);assert.equal(r.go('subtitlesEN[0].text'),'a\nb');
 },
 async 'settings travel with the backup'(){
  const disk=base(),store={'pl.token':'SECRET'.repeat(6),'pl.host':'https://h.example','pl.ip':'192.0.2.9'};let t=make(disk,store);await t.go('task(home)');
  await t.go(`(async()=>{for(const [id,label] of [['pl-1','Q? 1'],['pl-2','B']]){for(const l of ['en','ko'])await write(id+'-'+l+'.json',[{start:1,end:2,text:l+id}]);await write(id+'-info.json',{id,label})}})()`);
  Object.assign(store,{'pl.offset.pl-1':'-1.5','pl.lang.pl-1':'KO','pl.time.pl-1':'125','pl.offset.pl-2':'0.4'});
  t.go("look.size=140;look.color=2;put('style',JSON.stringify(look))");
  const all=async a=>{await a.go('task(home)');await a.pick('USB에 백업');await a.pick('전체 백업');assert.match(a.msg(),/실패 0편$/)};
  const jsons=()=>Object.keys(disk).filter(k=>/premiere-settings-\d+\.json$/.test(k));
  await all(t);assert.equal(jsons().length,1);const first=jsons()[0],text=disk[first];
  for(const s of ['SECRET','h.example','192.0.2.9'])assert.ok(!text.includes(s));
  await all(t);assert.equal(jsons()[0],first);
  store['pl.offset.pl-2']='0.9';await all(t);assert.equal(jsons().length,1);assert.notEqual(jsons()[0],first);
  // reinstall, restore one movie, then back up again: the other movie's entry must survive
  for(const k of Object.keys(disk))if(k.startsWith('wgt-private/'))delete disk[k];
  const fresh={};t=make(disk,fresh);await t.go('task(home)');await t.pick('USB 자막 복사');await t.pick('Q? 1');
  const id=t.go("books[0].id");assert.equal(fresh['pl.offset.'+id],'-1.5');assert.equal(fresh['pl.lang.'+id],'KO');assert.equal(fresh['pl.time.'+id],'125');
  assert.equal(t.go('look.size'),140);assert.equal(t.go("el('sub').style.fontSize"),'3.64vw');
  await t.pick('재생 시간');assert.equal(t.go('offset'),-1.5);
  await all(t);assert.equal(JSON.parse(disk[jsons()[0]]).movies.b.offset,'0.9');
  // a style chosen on this device wins, and broken or hostile files are ignored
  const mine={'pl.style':'{"size":80}'},d2={...base(),'usb1/PremiereBackup':null,'usb1/PremiereBackup/B.ko.srt':SRT('x'),
   'usb1/PremiereBackup/premiere-settings-1.json':'{broken','usb1/PremiereBackup/premiere-settings-2.json':JSON.stringify({saved:2,style:{size:150},movies:{b:{offset:'abc',lang:'toString',time:-4}}})};
  const u=make(d2,mine);await u.go('task(home)');await u.pick('USB 자막 복사');await u.pick('B');assert.equal(u.go('look.size'),80);
  assert.deepEqual(Object.keys(mine).filter(k=>/offset|time|lang/.test(k)),[]);
 },
 async 'backup failures'(){
  const disk={...base(),full:'1'},store={};const t=make(disk,store);await t.go('task(home)');
  await t.go("(async()=>{await write('pl-1-ko.json',[{start:1,end:2,text:'x'}]);await write('pl-1-info.json',{id:'pl-1',label:'A'})})()");
  await t.go('task(home)');await t.pick('USB에 백업');await t.pick('전체');
  assert.match(t.msg(),/실패 1편[\s\S]*USB full/);assert.ok(!('usb1/PremiereBackup/A.ko.srt' in disk));
  delete disk.full;await t.go('task(home)');await t.pick('USB에 백업');await t.pick('전체');
  disk.full='1';store['pl.offset.pl-1']='2';await t.go('task(home)');await t.pick('USB에 백업');await t.pick('전체');
  assert.match(t.msg(),/이미 백업됨 1편　실패 0편\n싱크 보정값과 자막 모양을 저장하지 못했습니다/);const kept=Object.keys(disk).filter(k=>k.includes('premiere-settings'));assert.equal(kept.length,1);assert.deepEqual(JSON.parse(disk[kept[0]]).movies,{});
  const n=make(disk,{},false);await n.go('task(home)');await n.pick('USB에 백업');assert.equal(n.title(),'USB 연결 확인');
 },
 async 'playback menu'(){
  const store={},t=make(base(),store);await t.go('task(home)');
  await t.go("(async()=>{for(const l of ['en','ko'])await write('pl-1-'+l+'.json',[{start:1,end:2,text:l}]);const b={id:'pl-1',label:'A'};await write('pl-1-info.json',b);details(b)})()");
  await t.pick('재생 시간');const tick=()=>new Promise(r=>setTimeout(r,5));
  t.key(39);t.key(39);t.key(39);assert.equal(t.go('offset'),0.3);
  for(const k of [403,404,405])t.key(k);
  assert.equal(t.go('offset'),0.3);assert.equal(t.go('subtitleMode'),'DUAL');assert.equal(t.go('showStatus'),false);
  t.key(10009);await tick();assert.equal(t.title(),'재생 메뉴');assert.match(t.rows()[1],/\+0\.3초/);
  t.key(39);assert.equal(t.go('offset'),0.3);
  t.key(40);t.key(39);assert.match(t.rows()[1],/\+0\.4초/);t.key(37);t.key(37);assert.match(t.rows()[1],/\+0\.2초/);
  assert.equal(store['pl.offset.pl-1'],'0.2');
  await t.pick('초기화');assert.match(t.rows()[1],/ 0\.0초/);assert.equal(store['pl.offset.pl-1'],'0');
  await t.pick('자막 언어');assert.match(t.rows()[3],/한글만/);assert.equal(store['pl.lang.pl-1'],'KO');
  await t.pick('상태 표시');assert.match(t.rows()[6],/켜짐/);assert.equal(t.go('pos'),6);
  assert.ok(!t.rows().some(r=>r.includes('자막 시계')));
  await t.pick('싱크 방식');assert.equal(t.go('syncMode'),'MANUAL');assert.match(t.rows()[6],/자막 시계.*멈춤/);
  await t.pick('자막 시계');assert.match(t.rows()[6],/흐르는 중/);assert.equal(t.rows().length,9);
  await t.pick('상태 표시');assert.equal(t.go('pos'),7);
  await t.pick('싱크 방식');assert.equal(t.go('syncMode'),'AUTO');assert.equal(t.rows().length,8);
  t.key(10009);await tick();assert.equal(t.go('menuOpen'),false);
  t.key(13);await tick();assert.equal(t.title(),'재생 메뉴');assert.equal(t.go('syncMode'),'AUTO');await t.pick('메인 메뉴로');assert.equal(t.title(),'메인 메뉴');
 },
 async 'subtitle look'(){
  const store={},t=make(base(),store),tick=()=>new Promise(r=>setTimeout(r,5));
  const css=(id,k)=>t.go("el('"+id+"').style."+k),ko=()=>t.go("el('subtitle-ko').textContent");
  assert.equal(css('sub','bottom'),'6%');assert.equal(css('subtitle-ko','backgroundColor'),'transparent');
  await t.go('task(home)');await t.pick('자막 모양');assert.match(ko(),/미리보기/);
  t.key(39);t.key(39);assert.match(t.rows()[0],/120%/);assert.equal(css('sub','fontSize'),'3.12vw');
  t.key(40);t.key(39);assert.equal(css('sub','bottom'),'8%');
  t.key(40);t.key(40);t.key(39);assert.match(t.rows()[3],/먼저/);
  t.key(38);t.key(39);assert.equal(css('subtitle-ko','backgroundColor'),'rgba(0,0,0,0.6)');
  t.key(40);t.key(37);assert.equal(css('subtitle-en','backgroundColor'),'rgba(0,0,0,0.5)');
  for(let i=0;i<30;i++)t.key(39);assert.match(t.rows()[3],/100%/);
  t.key(10009);await tick();assert.equal(t.title(),'메인 메뉴');t.go('renderSubtitles()');assert.equal(ko(),'');
  const again=make(base(),store);assert.equal(again.go("el('sub').style.bottom"),'8%');assert.equal(again.go('look.color'),1);
  await again.go('task(home)');await again.pick('자막 모양');await again.pick('되돌리기');
  assert.equal(again.go("el('sub').style.fontSize"),'2.60vw');assert.equal(again.go('look.color'),0);
  for(const bad of ['{oops','{"size":9999,"color":77,"bottom":"x"}'])assert.equal(make(base(),{'pl.style':bad}).go('look.size+look.color+look.bottom'),106);
 },
 async 'every message has an English version'(){
  const c=make(base()),src=readFileSync('TV/library.js','utf8');let n=0;
  for(const m of src.matchAll(/'(?:[^'\\\n]|\\.)*'/g)){
   if(!/[가-힣]/.test(m[0])||m[0]==="'한국어'"||m[0].startsWith("'언어 / Language"))continue;
   const ko=c.go(m[0]),en=c.go('EN['+m[0]+']');n++;
   assert.ok(en,'missing: '+ko);assert.ok(!/[가-힣]/.test(en),en);
   assert.deepEqual((en.match(/\{\d\}/g)||[]).sort(),(ko.match(/\{\d\}/g)||[]).sort(),ko);
  }
  assert.ok(n>100);
  for(const m of readFileSync('worker.mjs','utf8').matchAll(/(?:check\([^\n]*?,|error:)'([^'\n]*[가-힣][^'\n]*)'/g))if(m[1]!=='QR을 다시 찍어 주세요.')assert.ok(c.go('EN['+JSON.stringify(m[1])+']'),m[1]);
 },
 async 'English menus'(){
  const store={},disk={...base(),'usb1/Subtitles':null,'usb1/Subtitles/A.en.srt':SRT('Hi'),'usb1/Subtitles/A.ko.srt':SRT('Yo'),'usb1/Subtitles/B.srt':SRT('Yo')};
  const t=make(disk,store,true,'en-US');
  const clean=()=>{const s=[t.title(),t.msg(),...t.rows(),t.go("el('panel').querySelector('footer').textContent")].join('|').replace('언어 / Language','');assert.ok(!/[가-힣]/.test(s),s)};
  await t.go('task(home)');clean();
  for(const p of [['Copy from USB'],['KO + EN'],['Show subtitles']]){await t.pick(p[0]);clean()}
  t.go('playMenu()');clean();await t.pick('Sync mode');clean();await t.pick('Subtitle style');clean();
  for(const m of ['Choose subtitles','Search','Back up','Connection']){await t.go('task(home)');await t.pick(m);clean()}
  await t.pick('QR');clean();t.go("api=async()=>{throw Error('아직 승인되지 않았습니다.')}");await t.pick('approved');clean();assert.match(t.msg(),/Not approved/);
  await t.go('task(home)');await t.pick('Language');assert.equal(t.title(),'메인 메뉴');assert.equal(t.go('pos'),7);assert.equal(store['pl.ui'],'ko');
  assert.equal(make(disk,store,true,'en-US').title(),'메인 메뉴');
 },
 async 'backup can be stopped'(){
  const t=make(base(),{},true,'en-US');await t.go('task(home)');
  t.go("busy=true;wait('x')");t.key(10009);assert.equal(t.go('busy'),true);
  t.go("wait('x',true)");const r=t.go('run');t.key(10009);assert.ok(t.go('run')>r);
 },
 async 'QR pairing'(){
  const store={},t=make(base(),store);await t.go('task(home)');await t.pick('온라인');assert.equal(t.title(),'연결 설정');
  t.go("calls=[];ready=false;api=async(p,url,token)=>{calls.push([p.code,url,token]);if(!ready)throw Error('아직');return {token:'k'.repeat(32)}}");
  await t.pick('QR');await t.pick('승인했습니다');assert.match(t.msg(),/아직/);assert.equal(store['pl.token'],undefined);
  t.go('ready=true');await t.pick('승인했습니다');assert.equal(t.title(),'연결 완료');
  assert.equal(store['pl.token'],'k'.repeat(32));assert.match(store['pl.host'],/^https:/);
  const calls=t.go('calls');assert.match(calls[0][0],/^[a-f0-9]{32}$/);assert.equal(calls[0][0],calls[1][0]);assert.ok(calls[0][1].endsWith('/pair'));assert.equal(calls[0][2],'');
  await t.pick('온라인');assert.equal(t.title(),'자막 검색');
 },
 async 'HDMI only'(){
  const t=make(base());
  await t.go(`(async()=>{
 let sends=0,aborts=0;
 window.XMLHttpRequest=class{open(){}setRequestHeader(){}send(){sends++}abort(){aborts++;this.onloadend()}};
 await home();watch();syncReady=true;pollBluRay();
 if(sends||el('sub').style.display!=='none')throw Error('early');
 resumeLibrary();await new Promise(r=>setTimeout(r,10));
 if(sends!==1||!menuOpen)throw Error('resume');
 watch();if(aborts!==1||pollTimer!==null)throw Error('abort');
 resumeLibrary();await new Promise(r=>setTimeout(r,10));
 playerRequest.onloadend();if(!pollTimer)throw Error('schedule');
 watch();if(pollTimer!==null||sends!==2)throw Error('cancel');
 })()`);
 }
};
(async()=>{for(const [n,f] of Object.entries(tests)){await f();console.log('OK  '+n)}})().catch(e=>{console.error(e);process.exit(1)});
