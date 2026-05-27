// 목록 페이지 로직: 게임 목록을 받아와 카드 그리드로 렌더
document.addEventListener('DOMContentLoaded', init);

async function init() {
  const grid = document.getElementById('game-grid');
  const state = document.getElementById('state');

  showState(state, '시나리오를 불러오는 중…', 'loading');
  try {
    const games = await API.fetchGames();
    hideState(state);
    if (!games || games.length === 0) {
      showState(state, '등록된 시나리오가 없습니다.', 'empty');
      return;
    }
    renderGames(grid, games);
  } catch (err) {
    showState(state, err.message || '시나리오를 불러오지 못했습니다.', 'error');
  }
}

function renderGames(grid, games) {
  grid.innerHTML = '';
  games.forEach(function (game) {
    grid.appendChild(createCard(game));
  });
}

function createCard(game) {
  const card = document.createElement('a');
  card.className = 'card';
  card.href = 'game.html?id=' + encodeURIComponent(game.id);

  const tagsHtml = (game.tags || [])
    .map(function (t, i) {
      return '<span class="tag tag-' + (i % 5) + '">' + escapeHtml(t) + '</span>';
    })
    .join('');

  card.innerHTML =
    '<div class="card-image">' +
      '<img src="' + escapeHtml(game.image_url) + '" alt="' + escapeHtml(game.title) + '"' +
      ' loading="lazy" onerror="this.style.display=\'none\'" />' +
    '</div>' +
    '<div class="card-body">' +
      '<h2 class="card-title">📄 ' + escapeHtml(game.title) + '</h2>' +
      '<div class="card-meta">' +
        '<span>👥 ' + escapeHtml(String(game.players)) + '인</span>' +
        '<span>⏱ ' + escapeHtml(game.duration) + '</span>' +
      '</div>' +
      '<div class="card-tags">' + tagsHtml + '</div>' +
    '</div>';
  return card;
}

// ===== 공통 UI 헬퍼 =====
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
