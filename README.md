# 🕵️ 머더미스터리 예약 사이트

번역된 머더미스터리 시나리오를 카드로 둘러보고, 캘린더에서 빈 시간대를 골라 닉네임만으로 예약하는 정적 웹사이트입니다.

- **프론트엔드**: Vanilla HTML/CSS/JS (빌드 도구 없음) + FullCalendar(CDN)
- **백엔드**: Google Apps Script Web App
- **데이터베이스**: Google Sheets (시트 3개)
- **배포**: Vercel (정적 호스팅)

> 별도 서버 없이 운영됩니다. 관리자는 Google Sheets에서 예약 현황을 직접 보고 수동으로 차단/취소합니다.

---

## 📁 폴더 구조

```
murder-mystery-booking/
├── index.html              # 게임 목록 페이지
├── game.html               # 게임 상세 + 예약 페이지
├── css/
│   └── style.css           # 공통 스타일 (다크 미스터리 테마)
├── js/
│   ├── config.js           # API URL 등 설정 (public, gitignore 안 함)
│   ├── api.js              # Apps Script API 호출 함수
│   ├── index.js            # 목록 페이지 로직
│   └── game.js             # 상세 페이지 로직
├── apps-script/
│   └── Code.gs             # Google Apps Script 코드 (참조용 사본)
├── README.md               # 이 문서
└── vercel.json             # Vercel 정적 사이트 설정
```

---

## 🚀 셋업 순서 (요약)

