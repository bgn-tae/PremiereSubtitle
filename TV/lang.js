'use strict';
// Menu language. Korean text is the key; EN holds the English version. {0}, {1}… are filled in by t().
const EN={
'메인 메뉴':'Main menu','시작 중…':'Starting…',
'파일 생성 실패':'Could not create the file','저장 검증 실패':'The saved file could not be verified','위치 저장 실패':'Could not save the position',
'▲ ▼ 이동　 ':'▲ ▼ Move　 ','◀ ▶ 값 조절':'◀ ▶ Adjust','OK 선택':'OK Select','　 RETURN 뒤로':'　 RETURN Back',
'한영 함께':'Korean + English','한글만':'Korean only','영어만':'English only',
'자막 언어':'Subtitle language','\n저장된 자막이 한 언어뿐입니다.':'\nOnly one language is stored.','　·　영화별로 기억합니다.':'　·　Remembered for each movie.',
'{0}초':'{0} s','싱크 보정　·　◀  ':'Sync offset　·　◀  ','자막 시계　·　':'Subtitle clock　·　','멈춤':'Paused','흐르는 중':'Running',
'재생 메뉴':'Playback menu','\n영상을 보면서　◀ ▶ 0.1초　▲ ▼ 1초씩 싱크를 맞출 수 있습니다.':'\nWhile watching, adjust sync with　◀ ▶ 0.1 s　▲ ▼ 1 s',
'계속 보기':'Keep watching','싱크 보정 초기화　·　0초로':'Reset sync offset　·　to 0 s','자막 언어　·　':'Subtitle language　·　',' (한 언어만 저장됨)':' (only one stored)',
'자막 모양　·　크기, 위치, 배경색':'Subtitle style　·　size, position, background','싱크 방식　·　':'Sync mode　·　','자동 (UB420에 맞춤)':'Auto (follows UB420)','수동 (직접 재생·정지)':'Manual (you start and stop it)',
'상태 표시　·　':'Status display　·　','켜짐':'On','꺼짐':'Off','메인 메뉴로':'Main menu',
'없음':'None','검정':'Black','회색':'Gray','남색':'Navy','초록':'Green','자주':'Burgundy',
'자막 모양':'Subtitle style','견본 자막을 보면서 조절하세요. 모든 영화에 적용됩니다.':'Watch the sample while you adjust. Applies to all movies.',
'크기　·　◀  ':'Size　·　◀  ','위치　·　◀  아래에서 ':'Height from bottom　·　◀  ','배경색　·　◀  ':'Background　·　◀  ','배경 진하기　·　':'Background opacity　·　','배경색을 먼저 고르세요':'choose a background first','처음 모양으로 되돌리기':'Restore defaults','완료':'Done',
'작업 중단':'Stopped','HDMI만 보기 · RETURN으로 복귀':'HDMI only · RETURN to come back','완전 종료':'Exit',
'자막 준비 중':'Please wait','내장 저장소 확인 중':'Checking internal storage',
'저장된 자막 {0}편':'Stored subtitles: {0}','UB420 연결됨':'UB420 connected','UB420 연결 대기':'Waiting for UB420','　읽기 오류 ':'　Read errors: ',
'자막 선택　·　내장 보관함':'Choose subtitles　·　stored on this device','온라인 자막 검색':'Search subtitles online','USB 자막 복사　·　USB → 내장 보관함':'Copy from USB　·　USB → this device','USB에 백업　·　내장 보관함 → USB':'Back up to USB　·　this device → USB','연결 설정':'Connection settings',
'저장된 자막 없음':'No stored subtitles','온라인 자막 검색 또는 USB 자막 복사로 먼저 자막을 저장하세요.':'Search online or copy from USB first.','\n읽기 오류 ':'\nRead errors: ',
'자막 선택':'Choose subtitles','[내 파일]  ':'[My file]  ','영어 · 번역 가능':'English · can be translated',
'USB 확인 중':'Checking USB','USB 연결 확인':'No USB drive found','프로젝터에 USB를 연결하고 다시 시도하세요.':'Connect a USB drive to this device and try again.','다시 확인':'Check again','USB 선택':'Choose a USB drive','사용할 USB를 선택하세요.':'Which USB drive do you want to use?',
'USB에 백업':'Back up to USB','백업할 자막이 없습니다.':'There is nothing to back up.','USB 자막 복사':'Copy from USB',
'USB 최상위에 Subtitles 폴더를 만들고 SRT 파일을 넣으세요.\n예시　영화명.en.srt  +  영화명.ko.srt　또는　영화명.srt':'Create a Subtitles folder at the top of the USB drive and put SRT files in it.\nExample　Movie.en.srt  +  Movie.ko.srt　or　Movie.srt',
'복사할 폴더를 선택하세요.':'Choose a folder to copy from.','　·　백업에서 복원':'　·　restore a backup','　·　내 자막':'　·　my subtitles',
'자막과 싱크 보정값, 자막 모양을 USB의 {0} 폴더에 저장합니다. 기존 자막은 덮어쓰지 않습니다.':'Saves subtitles, sync offsets and style to {0} on the USB drive. Stored subtitles are not overwritten.','싱크 보정값과 자막 모양을 저장하지 못했습니다.':'Sync offsets and style could not be saved.','전체 백업　·　{0}편':'Back up everything　·　{0}',
'USB 백업 준비 중':'Preparing the backup','백업 {0} / {1}　{2}\nUSB를 분리하지 마세요.　·　RETURN 중지':'Backing up {0} / {1}　{2}\nDo not remove the USB drive.　·　RETURN to stop','쓰기 오류':'Write error',
'백업 결과':'Backup finished','저장 {0}편　이미 백업됨 {1}편　실패 {2}편':'Saved {0}　Already backed up {1}　Failed {2}','다른 자막 백업':'Back up more',
'SRT 목록을 읽고 있습니다.':'Reading the SRT list.','USB 연결과 폴더를 확인하세요.':'Check the USB drive and the folder.','읽기 오류':'Read error','돌아가기':'Back','폴더에 SRT 파일이 없습니다. 하위 폴더는 검색하지 않습니다.':'No SRT files here. Subfolders are not searched.',
'중복':'Duplicate','언어 선택':'Choose language','한영':'KO + EN','영어':'English','한글':'Korean','언어 표시된 자막 일괄 추가　·　{0}편':'Add all files with a language tag　·　{0}','일괄 추가':'Add all','같은 이름의 기존 항목은 건너뜁니다. 언어 미표시 파일은 개별 선택하세요.':'Existing names are skipped. Add files without a language tag one by one.','가져오기':'Copy',
'선택하면 내장 보관함에 복사합니다. 원본은 그대로 유지됩니다.':'Select a file to copy it to this device. The original is kept.',
'파일 이름 중복':'Duplicate file names','같은 작품에 한 언어의 파일이 두 개 이상입니다. 파일명을 구분하세요.':'This movie has more than one file in the same language. Rename one of them.','자막 언어 선택':'Which language is this?',
'기존 항목 열기':'Open the stored one','영어 자막만 기존 항목에 추가':'Add only the English subtitles to it','한글 자막만 기존 항목에 추가':'Add only the Korean subtitles to it','별도 사본으로 저장':'Save as a separate copy','취소':'Cancel','같은 이름이 있습니다':'This name already exists','\n기존 자막은 덮어쓰지 않습니다.':'\nStored subtitles are never overwritten.',
'5MB 이하 SRT를 사용하세요.':'Use an SRT file of 5 MB or less.','UTF-8로 변환하세요. {0}':'Convert this file to UTF-8: {0}','자막 시간 형식 확인 · {0}':'Check the subtitle time format: {0}','내장 보관함에 저장 중':'Saving to this device','이미 저장된 언어입니다.':'This language is already stored.',
'가져오기 결과':'Copy finished','저장 {0}편　기존 {1}편　실패 {2}편':'Saved {0}　Already stored {1}　Failed {2}','자막 선택으로':'Choose subtitles','다른 파일 가져오기':'Copy more files',
'온라인 자막 검색이 연결되어 있습니다.':'Online search is connected.','온라인 자막 검색을 쓰려면 먼저 연결하세요.':'Connect first to search subtitles online.','휴대폰으로 연결　·　QR':'Connect with your phone　·　QR','직접 입력　·　UB420 IP 변경':'Enter manually　·　change UB420 IP',
'local.js에 Worker 주소(relay)를 넣고 다시 빌드하세요. 직접 입력도 쓸 수 있습니다.':'Add your Worker address (relay) to local.js and rebuild, or enter it manually.',
'휴대폰으로 연결':'Connect with your phone','휴대폰에서 승인했습니다':'I approved it on my phone','확인 중…':'Checking…','\n휴대폰에 승인 완료가 보이면 1분쯤 뒤 다시 누르세요.':'\nIf your phone says Approved, wait about a minute and try again.','연결 완료':'Connected','이제 온라인 자막을 검색할 수 있습니다.':'You can now search subtitles online.',
'1. 휴대폰 카메라로 QR을 찍습니다.\n2. 개인 연결 코드를 붙여넣고 승인합니다.\n3. 프로젝터에서 OK를 누릅니다.':'1. Scan the QR code with your phone camera.\n2. Paste your connection code and approve.\n3. Press OK on this remote.','QR 길이 초과':'The address is too long for the QR code',
'개인 연결 코드':'Connection code','직접 입력':'Enter manually','중계 주소 · 개인 연결 코드 · UB420 IP 순서입니다.\nAPI 키를 입력하지 마세요. 연결 코드는 이 앱에 저장됩니다.':'In order: Worker address, connection code, UB420 IP.\nDo not enter API keys. The connection code is stored in this app.','저장':'Save',
'HTTPS 주소와 24자 이상 연결 코드 확인':'Enter an HTTPS address and a connection code of 24 characters or more','IP 주소 확인':'Check the IP address','중계 연결 실패 또는 시간 초과':'Could not reach the Worker, or it timed out',
'영어 제목 예: The Sting':'English title, e.g. The Sting','개봉 연도 예: 1973':'Release year, e.g. 1973','선택 사항 · 판본 예: Extended':'Optional: edition, e.g. Extended','자막 검색':'Search subtitles','제목 · 연도 · 판본을 입력하세요.':'Enter the title, year and edition.','검색':'Search','제목과 연도 확인':'Check the title and year','한글과 영어 자막을 찾고 있습니다.':'Looking for Korean and English subtitles.','일치하는 자막 없음. 영어 원제와 판본을 확인하세요.':'No match. Check the original English title and the edition.',
'영어만 저장 후 번역 선택':'Save English only, then translate','영어 판본 선택':'Choose the English version','한글 판본 선택':'Choose the Korean version',' · Blu-ray 우선':' · Blu-ray first','{0} 자막 다운로드 중':'Downloading {0} subtitles','SRT 형식 확인 필요':'This is not a valid SRT file',
'내장 보관함에 저장했습니다. 다음부터 자막 선택에서 바로 쓸 수 있습니다.':'Saved. You can find it in Choose subtitles from now on.','재생 시간에 맞춰 자막 표시':'Show subtitles in sync with the movie','한글 다운로드 다시 시도':'Retry the Korean download','영어 → 한국어 번역 / 이어서 하기':'Translate English → Korean / resume','유료 번역 확인':'Translation costs money','영어 자막을 중계 서비스와 OpenAI에 보냅니다. API 비용이 발생합니다.':'The English subtitles are sent to your Worker and OpenAI. API charges apply.','동의하고 번역':'Agree and translate',
'보관함에서 삭제':'Delete from this device','삭제할까요?':'Delete this?','자막과 기록 삭제':'Delete subtitles and settings','보정 {0}초':'Offset {0} s','한글 없음':'no Korean','번역 {0} / {1}　·　RETURN 중지':'Translating {0} / {1}　·　RETURN to stop','번역 개수 오류':'The translation returned the wrong number of lines',
// Messages sent by worker.mjs
'입력 확인':'Check your input','허용되지 않은 리디렉션':'Unexpected redirect','OpenAI 키 미설정':'OPENAI_API_KEY is not set on the Worker','번역 중단. 이어서 진행하세요.':'The translation was interrupted. You can resume it.','번역 누락':'The translation is incomplete','Worker에 PAIR 저장소를 연결하세요.':'Bind a KV namespace named PAIR to the Worker.','아직 승인되지 않았습니다.':'Not approved yet.','처리 실패':'The request failed','연결 코드 확인':'Wrong connection code','요청 길이 초과':'The request is too long','OpenSubtitles 키 미설정':'OS_KEY is not set on the Worker','다운로드 주소 오류':'Invalid download address','자막 다운로드 실패':'The subtitle download failed','자막 용량 초과':'The subtitle file is too large','SRT 인코딩 또는 언어 확인':'Check the SRT encoding or language'
};
let ui=localStorage.getItem('pl.ui');
if(ui!=='ko'&&ui!=='en')ui=/^ko/i.test(navigator.language||'')?'ko':'en';
function t(ko,...args){
 return (ui==='en'&&EN[ko]||ko).replace(/\{(\d)\}/g,(_,i)=>args[i]);
}
