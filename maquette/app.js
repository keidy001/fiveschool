/* ==========================================================================
   FIVE SCHOOL 2026 — votes, classement en direct et profils
   Données de démonstration, sauf si direct.js lit la base (voir config.js)
   ========================================================================== */

const VOTE_UNIT_PRICE = 200; // 200 FCFA par voix
const STORAGE_KEY = 'fiveschool_mali_2026_v4';

const CATEGORIES = [
  { id: 'all', label: 'Toutes les catégories', short: 'Tous' },
  { id: 'danseur', label: 'Meilleur Danseur', short: 'Danse' },
  { id: 'rappeur', label: 'Meilleur Rappeur', short: 'Rap' },
  { id: 'poesie', label: 'Poésie & Slam', short: 'Slam' },
  { id: 'chant', label: 'Meilleur Chanteur', short: 'Chant' },
  { id: 'humour', label: 'Humour & Théâtre', short: 'Humour' },
  { id: 'miss-mister', label: 'Miss & Mister École', short: 'Miss & Mister' },
  { id: 'art', label: 'Dessin & Arts', short: 'Arts' }
];

const DEFAULT_NOMINEES = [
  { id: 1, code: '101', name: 'Moussa Diarra', category: 'danseur', hit: 'Lycée Askia Mohamed • Tle TSE — Afro-Dance', votes: 14820, image: 'artist-1' },
  { id: 2, code: '102', name: 'Aminata Coulibaly', category: 'poesie', hit: 'Lycée Notre-Dame du Niger • 11e LL — Slam "Demain"', votes: 14765, image: 'artist-2' },
  { id: 3, code: '103', name: 'Ibrahima Traoré', pseudo: 'MC BKO', category: 'rappeur', hit: 'Lycée Badala • Tle TSS — Freestyle Bamako', votes: 12640, image: 'artist-3' },
  { id: 4, code: '104', name: 'Oumar Sangaré', category: 'danseur', hit: 'Lycée Ba Aminata Diallo • 10e CG — Break & Popping', votes: 12585, image: 'artist-4' },
  { id: 5, code: '105', name: 'Fatoumata Keïta', category: 'chant', hit: 'Lycée Prosper Kamara • Tle TLL — Voix Soul', votes: 10890, image: 'artist-2' },
  { id: 6, code: '106', name: 'Bakary Sidibé', pseudo: 'Lil BKO', category: 'rappeur', hit: 'Lycée Technique de Bamako • 11e STI — Rap Conscient', votes: 10835, image: 'artist-3' },
  { id: 7, code: '107', name: 'Mariam Konaté', category: 'poesie', hit: 'Lycée Massa Makan Diabaté • Tle TLL — Poésie Classique', votes: 8920, image: 'artist-2' },
  { id: 8, code: '108', name: 'Sékou Cissé', category: 'humour', hit: 'Collège Horizon Bamako • 11e SES — Stand-Up Scolaire', votes: 8875, image: 'artist-4' },
  { id: 9, code: '109', name: 'Kadiatou Touré', category: 'miss-mister', hit: 'Lycée Kankou Moussa • Tle TSECO — Élégance & Culture', votes: 7630, image: 'artist-2' },
  { id: 10, code: '110', name: 'Modibo Diakité', category: 'art', hit: 'Lycée Mamadou Sarr • 10e CG — Portraitiste', votes: 7590, image: 'artist-1' },
  { id: 11, code: '111', name: 'Boubacar Maïga', category: 'humour', hit: 'Lycée Soundiata Keïta • 11e S — Imitation & Sketch', votes: 6120, image: 'artist-3' },
  { id: 12, code: '112', name: 'Awa Dembélé', category: 'chant', hit: 'Lycée Fily Dabo Sissoko • Tle TLL — Acoustique & Guitare', votes: 6075, image: 'artist-2' }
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
const VOTE_METHOD = 'Orange Money';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.nominees) && parsed.nominees.length) {
        // Noms et pseudos toujours à jour, même si la visite précédente est ancienne
        parsed.nominees.forEach((n) => {
          const known = DEFAULT_NOMINEES.find((d) => d.id === n.id);
          if (known) Object.assign(n, { name: known.name, pseudo: known.pseudo });
        });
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

function launchGoldConfetti() {
  const canvas = document.getElementById('confettiCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const colors = ['#fce38a', '#d4af37', '#f59e0b', ...(document.documentElement.dataset.theme === 'clair' ? ['#14110a', '#1f8a4d'] : ['#fff4c2', '#ffffff'])];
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

function closeModalAnimated(backdrop) {
  if (!backdrop || backdrop.hidden || backdrop.classList.contains('is-closing')) return;
  if (backdrop.id === 'voteModal') cancelPayment();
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

function getCurrentProfileNominee() {
  const params = new URLSearchParams(window.location.search);
  return findNominee(params.get('id')) || state.nominees[0];
}

function getNomineeBio(nominee) {
  const bios = {
    danseur: `${nominee.name} enflamme les scènes scolaires de Bamako par sa maîtrise technique et son énergie communicative. Passionné depuis le collège, il mêle chorégraphies afro-urbaines modernes et rythmes maliens pour représenter fièrement son établissement à la grande finale FIVE SCHOOL 2026.`,
    rappeur: `${nominee.name} s'est imposé comme l'une des plumes les plus percutantes de sa génération. Avec un flow maîtrisé et des textes engagés autour de la jeunesse et de la persévérance scolaire, il porte haut les couleurs de son lycée dans la catégorie Meilleur Rappeur.`,
    poesie: `À travers une voix posée et des vers vibrants, ${nominee.name} captive le public dès les premières syllabes. Ses textes de slam et de poésie célèbrent l'espoir, l'éducation et la richesse culturelle du Mali.`,
    chant: `Avec une sensibilité vocale remarquable, ${nominee.name} marie harmonies soul, acoustique et sonorités ouest-africaines. Chaque prestation scénique suscite l'émotion et l'enthousiasme des élèves et du jury.`,
    humour: `Entre répartie et autodérision, ${nominee.name} transforme le quotidien des lycéens en sketchs mémorables. Son charisme naturel fait de chacune de ses apparitions un moment fort de FIVE SCHOOL 2026.`,
    'miss-mister': `Incarnant l'élégance, l'éloquence et l'engagement citoyen, ${nominee.name} défend un projet dédié à la solidarité et à l'excellence scolaire auprès des jeunes de Bamako.`,
    art: `Crayon ou pinceau en main, ${nominee.name} donne vie à des portraits saisissants et des fresques inspirées du patrimoine malien. Son talent visuel a déjà marqué plusieurs expositions inter-écoles.`
  };
  return nominee.bio || bios[nominee.category] || `${nominee.name} représente fièrement son établissement à la compétition inter-écoles FIVE SCHOOL 2026.`;
}

let activeRivalScope = 'global';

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
      `${ordinal(rank)} sur ${pool.length}`;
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
    const sum = nominee.votes + rival.votes;
    const leftPct = sum ? Math.round((nominee.votes / sum) * 100) : 50;
    const rightPct = 100 - leftPct;
    const diffSign = isAheadMode ? `-${formatNumber(diff)}` : `+${formatNumber(diff)}`;
    const diffCls = isAheadMode ? 'vs-diff--behind' : 'vs-diff--ahead';
    const titleLabel = isAheadMode ? 'Juste devant' : 'Juste derrière';
    const footText = isAheadMode
      ? `Il manque ${formatNumber(diff + 1)} voix pour passer ${ordinal(rivalRank)}`
      : `${formatNumber(diff)} voix d'avance sur le ${ordinal(rivalRank)}`;

    return `
      <div class="vs-card">
        <div class="vs-card__head">
          <span>${titleLabel}</span>
          <span>${leftPct} % / ${rightPct} %</span>
        </div>

        <div class="vs-matchup">
          <div class="vs-fighter vs-fighter--self">
            <div class="vs-fighter__avatar-wrap">
              ${photo(nominee, { sizes: '64px', cls: 'vs-fighter__avatar' })}
              <span class="vs-fighter__rank">${ordinal(rank)}</span>
            </div>
            <span class="vs-fighter__name">${nominee.name}</span>${pseudoHtml(nominee)}
            <span class="vs-fighter__votes">${formatNumber(nominee.votes)} voix</span>
          </div>

          <div class="vs-center">
            <span class="vs-badge">VS</span>
            <span class="vs-diff ${diffCls}">${diffSign} voix</span>
          </div>

          <a href="nomine.html?id=${rival.id}" class="vs-fighter" title="Voir le profil de ${plainName(rival)}">
            <div class="vs-fighter__avatar-wrap">
              ${photo(rival, { sizes: '64px', cls: 'vs-fighter__avatar' })}
              <span class="vs-fighter__rank">${ordinal(rivalRank)}</span>
            </div>
            <span class="vs-fighter__name">${rival.name}</span>${pseudoHtml(rival)}
            <span class="vs-fighter__votes">${formatNumber(rival.votes)} voix</span>
          </a>
        </div>

        <div class="vs-bar" aria-hidden="true">
          <div class="vs-bar__left" style="width:${leftPct}%"></div>
          <div class="vs-bar__right" style="width:${rightPct}%"></div>
        </div>

        <div class="vs-card__foot">
          <span>${footText}</span>
          <button type="button" class="social-mini-btn" data-vote="${nominee.id}">Voter</button>
        </div>
      </div>
    `;
  }

  const aheadHtml = ahead
    ? buildVsCardHtml(ahead, rank - 1, 'ahead')
    : `
      <div class="rival-slot rival-slot--empty">
        <strong style="color:var(--gold-1)">En tête du classement</strong><br/>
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


}

/* ==========================================================================
   AFFICHAGE : compteurs, onglets, cartes, classement
   ========================================================================== */

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const EASE_OUT = 'cubic-bezier(0.22, 1, 0.36, 1)';

const ordinal = (rank) => (rank === 1 ? '1er' : `${rank}e`);
const byVotes = (a, b) => b.votes - a.votes;
const findNominee = (id) => state.nominees.find((n) => String(n.id) === String(id));
const overallRank = (nominee) => [...state.nominees].sort(byVotes).indexOf(nominee) + 1;
const plainName = (n) => n.name.replace(/"/g, '');
const pseudoHtml = (n) => (n.pseudo ? `<span class="pseudo">« ${n.pseudo} »</span>` : '');

// "Lycée X • Tle TSE — Afro-Dance" -> { school, grade, specialty }
function splitHit(nominee) {
  const [place, specialty = ''] = nominee.hit.split('—').map((s) => s.trim());
  const [school, grade = ''] = place.split('•').map((s) => s.trim());
  return { school, grade, specialty: specialty.replace(/"/g, '') };
}

function photo(nominee, { sizes = '50vw', lazy = true, cls = '' } = {}) {
  if (!nominee.image) {
    const src = nominee.imageUrl || 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 1 1%22/%3E';
    return `<img class="${cls}" src="${src}" width="480" height="480" alt="${plainName(nominee)}" draggable="false" ${lazy ? 'loading="lazy"' : ''} />`;
  }
  const base = `assets/${nominee.image}`;
  return `<img class="${cls}" src="${base}-480.webp" srcset="${base}-480.webp 480w, ${base}-960.webp 960w" sizes="${sizes}" width="480" height="480" alt="${plainName(nominee)}" draggable="false" ${lazy ? 'loading="lazy"' : ''} />`;
}

// Compteur à rouleaux : chaque chiffre glisse vers sa nouvelle valeur.
const ODO_COLUMN = '0123456789'.split('').map((d) => `<i>${d}</i>`).join('');

function setOdometer(el, text) {
  if (!el) return;
  const value = String(text);
  if (el.dataset.value === value) return;
  const sameShape = el.dataset.value && el.dataset.value.length === value.length;
  el.dataset.value = value;

  if (!sameShape) {
    el.innerHTML =
      '<span class="sr-only"></span><span class="odo" aria-hidden="true">' +
      [...value]
        .map((c) =>
          /\d/.test(c)
            ? `<span class="odo__digit"><span class="odo__col" style="--d:${c}">${ODO_COLUMN}</span></span>`
            : `<span class="odo__sep">${c === ' ' ? '&nbsp;' : c}</span>`
        )
        .join('') +
      '</span>';
  } else {
    const cols = el.querySelectorAll('.odo__col');
    value
      .replace(/\D/g, '')
      .split('')
      .forEach((d, i) => cols[i].style.setProperty('--d', d));
  }
  el.querySelector('.sr-only').textContent = value;
}

// [data-count="id"] : tout élément qui affiche le total de voix d'un candidat
function paintVotes(root = document) {
  root.querySelectorAll('[data-count]').forEach((el) => {
    setOdometer(el, formatNumber(findNominee(el.dataset.count).votes));
  });
}

// FLIP : les éléments [data-key] glissent de leur ancienne à leur nouvelle place.
function flip(container, mutate) {
  const before = new Map();
  container.querySelectorAll('[data-key]').forEach((el) => before.set(el.dataset.key, el.getBoundingClientRect()));
  mutate();
  if (REDUCED_MOTION || !before.size) return;
  container.querySelectorAll('[data-key]').forEach((el) => {
    const old = before.get(el.dataset.key);
    if (!old) {
      el.animate([{ opacity: 0, transform: 'scale(0.94)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE_OUT });
      return;
    }
    const now = el.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 560, easing: EASE_OUT });
  });
}

function renderGlobalStats() {
  document.querySelectorAll('[data-total-votes]').forEach((el) => setOdometer(el, formatNumber(getGlobalTotalVotes())));
  const fill = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  fill('statCandidates', state.nominees.length);
  fill('statSchools', new Set(state.nominees.map((n) => splitHit(n).school)).size);
  fill('statCategories', CATEGORIES.length - 1);

  const badge = document.getElementById('voterSpaceBadge');
  if (badge) {
    badge.textContent = state.voteHistory.length;
    badge.hidden = state.voteHistory.length === 0;
  }
}

// Onglets de discipline, avec un repère doré qui glisse vers l'onglet choisi.
function renderChips(container, getActive, onChange) {
  if (!container) return;
  container.innerHTML =
    '<span class="chips__pill" aria-hidden="true"></span>' +
    CATEGORIES.map((c) => `<button type="button" class="chip" data-cat="${c.id}">${c.short}</button>`).join('');

  const sync = (smooth) => {
    const pill = container.querySelector('.chips__pill');
    container.querySelectorAll('.chip').forEach((chip) => {
      const on = chip.dataset.cat === getActive();
      chip.setAttribute('aria-pressed', String(on));
      if (!on) return;
      pill.style.width = `${chip.offsetWidth}px`;
      pill.style.transform = `translateX(${chip.offsetLeft}px)`;
      container.scrollTo({
        left: chip.offsetLeft - (container.clientWidth - chip.offsetWidth) / 2,
        behavior: smooth && !REDUCED_MOTION ? 'smooth' : 'auto'
      });
    });
  };
  container.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    container.classList.add('is-ready');
    onChange(chip.dataset.cat);
    sync(true);
  });
  container.syncChips = sync;
  sync(false);
  if (document.fonts) document.fonts.ready.then(() => sync(false));
  window.addEventListener('resize', () => sync(false));
}

function buildCandidateCard(n) {
  const { school, specialty } = splitHit(n);
  const rank = getRankInCategory(n);
  const short = CATEGORIES.find((c) => c.id === n.category).short;
  return `
    <article class="cand" data-key="${n.id}">
      <a href="nomine.html?id=${n.id}" class="cand__photo" data-morph>
        ${photo(n, { sizes: '(max-width: 640px) 50vw, 300px' })}
        <span class="cand__rank ${rank === 1 ? 'is-first' : ''}" data-card-rank="${n.id}">${ordinal(rank)} en ${short}</span>
      </a>
      <div class="cand__body">
        <h3 class="cand__name"><a href="nomine.html?id=${n.id}">${n.name}</a></h3>${pseudoHtml(n)}
        <p class="cand__meta"><span>${school}</span><span>${specialty}</span></p>
        <p class="cand__score"><strong data-count="${n.id}"></strong> voix</p>
        <button type="button" class="btn btn--gold cand__vote" data-vote="${n.id}">Voter</button>
      </div>
    </article>`;
}

// Rangs des cartes, sans déplacer les cartes sous le doigt du visiteur
function refreshCardRanks() {
  document.querySelectorAll('[data-card-rank]').forEach((el) => {
    const n = findNominee(el.dataset.cardRank);
    const rank = getRankInCategory(n);
    el.textContent = `${ordinal(rank)} en ${CATEGORIES.find((c) => c.id === n.category).short}`;
    el.classList.toggle('is-first', rank === 1);
  });
}

function renderNominees() {
  const grid = document.getElementById('nomineesGrid');
  if (!grid) return;
  const q = searchQuery.trim().toLowerCase();
  const list = state.nominees.filter(
    (n) =>
      (activeCategory === 'all' || n.category === activeCategory) &&
      (!q || `${n.name} ${n.pseudo || ''} ${n.code} ${n.hit} ${getCategoryLabel(n.category)}`.replace(/\u00a0/g, ' ').toLowerCase().includes(q))
  );
  const sorters = {
    'votes-desc': byVotes,
    'name-asc': (a, b) => a.name.localeCompare(b.name),
    'code-asc': (a, b) => a.code.localeCompare(b.code)
  };
  list.sort(sorters[sortMode] || byVotes);

  document.getElementById('emptyState').hidden = list.length > 0;
  document.getElementById('resultCount').textContent = `${list.length} candidat${list.length > 1 ? 's' : ''}`;
  flip(grid, () => {
    grid.innerHTML = list.map(buildCandidateCard).join('');
    paintVotes(grid);
  });
}

// Accueil : qui mène dans chaque discipline
function renderLeaders() {
  const list = document.getElementById('leadersList');
  if (!list) return;
  const rows = CATEGORIES.filter((c) => c.id !== 'all').map((c) => {
    const [leader, second] = state.nominees.filter((n) => n.category === c.id).sort(byVotes);
    const gap = second ? `${formatNumber(leader.votes - second.votes)} voix d'avance` : 'Seul en lice';
    return `
      <a class="leader" href="votes.html?cat=${c.id}">
        ${photo(leader, { sizes: '64px', cls: 'leader__photo' })}
        <span class="leader__text">
          <span class="leader__cat">${c.label}</span>
          <strong class="leader__name">${leader.name}</strong>${pseudoHtml(leader)}
        </span>
        <span class="leader__score"><strong data-count="${leader.id}"></strong><span>${gap}</span></span>
      </a>`;
  });
  rows.push(`<a class="leader leader--all" href="votes.html"><strong>Voir les ${state.nominees.length} candidats</strong></a>`);
  list.innerHTML = rows.join('');
  paintVotes(list);
}

