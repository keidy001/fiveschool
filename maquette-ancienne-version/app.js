/* ==========================================================================
   FIVE SCHOOL 2026 — Interactive Voting, Live Rankings & Ticketing Logic
   ========================================================================== */

const VOTE_UNIT_PRICE = 200; // 200 FCFA par voix
const STORAGE_KEY = 'fiveschool_mali_2026_v3';

const CATEGORIES = [
  { id: 'all', label: 'Toutes les catégories' },
  { id: 'danseur', label: 'Meilleur Danseur' },
  { id: 'rappeur', label: 'Meilleur Rappeur' },
  { id: 'poesie', label: 'Poésie & Slam' },
  { id: 'chant', label: 'Meilleur Chanteur' },
  { id: 'humour', label: 'Humour & Théâtre' },
  { id: 'miss-mister', label: 'Miss & Mister École' },
  { id: 'art', label: 'Dessin & Arts' }
];

const DEFAULT_NOMINEES = [
  { id: 1, code: '101', name: 'Moussa Diarra', category: 'danseur', hit: 'Lycée Askia Mohamed • Tle TSE — Afro-Dance', votes: 14820, image: 'assets/artist-1.jpg' },
  { id: 2, code: '102', name: 'Aminata Coulibaly', category: 'poesie', hit: 'Lycée Notre-Dame du Niger • 11e LL — Slam "Demain"', votes: 13950, image: 'assets/artist-2.jpg' },
  { id: 3, code: '103', name: 'Ibrahima "MC BKO" Traoré', category: 'rappeur', hit: 'Lycée Badala • Tle TSS — Freestyle Bamako', votes: 12640, image: 'assets/artist-3.jpg' },
  { id: 4, code: '104', name: 'Oumar Sangaré', category: 'danseur', hit: 'Lycée Ba Aminata Diallo • 10e CG — Break & Popping', votes: 11280, image: 'assets/artist-4.jpg' },
  { id: 5, code: '105', name: 'Fatoumata Keïta', category: 'chant', hit: 'Lycée Prosper Kamara • Tle TLL — Voix Soul', votes: 10890, image: 'assets/artist-2.jpg' },
  { id: 6, code: '106', name: 'Bakary "Lil BKO" Sidibé', category: 'rappeur', hit: 'Lycée Technique de Bamako • 11e STI — Rap Conscient', votes: 9740, image: 'assets/artist-3.jpg' },
  { id: 7, code: '107', name: 'Mariam Konaté', category: 'poesie', hit: 'Lycée Massa Makan Diabaté • Tle TLL — Poésie Classique', votes: 8920, image: 'assets/artist-2.jpg' },
  { id: 8, code: '108', name: 'Sékou Cissé', category: 'humour', hit: 'Collège Horizon Bamako • 11e SES — Stand-Up Scolaire', votes: 8150, image: 'assets/artist-4.jpg' },
  { id: 9, code: '109', name: 'Kadiatou Touré', category: 'miss-mister', hit: 'Lycée Kankou Moussa • Tle TSECO — Élégance & Culture', votes: 7630, image: 'assets/artist-2.jpg' },
  { id: 10, code: '110', name: 'Modibo Diakité', category: 'art', hit: 'Lycée Mamadou Sarr • 10e CG — Portraitiste', votes: 6890, image: 'assets/artist-1.jpg' },
  { id: 11, code: '111', name: 'Boubacar Maïga', category: 'humour', hit: 'Lycée Soundiata Keïta • 11e S — Imitation & Sketch', votes: 6120, image: 'assets/artist-3.jpg' },
  { id: 12, code: '112', name: 'Awa Dembélé', category: 'chant', hit: 'Lycée Fily Dabo Sissoko • Tle TLL — Acoustique & Guitare', votes: 5480, image: 'assets/artist-4.jpg' }
];

// Application State
let state = loadState();
let activeCategory = 'all';
let searchQuery = '';
let sortMode = 'votes-desc';
let leaderboardCat = 'all';

// Active Modal Selections
let selectedNomineeId = null;
let selectedVoteCount = 25;
let selectedVoteMethod = 'Orange Money';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.nominees) && parsed.nominees.length) {
        return parsed;
      }
    }
  } catch (e) {
    // fallback to defaults
  }
  return {
    nominees: DEFAULT_NOMINEES.map((n) => ({ ...n })),
    voteHistory: [],
    followedIds: []
  };
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // ignore storage quota issues
  }
}

function formatNumber(num) {
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

function getCategoryLabel(catId) {
  const found = CATEGORIES.find((c) => c.id === catId);
  return found ? found.label : catId;
}

function getCategoryTotalVotes(catId) {
  return state.nominees
    .filter((n) => n.category === catId)
    .reduce((sum, n) => sum + n.votes, 0);
}

function getGlobalTotalVotes() {
  return state.nominees.reduce((sum, n) => sum + n.votes, 0);
}

function getRankInCategory(nominee) {
  const peers = state.nominees
    .filter((n) => n.category === nominee.category)
    .sort((a, b) => b.votes - a.votes);
  return peers.findIndex((n) => n.id === nominee.id) + 1;
}

function showToast(message) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toast.hidden = true;
  }, 3200);
}

// Render Global Stats & Badge
function renderGlobalStats() {
  const total = formatNumber(getGlobalTotalVotes());
  const heroTotal = document.getElementById('heroTotalVotes');
  const statTotal = document.getElementById('statTotalVotes');
  if (heroTotal) heroTotal.textContent = total;
  if (statTotal) statTotal.textContent = total;

  const totalActions = state.voteHistory.length;
  const badge = document.getElementById('voterSpaceBadge');
  if (badge) {
    const prev = badge.textContent;
    badge.textContent = totalActions;
    badge.hidden = totalActions === 0;
    if (totalActions > 0 && prev !== String(totalActions)) {
      badge.classList.remove('badge-pop');
      void badge.offsetWidth;
      badge.classList.add('badge-pop');
    }
  }
}

// Render Category Showcase (Home Page)
function renderCategoryShowcase() {
  const container = document.getElementById('categoryShowcase');
  if (!container) return;

  const icons = {
    danseur: '🕺',
    rappeur: '🎤',
    poesie: '✍️',
    chant: '🎵',
    humour: '🎭',
    'miss-mister': '👑',
    art: '🎨'
  };

  container.innerHTML = CATEGORIES.filter((c) => c.id !== 'all')
    .map((cat) => {
      const peers = state.nominees.filter((n) => n.category === cat.id);
      const votesSum = peers.reduce((s, n) => s + n.votes, 0);
      return `
        <a href="votes.html?cat=${cat.id}" class="cat-showcase-card reveal reveal--zoom">
          <span class="cat-showcase-card__icon" aria-hidden="true">${icons[cat.id] || '★'}</span>
          <h3 class="cat-showcase-card__title">${cat.label}</h3>
          <span class="cat-showcase-card__meta">${peers.length} candidat${peers.length > 1 ? 's' : ''} • ${formatNumber(votesSum)} voix</span>
          <span class="cat-showcase-card__link">Voir &amp; Voter &rarr;</span>
        </a>
      `;
    })
    .join('');

  attach3DTilt(container.querySelectorAll('.cat-showcase-card'));
  observeMobileSpotlight(container);
}

// Render Featured Top 4 (Home Page)
function renderFeaturedNominees() {
  const grid = document.getElementById('featuredNomineesGrid');
  if (!grid) return;

  const top4 = [...state.nominees].sort((a, b) => b.votes - a.votes).slice(0, 4);
  grid.innerHTML = top4.map((n, idx) => buildNomineeCardHtml(n, idx)).join('');
  bindNomineeCardActions(grid);
  attach3DTilt(grid.querySelectorAll('.nominee-card'));
  observeMobileSpotlight(grid);
  observeMobileCardReveal(grid);
}

