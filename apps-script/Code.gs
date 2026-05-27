/**
 * 머더미스터리 예약 사이트 — Google Apps Script 백엔드
 *
 * 엔드포인트:
 *   GET  ?action=games
 *   GET  ?action=availability&game_id=g001&year=2026&month=6
 *   POST ?action=reserve   (body: {game_id, date, slot, nickname}, Content-Type: text/plain)
 *
 * 사전 설정:
 *   스크립트 속성 SHEET_ID 에 스프레드시트 ID를 등록해야 한다.
 *   (프로젝트 설정 → 스크립트 속성, 또는 아래 setSheetId() 참고)
 *
 * 이 파일은 참조용 사본이며, 실제 코드는 script.google.com 에디터에 붙여넣어 사용한다.
 */

// ===== 상수 =====
var TIMEZONE = 'Asia/Seoul';
var SHEET_GAMES = 'Games';
var SHEET_RESERVATIONS = 'Reservations';
var SHEET_BLOCKED = 'Blocked';
var VALID_SLOTS = ['morning', 'afternoon', 'evening'];

// ===== 라우팅 =====
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || '';

    if (action === 'games') {
      return jsonOutput_({ ok: true, data: readGames_() });
    }

    if (action === 'availability') {
      var gameId = e.parameter.game_id;
      var year = parseInt(e.parameter.year, 10);
      var month = parseInt(e.parameter.month, 10);
      if (!gameId || !year || !month) {
        return jsonOutput_({ ok: false, error: '필수 파라미터가 누락되었습니다. (game_id, year, month)' });
      }
      return jsonOutput_({ ok: true, data: getAvailability_(gameId, year, month) });
    }

    return jsonOutput_({ ok: false, error: '알 수 없는 요청입니다. (action: games | availability)' });
  } catch (err) {
    return jsonOutput_({ ok: false, error: '서버 오류: ' + err.message });
  }
}

function doPost(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) || '';
    var payload = {};

    // CORS preflight 회피를 위해 본문은 text/plain 으로 전송되며, JSON 문자열을 직접 파싱한다.
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        return jsonOutput_({ ok: false, error: '요청 본문을 해석할 수 없습니다.' });
      }
    }
    if (!action) action = payload.action || '';

    if (action === 'reserve') {
      return jsonOutput_(reserve_(payload));
    }

    return jsonOutput_({ ok: false, error: '알 수 없는 요청입니다. (action: reserve)' });
  } catch (err) {
    return jsonOutput_({ ok: false, error: '서버 오류: ' + err.message });
  }
}

// ===== 응답 헬퍼 =====
function jsonOutput_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== 스프레드시트 접근 =====
function getSpreadsheet_() {
  var sheetId = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!sheetId) {
    throw new Error('스크립트 속성에 SHEET_ID가 설정되지 않았습니다.');
  }
  return SpreadsheetApp.openById(sheetId);
}

function getSheet_(name) {
  var sheet = getSpreadsheet_().getSheetByName(name);
  if (!sheet) {
    throw new Error('시트를 찾을 수 없습니다: ' + name);
  }
  return sheet;
}

/**
 * 시트를 헤더(1행) 기준 객체 배열로 읽는다. 캐시 없이 매번 읽는다.
 * @return {{headers: string[], rows: Object[]}}
 */
function readObjects_(name) {
  var sheet = getSheet_(name);
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { headers: [], rows: [] };
  }
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var c = 0; c < headers.length; c++) {
      obj[headers[c]] = values[i][c];
    }
    rows.push(obj);
  }
  return { headers: headers, rows: rows };
}

// ===== 날짜 정규화 (KST 기준 YYYY-MM-DD) =====
// 시트가 날짜 셀을 Date 객체로 저장하더라도 KST 문자열로 통일한다.
function normalizeDate_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, TIMEZONE, 'yyyy-MM-dd');
  }
  return String(value).trim();
}

function todayKst_() {
  return Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
}