1. [Google Sheets 만들기](#1-google-sheets-셋업) — 시트 3개 + 헤더 + 샘플 데이터
2. [Apps Script 배포](#2-apps-script-배포) — Web App URL 획득
3. [프론트엔드 연결](#3-프론트엔드-연결) — `js/config.js`에 URL 입력
4. [Vercel 배포](#4-vercel-배포) — GitHub 푸시 → import

---

## 1. Google Sheets 셋업

데이터베이스는 **Google Sheets 파일 하나** 안에 **시트(탭) 3개**로 구성합니다.

### 1-1. 새 스프레드시트 만들기

1. [sheets.google.com](https://sheets.google.com) 접속 → **빈 스프레드시트** 생성
2. 파일 이름을 예: `머더미스터리 예약 DB` 로 변경
3. 브라우저 주소창의 URL에서 **스프레드시트 ID**를 확인해 둡니다 (3단계에서 사용):
   ```
   https://docs.google.com/spreadsheets/d/❰여기가_시트_ID❱/edit
   ```

### 1-2. 시트(탭) 3개 만들고 이름 정확히 지정

하단 탭에서 시트 이름을 **대소문자까지 정확히** 다음과 같이 만듭니다:

| 시트 이름 | 용도 |
|-----------|------|
| `Games` | 시나리오 목록 (관리자가 직접 입력) |
| `Reservations` | 예약 내역 (예약 시 자동 추가) |
| `Blocked` | 관리자 수동 차단 |

> ⚠️ 이름이 한 글자라도 다르면 API가 시트를 못 찾습니다. 기본으로 생긴 `시트1`은 이름을 `Games`로 바꾸면 됩니다.

### 1-3. `Games` 시트 — 헤더 + 샘플 데이터

**1행은 반드시 아래 헤더와 동일**해야 합니다.

아래 블록을 통째로 복사해 `Games` 시트의 **A1 셀**에 붙여넣으면 탭 기준으로 열이 자동 분리됩니다.

```tsv
id	title	players	duration	tags	image_url	description	active
g001	문허진 재단	5	2시간 30분	현대,추리 중심,스토리 중심	https://picsum.photos/seed/mm-g001/640/360	한 재단 이사장의 의문사. 다섯 명의 관계자가 한자리에 모여 진실을 파헤친다. 현대 배경의 스토리 중심 본격 추리.	TRUE
g002	영국 탐정과 월터의 유산	6	6시간	추리 중심,현실적,근대,밀담	https://picsum.photos/seed/mm-g002/640/360	근대 영국, 대부호 월터가 남긴 유산을 둘러싼 6인의 밀담과 음모. 묵직하고 현실적인 장편 추리극.	TRUE
g003	그믐밤의 초대	4	3시간	현대,몰입형,호러	https://picsum.photos/seed/mm-g003/640/360	외딴 저택으로 초대받은 네 사람. 불 꺼진 그믐밤, 한 명씩 사라진다. 몰입형 호러 미스터리.	TRUE
g004	잊혀진 등대지기	7	4시간	근대,스토리 중심,감정 중심	https://picsum.photos/seed/mm-g004/640/360	안개 낀 항구 마을, 30년 전 사라진 등대지기의 비밀. 일곱 사람의 사연이 교차하는 감정 중심 드라마.	TRUE
g005	붉은 가면무도회	6	3시간 30분	근대,밀담,반전	https://picsum.photos/seed/mm-g005/640/360	가면 뒤에 숨은 정체들. 화려한 무도회의 밤, 단 한 발의 총성. 반전을 거듭하는 밀담 추리.	TRUE
```

읽기 쉬운 표로 보면:

| id | title | players | duration | tags | image_url | description | active |
|----|-------|---------|----------|------|-----------|-------------|--------|
| g001 | 문허진 재단 | 5 | 2시간 30분 | 현대,추리 중심,스토리 중심 | picsum…/mm-g001 | 한 재단 이사장의 의문사… | TRUE |
| g002 | 영국 탐정과 월터의 유산 | 6 | 6시간 | 추리 중심,현실적,근대,밀담 | picsum…/mm-g002 | 근대 영국, 대부호 월터의 유산… | TRUE |
| g003 | 그믐밤의 초대 | 4 | 3시간 | 현대,몰입형,호러 | picsum…/mm-g003 | 외딴 저택으로 초대받은 네 사람… | TRUE |
| g004 | 잊혀진 등대지기 | 7 | 4시간 | 근대,스토리 중심,감정 중심 | picsum…/mm-g004 | 안개 낀 항구 마을… | TRUE |
| g005 | 붉은 가면무도회 | 6 | 3시간 30분 | 근대,밀담,반전 | picsum…/mm-g005 | 화려한 무도회의 밤… | TRUE |

열 설명:

- **id**: `g001`, `g002` … 고유 ID (중복 금지)
- **title**: 한글 제목
- **players**: 인원수 (숫자, 예: `5`)
- **duration**: 소요시간 (텍스트, 예: `2시간 30분`)
- **tags**: 콤마(`,`)로 구분한 문자열 — 카드에 pill로 표시됨
- **image_url**: 16:9 이미지 URL. 샘플은 [picsum.photos](https://picsum.photos) placeholder이며 실제 이미지로 교체하세요
- **description**: 시나리오 설명
- **active**: `TRUE`면 목록 노출 / `FALSE`면 숨김(종료된 시나리오)

### 1-4. `Reservations` 시트 — 헤더만 (예약 시 자동 입력)

**1행에 헤더만** 넣어 둡니다. 실제 행은 예약이 들어올 때 Apps Script가 자동으로 추가합니다.

```tsv
id	game_id	date	slot	nickname	created_at	status
```

| 열 | 설명 |
|----|------|
| id | `r001` 형식, 스크립트가 자동 생성 |
| game_id | 예약된 게임 id (예: `g001`) |
| date | `YYYY-MM-DD` (예: `2026-06-15`) |
| slot | `morning` / `afternoon` / `evening` 중 하나 |
| nickname | 예약자 닉네임 (중복 허용) |
| created_at | KST 타임스탬프 (자동) |
| status | `confirmed` / `cancelled` — 취소는 관리자가 `cancelled`로 변경 |

> 💡 **테스트용**으로 예약된 슬롯(🔴 booked)을 미리 보고 싶다면 아래 행을 직접 추가해 보세요:
> ```tsv
> r001	g001	2026-06-15	morning	홍길동	2026-05-27T10:30:00	confirmed
> ```

### 1-5. `Blocked` 시트 — 관리자 수동 차단

**1행에 헤더**를 넣고, 차단하고 싶을 때 관리자가 직접 행을 추가합니다. 추가 즉시 캘린더에 반영됩니다.

```tsv
date	slot	game_id	reason
```

차단 규칙:

- **slot 이 `*`** → 그 날짜의 **모든 슬롯**(오전/오후/저녁) 차단
- **game_id 가 `*`** → **모든 게임**에 대해 차단 (특정 게임만 막으려면 `g002`처럼 지정)
- 두 규칙은 조합 가능

샘플(원하면 복붙해 동작 확인):

```tsv
date	slot	game_id	reason
2026-06-20	*	*	휴무
2026-06-21	evening	*	개인 일정
2026-06-22	morning	g002	점검
```

| date | slot | game_id | reason | 의미 |
|------|------|---------|--------|------|
| 2026-06-20 | `*` | `*` | 휴무 | 6/20 전체 차단 |
| 2026-06-21 | evening | `*` | 개인 일정 | 6/21 저녁만, 모든 게임 차단 |
| 2026-06-22 | morning | g002 | 점검 | 6/22 오전, g002만 차단 |

### 1-6. 입력 시 주의

- **날짜 열(`date`)**: Sheets가 날짜로 자동 변환해도 됩니다 — Apps Script가 KST 기준 `YYYY-MM-DD` 문자열로 정규화합니다. 다만 확실히 하려면 해당 열을 `서식 → 숫자 → 일반 텍스트`로 지정해도 좋습니다.
- **`*` 문자**: 그대로 텍스트로 입력하세요 (수식 아님).
- **슬롯 시간 안내**(사이트 표기용, 시트에 입력할 필요 없음): 오전 10:00 / 오후 14:00 / 저녁 19:00 시작.

---

## 2. Apps Script 배포

백엔드는 Google Apps Script 웹 앱입니다. 코드 사본은 [`apps-script/Code.gs`](apps-script/Code.gs)에 있습니다.

### 2-1. 스크립트 프로젝트 만들고 코드 붙여넣기

1. [script.google.com](https://script.google.com) 접속 → **새 프로젝트**
2. 프로젝트 이름을 예: `머더미스터리 예약 API` 로 변경
3. 기본 `Code.gs`의 내용을 모두 지우고, 이 저장소의 [`apps-script/Code.gs`](apps-script/Code.gs) 내용을 **전부 복사해 붙여넣기** → 저장(💾)

### 2-2. 시간대 설정 (Asia/Seoul)

- 좌측 **⚙️ 프로젝트 설정** → **시간대**를 `(GMT+09:00) 서울`로 지정
- (코드 내부에서도 KST를 명시하므로 안전하지만, 로그 표시를 위해 맞춰 두면 좋습니다)

### 2-3. SHEET_ID를 스크립트 속성에 등록 (하드코딩 X)

1단계에서 확인한 스프레드시트 ID를 등록합니다. 두 가지 방법 중 하나:

**방법 A — 설정 화면에서 직접 (권장)**
1. 좌측 **⚙️ 프로젝트 설정** → 아래 **스크립트 속성** 섹션 → **스크립트 속성 추가**
2. 속성 이름 `SHEET_ID`, 값에는 스프레드시트 ID 입력 → **저장**
   ```
   https://docs.google.com/spreadsheets/d/❰이_부분이_SHEET_ID❱/edit
   ```

**방법 B — 코드로 1회 실행**
1. `Code.gs`의 `setSheetId()` 함수에서 `'YOUR_SHEET_ID_HERE'`를 실제 ID로 교체
2. 상단 함수 선택 드롭다운에서 `setSheetId` 선택 → **실행** (최초 실행 시 권한 승인 팝업이 뜨면 본인 계정으로 허용)
3. 보안을 위해 실행 후 코드의 ID는 다시 지워도 됩니다(속성에 이미 저장됨)

### 2-4. 연결 점검 (선택)

- 함수 드롭다운에서 `checkConfig` 선택 → **실행** → **실행 로그**에서 다음을 확인:
  - `SHEET_ID: ...` (미설정이 아님)
  - `시트 Games/Reservations/Blocked: 있음`
  - `활성 게임 수: 5` (샘플 입력 시)

### 2-5. 웹 앱으로 배포

1. 우측 상단 **배포 → 새 배포**
2. 톱니바퀴(⚙️ 유형 선택) → **웹 앱**
3. 설정:
   | 항목 | 값 |
   |------|-----|
   | 설명 | (예) v1 |
   | 다음 사용자 권한으로 실행 | **나** (`나의 계정`) |
   | 액세스 권한이 있는 사용자 | **모든 사용자** (익명 접근 허용) |
4. **배포** 클릭 → 최초 1회 **권한 승인** (본인 계정 선택 → "고급" → "안전하지 않음" 통과 → 허용)
5. 표시되는 **웹 앱 URL**을 복사합니다. 형식:
   ```
   https://script.google.com/macros/s/AKfycb..................../exec
   ```
   > 이 `/exec`로 끝나는 URL이 프론트엔드 `js/config.js`에 들어갑니다(3단계).

### 2-6. 배포 동작 확인

브라우저 주소창에 아래를 직접 입력해 JSON이 나오면 성공입니다:

```
❰웹앱_URL❱?action=games
```

```json
{ "ok": true, "data": [ { "id": "g001", "title": "문허진 재단", "players": 5, ... } ] }
```

> ⚠️ 코드를 수정한 뒤에는 **배포 → 배포 관리 → 편집(연필) → 버전: 새 버전 → 배포**로 재배포해야 반영됩니다. (URL은 그대로 유지됩니다)

---

## 3. 프론트엔드 연결

배포한 Apps Script 웹 앱 URL을 프론트엔드에 알려줍니다.

1. [`js/config.js`](js/config.js)를 열고 `APPS_SCRIPT_URL` 값을 **2-5에서 복사한 `/exec` URL**로 교체:
   ```js
   const CONFIG = {
     APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycb..../exec', // ← 여기
     ...
   };
   ```
2. 슬롯 시간(오전 10:00 / 오후 14:00 / 저녁 19:00)은 이미 설정되어 있으니 필요 시 같은 파일에서 수정하면 됩니다.

> 💡 `config.js`는 공개되어도 되는 값(웹 앱 URL은 비밀이 아님)이라 그대로 커밋합니다.

### 로컬에서 미리 확인 (선택)

빌드 도구가 없으므로 정적 서버만 있으면 됩니다. 프로젝트 폴더에서:

```bash
# 둘 중 하나
python3 -m http.server 8000
# 또는
npx serve .
```

브라우저에서 `http://localhost:8000` → 카드 목록이 뜨고, 카드 클릭 → 캘린더가 보이면 연결 성공입니다.
(`file://`로 직접 열면 CORS/fetch가 막히므로 반드시 위처럼 **서버로** 열어야 합니다.)

---

## 4. Vercel 배포

이 프로젝트는 **빌드 과정이 없는 정적 사이트**입니다. 환경변수도 필요 없습니다(웹 앱 URL은 `js/config.js`에 들어 있음). 두 가지 방법 중 편한 쪽을 고르세요.

### 방법 A — GitHub → Vercel import (권장)

**1) GitHub에 푸시**

이미 로컬 저장소는 `git init` 되어 있습니다. GitHub에서 빈 저장소를 하나 만든 뒤:

```bash
cd murder-mystery-booking
git add .
git commit -m "머더미스터리 예약 사이트"
git branch -M main
git remote add origin https://github.com/<당신_계정>/<저장소>.git
git push -u origin main
```

**2) Vercel에서 import**

1. [vercel.com](https://vercel.com) 로그인 → **Add New… → Project**
2. 방금 푸시한 GitHub 저장소를 **Import**
3. 설정 화면에서:
   | 항목 | 값 |
   |------|-----|
   | Framework Preset | **Other** (정적 사이트) |
   | Root Directory | `./` (그대로) |
   | Build Command | 비움 (없음) |
   | Output Directory | 비움 (루트의 `index.html` 사용) |
   | Environment Variables | **불필요** |
4. **Deploy** 클릭 → 잠시 후 `https://<프로젝트>.vercel.app` 주소가 발급됩니다.

> 이후 `git push` 할 때마다 Vercel이 자동으로 재배포합니다.

### 방법 B — Vercel CLI

```bash
npm i -g vercel        # 최초 1회
cd murder-mystery-booking
vercel                 # 미리보기 배포 (질문은 기본값/Enter로 진행)
vercel --prod          # 프로덕션 배포
```

### 배포 후 확인

- 발급된 `https://<프로젝트>.vercel.app` 접속 → 게임 카드 목록 표시
- 카드 클릭 → 상세 + 캘린더 → 슬롯 클릭 → 닉네임 입력 → 예약 → 토스트 확인
- (선택) Vercel 대시보드 → Settings → **Domains**에서 커스텀 도메인 연결 가능

> ⚠️ Apps Script 코드를 수정했다면 프론트가 아니라 **Apps Script 쪽을 재배포**(2-5의 재배포 안내)해야 반영됩니다. URL은 그대로이므로 `config.js`는 다시 안 바꿔도 됩니다.

---

## ✅ 테스트 체크리스트

배포가 끝났다면 아래 순서대로 점검하세요. 각 항목이 통과해야 정상입니다.

### A. 백엔드(Apps Script) 단독 확인

브라우저 주소창에 직접 입력해 JSON 응답을 확인합니다. (`❰웹앱_URL❱`은 본인 `/exec` URL)

- [ ] **게임 목록**: `❰웹앱_URL❱?action=games`
  → `{ "ok": true, "data": [ ... ] }` 형태로 활성 게임이 보임 (g001~g005 중 active=TRUE인 것)
- [ ] **가용성**: `❰웹앱_URL❱?action=availability&game_id=g001&year=2026&month=6`
  → `{ "ok": true, "data": { ... } }`. 예약/차단이 없으면 `data`가 `{}`(빈 객체)여도 정상
- [ ] **에러 응답 형식**: `❰웹앱_URL❱?action=foo`
  → `{ "ok": false, "error": "알 수 없는 요청입니다. ..." }`

### B. 프론트엔드 목록 페이지

- [ ] 사이트 접속 시 카드가 그리드로 표시됨 (PC 4열 / 태블릿 3열 / 모바일 2열)
- [ ] 각 카드에 이미지·제목·👥인원·⏱시간·태그 pill이 보임
- [ ] `active=FALSE`로 바꾼 게임은 목록에서 사라짐 (시트 수정 후 새로고침)
- [ ] 카드 클릭 시 `game.html?id=...`로 이동

### C. 상세 + 캘린더

- [ ] 좌측에 게임 정보(이미지/제목/인원/시간/태그/설명) 표시
- [ ] 우측 캘린더가 이번 달로 렌더되고, 각 날짜에 오전/오후/저녁 슬롯이 보임
- [ ] 과거 날짜는 비활성(클릭 불가), 오늘은 강조됨
- [ ] 이전 달로는 이동 불가, 다음 달로 이동하면 해당 월 가용성이 다시 로드됨

### D. 예약 플로우 (가장 중요)

- [ ] 🟢 available 슬롯 클릭 → 모달이 뜨고 선택한 날짜·시간대가 표시됨
- [ ] 닉네임 빈 칸/21자 이상 → "닉네임은 1~20자로 입력해 주세요." 에러
- [ ] 정상 닉네임으로 예약 → "예약이 완료되었습니다!" 토스트 + 해당 슬롯이 🔴 booked로 바뀜
- [ ] **Reservations 시트에 새 행**이 `r001`부터 자동 생성되고 `created_at`이 KST로 기록됨
- [ ] **중복 예약 차단**: 방금 예약한 같은 슬롯을 다시 시도(다른 브라우저 등) → "이미 예약된 슬롯입니다."

### E. 관리자 수동 운영

- [ ] **차단 반영**: `Blocked` 시트에 행 추가(예: `2026-06-20 / * / * / 휴무`) → 새로고침 시 그 날짜가 ⚫ blocked로 즉시 표시 (캐시 없음)
- [ ] **특정 게임만 차단**: `game_id`에 `g002` 지정 시 g002에서만 차단되고 다른 게임은 정상
- [ ] **취소 처리**: `Reservations`에서 해당 행의 `status`를 `cancelled`로 변경(또는 행 삭제) → 새로고침 시 그 슬롯이 다시 🟢 available

### F. 반응형 / 기타

- [ ] 모바일 폭에서 목록 2열, 상세는 1단으로 쌓임
- [ ] 이미지 URL이 깨져도 🎭 placeholder가 보임
- [ ] 모든 안내/에러 문구가 한국어

---

## 🛠 트러블슈팅

증상별로 원인과 해결을 정리했습니다.

### 1. 화면에 "API 주소가 설정되지 않았습니다" 가 뜸
- **원인**: `js/config.js`의 `APPS_SCRIPT_URL`이 아직 placeholder(`XXXX…`)임
- **해결**: [3. 프론트엔드 연결](#3-프론트엔드-연결)대로 실제 `/exec` URL로 교체 후 새로고침(배포본은 재배포)

### 2. CORS 에러 (콘솔에 `blocked by CORS policy`)
- **원인 A**: 예약(POST) 요청 헤더가 `application/json`이면 브라우저가 preflight(OPTIONS)를 보내는데 Apps Script가 이를 처리하지 못함
  - **해결**: 본 프로젝트는 이미 `text/plain`으로 보내도록 되어 있음([`js/api.js`](js/api.js)). 코드를 임의로 바꿔 `Content-Type`을 JSON으로 만들지 말 것
- **원인 B**: 웹 앱 URL이 잘못됨(끝이 `/exec`가 아니라 `/dev`이거나 오래된 배포)
  - **해결**: `/exec`로 끝나는 **최신** 배포 URL 사용
- **원인 C**: `file://`로 HTML을 직접 열었음
  - **해결**: 반드시 `http://localhost`(정적 서버) 또는 배포된 https 주소로 접속

### 3. "승인 필요" / 권한 오류, 또는 빈 페이지
- **원인**: Apps Script 웹 앱의 접근 권한이 잘못됨
- **해결**: 배포 설정에서 **실행: 나 / 액세스: 모든 사용자**인지 확인. 최초 실행 시 권한 승인(본인 계정 → "고급" → "안전하지 않음(이동)" → 허용)을 끝까지 완료

### 4. `{ "ok": false, "error": "시트를 찾을 수 없습니다: Games" }`
- **원인**: 시트 탭 이름이 정확히 `Games` / `Reservations` / `Blocked`가 아님(대소문자·공백 포함)
- **해결**: 탭 이름을 정확히 수정. 보이지 않는 공백 주의

### 5. `{ "ok": false, "error": "스크립트 속성에 SHEET_ID가 설정되지 않았습니다." }`
- **원인**: 스크립트 속성 `SHEET_ID` 미등록
- **해결**: [2-3](#2-3-sheet_id를-스크립트-속성에-등록-하드코딩-x)대로 등록. `checkConfig()` 실행해 로그로 확인

### 6. 게임이 목록에 안 보임
- **원인**: 해당 행의 `active`가 `TRUE`가 아니거나, `id`/헤더가 비어 있음
- **해결**: `active` 열을 `TRUE`로, 1행 헤더가 명세와 일치하는지 확인. `?action=games`로 백엔드 응답부터 점검

### 7. 캘린더가 안 뜨거나 슬롯이 계속 회색(로딩)
- **원인 A**: FullCalendar CDN 로드 실패(네트워크/광고차단 확장프로그램)
  - **해결**: 콘솔에서 `FullCalendar is not defined` 여부 확인. 차단 확장 끄기, 네트워크 재확인
- **원인 B**: availability API 에러로 색칠이 안 됨
  - **해결**: 콘솔/네트워크 탭에서 `?action=availability...` 응답이 `ok:true`인지 확인. A·5번 항목 점검

### 8. 예약했는데 시트에 안 들어감 / 매번 "이미 예약된 슬롯"
- **원인 A**: 코드 수정 후 Apps Script를 **재배포하지 않음**(웹 앱은 새 버전으로 재배포해야 반영)
  - **해결**: 배포 → 배포 관리 → 편집 → 버전: **새 버전** → 배포
- **원인 B**: `Reservations`에 이미 같은 game_id+date+slot의 `confirmed` 행이 있음
  - **해결**: 해당 행 `status`를 `cancelled`로 바꾸거나 삭제

### 9. 날짜가 하루 밀리거나 이상하게 보임
- **원인**: 시트의 날짜 셀이 지역 시간대 영향으로 다르게 저장됨
- **해결**: 코드가 KST로 정규화하지만, 확실히 하려면 `date` 열을 `서식 → 숫자 → 일반 텍스트`로 두고 `YYYY-MM-DD`로 입력. Apps Script 프로젝트 시간대도 `Asia/Seoul`로 설정

### 10. 이미지가 안 보임
- **원인**: `image_url`이 비었거나 깨진 링크
- **해결**: 정상이라면 🎭 placeholder가 표시됨. 실제 이미지는 외부에 호스팅된 16:9 URL로 교체(예: 이미지 호스팅/Drive 공개 링크)

### 11. Vercel 배포본이 옛날 화면을 보여줌
- **원인**: 브라우저 캐시 또는 직전 커밋이 푸시되지 않음
- **해결**: `git push` 후 Vercel 대시보드에서 최신 배포 상태 확인, 강력 새로고침(Cmd+Shift+R)

---

### 운영 메모

- **예약 현황 보기**: `Reservations` 시트를 그대로 보면 됩니다. 날짜·게임별 정렬은 시트 필터 사용
- **하루/시간대 막기**: `Blocked` 시트에 행 추가 (`slot=*`면 그날 전체, `game_id=*`면 모든 게임)
- **취소**: `Reservations`에서 `status`를 `cancelled`로 변경하거나 행 삭제 (별도 취소 기능 없음)
- **시즌 종료된 시나리오 숨기기**: `Games`에서 `active`를 `FALSE`로