function buildNomineeCardHtml(n, idx) {
  const catTotal = getCategoryTotalVotes(n.category) || 1;
  const pct = Math.min(100, Math.round((n.votes / catTotal) * 100));
  const rank = getRankInCategory(n);
  const rankClass = rank <= 3 ? `nominee-rank--${rank}` : '';

  return `
    <article class="nominee-card card-enter" style="animation-delay: ${Math.min(idx * 55, 450)}ms">
      <a href="nomine.html?id=${n.id}" class="nominee-card__media" aria-label="Voir le profil de ${n.name}">
        <img src="${n.image}" alt="${n.name}" class="nominee-card__img" loading="lazy" />
        <span class="nominee-rank ${rankClass}">#${rank}</span>
        <span class="nominee-code">CODE ${n.code}</span>
      </a>
      <div class="nominee-card__body">
        <span class="nominee-card__cat">${getCategoryLabel(n.category)}</span>
        <h3 class="nominee-card__name"><a href="nomine.html?id=${n.id}">${n.name}</a></h3>
        <p class="nominee-card__hit">${n.hit}</p>

        <div class="vote-meter">
          <div class="vote-meter__top">
            <span class="vote-meter__count">${formatNumber(n.votes)} voix</span>
            <span class="vote-meter__pct">${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
        </div>

        <div class="nominee-card__actions">
          <button type="button" class="btn btn--gold btn--sm" data-vote-id="${n.id}">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
            Voter
          </button>
          <a href="nomine.html?id=${n.id}" class="btn btn--outline btn--sm" title="Voir la fiche complète">Profil</a>
          <button type="button" class="icon-btn" data-share-id="${n.id}" title="Partager le lien de vote" aria-label="Partager ${n.name}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          </button>
        </div>
      </div>
    </article>
  `;
}

function bindNomineeCardActions(container) {
  container.querySelectorAll('[data-vote-id]').forEach((btn) => {
    btn.addEventListener('click', () => openVoteModal(Number(btn.dataset.voteId)));
  });

  container.querySelectorAll('[data-share-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nominee = state.nominees.find((x) => x.id === Number(btn.dataset.shareId));
      if (!nominee) return;
      const text = `Soutenez ${nominee.name} (CODE ${nominee.code}) sur FIVE SCHOOL 2026 !`;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).catch(() => {});
      }
      showToast(`Lien de vote copié pour ${nominee.name} (CODE ${nominee.code})`);
    });
  });
}

// Render Category Tabs
function renderCategoryTabs() {
  const container = document.getElementById('categoryTabs');
  if (!container) return;
  container.innerHTML = CATEGORIES.map((cat) => {
    const count =
      cat.id === 'all'
        ? state.nominees.length
        : state.nominees.filter((n) => n.category === cat.id).length;
    return `
      <button type="button" class="cat-tab ${activeCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}" role="tab" aria-selected="${activeCategory === cat.id}">
        ${cat.label}
        <span class="cat-tab__count">(${count})</span>
      </button>
    `;
  }).join('');

  container.querySelectorAll('.cat-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat;
      renderCategoryTabs();
      renderNominees();
      const activeTab = container.querySelector('.cat-tab.active');
      if (activeTab && window.matchMedia('(max-width: 979px)').matches) {
        activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    });
  });
}

// Render Nominees Grid
function renderNominees() {
  const grid = document.getElementById('nomineesGrid');
  if (!grid) return;
  const emptyState = document.getElementById('emptyState');

  let list = state.nominees.filter((n) => {
    const matchesCat = activeCategory === 'all' || n.category === activeCategory;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      n.name.toLowerCase().includes(q) ||
      n.code.toLowerCase().includes(q) ||
      n.hit.toLowerCase().includes(q) ||
      getCategoryLabel(n.category).toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  if (sortMode === 'votes-desc') {
    list.sort((a, b) => b.votes - a.votes);
  } else if (sortMode === 'name-asc') {
    list.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sortMode === 'code-asc') {
    list.sort((a, b) => a.code.localeCompare(b.code));
  }

  if (!list.length) {
    grid.innerHTML = '';
    if (emptyState) emptyState.hidden = false;
    return;
  }

  if (emptyState) emptyState.hidden = true;
  grid.innerHTML = list.map((n, idx) => buildNomineeCardHtml(n, idx)).join('');
  if (window.matchMedia('(max-width: 979px)').matches) {
    grid.classList.remove('is-switching');
    void grid.offsetWidth;
    grid.classList.add('is-switching');
  }
  bindNomineeCardActions(grid);
  attach3DTilt(grid.querySelectorAll('.nominee-card'));
  observeMobileSpotlight(grid);
  observeMobileCardReveal(grid);
  observeProgressBars(grid);
}

// Render Leaderboard & Podium
function initLeaderboardFilter() {
  const select = document.getElementById('leaderboardCategory');
  if (!select) return;
  select.innerHTML = CATEGORIES.map(
    (c) => `<option value="${c.id}">${c.label}</option>`
  ).join('');
  select.addEventListener('change', () => {
    leaderboardCat = select.value;
    renderLeaderboard();
  });
}

function renderLeaderboard() {
  const podiumEl = document.getElementById('podiumContainer');
  const timelineEl = document.getElementById('rankingTimeline');
  if (!podiumEl || !timelineEl) return;
  const filtered = state.nominees
    .filter((n) => leaderboardCat === 'all' || n.category === leaderboardCat)
    .sort((a, b) => b.votes - a.votes);

  const totalPool = filtered.reduce((s, n) => s + n.votes, 0) || 1;
  const top3 = filtered.slice(0, 3);

  // Order podium visually as: 2nd, 1st, 3rd on desktop
  const podiumOrder =
    top3.length === 3 ? [top3[1], top3[0], top3[2]] : top3;

  podiumEl.innerHTML = podiumOrder
    .map((n) => {
      const actualRank = top3.findIndex((x) => x.id === n.id) + 1;
      const medal = actualRank === 1 ? '1er • LEADER' : actualRank === 2 ? '2e PLACE' : '3e PLACE';
      return `
        <div class="podium-card podium-card--${actualRank}">
          <span class="podium-card__crown">${medal}</span>
          <img src="${n.image}" alt="${n.name}" class="podium-card__avatar" />
          <h3 class="podium-card__name">${n.name}</h3>
          <p class="podium-card__cat">${getCategoryLabel(n.category)}</p>
          <div class="podium-card__votes">${formatNumber(n.votes)} voix</div>
        </div>
      `;
    })
    .join('');

  const countLabel = document.getElementById('timelineCountLabel');
  const leaderVotes = filtered[0] ? filtered[0].votes : 0;

  if (countLabel) {
    countLabel.textContent = `${filtered.length} nominé${filtered.length > 1 ? 's' : ''} classés du 1er au ${filtered.length}e`;
  }

  timelineEl.innerHTML =
    `<div class="tl-spine-fill" id="tlSpineFill" aria-hidden="true"></div>` +
    filtered
    .map((n, idx) => {
      const rank = idx + 1;
      const pct = Math.max(2, Math.round((n.votes / totalPool) * 100));
      const sideClass = idx % 2 === 1 ? 'tl-item--right' : '';
      const nodeRankClass = rank <= 3 ? `tl-node--${rank}` : '';
      const cardRankClass = rank === 1 ? 'tl-card--1' : '';
      const gap = leaderVotes - n.votes;
      const gapHtml =
        rank === 1
          ? `<span class="tl-card__gap tl-card__gap--leader">★ En tête</span>`
          : `<span class="tl-card__gap">-${formatNumber(gap)} voix du 1er</span>`;
      const rankLabel = rank === 1 ? '1er' : `${rank}e`;

      return `
        <div class="tl-item ${sideClass}" style="transition-delay: ${Math.min(idx * 65, 500)}ms">
          <div class="tl-node ${nodeRankClass}" title="Rang #${rank}">${rankLabel}</div>
          <article class="tl-card ${cardRankClass}">
            <div class="tl-card__top">
              <div class="tl-card__identity">
                <a href="nomine.html?id=${n.id}"><img src="${n.image}" alt="${n.name}" class="tl-card__avatar" loading="lazy" /></a>
                <div style="min-width:0">
                  <h4 class="tl-card__name"><a href="nomine.html?id=${n.id}">${n.name}</a></h4>
                  <div class="tl-card__meta">CODE ${n.code} • ${getCategoryLabel(n.category)}</div>
                </div>
              </div>
              <div class="tl-card__votes-box">
                <span class="tl-card__votes">${formatNumber(n.votes)}</span>
                ${gapHtml}
              </div>
            </div>
            <div class="tl-card__bottom">
              <div class="tl-card__meter">
                <div class="tl-card__pct-row">
                  <span>Part des votes</span>
                  <strong style="color:var(--gold-1)">${pct}%</strong>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${pct}%"></div>
                </div>
              </div>
              <button type="button" class="btn btn--outline btn--sm" data-lb-vote="${n.id}">Booster</button>
            </div>
          </article>
        </div>
      `;
    })
    .join('');

  timelineEl.querySelectorAll('[data-lb-vote]').forEach((btn) => {
    btn.addEventListener('click', () => openVoteModal(Number(btn.dataset.lbVote)));
  });

  attach3DTilt(timelineEl.querySelectorAll('.tl-card'));
  observeTimelineItems(timelineEl.querySelectorAll('.tl-item'));
  observeMobileSpotlight(podiumEl);
  observeMobileSpotlight(timelineEl);
  updateTimelineScrub();
}

function observeTimelineItems(items) {
  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('tl-visible');
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );
  items.forEach((item) => obs.observe(item));
}

// Vote Modal Logic
function openVoteModal(nomineeId) {
  const nominee = state.nominees.find((n) => n.id === nomineeId);
  if (!nominee) return;

  selectedNomineeId = nomineeId;
  selectedVoteCount = 25;
  selectedVoteMethod = 'Orange Money';

  document.getElementById('voteStepForm').hidden = false;
  document.getElementById('voteStepSuccess').hidden = true;

  document.getElementById('modalNomineeHeader').innerHTML = `
    <img src="${nominee.image}" alt="${nominee.name}" />
    <div>
      <span class="section-kicker" style="margin-bottom:2px">${getCategoryLabel(nominee.category)}</span>
      <h3 style="margin:0;font-size:1.18rem">${nominee.name}</h3>
      <span class="muted" style="font-size:0.82rem">CODE ${nominee.code} • ${formatNumber(nominee.votes)} voix actuelles</span>
    </div>
  `;

  document.getElementById('customVotesInput').value = selectedVoteCount;
  syncPackButtons();
  syncPaymentButtons('votePaymentMethods', selectedVoteMethod);
  updateVoteSummary();

  document.getElementById('voteModal').hidden = false;
}

function syncPackButtons() {
  document.querySelectorAll('#packsGrid .pack-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.votes) === selectedVoteCount);
  });
}

