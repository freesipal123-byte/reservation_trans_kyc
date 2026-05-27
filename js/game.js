// 상세 + 예약 페이지 로직
// URL의 ?id= 로 게임을 식별하고, FullCalendar에 날짜별 3슬롯을 색상화해 표시한다.

let game = null;             // 현재 게임
let calendar = null;         // FullCalendar 인스턴스
let availabilityMap = {};    // { 'YYYY-MM-DD': { morning, afternoon, evening } }
let availabilityLoaded = false;
let currentYear = null, currentMonth = null;
let selected = { date: null, slot: null };
let toastTimer = null;

document.addEventListener('DOMContentLoaded', initDetail);

async function initDetail() {
  const stateEl = document.getElementById('detail-state');
  const detailEl = document.getElementById('detail');

  const id = new URLSearchParams(location.search).get('id');
  if (!id) {
    showState(stateEl, '잘못된 접근입니다. 시나리오가 지정되지 않았습니다.', 'error');
    return;
  }

  showState(stateEl, '시나리오를 불러오는 중…', 'loading');
  try {
    const games = await API.fetchGames();
    game = (games || []).find(function (g) { return String(g.id) === String(id); });
    if (!game) {
      showState(stateEl, '존재하지 않는 시나리오입니다.', 'error');
      return;
    }
    hideState(stateEl);
    renderGameInfo(game);
    detailEl.hidden = false;
    initCalendar();
    setupModal();
  } catch (err) {
    showState(stateEl, err.message || '시나리오를 불러오지 못했습니다.', 'error');
  }
}

// ===== 좌측 게임 정보 =====
function renderGameInfo(g) {
  const img = document.getElementById('game-img');
  if (g.image_url) {
    img.src = g.image_url;
    img.alt = g.title;
  } else {
    img.style.display = 'none';
  }

  document.getElementById('game-title').textContent = g.title;
  document.getElementById('game-meta').innerHTML =
    '<span>👥 ' + escapeHtml(String(g.players)) + '인</span>' +
    '<span>⏱ ' + escapeHtml(g.duration) + '</span>';
  document.getElementById('game-tags').innerHTML = (g.tags || [])
    .map(function (t, i) { return '<span class="tag tag-' + (i % 5) + '">' + escapeHtml(t) + '</span>'; })
    .join('');
  document.getElementById('game-desc').textContent = g.description || '';

  document.title = g.title + ' — 머더미스터리 예약';
}

// ===== 캘린더 =====
function initCalendar() {
  const el = document.getElementById('calendar');

  calendar = new FullCalendar.Calendar(el, {
    initialView: 'dayGridMonth',
    locale: 'ko',
    height: 'auto',
    contentHeight: 'auto',
    expandRows: false,
    fixedWeekCount: false,
    showNonCurrentDates: false,
    headerToolbar: { left: 'prev', center: 'title', right: 'next' },
    titleFormat: { year: 'numeric', month: 'long' },
    // 과거 달 이동 차단 + 과거 날짜 비활성화
    validRange: { start: todayYmd() },
    // 요일 헤더를 로케일과 무관하게 한국어로 고정
    dayHeaderContent: function (arg) {
      return ['일', '월', '화', '수', '목', '금', '토'][arg.date.getDay()];
    },
    dayCellDidMount: onDayCellMount,
    datesSet: onDatesSet
  });
  calendar.render();

  // 슬롯 클릭 이벤트 위임 (월 이동으로 셀이 다시 그려져도 동작)
  el.addEventListener('click', onSlotClick);
}

// 각 날짜 셀에 오전/오후/저녁 슬롯 pill 주입 (초기엔 loading/past)
function onDayCellMount(arg) {
  if (arg.isOther) return; // 이전/다음 달 셀 제외

  const dateStr = ymd(arg.date);
  const isPast = dateStr < todayYmd();

  const frame = arg.el.querySelector('.fc-daygrid-day-frame');
  if (!frame) return;

  const group = document.createElement('div');
  group.className = 'slot-group';

  CONFIG.SLOTS.forEach(function (slot) {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'slot-pill ' + (isPast ? 'past' : 'loading');
    pill.dataset.date = dateStr;
    pill.dataset.slot = slot;
    pill.disabled = true; // 가용성 로드 후 available일 때만 활성화
    pill.textContent = CONFIG.SLOT_LABELS[slot];
    group.appendChild(pill);
  });

  frame.appendChild(group);

  // 이미 이번 달 데이터가 로드돼 있으면 즉시 칠한다.
  if (availabilityLoaded) paintAllSlots();
}