// ===== 게임 목록 =====
function readGames_() {
  var data = readObjects_(SHEET_GAMES).rows;
  var games = [];
  for (var i = 0; i < data.length; i++) {
    var g = data[i];
    if (!g.id) continue; // 빈 행 스킵

    var isActive = (g.active === true) || (String(g.active).trim().toUpperCase() === 'TRUE');
    if (!isActive) continue; // FALSE면 목록에서 제외

    var playersNum = Number(g.players);
    var tags = String(g.tags || '')
      .split(',')
      .map(function (t) { return t.trim(); })
      .filter(function (t) { return t.length > 0; });

    games.push({
      id: String(g.id).trim(),
      title: String(g.title || '').trim(),
      players: isNaN(playersNum) ? g.players : playersNum,
      duration: String(g.duration || '').trim(),
      tags: tags,
      image_url: String(g.image_url || '').trim(),
      description: String(g.description || '').trim()
    });
  }
  return games;
}

function findGame_(gameId) {
  var data = readObjects_(SHEET_GAMES).rows;
  for (var i = 0; i < data.length; i++) {
    if (String(data[i].id).trim() === gameId) return data[i];
  }
  return null;
}

// ===== 가용성 조회 =====
// 예약/차단이 있는 날짜만 3슬롯 상세를 반환한다. 나머지 날짜는 프론트에서 available 처리.
function getAvailability_(gameId, year, month) {
  var result = {};

  function ensureDate(d) {
    if (!result[d]) {
      result[d] = { morning: 'available', afternoon: 'available', evening: 'available' };
    }
  }
  function inMonth(dateStr) {
    var parts = dateStr.split('-');
    return parts.length === 3 &&
      parseInt(parts[0], 10) === year &&
      parseInt(parts[1], 10) === month;
  }

  // 1) 확정 예약 → booked (cancelled는 무시)
  var reservations = readObjects_(SHEET_RESERVATIONS).rows;
  for (var i = 0; i < reservations.length; i++) {
    var r = reservations[i];
    if (String(r.game_id).trim() !== gameId) continue;
    if (String(r.status).trim().toLowerCase() !== 'confirmed') continue;
    var rDate = normalizeDate_(r.date);
    if (!inMonth(rDate)) continue;
    var rSlot = String(r.slot).trim().toLowerCase();
    if (VALID_SLOTS.indexOf(rSlot) === -1) continue;
    ensureDate(rDate);
    result[rDate][rSlot] = 'booked';
  }

  // 2) 차단 → blocked (booked보다 우선하므로 마지막에 덮어쓴다)
  var blocked = readObjects_(SHEET_BLOCKED).rows;
  for (var j = 0; j < blocked.length; j++) {
    var b = blocked[j];
    var bGame = String(b.game_id).trim();
    if (bGame !== '*' && bGame !== gameId) continue; // 해당 게임 또는 전체(*)에만 적용
    var bDate = normalizeDate_(b.date);
    if (!inMonth(bDate)) continue;
    var bSlot = String(b.slot).trim().toLowerCase();
    ensureDate(bDate);
    if (bSlot === '*') {
      result[bDate].morning = 'blocked';
      result[bDate].afternoon = 'blocked';
      result[bDate].evening = 'blocked';
    } else if (VALID_SLOTS.indexOf(bSlot) !== -1) {
      result[bDate][bSlot] = 'blocked';
    }
  }

  return result;
}