function syncPaymentButtons(containerId, method) {
  document.querySelectorAll(`#${containerId} .pm-card`).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.method === method);
  });
}

function updateVoteSummary() {
  const total = selectedVoteCount * VOTE_UNIT_PRICE;
  document.getElementById('voteSummaryMeta').textContent = `${formatNumber(selectedVoteCount)} voix • ${selectedVoteMethod}`;
  const totalEl = document.getElementById('voteSummaryTotal');
  totalEl.textContent = `${formatNumber(total)} FCFA`;
  totalEl.classList.remove('price-pop');
  void totalEl.offsetWidth;
  totalEl.classList.add('price-pop');
  document.getElementById('confirmVoteBtn').textContent = `Confirmer et Payer ${formatNumber(total)} FCFA`;
}

// Espace Votant Modal
function openVoterSpace() {
  renderVoterSpace();
  document.getElementById('voterSpaceModal').hidden = false;
}

function renderVoterSpace() {
  document.getElementById('myVotesCount').textContent = state.voteHistory.length;

  const votesPanel = document.getElementById('spaceVotesPanel');
  if (!state.voteHistory.length) {
    votesPanel.innerHTML = `<div class="space-empty">Vous n'avez pas encore voté dans cette session.<br/>Choisissez un nominé pour soutenir votre favori !</div>`;
  } else {
    votesPanel.innerHTML = `<div class="space-list">${state.voteHistory
      .map(
        (v) => `
          <div class="space-item">
            <div>
              <strong>${v.nomineeName}</strong> <span class="badge-gold">+${formatNumber(v.votes)} voix</span>
              <div class="muted" style="font-size:0.8rem">${v.category} • ${v.method} • ${v.date}</div>
            </div>
            <div class="text-right">
              <strong style="color:var(--gold-1)">${formatNumber(v.amount)} FCFA</strong>
              <div class="muted" style="font-size:0.75rem">Réf : ${v.txId}</div>
            </div>
          </div>
        `
      )
      .join('')}</div>`;
  }
}

// Countdown Timer
function startCountdown() {
  const daysEl = document.getElementById('cdDays');
  if (!daysEl) return;

  const target = new Date();
  target.setDate(target.getDate() + 18);
  target.setHours(23, 59, 59, 0);

  function tick() {
    const diff = Math.max(0, target.getTime() - Date.now());
    const d = Math.floor(diff / (1000 * 60 * 60 * 24));
    const h = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const m = Math.floor((diff / (1000 * 60)) % 60);
    const s = Math.floor((diff / 1000) % 60);

    daysEl.textContent = String(d).padStart(2, '0');
    document.getElementById('cdHours').textContent = String(h).padStart(2, '0');
    document.getElementById('cdMins').textContent = String(m).padStart(2, '0');
    const secEl = document.getElementById('cdSecs');
    secEl.textContent = String(s).padStart(2, '0');
    secEl.classList.remove('tick-pop');
    void secEl.offsetWidth;
    secEl.classList.add('tick-pop');
  }

  tick();
  setInterval(tick, 1000);
}

// Event Listeners Setup
function bindEvents() {
  // Search & Sort (votes.html)
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      renderNominees();
    });
  }

  const sortSelect = document.getElementById('sortSelect');
  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderNominees();
    });
  }

  const resetBtn = document.getElementById('resetFiltersBtn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      activeCategory = 'all';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      renderCategoryTabs();
      renderNominees();
    });
  }

  // Mobile Menu with smooth open/close animations
  const menuToggle = document.getElementById('menuToggle');
  const mobileNav = document.getElementById('mobileNav');
  function closeMobileNav() {
    if (!mobileNav || mobileNav.hidden || mobileNav.classList.contains('is-closing')) return;
    mobileNav.classList.add('is-closing');
    if (menuToggle) menuToggle.setAttribute('aria-expanded', 'false');
    setTimeout(() => {
      mobileNav.hidden = true;
      mobileNav.classList.remove('is-closing');
    }, 230);
  }
  if (menuToggle && mobileNav) {
    menuToggle.addEventListener('click', () => {
      if (mobileNav.hidden) {
        mobileNav.classList.remove('is-closing');
        mobileNav.hidden = false;
        menuToggle.setAttribute('aria-expanded', 'true');
      } else {
        closeMobileNav();
      }
    });
    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        closeMobileNav();
      });
    });
  }

  // Open Voter Space
  const openBtn = document.getElementById('openVoterSpaceBtn');
  if (openBtn) openBtn.addEventListener('click', () => openVoterSpace());
  const mobBtn = document.getElementById('mobileVoterSpaceBtn');
  if (mobBtn) {
    mobBtn.addEventListener('click', () => {
      closeMobileNav();
      openVoterSpace();
    });
  }
  const footerBtn = document.getElementById('footerVoterSpace');
  if (footerBtn) {
    footerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openVoterSpace();
    });
  }

  // Close Modals (animated bottom-sheet exit on mobile)
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModalAnimated(target);
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModalAnimated(backdrop);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not([hidden])').forEach((m) => closeModalAnimated(m));
    }
  });

  // Vote Modal Controls (when voteModal exists on page)
  if (!document.getElementById('voteModal')) return;
  document.querySelectorAll('#packsGrid .pack-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedVoteCount = Number(btn.dataset.votes);
      document.getElementById('customVotesInput').value = selectedVoteCount;
      syncPackButtons();
      updateVoteSummary();
    });
  });

  document.getElementById('customVotesInput').addEventListener('input', (e) => {
    selectedVoteCount = Math.max(1, Math.min(5000, Number(e.target.value) || 1));
    syncPackButtons();
    updateVoteSummary();
  });

  document.getElementById('qtyMinus').addEventListener('click', () => {
    selectedVoteCount = Math.max(1, selectedVoteCount - 1);
    const input = document.getElementById('customVotesInput');
    input.value = selectedVoteCount;
    input.classList.remove('qty-pop');
    void input.offsetWidth;
    input.classList.add('qty-pop');
    syncPackButtons();
    updateVoteSummary();
  });

  document.getElementById('qtyPlus').addEventListener('click', () => {
    selectedVoteCount = Math.min(5000, selectedVoteCount + 1);
    const input = document.getElementById('customVotesInput');
    input.value = selectedVoteCount;
    input.classList.remove('qty-pop');
    void input.offsetWidth;
    input.classList.add('qty-pop');
    syncPackButtons();
    updateVoteSummary();
  });

  document.querySelectorAll('#votePaymentMethods .pm-card').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedVoteMethod = btn.dataset.method;
      syncPaymentButtons('votePaymentMethods', selectedVoteMethod);
      updateVoteSummary();
    });
  });

  // Submit Vote
  document.getElementById('voteForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const nominee = state.nominees.find((n) => n.id === selectedNomineeId);
    if (!nominee) return;

    const btn = document.getElementById('confirmVoteBtn');
    btn.disabled = true;
    btn.textContent = 'Validation du paiement en cours...';

    setTimeout(() => {
      const amount = selectedVoteCount * VOTE_UNIT_PRICE;
      const txId = 'FVS-' + Math.floor(100000 + Math.random() * 900000);
      const now = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

      nominee.votes += selectedVoteCount;
      state.voteHistory.unshift({
        txId,
        nomineeName: nominee.name,
        category: getCategoryLabel(nominee.category),
        votes: selectedVoteCount,
        amount,
        method: selectedVoteMethod,
        date: now
      });
      saveState();

      renderGlobalStats();
      renderNominees();
      renderFeaturedNominees();
      renderCategoryShowcase();
      renderLeaderboard();
      renderNomineeProfile();

      document.getElementById('voteSuccessMsg').textContent = `+${formatNumber(selectedVoteCount)} voix ont été ajoutées à ${nominee.name} !`;
      document.getElementById('voteReceiptBox').innerHTML = `
        <div class="receipt-row"><span>Référence</span><strong>${txId}</strong></div>
        <div class="receipt-row"><span>Candidat soutenu</span><strong>${nominee.name} (CODE ${nominee.code})</strong></div>
        <div class="receipt-row"><span>Nombre de voix</span><strong>+${formatNumber(selectedVoteCount)} voix</strong></div>
        <div class="receipt-row"><span>Montant réglé</span><strong style="color:var(--gold-1)">${formatNumber(amount)} FCFA</strong></div>
        <div class="receipt-row"><span>Opérateur</span><strong>${selectedVoteMethod}</strong></div>
      `;

      btn.disabled = false;
      document.getElementById('voteStepForm').hidden = true;
      document.getElementById('voteStepSuccess').hidden = false;
      launchGoldConfetti();
      spawnVoteBump(`+${formatNumber(selectedVoteCount)} VOIX !`);
      showToast(`Merci ! +${formatNumber(selectedVoteCount)} voix pour ${nominee.name}`);
    }, 850);
  });

  document.getElementById('viewReceiptInSpaceBtn').addEventListener('click', () => {
    document.getElementById('voteModal').hidden = true;
    openVoterSpace();
  });
}