// 월이 바뀔 때마다(초기 포함) 가용성 로드
async function onDatesSet(arg) {
  const d = arg.view.currentStart; // 현재 표시 월의 1일 (로컬)
  currentYear = d.getFullYear();
  currentMonth = d.getMonth() + 1;
  await loadAvailability(currentYear, currentMonth);
}

async function loadAvailability(year, month) {
  availabilityLoaded = false;
  try {
    availabilityMap = (await API.fetchAvailability(game.id, year, month)) || {};
  } catch (err) {
    availabilityMap = {};
    showToast(err.message || '예약 현황을 불러오지 못했습니다.', 'error');
  }
  availabilityLoaded = true;
  paintAllSlots();
}

// DOM의 모든 슬롯 pill에 현재 가용성 상태를 반영
function paintAllSlots() {
  const STATE_LABEL = { available: '예약 가능', booked: '예약됨', blocked: '예약 불가' };
  const pills = document.querySelectorAll('#calendar .slot-pill');
  pills.forEach(function (pill) {
    if (pill.classList.contains('past')) return; // 과거는 그대로 비활성

    const date = pill.dataset.date;
    const slot = pill.dataset.slot;
    const state = (availabilityMap[date] && availabilityMap[date][slot]) || 'available';

    pill.classList.remove('loading', 'available', 'booked', 'blocked');
    pill.classList.add(state);
    pill.disabled = (state !== 'available');
    pill.title = CONFIG.SLOT_LABELS[slot] + ' · ' + (STATE_LABEL[state] || '');
  });
}

function onSlotClick(e) {
  const pill = e.target.closest('.slot-pill');
  if (!pill || !pill.classList.contains('available')) return;
  openModal(pill.dataset.date, pill.dataset.slot);
}

// ===== 예약 모달 =====
function setupModal() {
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal').addEventListener('click', function (e) {
    if (e.target.id === 'modal') closeModal(); // 바깥 클릭 시 닫기
  });
  document.getElementById('reserve-btn').addEventListener('click', submitReservation);
  document.getElementById('nickname').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') submitReservation();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeModal();
  });
}

function openModal(date, slot) {
  selected = { date: date, slot: slot };
  document.getElementById('modal-slot').textContent =
    date + ' · ' + CONFIG.SLOT_LABELS[slot] + ' (' + CONFIG.SLOT_TIMES[slot] + ' 시작)';

  const errEl = document.getElementById('modal-error');
  errEl.hidden = true;
  errEl.textContent = '';

  const input = document.getElementById('nickname');
  input.value = '';

  document.getElementById('modal').hidden = false;
  setTimeout(function () { input.focus(); }, 50);
}

function closeModal() {
  document.getElementById('modal').hidden = true;
}

async function submitReservation() {
  const input = document.getElementById('nickname');
  const btn = document.getElementById('reserve-btn');
  const errEl = document.getElementById('modal-error');

  const nickname = input.value.trim();
  errEl.hidden = true;

  if (nickname.length < 1 || nickname.length > 20) {
    errEl.textContent = '닉네임은 1~20자로 입력해 주세요.';
    errEl.hidden = false;
    return;
  }

  btn.disabled = true;
  btn.textContent = '예약 중…';
  try {
    await API.reserve({
      game_id: game.id,
      date: selected.date,
      slot: selected.slot,
      nickname: nickname
    });
    closeModal();
    showToast('예약이 완료되었습니다!', 'success');
    await loadAvailability(currentYear, currentMonth); // 캘린더 새로고침
  } catch (err) {
    errEl.textContent = err.message || '예약에 실패했습니다.';
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = '예약하기';
  }
}

// ===== 토스트 =====
function showToast(message, type) {
  const t = document.getElementById('toast');
  t.textContent = message;
  t.className = 'toast ' + (type || '') + ' show';
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.classList.remove('show'); }, 3000);
}

// ===== 날짜 유틸 (로컬 기준 YYYY-MM-DD) =====
function ymd(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + d;
}
function todayYmd() {
  return ymd(new Date());
}

// ===== 공통 UI 헬퍼 (index.js와 동일) =====
function showState(el, message, type) {
  el.hidden = false;
  el.className = 'state ' + (type || '');
  if (type === 'loading') {
    el.innerHTML = '<span class="spinner"></span>' + escapeHtml(message);
  } else {
    el.textContent = message;
  }
}
function hideState(el) {
  el.hidden = true;
  el.innerHTML = '';
}
function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
