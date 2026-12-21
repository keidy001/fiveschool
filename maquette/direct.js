/* Candidats et totaux réels, lus dans Supabase puis tenus à jour en direct.
   Utilise les fonctions d'affichage de app.js. */
const DIRECT = window.FIVE_SCHOOL?.actif ? window.FIVE_SCHOOL : null;
const DIRECT_CACHE = 'fiveschool_direct_v1';

const direct = (() => {
  const queue = new Map(); // totaux reçus, appliqués par petits groupes
  let timer = null;

  const get = async (path) => {
    const res = await fetch(`${DIRECT.url}/rest/v1/${path}`, { headers: { apikey: DIRECT.cle }, signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error(`Supabase ${res.status}`);
    return res.json();
  };

  // Les textes sont insérés dans du HTML : aucune balise ne doit passer.
  const text = (value) => String(value ?? '').replace(/[<>]/g, '');

  function toNominee(row) {
    const local = /^assets\/([\w-]+)-960\.webp$/.exec(row.image_url || '');
    return {
      id: text(row.code || row.id).replace(/[^\w-]/g, ''),
      nominationId: row.id,
      code: text(row.code),
      name: text(row.name),
      pseudo: text(row.nickname),
      category: row.category_slug,
      hit: `${text(row.school)} • ${text(row.grade)} — ${text(row.specialty)}`,
      bio: text(row.bio),
      votes: row.total_votes ?? 0,
      image: local ? local[1] : null,
      imageUrl: /^https:\/\/[^\s"'<>]+$/.test(row.image_url || '') ? row.image_url : null
    };
  }

  async function read() {
    const edition = encodeURIComponent(DIRECT.edition);
    const [rows, editions] = await Promise.all([
      get(`nominee_cards?edition_slug=eq.${edition}&order=code`),
      get(`editions?slug=eq.${edition}&select=voting_closes_at`)
    ]);
    if (!rows.length) throw new Error('Aucun candidat');
    const labels = {};
    rows.forEach((r) => { labels[r.category_slug] = text(r.category_name); });
    return { nominees: rows.map(toNominee), labels, closesAt: editions[0]?.voting_closes_at ?? null };
  }

  function save(data) {
    try {
      localStorage.setItem(DIRECT_CACHE, JSON.stringify({ edition: DIRECT.edition, url: DIRECT.url, ...data }));
    } catch {}
  }

  function cached() {
    try {
      const c = JSON.parse(localStorage.getItem(DIRECT_CACHE));
      return c?.edition === DIRECT.edition && c.url === DIRECT.url && c.nominees?.length ? c : null;
    } catch {
      return null;
    }
  }

  function install(data) {
    state = { nominees: data.nominees, voteHistory: [], followedIds: [] };
    CATEGORIES.splice(1, Infinity, ...CATEGORIES.slice(1).filter((c) => data.labels[c.id]));
    Object.entries(data.labels).forEach(([id, label]) => {
      const known = CATEGORIES.find((c) => c.id === id);
      if (known) known.label = label;
      else CATEGORIES.push({ id, label, short: label });
    });
  }

  // Tout sauf les voix : si cela change, la page doit être reconstruite.
  const shape = (d) => JSON.stringify([d.nominees.map(({ votes, ...rest }) => rest), d.labels, d.closesAt]);

  function status(message) {
    let el = document.getElementById('liveStatus');
    if (!el) {
      el = document.createElement('p');
      el.id = 'liveStatus';
      el.className = 'live-status';
      el.setAttribute('role', 'status');
      document.body.append(el);
    }
    el.textContent = message;
    el.hidden = !message;
  }

  function apply(nominationId, total) {
    const n = state.nominees.find((x) => x.nominationId === nominationId);
    if (!n || !Number.isInteger(total)) return;
    n.touchedAt = performance.now();
    if (total !== n.votes) applyVotes(n.id, total - n.votes);
  }

  function push(nominationId, total) {
    queue.set(nominationId, total);
    timer ??= setTimeout(() => {
      timer = null;
      const batch = [...queue];
      queue.clear();
      batch.forEach(([id, value]) => apply(id, value));
      renderLeaders();
      refreshCardRanks();
    }, 250);
  }

  // Relit tous les totaux : au démarrage, après une coupure, au retour sur l'onglet.
  async function resync() {
    const askedAt = performance.now();
    const fresh = await read();
    save(fresh);
    if (shape(fresh) !== shape({ nominees: state.nominees.map(({ touchedAt, ...n }) => n), labels: labelsNow, closesAt: closesNow })) {
      if (!document.querySelector('.modal-backdrop:not([hidden])')) location.reload();
      return;
    }
    fresh.nominees.forEach((f) => {
      const n = state.nominees.find((x) => x.nominationId === f.nominationId);
      // Un message arrivé pendant la lecture est plus récent qu'elle.
      if (n.touchedAt > askedAt || queue.has(f.nominationId) || n.votes === f.votes) return;
      push(f.nominationId, f.votes);
    });
  }

  let labelsNow = {};
  let closesNow = null;

  async function load() {
    let data = cached();
    for (let wait = 2000; !data; wait = Math.min(wait * 1.5, 15000)) {
      try {
        data = await read();
        save(data);
      } catch (e) {
        console.warn('Direct :', e.message);
        status('Les résultats ne sont pas accessibles pour le moment. Nouvelle tentative en cours.');
        await new Promise((r) => setTimeout(r, wait));
      }
    }
    status('');
    labelsNow = data.labels;
    closesNow = data.closesAt;
    install(data);
    return data;
  }

  function listen() {
    let offTimer = null;
    const online = (on) => {
      clearTimeout(offTimer);
      offTimer = null;
      if (on) status('');
      else offTimer = setTimeout(() => status('Connexion perdue. Les totaux reprendront dès son retour.'), 3000);
    };
    const refresh = () => resync().catch((e) => {
      console.warn('Direct :', e.message);
      if (!offTimer) online(false);
    });
    refresh();

    const script = document.createElement('script');
    script.src = 'vendor/supabase.js';
    script.onerror = () => online(false);
    script.onload = async () => {
      const client = window.supabase.createClient(DIRECT.url, DIRECT.cle, { auth: { persistSession: false } });
      await client.realtime.setAuth();
      client
        .channel(`resultats:${DIRECT.edition}`, { config: { private: true } })
        .on('broadcast', { event: 'total' }, ({ payload }) => push(payload.nomination_id, payload.total_votes))
        .subscribe((state) => {
          document.documentElement.dataset.direct = state === 'SUBSCRIBED' ? 'oui' : 'non';
          if (state === 'SUBSCRIBED') {
            online(true);
            refresh();
          } else if (state !== 'CLOSED' && !offTimer) online(false);
        });
    };
    document.head.append(script);

    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    window.addEventListener('online', refresh);
  }

  return { load, listen };
})();