// Init
document.addEventListener('DOMContentLoaded', () => {
  // Read optional ?cat= and ?mobile=1 parameters
  const params = new URLSearchParams(window.location.search);
  if (params.get('mobile') === '1') {
    const mobilePrintStyle = document.createElement('style');
    mobilePrintStyle.textContent =
      '@media print { @page { size: 108mm 215mm; margin: 0; } .hide-xs, .hide-sm { display: none !important; } .hero__content, .profile-hero, .profile-grid, .stats-bar, .podium, .steps-grid, .trust-banner, .footer__grid { grid-template-columns: 1fr !important; } }';
    document.head.appendChild(mobilePrintStyle);
  }
  const urlCat = params.get('cat');
  if (urlCat && CATEGORIES.some((c) => c.id === urlCat)) {
    activeCategory = urlCat;
  }

  renderGlobalStats();
  renderCategoryShowcase();
  renderFeaturedNominees();
  renderCategoryTabs();
  renderNominees();
  initLeaderboardFilter();
  renderLeaderboard();
  renderNomineeProfile();
  bindEvents();
  startCountdown();

  // Luxury Motion & Interactive Animations
  initScrollProgressAndNav();
  initScrollParallax();
  initKineticScrollEffects();
  initBackToTop();
  initCursorGlow();
  initGoldParticles();
  initScrollReveal();
  initScrollCounters();
  initButtonRipples();
  initMobileAnimations();
  attach3DTilt(document.querySelectorAll('.podium-card, .countdown-card'));
  animateCounterElement(document.getElementById('statTotalVotes'), getGlobalTotalVotes());
  animateCounterElement(document.getElementById('heroTotalVotes'), getGlobalTotalVotes());
  startLiveVoteFeed();
});

/* ==========================================================================
   LUXURY ANIMATION ENGINE (Particles, Confetti, 3D Tilt, Scroll Reveal, Feed)
   ========================================================================== */

function initScrollProgressAndNav() {
  const bar = document.getElementById('scrollProgress');
  if (!bar) return;

  window.addEventListener(
    'scroll',
    () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
      bar.style.width = `${progress}%`;
    },
    { passive: true }
  );
}

function initCursorGlow() {
  const glow = document.getElementById('cursorGlow');
  if (!glow || window.matchMedia('(pointer: coarse)').matches) return;

  let mx = window.innerWidth / 2;
  let my = window.innerHeight / 2;
  let gx = mx;
  let gy = my;

  window.addEventListener(
    'mousemove',
    (e) => {
      mx = e.clientX;
      my = e.clientY;
      glow.style.opacity = '1';
    },
    { passive: true }
  );

  function follow() {
    gx += (mx - gx) * 0.12;
    gy += (my - gy) * 0.12;
    glow.style.left = `${gx}px`;
    glow.style.top = `${gy}px`;
    requestAnimationFrame(follow);
  }
  follow();
}

function initGoldParticles() {
  const canvas = document.getElementById('goldParticles');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let w = 0;
  let h = 0;
  const particles = [];
  const COUNT = window.innerWidth < 768 ? 32 : 58;

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    w = canvas.width = rect.width;
    h = canvas.height = rect.height;
  }

  resize();
  window.addEventListener('resize', resize);

  for (let i = 0; i < COUNT; i++) {
    particles.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: Math.random() * 2.4 + 0.7,
      vy: -(Math.random() * 0.55 + 0.18),
      vx: (Math.random() - 0.5) * 0.25,
      alpha: Math.random() * 0.65 + 0.2,
      twinkle: Math.random() * Math.PI * 2
    });
  }

  function loop() {
    ctx.clearRect(0, 0, w, h);
    for (const p of particles) {
      p.y += p.vy;
      p.x += p.vx;
      p.twinkle += 0.035;

      if (p.y < -10) {
        p.y = h + 10;
        p.x = Math.random() * w;
      }
      if (p.x < -10) p.x = w + 10;
      if (p.x > w + 10) p.x = -10;

      const a = p.alpha * (0.6 + 0.4 * Math.sin(p.twinkle));
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(252, 227, 138, ${a.toFixed(3)})`;
      ctx.shadowBlur = 10;
      ctx.shadowColor = 'rgba(212, 175, 55, 0.8)';
      ctx.fill();
    }
    requestAnimationFrame(loop);
  }
  loop();
}

function attach3DTilt(elements) {
  if (window.matchMedia('(pointer: coarse)').matches) return;

  elements.forEach((el) => {
    if (el.dataset.tiltBound) return;
    el.dataset.tiltBound = '1';

    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const rx = ((y / rect.height) - 0.5) * -9;
      const ry = ((x / rect.width) - 0.5) * 9;

      el.style.setProperty('--mx', `${(x / rect.width) * 100}%`);
      el.style.setProperty('--my', `${(y / rect.height) * 100}%`);
      el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-5px)`;
    });

    el.addEventListener('mouseleave', () => {
      el.style.transform = '';
    });
  });
}