function podiumHtml(top) {
  const order = top.length === 3 ? [top[1], top[0], top[2]] : top;
  return order
    .map((n) => {
      const rank = top.indexOf(n) + 1;
      return `
        <div class="pod pod--${rank}">
          <a class="pod__who" data-key="${n.id}" href="nomine.html?id=${n.id}" data-morph>
            ${photo(n, { sizes: '160px', lazy: false, cls: 'pod__photo' })}
            <strong class="pod__name">${n.name}</strong>${pseudoHtml(n)}
          </a>
          <div class="pod__step" data-glow="${n.id}">
            <span class="pod__rank">${rank}</span>
            <span class="pod__votes"><strong data-count="${n.id}"></strong> voix</span>
            <button type="button" class="btn btn--sm ${rank === 1 ? 'btn--dark' : 'btn--outline'}" data-vote="${n.id}" aria-label="Voter pour ${plainName(n)}">Voter</button>
          </div>
        </div>`;
    })
    .join('');
}

function timelineItemHtml(n, rank, isUp) {
  const { school } = splitHit(n);
  return `
    <li class="tl__item ${isUp ? 'is-up' : ''}" data-key="t${n.id}">
      <span class="tl__node">${ordinal(rank)}</span>
      <article class="tl__card" data-glow="${n.id}">
        <a class="tl__who" href="nomine.html?id=${n.id}" data-morph>
          ${photo(n, { sizes: '64px', cls: 'tl__photo' })}
          <span class="tl__text"><strong>${n.name}</strong>${pseudoHtml(n)}<span>${getCategoryLabel(n.category)}</span><span>${school}</span></span>
        </a>
        <p class="tl__score"><strong data-count="${n.id}"></strong> voix <span class="tl__gap"></span></p>
        <button type="button" class="btn btn--outline btn--sm tl__vote" data-vote="${n.id}" aria-label="Voter pour ${plainName(n)}">Voter</button>
        <span class="tl__bar" aria-hidden="true"><span></span></span>
      </article>
    </li>`;
}

