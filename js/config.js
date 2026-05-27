// API URL 등 설정 (public — 비밀이 아니므로 gitignore 하지 않음)
const CONFIG = {
  // ⚠️ Apps Script 웹 앱 배포 후 받은 /exec URL로 아래 값을 교체하세요. (README 2-5 참고)
  APPS_SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxxOznU1SuEPQxJfqfLIQIr3m3WKEzNIJdb9rTJ7ch5sP6sGW2E6nZlcv0ARGRZNPDINQ/exec',

  // 슬롯 정의 및 표기 (UI용)
  SLOTS: ['morning', 'afternoon', 'evening'],
  SLOT_LABELS: { morning: '오전', afternoon: '오후', evening: '저녁' },
  SLOT_TIMES: { morning: '10:00', afternoon: '14:00', evening: '19:00' }
};