// ===== 예약 생성 =====
function reserve_(payload) {
  // --- 입력 검증 ---
  var gameId = payload.game_id ? String(payload.game_id).trim() : '';
  var date = payload.date ? String(payload.date).trim() : '';
  var slot = payload.slot ? String(payload.slot).trim().toLowerCase() : '';
  var nickname = payload.nickname ? String(payload.nickname).trim() : '';

  if (!gameId || !date || !slot || !nickname) {
    return { ok: false, error: '필수 항목이 누락되었습니다.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: '날짜 형식이 올바르지 않습니다.' };
  }
  if (VALID_SLOTS.indexOf(slot) === -1) {
    return { ok: false, error: '시간대가 올바르지 않습니다.' };
  }
  if (nickname.length < 1 || nickname.length > 20) {
    return { ok: false, error: '닉네임은 1~20자로 입력해 주세요.' };
  }
  if (date < todayKst_()) {
    return { ok: false, error: '지난 날짜는 예약할 수 없습니다.' };
  }
  if (!findGame_(gameId)) {
    return { ok: false, error: '존재하지 않는 게임입니다.' };
  }

  // --- 동시성 제어: 락 획득 후 재확인하고 기록 ---
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (isSlotBooked_(gameId, date, slot)) {
      return { ok: false, error: '이미 예약된 슬롯입니다.' };
    }
    if (isSlotBlocked_(gameId, date, slot)) {
      return { ok: false, error: '예약할 수 없는 날짜/시간대입니다.' };
    }

    var sheet = getSheet_(SHEET_RESERVATIONS);
    var headers = readObjects_(SHEET_RESERVATIONS).headers;
    var newId = nextReservationId_();
    var createdAt = Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");

    var record = {
      id: newId,
      game_id: gameId,
      date: date,
      slot: slot,
      nickname: nickname,
      created_at: createdAt,
      status: 'confirmed'
    };
    // 시트 헤더 순서에 맞춰 행을 구성한다(열 순서가 달라도 안전).
    var row = headers.map(function (h) {
      return record.hasOwnProperty(h) ? record[h] : '';
    });
    sheet.appendRow(row);

    return { ok: true, data: { reservation_id: newId } };
  } finally {
    lock.releaseLock();
  }
}

function isSlotBooked_(gameId, date, slot) {
  var reservations = readObjects_(SHEET_RESERVATIONS).rows;
  for (var i = 0; i < reservations.length; i++) {
    var r = reservations[i];
    if (String(r.game_id).trim() !== gameId) continue;
    if (String(r.status).trim().toLowerCase() !== 'confirmed') continue;
    if (normalizeDate_(r.date) !== date) continue;
    if (String(r.slot).trim().toLowerCase() === slot) return true;
  }
  return false;
}

function isSlotBlocked_(gameId, date, slot) {
  var blocked = readObjects_(SHEET_BLOCKED).rows;
  for (var i = 0; i < blocked.length; i++) {
    var b = blocked[i];
    var bGame = String(b.game_id).trim();
    if (bGame !== '*' && bGame !== gameId) continue;
    if (normalizeDate_(b.date) !== date) continue;
    var bSlot = String(b.slot).trim().toLowerCase();
    if (bSlot === '*' || bSlot === slot) return true;
  }
  return false;
}

// 기존 r### 중 최댓값 +1 을 3자리 zero-pad 하여 새 ID 생성
function nextReservationId_() {
  var rows = readObjects_(SHEET_RESERVATIONS).rows;
  var max = 0;
  for (var i = 0; i < rows.length; i++) {
    var id = String(rows[i].id || '').trim();
    var m = id.match(/^r(\d+)$/i);
    if (m) {
      var n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return 'r' + ('000' + (max + 1)).slice(-3);
}

// ===== 설정/점검용 헬퍼 (에디터에서 1회 실행) =====
/**
 * 스크립트 속성에 SHEET_ID를 등록하는 헬퍼.
 * 아래 'YOUR_SHEET_ID_HERE'를 실제 ID로 바꾸고 한 번 실행하거나,
 * 프로젝트 설정 → 스크립트 속성에서 직접 추가해도 된다.
 */
function setSheetId() {
  var SHEET_ID = 'YOUR_SHEET_ID_HERE';
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', SHEET_ID);
  Logger.log('SHEET_ID 설정 완료: ' + SHEET_ID);
}

/**
 * 설정/연결 점검용. 에디터에서 실행해 실행 로그를 확인한다.
 */
function checkConfig() {
  var sheetId = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  Logger.log('SHEET_ID: ' + (sheetId || '(미설정)'));
  if (!sheetId) return;
  var ss = SpreadsheetApp.openById(sheetId);
  Logger.log('스프레드시트: ' + ss.getName());
  [SHEET_GAMES, SHEET_RESERVATIONS, SHEET_BLOCKED].forEach(function (n) {
    var sh = ss.getSheetByName(n);
    Logger.log('시트 ' + n + ': ' + (sh ? '있음' : '❌ 없음'));
  });
  Logger.log('활성 게임 수: ' + readGames_().length);
}