// La ligne dorée descend avec le défilement et allume les rangs dépassés
function updateTimeline() {
  const list = document.getElementById('rankRows');
  const fill = document.getElementById('tlFill');
  if (!list || !fill || !list.children.length) return;
  const trigger = window.innerHeight * 0.62;
  const line = fill.parentElement.getBoundingClientRect();
  const progress = line.height ? Math.min(1, Math.max(0, (trigger - line.top) / line.height)) : 0;
  fill.style.transform = `scaleY(${progress})`;
  const nodes = [...list.querySelectorAll('.tl__node')].map((node) => {
    const r = node.getBoundingClientRect();
    return [node, progress === 1 || r.top + r.height / 2 <= trigger];
  });
  nodes.forEach(([node, passed]) => node.classList.toggle('is-passed', passed));
}

function initTimeline() {
  if (!document.getElementById('timeline')) return;
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      updateTimeline();
    });
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);
  queue();
}

let boardOrder = { cat: null, ids: [] };

function renderLeaderboard(highlightId = null) {
  const board = document.getElementById('board');
  if (!board) return;
  const podiumEl = document.getElementById('podium');
  const rowsEl = document.getElementById('rankRows');
  const ranked = state.nominees.filter((n) => leaderboardCat === 'all' || n.category === leaderboardCat).sort(byVotes);
  const ids = ranked.map((n) => n.id);
  const sameCat = boardOrder.cat === leaderboardCat;

  // On ne reconstruit la liste que si l'ordre a changé
  if (!sameCat || boardOrder.ids.join() !== ids.join()) {
    const top = ranked.slice(0, 3);
    flip(board, () => {
      podiumEl.dataset.places = top.length;
      podiumEl.classList.toggle('is-settled', sameCat);
      podiumEl.innerHTML = podiumHtml(top);
      rowsEl.innerHTML = ranked
        .map((n, i) => timelineItemHtml(n, i + 1, sameCat && boardOrder.ids.indexOf(n.id) > i))
        .join('');
      document.getElementById('timeline').hidden = ranked.length < 2;
    });
    boardOrder = { cat: leaderboardCat, ids };
  }

  rowsEl.querySelectorAll('.tl__item').forEach((item, i) => {
    const n = ranked[i];
    item.querySelector('.tl__bar span').style.transform = `scaleX(${n.votes / (ranked[0].votes || 1)})`;
    item.querySelector('.tl__gap').textContent = i
      ? `à ${formatNumber(ranked[i - 1].votes - n.votes + 1)} du ${ordinal(i)}`
      : `${formatNumber(n.votes - (ranked[1]?.votes ?? 0))} d'avance`;
  });
  updateTimeline();
  paintVotes(board);

  if (!highlightId || REDUCED_MOTION) return;
  board.querySelectorAll(`[data-glow="${highlightId}"]`).forEach((glow) =>
    glow.animate(
      [{ boxShadow: 'inset 0 0 0 100vmax rgba(233, 190, 66, 0.24)' }, { boxShadow: 'inset 0 0 0 100vmax rgba(233, 190, 66, 0)' }],
      { duration: 1300, easing: 'ease-out' }
    )
  );
}