function initScrollReveal() {
  const configs = [
    { sel: '.section-head > div:first-child', cls: 'reveal--left' },
    { sel: '.controls-bar, #leaderboardCategory', cls: 'reveal--right' },
    { sel: '.stats-bar, .trust-banner', cls: 'reveal--zoom' },
    { sel: '.podium-card, .step-card', cls: 'reveal--flip' },
    { sel: '.section-head--center, .category-tabs, .timeline-header, .footer__grid > div', cls: '' }
  ];

  const allTargets = new Set(document.querySelectorAll('.reveal'));
  configs.forEach(({ sel, cls }) => {
    document.querySelectorAll(sel).forEach((el, i) => {
      el.classList.add('reveal');
      if (cls) el.classList.add(cls);
      el.style.transitionDelay = `${Math.min(i * 90, 360)}ms`;
      allTargets.add(el);
    });
  });

  attach3DTilt(document.querySelectorAll('.about-card, .sponsor-card'));

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
  );

  allTargets.forEach((el) => observer.observe(el));

  // Scroll-triggered progress bar fill on nominee cards
  const barObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.remove('bar-waiting');
          barObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.2 }
  );

  document.querySelectorAll('.progress-fill').forEach((bar) => {
    bar.classList.add('bar-waiting');
    barObserver.observe(bar);
  });
}

function initScrollParallax() {
  const header = document.getElementById('header');
  const heroImg = document.querySelector('.hero__img');
  const heroContent = document.querySelector('.hero__content');
  const scrollCue = document.getElementById('scrollCue');
  const beam1 = document.querySelector('.hero__beam--1');
  const beam2 = document.querySelector('.hero__beam--2');
  let ticking = false;

  function onScroll() {
    const y = window.scrollY;

    if (header) header.classList.toggle('scrolled', y > 50);
    if (scrollCue) scrollCue.classList.toggle('is-hidden', y > 100);

    // Subtle Hero Parallax while hero is visible
    if (y < window.innerHeight * 1.2) {
      if (heroImg) {
        heroImg.style.transform = `scale(${(1.04 + y * 0.00018).toFixed(4)}) translate3d(0, ${(y * 0.24).toFixed(1)}px, 0)`;
      }
      if (heroContent) {
        const fade = Math.max(0.25, 1 - y / 750);
        heroContent.style.transform = `translate3d(0, ${(y * 0.12).toFixed(1)}px, 0)`;
        heroContent.style.opacity = fade.toFixed(3);
      }
      if (beam1) beam1.style.transform = `translateY(${(y * 0.18).toFixed(1)}px)`;
      if (beam2) beam2.style.transform = `translateY(${(y * 0.26).toFixed(1)}px)`;
    }

    updateTimelineScrub();
    ticking = false;
  }

  window.addEventListener(
    'scroll',
    () => {
      if (!ticking) {
        requestAnimationFrame(onScroll);
        ticking = true;
      }
    },
    { passive: true }
  );
}

function updateTimelineScrub() {
  const timeline = document.getElementById('rankingTimeline');
  const spineFill = document.getElementById('tlSpineFill');
  if (!timeline || !spineFill) return;

  const rect = timeline.getBoundingClientRect();
  const triggerY = window.innerHeight * 0.62;
  const filledPx = Math.max(0, Math.min(rect.height, triggerY - rect.top));
  const pct = rect.height > 0 ? (filledPx / rect.height) * 100 : 0;
  spineFill.style.height = `${pct.toFixed(2)}%`;

  timeline.querySelectorAll('.tl-item').forEach((item) => {
    const itemMid = item.getBoundingClientRect().top + item.offsetHeight * 0.45;
    item.classList.toggle('tl-passed', itemMid <= triggerY);
  });
}

function initBackToTop() {
  const btn = document.getElementById('backToTop');
  const circle = document.getElementById('backToTopCircle');
  if (!btn || !circle) return;

  const circumference = 2 * Math.PI * 21; // r = 21
  circle.style.strokeDasharray = `${circumference}`;

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      const docH = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docH > 0 ? Math.min(1, y / docH) : 0;
      circle.style.strokeDashoffset = `${circumference * (1 - ratio)}`;
      btn.classList.toggle('visible', y > 320);
    },
    { passive: true }
  );

  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function initScrollCounters() {
  const counters = document.querySelectorAll('[data-count-to]');
  if (!counters.length) return;

  const obs = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const el = entry.target;
        const target = Number(el.dataset.countTo) || 0;
        const suffix = el.dataset.suffix || '';
        const duration = 1100;
        const start = performance.now();

        function step(now) {
          const t = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - t, 3);
          el.textContent = `${Math.round(target * eased)}${suffix}`;
          if (t < 1) requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
        obs.unobserve(el);
      });
    },
    { threshold: 0.4 }
  );

  counters.forEach((c) => obs.observe(c));
}

function initButtonRipples() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn, .pack-btn, .pm-card');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.style.position = btn.style.position || 'relative';
    btn.style.overflow = 'hidden';
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 620);
  });
}

