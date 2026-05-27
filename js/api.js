// Apps Script Web App API 호출 함수 (config.js의 CONFIG 사용)
const API = (function () {
  // 배포 URL이 placeholder 그대로면 친절한 에러를 던진다.
  function ensureConfigured() {
    const url = CONFIG.APPS_SCRIPT_URL || '';
    if (!url || url.indexOf('XXXXX') !== -1) {
      throw new Error('API 주소가 설정되지 않았습니다. js/config.js의 APPS_SCRIPT_URL을 배포한 웹 앱 URL로 바꿔 주세요.');
    }
  }

  function buildUrl(params) {
    const url = new URL(CONFIG.APPS_SCRIPT_URL);
    Object.keys(params).forEach(function (k) {
      url.searchParams.set(k, params[k]);
    });
    return url.toString();
  }

  // 응답 공통 파싱: { ok, data, error } 규약 처리
  async function parseResponse(res) {
    if (!res.ok) throw new Error('서버 응답 오류 (' + res.status + ')');
    let json;
    try {
      json = await res.json();
    } catch (e) {
      throw new Error('서버 응답을 해석할 수 없습니다.');
    }
    if (!json.ok) throw new Error(json.error || '알 수 없는 오류가 발생했습니다.');
    return json.data;
  }

  async function getJson(url) {
    let res;
    try {
      res = await fetch(url);
    } catch (e) {
      throw new Error('네트워크 오류가 발생했습니다. 인터넷 연결을 확인해 주세요.');
    }
    return parseResponse(res);
  }

  // 활성 게임 목록
  async function fetchGames() {
    ensureConfigured();
    return getJson(buildUrl({ action: 'games' }));
  }

  // 특정 게임의 해당 월 슬롯 가용성
  async function fetchAvailability(gameId, year, month) {
    ensureConfigured();
    return getJson(buildUrl({ action: 'availability', game_id: gameId, year: year, month: month }));
  }

  // 예약 생성 (CORS preflight 회피를 위해 text/plain 으로 전송)
  async function reserve(payload) {
    ensureConfigured();
    let res;
    try {
      res = await fetch(buildUrl({ action: 'reserve' }), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });
    } catch (e) {
      throw new Error('네트워크 오류가 발생했습니다. 인터넷 연결을 확인해 주세요.');
    }
    return parseResponse(res);
  }

  return { fetchGames: fetchGames, fetchAvailability: fetchAvailability, reserve: reserve };
})();