/* ==========================================================================
   ACCUEIL : stories des candidats en tête et bandeau des résultats
   ========================================================================== */

function initStories() {
  const root = document.getElementById('stories');
  if (!root) return;
  const top = [...state.nominees].sort(byVotes).slice(0, 4);
  let index = 0;

  const storyHtml = (n, i) => {
    const { school, specialty } = splitHit(n);
    return `
      <article class="story">
        ${photo(n, { sizes: '(max-width: 979px) 94vw, 440px', lazy: false, cls: 'story__photo' })}
        <div class="story__info">
          <p class="story__rank" data-story-rank="${n.id}">${ordinal(i + 1)} du classement général</p>
          <h2 class="story__name">${n.name}</h2>${pseudoHtml(n)}
          <p class="story__meta">${specialty}, ${school}</p>
          <div class="story__foot">
            <p class="story__score"><strong data-count="${n.id}"></strong> voix</p>
            <button type="button" class="btn btn--gold" data-vote="${n.id}">Voter</button>
          </div>
        </div>
      </article>`;
  };
  root.innerHTML = `
    <div class="stories__bars" aria-hidden="true">${top.map(() => '<span><i></i></span>').join('')}</div>
    ${top.map(storyHtml).join('')}
    <button type="button" class="stories__nav stories__nav--prev" aria-label="Candidat précédent"></button>
    <button type="button" class="stories__nav stories__nav--next" aria-label="Candidat suivant"></button>`;

  const slides = [...root.querySelectorAll('.story')];
  const bars = [...root.querySelectorAll('.stories__bars span')];

  function show(next) {
    const from = index;
    index = (next + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === index);
      slide.classList.toggle('is-leaving', i === from && from !== index);
      slide.inert = i !== index;
    });
    bars.forEach((bar, i) => {
      bar.className = i < index ? 'is-done' : '';
      if (i !== index) return;
      void bar.offsetWidth; // relance l'animation de la barre
      bar.className = 'is-running';
    });
  }

  root.addEventListener('animationend', (e) => {
    if (e.animationName === 'storyBar') show(index + 1);
  });

  // Appui long : pause. Balayage, ou appui court sur un bord : autre candidat.
  let startX = 0;
  let startT = 0;
  let handled = false;
  root.addEventListener('pointerdown', (e) => {
    startX = e.clientX;
    startT = Date.now();
    handled = false;
    root.classList.add('is-paused');
  });
  root.addEventListener('pointerup', (e) => {
    root.classList.remove('is-paused');
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 40) {
      handled = true;
      show(index + (dx < 0 ? 1 : -1));
    } else if (Date.now() - startT > 350) {
      handled = true;
    }
  });
  ['pointercancel', 'pointerleave'].forEach((type) => root.addEventListener(type, () => root.classList.remove('is-paused')));
  const nav = (selector, step) =>
    root.querySelector(selector).addEventListener('click', () => {
      if (!handled) show(index + step);
      handled = false;
    });
  nav('.stories__nav--prev', -1);
  nav('.stories__nav--next', 1);

  new IntersectionObserver(([entry]) => root.classList.toggle('is-offscreen', !entry.isIntersecting), { threshold: 0.3 }).observe(root);
  paintVotes(root);
  show(0);
}