function animateCounterElement(el, targetVal) {
  if (!el) return;
  const startVal = Math.max(0, targetVal - Math.min(targetVal, 45000));
  const duration = 1200;
  const startTime = performance.now();

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 3);
    const current = Math.round(startVal + (targetVal - startVal) * eased);
    el.textContent = formatNumber(current);
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function spawnVoteBump(label) {
  const el = document.createElement('div');
  el.className = 'vote-bump';
  el.textContent = label;
  el.style.left = `${window.innerWidth / 2 - 60}px`;
  el.style.top = `${window.innerHeight / 2 - 40}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1350);
}

function launchGoldConfetti() {
  const canvas = document.getElementById('confettiCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#fce38a', '#d4af37', '#fff4c2', '#f59e0b', '#ffffff'];
  const pieces = [];
  for (let i = 0; i < 110; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 11 + 4;
    pieces.push({
      x: canvas.width / 2,
      y: canvas.height * 0.45,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 6,
      size: Math.random() * 7 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * 360,
      vrot: (Math.random() - 0.5) * 14,
      life: 1
    });
  }

  function frame() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.vx *= 0.985;
      p.rot += p.vrot;
      p.life -= 0.014;

      if (p.life > 0) {
        alive = true;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate((p.rot * Math.PI) / 180);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.6);
        ctx.restore();
      }
    }
    if (alive) {
      requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }
  frame();
}

function startLiveVoteFeed() {
  const feed = document.getElementById('liveFeed');
  const feedText = document.getElementById('liveFeedText');
  if (!feed || !feedText) return;

  const operators = ['Orange Money', 'Moov Money', 'Wave', 'Sama Money'];
  const packs = [5, 10, 25, 50, 100];

  function showOne() {
    const nominee = state.nominees[Math.floor(Math.random() * state.nominees.length)];
    const op = operators[Math.floor(Math.random() * operators.length)];
    const qty = packs[Math.floor(Math.random() * packs.length)];

    feedText.innerHTML = `<strong>+${qty} voix</strong> pour <strong>${nominee.name}</strong> via ${op}`;
    feed.classList.remove('hiding');
    feed.hidden = false;

    setTimeout(() => {
      feed.classList.add('hiding');
      setTimeout(() => {
        feed.hidden = true;
      }, 340);
    }, 4200);
  }

  setTimeout(() => {
    showOne();
    setInterval(showOne, 9500);
  }, 3200);
}


function initKineticScrollEffects() {
  const marqueeTrack = document.getElementById('scrollMarqueeTrack');
  const grids = [
    document.getElementById('nomineesGrid'),
    document.getElementById('rankingTimeline')
  ].filter(Boolean);

  let lastY = window.scrollY;
  let currentSkew = 0;
  let targetSkew = 0;
  let marqueeOffset = 0;

  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      const delta = y - lastY;
      lastY = y;

      // Clamp kinetic skew between -3.5deg and +3.5deg
      targetSkew = Math.max(-3.5, Math.min(3.5, delta * 0.08));
      marqueeOffset -= delta * 0.55;
    },
    { passive: true }
  );

  function animateLoop() {
    // Smoothly spring skew back toward 0
    currentSkew += (targetSkew - currentSkew) * 0.14;
    targetSkew *= 0.82;

    if (Math.abs(currentSkew) > 0.02) {
      grids.forEach((g) => {
        g.style.transform = `skewY(${currentSkew.toFixed(2)}deg)`;
      });
    } else {
      grids.forEach((g) => {
        if (g.style.transform) g.style.transform = '';
      });
    }

    // Continuous gentle drift + scroll acceleration on marquee
    if (marqueeTrack) {
      marqueeOffset -= 0.45;
      const halfWidth = marqueeTrack.scrollWidth / 2 || 800;
      if (marqueeOffset <= -halfWidth) marqueeOffset += halfWidth;
      if (marqueeOffset > 0) marqueeOffset -= halfWidth;
      marqueeTrack.style.transform = `translate3d(${marqueeOffset.toFixed(1)}px, 0, 0)`;
    }

    requestAnimationFrame(animateLoop);
  }
  animateLoop();
}


/* ==========================================================================
   NOMINEE PROFILE PAGE & FOLLOWERS / FOLLOWING CARD (nomine.html)
   ========================================================================== */

const COMMUNITY_SUPPORTERS = [
  { name: 'Salifou Diallo', role: 'Fan Club • Lycée Askia', initials: 'SD' },
  { name: 'Rokia Doumbia', role: 'Camarade de classe • Bamako', initials: 'RD' },
  { name: 'Drissa Kéïta', role: 'Supporter Officiel FIVE SCHOOL', initials: 'DK' },
  { name: 'Hawa Berthé', role: 'Club Culturel • ACI 2000', initials: 'HB' },
  { name: 'Mahamadou Fofana', role: 'Ancien Lauréat • Bamako', initials: 'MF' },
  { name: 'Bintou Camara', role: 'Ambassadrice Lycée', initials: 'BC' },
  { name: 'Abdoulaye Samaké', role: 'Supporter • Badalabougou', initials: 'AS' },
  { name: 'Djeneba Togola', role: 'Comité des Élèves', initials: 'DT' }
];

let activeRivalScope = 'global';

function getCurrentProfileNominee() {
  const params = new URLSearchParams(window.location.search);
  const id = Number(params.get('id')) || 1;
  return state.nominees.find((n) => n.id === id) || state.nominees[0];
}

function getNomineeBio(nominee) {
  const bios = {
    danseur: `${nominee.name} enflamme les scènes scolaires de Bamako par sa maîtrise technique et son énergie communicative. Passionné depuis le collège, il mêle chorégraphies afro-urbaines modernes et rythmes maliens pour représenter fièrement son établissement à la grande finale FIVE SCHOOL 2026.`,
    rappeur: `${nominee.name} s'est imposé comme l'une des plumes les plus percutantes de sa génération. Avec un flow maîtrisé et des textes engagés autour de la jeunesse et de la persévérance scolaire, il porte haut les couleurs de son lycée dans la catégorie Meilleur Rappeur.`,
    poesie: `À travers une voix posée et des vers vibrants, ${nominee.name} captive le public dès les premières syllabes. Ses textes de slam et de poésie célèbrent l'espoir, l'éducation et la richesse culturelle du Mali.`,
    chant: `Doté d'une sensibilité vocale remarquable, ${nominee.name} marie harmonies soul, acoustique et sonorités ouest-africaines. Chaque prestation scénique suscite l'émotion et l'enthousiasme des élèves et du jury.`,
    humour: `Roi de la répartie et de l'autodérision, ${nominee.name} transforme le quotidien des lycéens en sketchs mémorables. Son charisme naturel fait de chacune de ses apparitions un moment fort de FIVE SCHOOL 2026.`,
    'miss-mister': `Incarnant l'élégance, l'éloquence et l'engagement citoyen, ${nominee.name} défend un projet dédié à la solidarité et à l'excellence scolaire auprès des jeunes de Bamako.`,
    art: `Crayon ou pinceau en main, ${nominee.name} donne vie à des portraits saisissants et des fresques inspirées du patrimoine malien. Son talent visuel a déjà marqué plusieurs expositions inter-écoles.`
  };
  return bios[nominee.category] || `${nominee.name} représente fièrement son établissement à la compétition inter-écoles FIVE SCHOOL 2026.`;
}

function renderNomineeProfile() {
  const heroEl = document.getElementById('profileHero');
  const bioEl = document.getElementById('profileBioCard');
  if (!heroEl || !bioEl) return;

  if (!Array.isArray(state.followedIds)) state.followedIds = [];

  const nominee = getCurrentProfileNominee();
  const isFollowing = state.followedIds.includes(nominee.id);
  const rankCat = getRankInCategory(nominee);
  const globalSorted = [...state.nominees].sort((a, b) => b.votes - a.votes);
  const rankGlobal = globalSorted.findIndex((x) => x.id === nominee.id) + 1;
  const catTotal = getCategoryTotalVotes(nominee.category) || 1;
  const pct = Math.min(100, Math.round((nominee.votes / catTotal) * 100));

  const [schoolPart, specialtyPart] = nominee.hit.split('—').map((s) => s.trim());
  const leaderVotes = globalSorted[0] ? globalSorted[0].votes : nominee.votes;
  const gapLeader = leaderVotes - nominee.votes;

  document.title = `${nominee.name} — Profil Candidat | FIVE SCHOOL 2026`;
  const crumb = document.getElementById('breadcrumbNomineeName');
  if (crumb) crumb.textContent = nominee.name;

  heroEl.innerHTML = `
    <div class="profile-hero__media">
      <img src="${nominee.image}" alt="${nominee.name}" />
      <span class="nominee-rank ${rankCat <= 3 ? 'nominee-rank--' + rankCat : ''}">#${rankCat} Catégorie</span>
      <span class="nominee-code">CODE ${nominee.code}</span>
    </div>
    <div>
      <div class="profile-hero__badges">
        <span class="badge-gold">${getCategoryLabel(nominee.category)}</span>
        <span class="pay-pill pay-pill--card">Rang global : #${rankGlobal} / ${state.nominees.length}</span>
      </div>
      <h1 class="profile-hero__name">${nominee.name}</h1>
      <p class="profile-hero__school">${nominee.hit}</p>

      <div class="profile-hero__stats">
        <div class="profile-stat">
          <strong>${formatNumber(nominee.votes)}</strong>
          <span>Voix validées (${pct}%)</span>
        </div>
        <div class="profile-stat">
          <strong>#${rankCat}</strong>
          <span>Rang en catégorie</span>
        </div>
        <div class="profile-stat">
          <strong>${gapLeader === 0 ? '★ Leader' : '-' + formatNumber(gapLeader)}</strong>
          <span>${gapLeader === 0 ? 'En tête du classement' : 'Écart avec le 1er'}</span>
        </div>
      </div>

      <div class="vote-meter" style="margin-bottom:1.15rem">
        <div class="progress-track">
          <div class="progress-fill" style="width:${pct}%"></div>
        </div>
      </div>

      <div class="profile-hero__actions">
        <button type="button" class="btn btn--gold btn--lg" id="profileVoteBtn">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>
          Voter pour ${nominee.name}
        </button>
        <button type="button" class="btn btn--outline btn--lg" id="profileShareBtn">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          Partager le profil
        </button>
      </div>
    </div>
  `;

  document.getElementById('profileVoteBtn').addEventListener('click', () => openVoteModal(nominee.id));
  document.getElementById('profileShareBtn').addEventListener('click', () => {
    const text = `Soutenez ${nominee.name} (CODE ${nominee.code}) sur FIVE SCHOOL 2026 !`;
    if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
    showToast(`Lien de profil copié pour ${nominee.name} !`);
  });

  // Bio & Details Card
  bioEl.innerHTML = `
    <div class="profile-card__head">
      <div>
        <span class="section-kicker" style="margin:0">PRÉSENTATION DU CANDIDAT</span>
        <h2 class="profile-card__title">Parcours &amp; Description</h2>
      </div>
    </div>
    <p class="profile-bio-text">${getNomineeBio(nominee)}</p>
    <div class="bio-details">
      <div class="bio-detail-box"><span>Établissement &amp; Classe</span><strong>${schoolPart || nominee.hit}</strong></div>
      <div class="bio-detail-box"><span>Spécialité</span><strong>${specialtyPart || getCategoryLabel(nominee.category)}</strong></div>
      <div class="bio-detail-box"><span>Code Officiel</span><strong>CODE ${nominee.code}</strong></div>
      <div class="bio-detail-box"><span>Ville</span><strong>Bamako, Mali</strong></div>
    </div>
    <div class="bio-tags">
      <span class="bio-tag">#FiveSchool2026</span>
      <span class="bio-tag">#${getCategoryLabel(nominee.category).replace(/\s+/g, '')}</span>
      <span class="bio-tag">#TalentsDuMali</span>
      <span class="bio-tag">#Code${nominee.code}</span>
    </div>
  `;

  // Related Nominees
  const relatedEl = document.getElementById('relatedNominees');
  if (relatedEl) {
    const others = state.nominees.filter((x) => x.id !== nominee.id).slice(0, 4);
    relatedEl.innerHTML = others
      .map(
        (o) => `
          <a href="nomine.html?id=${o.id}" class="related-card">
            <img src="${o.image}" alt="${o.name}" loading="lazy" />
            <div>
              <strong>${o.name}</strong>
              <span>${getCategoryLabel(o.category)}</span>
            </div>
          </a>
        `
      )
      .join('');
  }

  // Render Direct Rivals & Vote Gap Card
  renderRivalsCard(nominee);
}