function initTicker() {
  const track = document.getElementById('tickerTrack');
  if (!track) return;
  const items = [...state.nominees]
    .sort(byVotes)
    .map((n) => `<span class="ticker__item">${photo(n, { sizes: '28px', lazy: false })}<span>${n.name}</span><strong data-count="${n.id}"></strong></span>`)
    .join('');
  track.innerHTML = `<div>${items}</div><div>${items}</div>`;
  paintVotes(track);
}

/* ==========================================================================
   VOTES EN DIRECT (simulés pour la maquette)
   ========================================================================== */

const isInView = (el) => {
  if (el.closest('.ticker, .story:not(.is-active)')) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.top > 70 && r.bottom < window.innerHeight - 70;
};

function applyVotes(id, qty) {
  findNominee(id).votes += qty;
  renderGlobalStats();
  paintVotes();
  renderLeaderboard(id);
  refreshProfile();
  document.querySelectorAll('[data-story-rank]').forEach((el) => {
    el.textContent = `${ordinal(overallRank(findNominee(el.dataset.storyRank)))} du classement général`;
  });
  if (REDUCED_MOTION || qty <= 0) return;
  document.querySelectorAll(`[data-count="${id}"]`).forEach((el) => {
    if (!isInView(el)) return;
    const gain = document.createElement('span');
    gain.className = 'gain';
    gain.setAttribute('aria-hidden', 'true');
    gain.textContent = `+${formatNumber(qty)}`;
    el.append(gain);
    gain.addEventListener('animationend', () => gain.remove());
  });
}

function startLiveVotes() {
  const packs = [1, 5, 5, 10, 25, 25, 50];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const next = () => {
    setTimeout(() => {
      const busy = document.hidden || document.querySelector('.modal-backdrop:not([hidden])');
      if (!busy) {
        // Un vote sur deux va à un candidat visible à l'écran
        const visible = [...document.querySelectorAll('main [data-count]')].filter(isInView).map((el) => el.dataset.count);
        applyVotes(visible.length && Math.random() < 0.5 ? pick(visible) : pick(state.nominees).id, pick(packs));
      }
      next();
    }, 1600 + Math.random() * 2200);
  };
  next();
}

function startCountdown(closesAt) {
  const target = closesAt ? new Date(closesAt) : new Date();
  if (!closesAt) {
    target.setDate(target.getDate() + 18);
    target.setHours(23, 59, 59, 0);
  }
  const hour = target.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }).replace(':', 'h');
  const label = target.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  document.querySelectorAll('[data-deadline]').forEach((el) => {
    el.textContent = `${label} à ${hour}`;
  });

  const el = (id) => document.getElementById(id);
  if (!el('cdDays')) return;
  const pad = (n) => String(Math.floor(n)).padStart(2, '0');
  const tick = () => {
    const s = Math.max(0, (target - Date.now()) / 1000);
    setOdometer(el('cdDays'), pad(s / 86400));
    setOdometer(el('cdHours'), pad((s / 3600) % 24));
    setOdometer(el('cdMins'), pad((s / 60) % 60));
    setOdometer(el('cdSecs'), pad(s % 60));
  };
  tick();
  setInterval(tick, 1000);
}

/* ==========================================================================
   PARCOURS DE VOTE
   ========================================================================== */

let payTimers = [];

function showVoteStep(step) {
  ['Form', 'Wait', 'Success'].forEach((name) => {
    document.getElementById(`voteStep${name}`).hidden = name !== step;
  });
  document.querySelector('#voteModal .modal').scrollTop = 0;
}

function openVoteModal(nomineeId) {
  const nominee = findNominee(nomineeId);
  if (!nominee) return;
  selectedNomineeId = nominee.id;
  setVoteCount(25);
  document.getElementById('modalNomineeHeader').innerHTML = `
    ${photo(nominee, { sizes: '64px', lazy: false })}
    <div>
      <h3 id="voteModalTitle">Voter pour ${nominee.name}</h3>${pseudoHtml(nominee)}
      <p>${getCategoryLabel(nominee.category)}, code ${nominee.code}</p>
    </div>`;
  document.getElementById('phoneError').hidden = true;
  showVoteStep('Form');
  document.getElementById('voteModal').hidden = false;
}

function setVoteCount(count) {
  selectedVoteCount = Math.max(1, Math.min(5000, Math.floor(Number(count)) || 1));
  const input = document.getElementById('customVotesInput');
  if (document.activeElement !== input) input.value = selectedVoteCount;
  document.querySelectorAll('#packsGrid .pack-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.votes) === selectedVoteCount);
  });
  updateVoteSummary();
}

function updateVoteSummary() {
  const nominee = findNominee(selectedNomineeId);
  if (!nominee) return;
  const amount = `${formatNumber(selectedVoteCount * VOTE_UNIT_PRICE)} FCFA`;
  const confirmBtn = document.getElementById('confirmVoteBtn');
  confirmBtn.disabled = Boolean(DIRECT); // le paiement n'est pas encore branché : on ne simule rien sur de vrais totaux
  confirmBtn.textContent = DIRECT ? `${amount}, paiement bientôt ouvert` : `Payer ${amount}`;

  // Effet concret du vote sur le classement
  const after = nominee.votes + selectedVoteCount;
  const rankNow = overallRank(nominee);
  const stillAhead = state.nominees.filter((n) => n.id !== nominee.id && n.votes > after);
  const rankAfter = stillAhead.length + 1;
  const impact = document.getElementById('voteImpact');
  if (rankAfter < rankNow) {
    impact.innerHTML = `Au classement général : du ${ordinal(rankNow)} au <strong>${ordinal(rankAfter)} rang</strong>.`;
  } else if (rankNow === 1) {
    impact.innerHTML = `Avec ces voix : <strong>${formatNumber(after)}</strong>, toujours en tête.`;
  } else {
    const gap = Math.min(...stillAhead.map((n) => n.votes)) - after + 1;
    impact.innerHTML = `Il manquera ensuite <strong>${formatNumber(gap)} voix</strong> pour passer ${ordinal(rankNow - 1)}.`;
  }
  impact.classList.toggle('is-gain', rankAfter < rankNow);
}

function cancelPayment() {
  payTimers.forEach(clearTimeout);
  payTimers = [];
}

function submitVote(e) {
  e.preventDefault();
  if (DIRECT) return;
  const phoneInput = document.getElementById('voterPhone');
  const valid = phoneInput.value.replace(/\D/g, '').length === 8;
  document.getElementById('phoneError').hidden = valid;
  phoneInput.setAttribute('aria-invalid', String(!valid));
  if (!valid) {
    phoneInput.focus();
    return;
  }

  document.getElementById('waitText').textContent =
    'Sur la page d’Orange Money, vous entrez le code temporaire obtenu sur votre téléphone.';
  const steps = [...document.querySelectorAll('#waitSteps li')];
  const mark = (current) =>
    steps.forEach((li, i) => {
      li.className = i < current ? 'is-done' : i === current ? 'is-current' : '';
    });
  mark(0);
  showVoteStep('Wait');
  cancelPayment();
  payTimers = [
    setTimeout(() => mark(1), 1300),
    setTimeout(() => mark(2), 3400),
    setTimeout(() => mark(3), 4300),
    setTimeout(completeVote, 4700)
  ];
}