function renderRivalsCard(nominee) {
  const ladderEl = document.getElementById('rivalsLadder');
  const badgeEl = document.getElementById('rivalsRankBadge');
  const hintEl = document.getElementById('rivalsHint');
  if (!ladderEl) return;

  const pool =
    activeRivalScope === 'category'
      ? state.nominees.filter((n) => n.category === nominee.category)
      : [...state.nominees];
  pool.sort((a, b) => b.votes - a.votes);

  const idx = pool.findIndex((n) => n.id === nominee.id);
  const rank = idx + 1;
  const ahead = idx > 0 ? pool[idx - 1] : null;
  const behind = idx >= 0 && idx < pool.length - 1 ? pool[idx + 1] : null;

  if (badgeEl) {
    badgeEl.textContent =
      activeRivalScope === 'category'
        ? `#${rank} / ${pool.length} (Catégorie)`
        : `#${rank} / ${pool.length} (Global)`;
  }

  if (hintEl) {
    hintEl.textContent =
      activeRivalScope === 'category'
        ? `Écart de voix en ${getCategoryLabel(nominee.category)} avec le candidat juste devant et juste derrière.`
        : `Écart de voix au classement général avec le candidat qu'il suit (devant) et celui qui le suit (derrière).`;
  }

  // Bind scope tabs once
  document.querySelectorAll('[data-rival-scope]').forEach((tab) => {
    tab.classList.toggle('active', tab.dataset.rivalScope === activeRivalScope);
    tab.setAttribute('aria-selected', String(tab.dataset.rivalScope === activeRivalScope));
    if (!tab.dataset.bound) {
      tab.dataset.bound = '1';
      tab.addEventListener('click', () => {
        activeRivalScope = tab.dataset.rivalScope;
        renderRivalsCard(getCurrentProfileNominee());
      });
    }
  });

  function buildVsCardHtml(rival, rivalRank, mode) {
    const isAheadMode = mode === 'ahead';
    const diff = isAheadMode ? rival.votes - nominee.votes : nominee.votes - rival.votes;
    const sum = nominee.votes + rival.votes || 1;
    const leftPct = Math.round((nominee.votes / sum) * 100);
    const rightPct = 100 - leftPct;
    const diffSign = isAheadMode ? `-${formatNumber(diff)}` : `+${formatNumber(diff)}`;
    const diffCls = isAheadMode ? 'vs-diff--behind' : 'vs-diff--ahead';
    const titleLabel = isAheadMode ? "▲ Duel avec celui qu'il suit" : '▼ Duel avec celui qui le suit';
    const footText = isAheadMode
      ? `Il manque ${formatNumber(diff + 1)} pts pour passer #${rivalRank}`
      : `${formatNumber(diff)} pts d'avance sur #${rivalRank}`;

    return `
      <div class="vs-card">
        <div class="vs-card__head">
          <span>${titleLabel}</span>
          <span>${leftPct}% — ${rightPct}%</span>
        </div>

        <div class="vs-matchup">
          <div class="vs-fighter vs-fighter--self">
            <div class="vs-fighter__avatar-wrap">
              <img src="${nominee.image}" alt="${nominee.name}" class="vs-fighter__avatar" />
              <span class="vs-fighter__rank">#${rank}</span>
            </div>
            <span class="vs-fighter__name">${nominee.name}</span>
            <span class="vs-fighter__votes">${formatNumber(nominee.votes)} pts</span>
          </div>

          <div class="vs-center">
            <span class="vs-badge">VS</span>
            <span class="vs-diff ${diffCls}">${diffSign} pts</span>
          </div>

          <a href="nomine.html?id=${rival.id}" class="vs-fighter" title="Voir le profil de ${rival.name}">
            <div class="vs-fighter__avatar-wrap">
              <img src="${rival.image}" alt="${rival.name}" class="vs-fighter__avatar" />
              <span class="vs-fighter__rank">#${rivalRank}</span>
            </div>
            <span class="vs-fighter__name">${rival.name}</span>
            <span class="vs-fighter__votes">${formatNumber(rival.votes)} pts</span>
          </a>
        </div>

        <div class="vs-bar" aria-hidden="true">
          <div class="vs-bar__left" style="width:${leftPct}%"></div>
          <div class="vs-bar__right" style="width:${rightPct}%"></div>
        </div>

        <div class="vs-card__foot">
          <span>${footText}</span>
          <button type="button" class="social-mini-btn" data-vs-boost="${nominee.id}">Booster</button>
        </div>
      </div>
    `;
  }

  const aheadHtml = ahead
    ? buildVsCardHtml(ahead, rank - 1, 'ahead')
    : `
      <div class="rival-slot rival-slot--empty">
        <strong style="color:var(--gold-1)">★ 1er en tête !</strong><br/>
        Aucun candidat devant ${nominee.name} dans ce classement.
      </div>
    `;

  const behindHtml = behind
    ? buildVsCardHtml(behind, rank + 1, 'behind')
    : `
      <div class="rival-slot rival-slot--empty">
        Dernier du classement actuel — votez pour le faire remonter !
      </div>
    `;

  ladderEl.innerHTML = aheadHtml + behindHtml;
  if (window.matchMedia('(max-width: 979px)').matches) {
    ladderEl.classList.remove('is-switching');
    void ladderEl.offsetWidth;
    ladderEl.classList.add('is-switching');
  }

  ladderEl.querySelectorAll('[data-vs-boost]').forEach((btn) => {
    btn.addEventListener('click', () => openVoteModal(Number(btn.dataset.vsBoost)));
  });

  observeMobileSpotlight(ladderEl);
}

/* ==========================================================================
   MOBILE ENHANCED ANIMATION ENGINE (Spotlight, Touch Spark, Swipe Sheets)
   ========================================================================== */

let mobileSpotlightObserver = null;
let progressBarObserver = null;

function observeProgressBars(root = document) {
  if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!progressBarObserver) {
    progressBarObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.remove('bar-waiting');
            progressBarObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.18 }
    );
  }
  root.querySelectorAll('.progress-fill').forEach((bar) => {
    if (bar.dataset.barObserved) return;
    bar.dataset.barObserved = '1';
    bar.classList.add('bar-waiting');
    progressBarObserver.observe(bar);
  });
}