function completeVote() {
  const nominee = findNominee(selectedNomineeId);
  const votes = selectedVoteCount;
  const amount = votes * VOTE_UNIT_PRICE;
  const txId = 'FVS-' + Math.floor(100000 + Math.random() * 900000);
  const date = new Date().toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

  state.voteHistory.unshift({
    txId,
    nomineeName: nominee.name,
    category: getCategoryLabel(nominee.category),
    votes,
    amount,
    method: VOTE_METHOD,
    date
  });
  applyVotes(nominee.id, votes);
  saveState();
  renderNominees();
  renderLeaders();

  document.getElementById('voteSuccessMsg').textContent = `${nominee.name} a maintenant ${formatNumber(nominee.votes)} voix, ${ordinal(overallRank(nominee))} du classement général.`;
  document.getElementById('voteReceiptBox').innerHTML = `
    <div class="receipt-total">+${formatNumber(votes)} voix</div>
    <div class="receipt-row"><span>Candidat</span><strong>${nominee.name}</strong></div>
    <div class="receipt-row"><span>Montant</span><strong>${formatNumber(amount)} FCFA</strong></div>
    <div class="receipt-row"><span>Paiement</span><strong>${VOTE_METHOD}</strong></div>
    <div class="receipt-row"><span>Date</span><strong>${date}</strong></div>
    <div class="receipt-row"><span>Référence</span><strong>${txId}</strong></div>`;
  showVoteStep('Success');
  if (!REDUCED_MOTION) launchGoldConfetti();
}

/* ==========================================================================
   PROFIL CANDIDAT
   ========================================================================== */

function renderNomineeProfile() {
  const heroEl = document.getElementById('profileHero');
  if (!heroEl) return;
  const n = getCurrentProfileNominee();
  const { school, grade, specialty } = splitHit(n);
  document.title = `${n.name}, candidat FIVE SCHOOL 2026`;
  document.getElementById('breadcrumbNomineeName').textContent = n.name;

  heroEl.innerHTML = `
    <div class="prof__photo">${photo(n, { sizes: '(max-width: 979px) 100vw, 420px', lazy: false })}</div>
    <div class="prof__info">
      <p class="prof__cat">${getCategoryLabel(n.category)}</p>
      <h1 class="prof__name">${n.name}</h1>${pseudoHtml(n)}
      <p class="prof__school">${school}, ${grade}</p>
      <dl class="prof__stats">
        <div><dt>Voix</dt><dd data-count="${n.id}"></dd></div>
        <div><dt>Général</dt><dd id="profRankAll"></dd></div>
        <div><dt>Discipline</dt><dd id="profRankCat"></dd></div>
      </dl>
      <div class="prof__actions">
        <button type="button" class="btn btn--gold btn--lg" id="profileVoteBtn" data-vote="${n.id}">Voter pour ${n.name.split(' ')[0]}</button>
        <button type="button" class="btn btn--outline btn--lg" id="profileShareBtn">Partager</button>
      </div>
    </div>`;

  document.getElementById('profileShareBtn').addEventListener('click', async () => {
    const data = { title: 'FIVE SCHOOL 2026', text: `Votez pour ${n.name} (code ${n.code}) sur FIVE SCHOOL 2026`, url: location.href };
    try {
      if (navigator.share) {
        await navigator.share(data);
      } else {
        await navigator.clipboard.writeText(`${data.text} ${data.url}`);
        showToast('Lien copié');
      }
    } catch (err) {
      if (err.name !== 'AbortError') showToast("Le lien n'a pas pu être copié. Copiez l'adresse de la page.");
    }
  });

  document.getElementById('profileBioCard').innerHTML = `
    <h2 class="profile-card__title">Présentation</h2>
    <p class="profile-bio-text">${getNomineeBio(n)}</p>
    <dl class="facts">
      <div><dt>Établissement</dt><dd>${school}</dd></div>
      <div><dt>Classe</dt><dd>${grade}</dd></div>
      <div><dt>Spécialité</dt><dd>${specialty}</dd></div>
      <div><dt>Code de vote</dt><dd>${n.code}</dd></div>
    </dl>`;

  document.getElementById('relatedNominees').innerHTML = state.nominees
    .filter((x) => x.id !== n.id)
    .sort((a, b) => (b.category === n.category) - (a.category === n.category) || byVotes(a, b))
    .slice(0, 4)
    .map(
      (o) => `
        <a href="nomine.html?id=${o.id}" class="related-card">
          ${photo(o, { sizes: '56px' })}
          <div><strong>${o.name}</strong>${pseudoHtml(o)}<span>${getCategoryLabel(o.category)}</span></div>
        </a>`
    )
    .join('');

  // Barre de vote fixe, visible quand le bouton principal sort de l'écran
  const bar = document.getElementById('voteBar');
  bar.innerHTML = `
    ${photo(n, { sizes: '44px', lazy: false })}
    <span class="votebar__text"><strong>${n.name}</strong><span><b data-count="${n.id}"></b> voix</span></span>
    <button type="button" class="btn btn--gold" data-vote="${n.id}">Voter</button>`;
  new IntersectionObserver(([entry]) => {
    bar.classList.toggle('is-visible', !entry.isIntersecting);
    bar.inert = entry.isIntersecting;
  }).observe(document.getElementById('profileVoteBtn'));

  paintVotes();
  refreshProfile();
}

function refreshProfile() {
  if (!document.getElementById('profRankAll')) return;
  const n = getCurrentProfileNominee();
  document.getElementById('profRankAll').textContent = ordinal(overallRank(n));
  document.getElementById('profRankCat').textContent = ordinal(getRankInCategory(n));
  renderRivalsCard(n);
}

/* ==========================================================================
   INTERACTIONS
   ========================================================================== */