function spawnTouchGoldBurst(x, y) {
  const count = 6;
  for (let i = 0; i < count; i++) {
    const dot = document.createElement('span');
    dot.className = 'touch-confetti-dot';
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const dist = 24 + Math.random() * 26;
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    dot.style.setProperty('--tx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
    dot.style.setProperty('--ty', `${(Math.sin(angle) * dist).toFixed(1)}px`);
    document.body.appendChild(dot);
    setTimeout(() => dot.remove(), 580);
  }
}

function closeModalAnimated(backdrop) {
  if (!backdrop || backdrop.hidden || backdrop.classList.contains('is-closing')) return;
  const isMobileSheet = window.matchMedia('(max-width: 640px)').matches;
  if (!isMobileSheet) {
    backdrop.hidden = true;
    return;
  }
  backdrop.classList.add('is-closing');
  setTimeout(() => {
    backdrop.hidden = true;
    backdrop.classList.remove('is-closing');
    const modal = backdrop.querySelector('.modal');
    if (modal) {
      modal.style.transform = '';
      modal.classList.remove('is-dragging');
    }
    backdrop.style.opacity = '';
  }, 250);
}

let mobileCardRevealObserver = null;

function observeMobileCardReveal(root = document) {
  if (!mobileCardRevealObserver || !root) return;
  if (!window.matchMedia('(max-width: 979px)').matches) return;

  root.querySelectorAll('.nominee-card').forEach((card) => {
    if (card.dataset.mobileRevealBound) return;
    card.dataset.mobileRevealBound = '1';
    card.classList.add('mobile-reveal-ready');
    mobileCardRevealObserver.observe(card);
  });
}

function observeMobileSpotlight(root = document) {
  if (!mobileSpotlightObserver || !root) return;
  const selector =
    '.nominee-card, .cat-showcase-card, .about-card, .sponsor-card, .step-card, .tl-card, .vs-card, .podium-card';
  root.querySelectorAll(selector).forEach((el) => {
    if (el.dataset.mobileSpotlightBound) return;
    el.dataset.mobileSpotlightBound = '1';
    mobileSpotlightObserver.observe(el);
  });
}

function initMobileAnimations() {
  const isMobileViewport = window.matchMedia('(max-width: 979px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reducedMotion) return;

  // 1. Scroll-Driven Center-Viewport Card Spotlight on Mobile
  mobileSpotlightObserver = new IntersectionObserver(
    (entries) => {
      if (!isMobileViewport.matches) {
        entries.forEach((entry) => entry.target.classList.remove('mobile-in-focus'));
        return;
      }
      entries.forEach((entry) => {
        entry.target.classList.toggle('mobile-in-focus', entry.isIntersecting);
      });
    },
    { threshold: 0.3, rootMargin: '-24% 0px -24% 0px' }
  );

  // 1b. Scroll-Triggered Nominee Card Entrance & Progress Fill on Mobile
  mobileCardRevealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('mobile-revealed');
          mobileCardRevealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12, rootMargin: '0px 0px -28px 0px' }
  );

  observeMobileSpotlight(document);
  observeMobileCardReveal(document);

  // 1c. Mobile 3D Touch Press Tilt & Specular Glow on Cards
  const tiltSelector = '.nominee-card, .cat-showcase-card, .sponsor-card, .podium-card, .about-card';
  let activeTiltCard = null;

  function resetTouchTilt() {
    if (!activeTiltCard) return;
    activeTiltCard.classList.remove('mobile-touch-tilting');
    activeTiltCard.style.transform = '';
    activeTiltCard = null;
  }

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!isMobileViewport.matches && e.pointerType !== 'touch') return;
      if (e.target.closest('button, a')) return;
      const card = e.target.closest(tiltSelector);
      if (!card) return;

      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const rx = ((y / rect.height) - 0.5) * -7;
      const ry = ((x / rect.width) - 0.5) * 7;

      card.style.setProperty('--mx', `${(x / rect.width) * 100}%`);
      card.style.setProperty('--my', `${(y / rect.height) * 100}%`);
      card.classList.add('mobile-touch-tilting');
      card.style.transform = `perspective(800px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale(0.975)`;
      activeTiltCard = card;
    },
    { passive: true }
  );

  document.addEventListener('pointerup', resetTouchTilt, { passive: true });
  document.addEventListener('pointercancel', resetTouchTilt, { passive: true });

  // 1d. Scroll-Reactive Bottom Tabbar Glow & Tap Icon Pop
  const tabbar = document.querySelector('.mobile-tabbar');
  if (tabbar) {
    let tabScrollTimer = null;
    window.addEventListener(
      'scroll',
      () => {
        if (!isMobileViewport.matches) return;
        tabbar.classList.add('is-scrolling');
        clearTimeout(tabScrollTimer);
        tabScrollTimer = setTimeout(() => tabbar.classList.remove('is-scrolling'), 220);
      },
      { passive: true }
    );

    tabbar.querySelectorAll('.tabbar-item').forEach((item) => {
      item.addEventListener(
        'pointerdown',
        () => {
          item.classList.remove('is-tapped');
          void item.offsetWidth;
          item.classList.add('is-tapped');
        },
        { passive: true }
      );
    });
  }

  // 2. Golden Touch Sparkle Ring + Gold Burst on Mobile Taps
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (!isMobileViewport.matches && e.pointerType !== 'touch') return;
      const target = e.target.closest(
        '.btn, .tabbar-item, .cat-tab, .pack-btn, .pm-card, .nominee-card, .icon-btn, .social-tab, .social-mini-btn, .menu-toggle'
      );
      if (!target) return;

      const spark = document.createElement('span');
      spark.className = 'touch-spark';
      spark.style.left = `${e.clientX}px`;
      spark.style.top = `${e.clientY}px`;
      document.body.appendChild(spark);
      setTimeout(() => spark.remove(), 500);

      if (target.matches('.btn--gold, [data-vote-id], #confirmVoteBtn')) {
        spawnTouchGoldBurst(e.clientX, e.clientY);
      }
    },
    { passive: true }
  );

  // 2b. One-Time Horizontal Swipe Nudge on Mobile Category Tabs
  const catTabs = document.getElementById('categoryTabs');
  if (catTabs && isMobileViewport.matches && catTabs.scrollWidth > catTabs.clientWidth + 12) {
    catTabs.classList.add('mobile-swipe-hint');
    catTabs.addEventListener(
      'animationend',
      () => catTabs.classList.remove('mobile-swipe-hint'),
      { once: true }
    );
  }

  // 2c. Observe Dynamically Rendered Progress Bars
  observeProgressBars(document);

  // 2d. Subtle Gyroscope Parallax on Mobile Hero Glows & Countdown Card
  const glow1 = document.querySelector('.hero__glow--1');
  const glow2 = document.querySelector('.hero__glow--2');
  const countdownCard = document.querySelector('.countdown-card');
  if (window.DeviceOrientationEvent && (glow1 || glow2 || countdownCard)) {
    let gyroTicking = false;
    window.addEventListener(
      'deviceorientation',
      (e) => {
        if (!isMobileViewport.matches || gyroTicking) return;
        if (typeof e.gamma !== 'number' || typeof e.beta !== 'number') return;
        gyroTicking = true;
        requestAnimationFrame(() => {
          const gx = Math.max(-25, Math.min(25, e.gamma)) * 0.45;
          const gy = Math.max(-25, Math.min(25, e.beta - 45)) * 0.35;
          if (glow1) glow1.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
          if (glow2) glow2.style.transform = `translate3d(${(-gx).toFixed(1)}px, ${(-gy).toFixed(1)}px, 0)`;
          if (countdownCard) {
            countdownCard.style.transform = `perspective(900px) rotateY(${(gx * 0.16).toFixed(2)}deg) rotateX(${(-gy * 0.14).toFixed(2)}deg)`;
          }
          gyroTicking = false;
        });
      },
      { passive: true }
    );
  }

  // 3. Swipe-Down-to-Dismiss Bottom-Sheet Modals on Small Mobile Screens
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    const modal = backdrop.querySelector('.modal');
    if (!modal) return;

    let startY = 0;
    let deltaY = 0;
    let dragging = false;

    modal.addEventListener(
      'touchstart',
      (e) => {
        if (!window.matchMedia('(max-width: 640px)').matches) return;
        if (modal.scrollTop > 2) return;
        startY = e.touches[0].clientY;
        deltaY = 0;
        dragging = true;
      },
      { passive: true }
    );

    modal.addEventListener(
      'touchmove',
      (e) => {
        if (!dragging) return;
        deltaY = e.touches[0].clientY - startY;
        if (deltaY > 8 && modal.scrollTop <= 0) {
          modal.classList.add('is-dragging');
          const damped = Math.min(deltaY, 340);
          modal.style.transform = `translateY(${damped}px)`;
          backdrop.style.opacity = String(Math.max(0.25, 1 - damped / 420));
        }
      },
      { passive: true }
    );

    modal.addEventListener(
      'touchend',
      () => {
        if (!dragging) return;
        dragging = false;
        modal.classList.remove('is-dragging');

        if (deltaY > 95) {
          closeModalAnimated(backdrop);
        } else {
          modal.style.transition = 'transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)';
          modal.style.transform = 'translateY(0)';
          backdrop.style.opacity = '';
          setTimeout(() => {
            modal.style.transition = '';
            modal.style.transform = '';
          }, 290);
        }
      },
      { passive: true }
    );
  });
}