// Fenêtres mobiles : glisser vers le bas pour fermer
function initSheetSwipe() {
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    const modal = backdrop.querySelector('.modal');
    let startY = 0;
    let delta = 0;
    let dragging = false;
    modal.addEventListener(
      'touchstart',
      (e) => {
        dragging = window.matchMedia('(max-width: 640px)').matches && modal.scrollTop <= 2;
        startY = e.touches[0].clientY;
        delta = 0;
      },
      { passive: true }
    );
    modal.addEventListener(
      'touchmove',
      (e) => {
        if (!dragging) return;
        delta = e.touches[0].clientY - startY;
        if (delta <= 8 || modal.scrollTop > 0) return;
        modal.classList.add('is-dragging');
        modal.style.transform = `translateY(${delta}px)`;
      },
      { passive: true }
    );
    modal.addEventListener('touchend', () => {
      if (!dragging) return;
      dragging = false;
      modal.classList.remove('is-dragging');
      if (delta > 95 && modal.scrollTop <= 0) closeModalAnimated(backdrop);
      else modal.style.transform = '';
    });
  });
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const vote = e.target.closest('[data-vote]');
    if (vote) openVoteModal(vote.dataset.vote);

    // La photo touchée se prolonge dans la page du candidat (View Transitions)
    const morph = e.target.closest('[data-morph]');
    if (morph) morph.querySelector('img').style.viewTransitionName = 'candidat';
  });
  window.addEventListener('pageshow', () => {
    document.querySelectorAll('[data-morph] img').forEach((img) => {
      img.style.viewTransitionName = '';
    });
  });

  const search = document.getElementById('searchInput');
  if (search) {
    search.addEventListener('input', () => {
      searchQuery = search.value;
      renderNominees();
    });
    document.getElementById('sortSelect').addEventListener('change', (e) => {
      sortMode = e.target.value;
      renderNominees();
    });
    document.getElementById('resetFiltersBtn').addEventListener('click', () => {
      activeCategory = 'all';
      searchQuery = '';
      search.value = '';
      document.getElementById('categoryTabs').syncChips(true);
      renderNominees();
    });
  }

  const spaceBtn = document.getElementById('openVoterSpaceBtn');
  if (spaceBtn) spaceBtn.addEventListener('click', openVoterSpace);
  const footerBtn = document.getElementById('footerVoterSpace');
  if (footerBtn) {
    footerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      openVoterSpace();
    });
  }

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop || e.target.closest('[data-close-modal]')) closeModalAnimated(backdrop);
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-backdrop:not([hidden])').forEach(closeModalAnimated);
  });

  if (!document.getElementById('voteModal')) return;
  document.getElementById('packsGrid').addEventListener('click', (e) => {
    const pack = e.target.closest('.pack-btn');
    if (pack) setVoteCount(pack.dataset.votes);
  });
  const qty = document.getElementById('customVotesInput');
  qty.addEventListener('input', () => setVoteCount(qty.value));
  qty.addEventListener('blur', () => {
    qty.value = selectedVoteCount;
  });
  document.getElementById('qtyMinus').addEventListener('click', () => setVoteCount(selectedVoteCount - 1));
  document.getElementById('qtyPlus').addEventListener('click', () => setVoteCount(selectedVoteCount + 1));

  const phone = document.getElementById('voterPhone');
  phone.addEventListener('input', () => {
    phone.value = phone.value.replace(/\D/g, '').slice(0, 8).replace(/(\d{2})(?=\d)/g, '$1 ');
    document.getElementById('phoneError').hidden = true;
    phone.removeAttribute('aria-invalid');
  });
  document.getElementById('voteStepForm').addEventListener('submit', submitVote);
  document.getElementById('viewReceiptInSpaceBtn').addEventListener('click', () => {
    document.getElementById('voteModal').hidden = true;
    openVoterSpace();
  });
}

/* Thème clair ou sombre : le choix est gardé d'une page et d'une visite à l'autre */
function initTheme() {
  const root = document.documentElement;
  const btn = document.getElementById('themeBtn');
  if (!btn) return;
  const isLight = () => root.dataset.theme === 'clair';
  const label = () => btn.setAttribute('aria-label', isLight() ? 'Passer au thème sombre' : 'Passer au thème clair');
  const apply = (light) => {
    if (light) root.dataset.theme = 'clair';
    else delete root.dataset.theme;
    document.querySelector('meta[name="theme-color"]').content = light ? '#f6f6f4' : '#0a0a0c';
    label();
  };
  label();
  btn.addEventListener('click', () => {
    const light = !isLight();
    try {
      localStorage.setItem('fiveschool_theme', light ? 'clair' : 'sombre');
    } catch {}
    if (REDUCED_MOTION || !document.startViewTransition) {
      apply(light);
      return;
    }
    // Le nouveau thème s'ouvre en cercle depuis le bouton
    const r = btn.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('is-theming');
    const transition = document.startViewTransition(() => apply(light));
    transition.ready
      .then(() =>
        root.animate(
          { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
          { duration: 520, easing: EASE_OUT, pseudoElement: '::view-transition-new(root)' }
        )
      )
      .catch(() => {});
    transition.finished.finally(() => root.classList.remove('is-theming'));
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  const live = DIRECT ? await direct.load() : null;
  const cat = new URLSearchParams(location.search).get('cat');
  if (CATEGORIES.some((c) => c.id === cat)) {
    activeCategory = cat;
    leaderboardCat = cat;
  }

  renderGlobalStats();
  initStories();
  initTicker();
  renderLeaders();
  renderChips(document.getElementById('categoryTabs'), () => activeCategory, (id) => {
    activeCategory = id;
    renderNominees();
  });
  renderNominees();
  renderChips(document.getElementById('leaderboardTabs'), () => leaderboardCat, (id) => {
    leaderboardCat = id;
    renderLeaderboard();
  });
  renderLeaderboard();
  renderNomineeProfile();
  bindEvents();
  initSheetSwipe();
  startCountdown(live?.closesAt);
  initTimeline();
  if (live) direct.listen();
  else startLiveVotes();
});
