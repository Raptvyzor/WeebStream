const app = document.getElementById("app");
const searchOverlay = document.getElementById("searchOverlay");
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
const profileBtn = document.getElementById("profileBtn");

let anime = [];
let progress = {};
let history = [];
let authUser = null;
let authStatus = null;
let saveTimer = null;
let authBusy = false;

const esc = s => String(s).replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[c]));

function mediaUrl(path) {
  return "/media/" + String(path).split("/").map(encodeURIComponent).join("/");
}

function natural(a, b) {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function poster(src, title) {
  return src
    ? `<img src="${esc(mediaUrl(src))}" alt="${esc(title)} poster" onerror="this.parentElement.classList.add('fallback');this.innerHTML='<span>${esc(title)}</span>'">`
    : `<div class="poster fallback">${esc(title)}</div>`;
}

function normalizeAnime(a) {
  return {
    ...a,
    seasons: Array.isArray(a.seasons) ? a.seasons : [],
    movies: Array.isArray(a.movies) ? a.movies : [],
    ova: Array.isArray(a.ova) ? a.ova : [],
    specials: Array.isArray(a.specials) ? a.specials : []
  };
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...(options.headers || {}) }
  });
  if (!response.ok) {
    const text = await response.text();
    const err = new Error(text || `HTTP ${response.status}`);
    err.status = response.status;
    throw err;
  }
  if (response.status === 204) return null;
  return response.json();
}

function installSpecialStyles() {
  if (document.getElementById("weebstream-special-styles")) return;
  const style = document.createElement("style");
  style.id = "weebstream-special-styles";
  style.textContent = `
    .special-card-poster{aspect-ratio:2/3;width:100%;overflow:hidden;border-radius:10px;background:#111318;border:1px solid rgba(255,255,255,.08)}
    .special-card-poster img{display:block!important;width:100%!important;height:100%!important;object-fit:cover!important}
    .special-details .special-hero{position:relative;min-height:clamp(420px,62vh,700px);overflow:hidden;background:#090a0d center/cover no-repeat;border-radius:14px;margin-bottom:28px}
    .special-details .special-hero::before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(0,0,0,.92) 0%,rgba(0,0,0,.62) 42%,rgba(0,0,0,.18) 100%),linear-gradient(0deg,rgba(0,0,0,.8) 0%,transparent 55%)}
    .special-details .special-hero.no-backdrop::before{background:linear-gradient(90deg,rgba(0,0,0,.96),rgba(0,0,0,.72))}
    .special-details .special-hero-content{position:relative;z-index:1;min-height:inherit;display:flex;align-items:flex-end;gap:28px;padding:clamp(28px,5vw,64px)}
    .special-details .special-poster{width:180px;aspect-ratio:2/3;flex:0 0 auto;border-radius:10px;overflow:hidden;background:#111318;border:1px solid rgba(255,255,255,.12);box-shadow:0 20px 50px rgba(0,0,0,.5)}
    .special-details .special-poster img{display:block;width:100%;height:100%;object-fit:cover}
    .special-details .special-info{max-width:760px}
    .special-details .special-info h1{margin:8px 0 12px;font-size:clamp(32px,5vw,64px)}
    @media (max-width:700px){.special-details .special-hero-content{align-items:flex-end;gap:18px;padding:28px}.special-details .special-poster{width:110px}.special-details .special-info h1{font-size:32px}}
  `;
  document.head.appendChild(style);
}

function installAuthStyles() {
  if (document.getElementById("weebstream-auth-styles")) return;
  const style = document.createElement("style");
  style.id = "weebstream-auth-styles";
  style.textContent = `
    .auth-screen{min-height:calc(100vh - 72px);display:grid;place-items:center;padding:40px 20px}
    .auth-box{width:min(420px,100%);background:#111318;border:1px solid #292d35;border-radius:14px;padding:32px;box-shadow:0 20px 60px rgba(0,0,0,.35)}
    .auth-box h1{margin:0 0 8px}.auth-box p{margin:0 0 24px}
    .auth-form{display:grid;gap:14px}.auth-form label{font-size:13px;color:#a9adb7}.auth-form input{width:100%;box-sizing:border-box;background:#090a0d;border:1px solid #30343d;color:inherit;border-radius:8px;padding:12px 13px;font:inherit;outline:none}.auth-form input:focus{border-color:#777}
    .auth-error{min-height:18px;color:#ff7777;font-size:13px;margin-top:2px}.auth-switch{margin-top:18px;text-align:center;font-size:13px;color:#9297a2}.auth-switch button{background:none;border:0;color:inherit;text-decoration:underline;cursor:pointer;font:inherit}
    .profile-menu{position:fixed;right:20px;top:64px;z-index:100;background:#111318;border:1px solid #292d35;border-radius:10px;min-width:180px;padding:8px;box-shadow:0 15px 40px rgba(0,0,0,.45)}
    .profile-menu .profile-name{padding:9px 10px 11px;border-bottom:1px solid #292d35;margin-bottom:5px;font-weight:600}.profile-menu button{width:100%;text-align:left;background:none;border:0;color:inherit;padding:10px;border-radius:7px;cursor:pointer;font:inherit}.profile-menu button:hover{background:#1d2027}
    .continue-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}.continue-card{display:flex;gap:12px;align-items:center;background:#111318;border:1px solid #242831;border-radius:10px;padding:10px;cursor:pointer}.continue-card .poster{width:62px;height:88px;min-width:62px}.continue-card .poster img{width:100%;height:100%;object-fit:cover}.continue-info{min-width:0}.continue-info strong{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.progress-track{height:4px;background:#2a2d34;border-radius:4px;overflow:hidden;margin-top:9px}.progress-track span{display:block;height:100%;background:currentColor}.history-list{display:grid;gap:0}.history-item{display:flex;gap:16px;align-items:center;padding:15px 0;border-bottom:1px solid #20232a}.history-item .history-date{margin-left:auto;white-space:nowrap}.history-item .poster{width:42px;height:60px;min-width:42px}.history-item .poster img{width:100%;height:100%;object-fit:cover}
  `;
  document.head.appendChild(style);
}

function showAuthError(message) {
  const el = document.getElementById("authError");
  if (el) el.textContent = message;
}

function authScreen(mode = "login") {
  const setup = mode === "setup";
  const register = mode === "register";

  return `<section class="auth-screen"><div class="auth-box">
    <div class="eyebrow">WEEBSTREAM</div>
    <h1>${setup || register ? "Create your account" : "Welcome back"}</h1>
    <p class="muted">${setup ? "Create the first account for this server." : register ? "Create your own account. Your watch history and progress stay private to your account." : "Log in to access your personal watch progress and history."}</p>
    <form class="auth-form" id="authForm">
      <label>Username<input id="authUsername" name="username" autocomplete="username" minlength="2" maxlength="32" required></label>
      <label>Password<input id="authPassword" name="password" type="password" autocomplete="${setup || register ? "new-password" : "current-password"}" minlength="6" maxlength="128" required></label>
      ${setup || register ? `<label>Confirm Password<input id="authPasswordConfirm" name="passwordConfirm" type="password" autocomplete="new-password" minlength="6" maxlength="128" required></label>` : ""}
      <div class="auth-error" id="authError"></div>
      <button class="btn primary" type="submit">${setup || register ? "Create Account" : "Log In"}</button>
    </form>
    ${setup ? "" : register
      ? `<div class="auth-switch">Already have an account? <button type="button" id="loginSwitch">Log in</button></div>`
      : `<div class="auth-switch">Don't have an account? <button type="button" id="registerSwitch">Create Account</button></div>`}
  </div></section>`;
}

function renderAuth(mode) {
  document.body.classList.add("auth-required");
  app.innerHTML = authScreen(mode);

  const form = document.getElementById("authForm");
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (authBusy) return;
    authBusy = true;
    showAuthError("");

    const username = document.getElementById("authUsername").value.trim();
    const password = document.getElementById("authPassword").value;
    const isAccountCreation = mode === "setup" || mode === "register";

    if (isAccountCreation) {
      const confirm = document.getElementById("authPasswordConfirm").value;
      if (password !== confirm) {
        showAuthError("Passwords do not match.");
        authBusy = false;
        return;
      }
    }

    try {
      const user = await api(isAccountCreation ? "/api/auth/register" : "/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });

      // A newly registered/logged-in session starts with a clean in-memory view.
      // The server returns only this session user's progress/history.
      progress = {};
      history = [];
      authUser = user;

      await loadUserData();
      await loadLibrary();
    } catch (err) {
      showAuthError(err.status === 409 ? "That username is already taken." : (err.message || (isAccountCreation ? "Could not create account." : "Could not log in.")));
    } finally {
      authBusy = false;
    }
  });

  const registerSwitch = document.getElementById("registerSwitch");
  if (registerSwitch) registerSwitch.onclick = () => renderAuth("register");

  const loginSwitch = document.getElementById("loginSwitch");
  if (loginSwitch) loginSwitch.onclick = () => renderAuth("login");
}

async function bootstrapAuth() {
  installAuthStyles();
  installSpecialStyles();
  try {
    authStatus = await api("/api/auth/status");
  } catch (err) {
    renderError("Unable to connect to WeebStream.");
    return false;
  }

  try {
    authUser = await api("/api/auth/me");
  } catch (err) {
    authUser = null;
  }

  if (!authUser) {
    renderAuth(authStatus.setup_required ? "setup" : "login");
    return false;
  }

  document.body.classList.remove("auth-required");
  return true;
}

async function loadUserData() {
  try {
    progress = await api("/api/progress") || {};
    history = await api("/api/history") || [];
  } catch (err) {
    if (err.status === 401) {
      authUser = null;
      renderAuth("login");
      return;
    }
    throw err;
  }
}

async function loadLibrary() {
  try {
    const data = await api("/api/anime", { cache: "no-store" });
    anime = Array.isArray(data) ? data.map(normalizeAnime) : [];
    anime.sort((a, b) => natural(a.title, b.title));
    updateProfileButton();
    router();
  } catch (err) {
    console.error(err);
    if (err.status === 401) { authUser = null; renderAuth("login"); return; }
    renderError("Unable to load the anime library.");
  }
}

function card(a) {
  return `<article class="card" onclick="location.hash='/anime/${encodeURIComponent(a.id)}'">
    <div class="poster">${poster(a.poster, a.title)}</div>
    <div class="card-title">${esc(a.title)}</div>
    <div class="muted">${a.seasons.length} season${a.seasons.length === 1 ? "" : "s"}${a.movies.length ? ` · ${a.movies.length} movie${a.movies.length === 1 ? "" : "s"}` : ""}</div>
  </article>`;
}

function specialCard(a, s) {
  const count = Array.isArray(s.episodes) ? s.episodes.length : 0;
  return `<article class="card" onclick="location.hash='/special/${encodeURIComponent(a.id)}/${encodeURIComponent(s.id)}'">
    <div class="special-card-poster">${poster(s.poster, s.title)}</div>
    <div class="card-title">${esc(s.title)}</div>
    <div class="muted">${count} video${count === 1 ? "" : "s"} · ${esc(a.title)}</div>
  </article>`;
}

function renderSpecialGrid(list) {
  return list.length
    ? `<div class="grid">${list.map(({a, s}) => specialCard(a, s)).join("")}</div>`
    : `<div class="empty">No specials in the library yet.</div>`;
}

function allSpecials() {
  return anime.flatMap(a => (a.specials || []).map(s => ({ a, s })));
}

function findSpecial(animeId, specialId) {
  const a = anime.find(x => x.id === animeId || encodeURIComponent(x.id) === animeId || x.title === decodeURIComponent(animeId));
  if (!a) return null;
  const sid = decodeURIComponent(specialId);
  const s = (a.specials || []).find(x => x.id === sid || encodeURIComponent(x.id) === specialId || x.title === sid);
  return s ? { anime: a, special: s } : null;
}

function renderGrid(list) {
  return list.length ? `<div class="grid">${list.map(card).join("")}</div>` : `<div class="empty">Nothing in the library yet.</div>`;
}

function findMedia(path) {
  for (const a of anime) {
    const all = [
      ...a.seasons.flatMap(s => s.episodes),
      ...a.movies,
      ...a.ova,
      ...(a.specials || []).flatMap(s => s.episodes || [])
    ];
    const e = all.find(x => x.id === path);
    if (e) return { anime: a, media: e };
  }
  return null;
}

function allMedia(a) {
  return [
    ...a.seasons.flatMap(s => s.episodes),
    ...a.movies,
    ...a.ova,
    ...(a.specials || []).flatMap(s => s.episodes || [])
  ];
}

function watchHash(animeId, episodeId) {
  return `#/watch/${encodeURIComponent(animeId)}/${encodeURIComponent(episodeId)}`;
}

function mediaContext(a, media) {
  const season = a.seasons.find(s => s.episodes.some(e => e.id === media.id));
  if (season) return `Season ${season.number} · Episode ${media.number || 1}`;
  if (a.movies.some(e => e.id === media.id)) return `Movie ${media.number || 1}`;
  if (a.ova.some(e => e.id === media.id)) return `OVA ${media.number || 1}`;
  const special = (a.specials || []).find(s => (s.episodes || []).some(e => e.id === media.id));
  return special ? `${special.title} · Video ${media.number || 1}` : `Episode ${media.number || 1}`;
}

function downloadName(a, media) { return `${a.title} - ${media.title}${fileExtension(media.path)}`; }

function nextMediaFor(a, media) {
  const seasonIdx = a.seasons.findIndex(s => s.episodes.some(e => e.id === media.id));
  if (seasonIdx !== -1) {
    const seasonEps = a.seasons.flatMap(s => s.episodes);
    const idx = seasonEps.findIndex(e => e.id === media.id);
    return idx >= 0 ? seasonEps[idx + 1] || null : null;
  }
  const movieIdx = a.movies.findIndex(e => e.id === media.id);
  if (movieIdx !== -1) return a.movies[movieIdx + 1] || null;
  const ovaIdx = a.ova.findIndex(e => e.id === media.id);
  if (ovaIdx !== -1) return a.ova[ovaIdx + 1] || null;
  const special = (a.specials || []).find(s => (s.episodes || []).some(e => e.id === media.id));
  if (special) {
    const eps = special.episodes || [];
    const idx = eps.findIndex(e => e.id === media.id);
    return idx >= 0 ? eps[idx + 1] || null : null;
  }
  return null;
}

function continueWatchingItems() {
  const latestByAnime = new Map();
  Object.entries(progress)
    .map(([key, p]) => (p && p.position_seconds > 0 ? { ...p, media_path: p.media_path || key } : null))
    .filter(Boolean)
    .map(p => {
      const match = findMedia(p.media_path);
      if (!match) return null;
      if (!p.completed) return { p, match, upNext: false };
      const next = nextMediaFor(match.anime, match.media);
      if (!next) return null;
      const nextProgress = progress[next.id];
      if (nextProgress && nextProgress.position_seconds > 0) return null;
      return { p, match: { anime: match.anime, media: next }, upNext: true };
    })
    .filter(Boolean)
    .forEach(item => {
      const previous = latestByAnime.get(item.match.anime.id);
      if (!previous || (Date.parse(item.p.last_watched) || 0) > (Date.parse(previous.p.last_watched) || 0)) {
        latestByAnime.set(item.match.anime.id, item);
      }
    });

  return [...latestByAnime.values()]
    .sort((a, b) => (Date.parse(b.p.last_watched) || 0) - (Date.parse(a.p.last_watched) || 0));
}

function formatWatchTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function cwEpisodeBadge(a, media) {
  const season = a.seasons.find(s => s.episodes.some(e => e.id === media.id));
  if (season) return a.seasons.length > 1 ? `S${season.number} · EP ${media.number || 1}` : `EP ${media.number || 1}`;
  if (a.movies.some(e => e.id === media.id)) return a.movies.length > 1 ? `Movie ${media.number || 1}` : "Movie";
  if (a.ova.some(e => e.id === media.id)) return `OVA ${media.number || 1}`;
  return `Special ${media.number || 1}`;
}

function continueWatchingSection() {
  const items = continueWatchingItems();
  const heading = `<div class="cw-header">
    <h2>Continue Watching</h2>
    ${items.length ? `<a class="cw-view-all" href="#/history" onclick="event.stopPropagation()">View all <span aria-hidden="true">›</span></a>` : ""}
  </div>`;

  if (!items.length) {
    const sampleBackdrop = (anime.find(a => a.backdrop) || {}).backdrop || "";
    return `<section class="cw-section">
      <div class="cw-featured cw-featured-empty">
        ${sampleBackdrop ? `<div class="cw-featured-art" style="background-image:url('${esc(mediaUrl(sampleBackdrop))}')"></div>` : ""}
        ${heading}
        <div class="cw-featured-content">
          <div class="cw-featured-info">
            <div class="eyebrow">Your Library</div>
            <h1>Nothing in progress yet.</h1>
            <p>Choose an anime from your collection to start watching and pick up right where you left off.</p>
            <div class="buttons">
              <button class="btn primary" onclick="location.hash='/anime'">Browse Anime</button>
            </div>
          </div>
        </div>
      </div>
    </section>`;
  }

  const [lead, ...rest] = items;
  const leadPct = lead.upNext ? 0 : (lead.p.duration_seconds ? Math.min(100, Math.round(lead.p.position_seconds / lead.p.duration_seconds * 100)) : 0);
  const leadBadge = cwEpisodeBadge(lead.match.anime, lead.match.media);
  const leadBackdrop = lead.match.anime.backdrop || lead.match.anime.poster || "";
  const leadAnimeId = encodeURIComponent(lead.match.anime.id);
  const leadMediaId = encodeURIComponent(lead.match.media.id);
  const leadStatus = lead.upNext
    ? (lead.match.media.title ? `${lead.match.media.title}` : "")
    : (lead.p.duration_seconds > 0 ? `${formatWatchTime(lead.p.position_seconds)} / ${formatWatchTime(lead.p.duration_seconds)}` : "");

  const featuredHtml = `<div class="cw-featured" onclick="playEpisode('${leadAnimeId}','${leadMediaId}')">
    ${leadBackdrop ? `<div class="cw-featured-art" style="background-image:url('${esc(mediaUrl(leadBackdrop))}')"></div>` : ""}
    ${heading}
    <div class="cw-featured-content">
      ${lead.match.anime.poster ? `<div class="cw-featured-poster">${poster(lead.match.anime.poster, lead.match.anime.title)}</div>` : ""}
      <div class="cw-featured-info">
        <div class="cw-featured-badges">
          ${lead.upNext
            ? `<span class="cw-ep-pill is-next">UP NEXT</span><span class="eyebrow">${esc(leadBadge)}</span>`
            : `<span class="cw-ep-pill">${esc(leadBadge)}</span>`}
        </div>
        <h1>${esc(lead.match.anime.title)}</h1>
        ${leadStatus ? `<p>${esc(leadStatus)}</p>` : ""}
        ${lead.upNext ? "" : `<div class="cw-featured-progress"><div class="cw-featured-track"><span style="width:${leadPct}%"></span></div><span class="cw-featured-pct">${leadPct}%</span></div>`}
        <div class="buttons">
          <button class="btn primary cw-resume-btn" onclick="event.stopPropagation();playEpisode('${leadAnimeId}','${leadMediaId}')">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.14v14l11-7-11-7z"/></svg>
            ${lead.upNext ? "Play Next Episode" : "Continue Watching"}
          </button>
          <button class="btn" onclick="event.stopPropagation();location.hash='/anime/${leadAnimeId}'">Details</button>
        </div>
      </div>
    </div>
  </div>`;

  const restHtml = rest.length ? `<div class="grid cw-grid">${rest.map(({ p, match, upNext }) => {
    const pct = upNext ? 0 : (p.duration_seconds ? Math.min(100, Math.round(p.position_seconds / p.duration_seconds * 100)) : 0);
    const badge = cwEpisodeBadge(match.anime, match.media);
    const curTime = formatWatchTime(p.position_seconds);
    const durTime = formatWatchTime(p.duration_seconds);
    const timeHtml = upNext
      ? `<span class="cw-time-next">Up Next</span>`
      : (p.duration_seconds > 0
        ? `<span class="cw-time"><span class="cw-time-cur">${esc(curTime)}</span> / ${esc(durTime)}</span>`
        : `<span class="cw-time">${pct}%</span>`);

    return `<article class="card cw-card" onclick="playEpisode('${encodeURIComponent(match.anime.id)}','${encodeURIComponent(match.media.id)}')">
      <div class="poster cw-poster">
        ${poster(match.anime.poster, match.anime.title)}
        <span class="cw-ep-pill${upNext ? " is-next" : ""}">${esc(upNext ? "UP NEXT" : badge)}</span>
        <div class="cw-play" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v14l11-7-11-7z"/></svg></div>
        ${upNext ? "" : `<div class="cw-progress"><span style="width:${pct}%"></span></div>`}
      </div>
      <div class="card-title cw-title">${esc(match.anime.title)}</div>
      <div class="muted cw-meta">
        <span class="cw-ep-label">${esc(badge)}</span>
        ${timeHtml}
      </div>
    </article>`;
  }).join("")}</div>` : "";

  return `<section class="cw-section">
    ${featuredHtml}
    ${restHtml}
  </section>`;
}

function home() {
  return `<div class="home-page">${continueWatchingSection()}<section class="section home-library"><h1>Your Anime Library</h1><p class="muted">${anime.length} anime available</p>${renderGrid(anime)}</section></div>`;
}

function browse(title, list) { return `<section class="section"><h1>${esc(title)}</h1>${renderGrid(list)}</section>`; }

function detail(id) {
  const a = anime.find(x => x.id === id || encodeURIComponent(x.id) === id || x.title === decodeURIComponent(id));
  if (!a) return browse("Not Found", []);
  const groups = [];
  a.seasons.forEach(s => groups.push(`<section class="section"><h2>Season ${String(s.number).padStart(2, "0")}</h2>${episodeList(s.episodes, a)}</section>`));
  if (a.movies.length) groups.push(`<section class="section"><h2>Movies</h2>${episodeList(a.movies, a)}</section>`);
  if (a.ova.length) groups.push(`<section class="section"><h2>OVA</h2>${episodeList(a.ova, a)}</section>`);
  return `<section class="details"><div class="detail-hero" style="${a.backdrop ? `background-image:url('${esc(mediaUrl(a.backdrop))}')` : ""}"><div class="detail-content"><div class="eyebrow">Anime Library</div><h1>${esc(a.title)}</h1></div></div>${groups.join("")}</section>`;
}

function specialDetail(animeId, specialId) {
  const match = findSpecial(animeId, specialId);
  if (!match) return `<section class="section"><h1>Special Not Found</h1><div class="empty">This special could not be found.</div></section>`;
  const { anime: a, special: s } = match;
  const episodes = Array.isArray(s.episodes) ? s.episodes : [];
  const backdrop = s.backdrop ? mediaUrl(s.backdrop) : "";
  return `<section class="details special-details">
    <div class="special-hero${backdrop ? "" : " no-backdrop"}" style="${backdrop ? `background-image:url('${esc(backdrop)}')` : ""}">
      <div class="special-hero-content">
        ${s.poster ? `<div class="special-poster">${poster(s.poster, s.title)}</div>` : ""}
        <div class="special-info"><div class="eyebrow">Special · ${esc(a.title)}</div><h1>${esc(s.title)}</h1>
        <div class="buttons"><button class="btn" onclick="location.hash='/specials'">Back to Specials</button><button class="btn" onclick="location.hash='/anime/${encodeURIComponent(a.id)}'">Back to Anime</button></div></div>
      </div>
    </div>
    <section class="section"><h2>${esc(s.title)}</h2>${episodeList(episodes, a, s.title)}</section>
  </section>`;
}

function episodeList(items, a, contextTitle = "") {
  return items.map(e => {
    const p = progress[e.id];
    const pct = p && p.duration_seconds ? Math.min(100, Math.round(p.position_seconds / p.duration_seconds * 100)) : 0;
    const label = p && !p.completed && p.position_seconds > 0 ? "Resume" : "Play";
    return `<div class="episode"><span class="episode-num">${String(e.number || 1).padStart(2, "0")}</span><div class="episode-info"><strong>${esc(e.title)}</strong>${pct ? `<div class="muted">${pct}% watched</div>` : ""}</div><div class="episode-actions"><button class="btn" onclick="playEpisode('${encodeURIComponent(a.id)}','${encodeURIComponent(e.id)}')">${label}</button></div></div>`;
  }).join("") || `<div class="empty">No video files found.</div>`;
}

function fileExtension(path) { const match = String(path).match(/(\.[^./\\]+)$/); return match ? match[1] : ""; }

function historyPage() {
  return `<section class="section"><h1>Watch History</h1>${history.length ? `<div class="history-list">${history.map(p => { const match = findMedia(p.media_path); if (!match) return ""; const pct = p.duration_seconds ? Math.min(100, Math.round(p.position_seconds / p.duration_seconds * 100)) : 0; const date = p.last_watched ? new Date(p.last_watched).toLocaleString() : ""; return `<div class="history-item"><div class="poster">${poster(match.anime.poster, match.anime.title)}</div><div><strong>${esc(match.anime.title)}</strong><div class="muted">Episode ${match.media.number || 1} · ${p.completed ? "Watched" : `${pct}% watched`}</div></div><div class="muted history-date">${esc(date)}</div></div>`; }).join("")}</div>` : `<div class="empty">No watch history yet.</div>`}</section>`;
}

function renderError(msg) { app.innerHTML = `<section class="section"><h1>WeebStream</h1><p class="empty">${esc(msg)}</p></section>`; }

function watchPage(animeId, episodeId) {
  const a = anime.find(x => x.id === animeId);
  const media = a && allMedia(a).find(e => e.id === episodeId);
  if (!a || !media) return `<section class="section"><h1>Video Not Found</h1><div class="empty">This video is no longer in the library.</div></section>`;
  const sequence = allMedia(a);
  const index = sequence.findIndex(e => e.id === media.id);
  const previous = sequence[index - 1];
  const next = sequence[index + 1];
  return `<section class="watch-page" id="watchPlayer">
    <div class="watch-header"><div><div class="eyebrow">${esc(mediaContext(a, media))}</div><h1>${esc(a.title)}</h1><div class="muted">${esc(media.title)}</div></div></div>
    <video class="watch-video" id="video" controls playsinline></video>
    <div class="watch-actions">
      <button class="btn" onclick="location.hash='/anime/${encodeURIComponent(a.id)}'">Back to Anime</button>
      ${previous ? `<button class="btn" id="previousEpisode">Previous Episode</button>` : `<button class="btn" disabled>First Episode</button>`}
      <a class="btn icon-button" href="${esc(mediaUrl(media.path))}" download="${esc(downloadName(a, media))}" aria-label="Download" title="Download"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0 4-4m-4 4-4-4M5 21h14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
      ${next ? `<button class="btn primary" id="nextEpisode">Next Episode</button>` : `<button class="btn" disabled>Last Episode</button>`}
    </div>
  </section>`;
}

function currentVideo() { return document.getElementById("video"); }

function saveCurrentProgress(keepalive = false) {
  const activeVideo = currentVideo();
  if (activeVideo && activeVideo.dataset.episode && Number.isFinite(activeVideo.duration) && activeVideo.duration > 0) return saveProgress(activeVideo.dataset.episode, activeVideo.currentTime, activeVideo.duration, activeVideo.ended, keepalive);
}

function disposeWatchPlayer() {
  const activeVideo = currentVideo();
  if (!activeVideo) return;
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
  saveCurrentProgress();
  activeVideo.pause();
  activeVideo.removeAttribute("src");
  activeVideo.load();
}

function setupWatchPlayer(animeId, episodeId) {
  const a = anime.find(x => x.id === animeId);
  const media = a && allMedia(a).find(e => e.id === episodeId);
  const activeVideo = currentVideo();
  if (!a || !media || !activeVideo) return;
  const resume = progress[media.id];
  activeVideo.src = mediaUrl(media.path);
  activeVideo.dataset.episode = media.id;
  activeVideo.addEventListener("loadedmetadata", () => {
    if (resume && resume.position_seconds > 0 && resume.position_seconds < activeVideo.duration) activeVideo.currentTime = resume.position_seconds;
    activeVideo.play().catch(() => {});
  }, { once: true });
  activeVideo.addEventListener("timeupdate", () => {
    if (!activeVideo.duration || saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; saveCurrentProgress(); }, 10000);
  });
  activeVideo.addEventListener("pause", () => saveCurrentProgress());
  activeVideo.addEventListener("ended", () => {
    saveCurrentProgress();
    const sequence = allMedia(a);
    const next = sequence[sequence.findIndex(e => e.id === media.id) + 1];
    if (next) location.hash = watchHash(a.id, next.id);
  });
  const sequence = allMedia(a);
  const index = sequence.findIndex(e => e.id === media.id);
  const previous = sequence[index - 1];
  const next = sequence[index + 1];
  const previousButton = document.getElementById("previousEpisode");
  if (previousButton && previous) previousButton.onclick = () => { location.hash = watchHash(a.id, previous.id); };
  const nextButton = document.getElementById("nextEpisode");
  if (nextButton && next) nextButton.onclick = () => { location.hash = watchHash(a.id, next.id); };
}

function router() {
  if (!authUser) return;
  const parts = location.hash.replace(/^#/, "").split("/").filter(Boolean);
  disposeWatchPlayer();
  if (!parts.length) app.innerHTML = home();
  else if (parts[0] === "anime" && parts[1]) app.innerHTML = detail(decodeURIComponent(parts.slice(1).join("/")));
  else if (parts[0] === "anime") app.innerHTML = browse("Anime", anime);
  else if (parts[0] === "movies") app.innerHTML = browse("Movies", anime.filter(a => a.movies.length));
  else if (parts[0] === "specials") app.innerHTML = `<section class="section"><h1>Specials</h1>${renderSpecialGrid(allSpecials())}</section>`;
  else if (parts[0] === "special" && parts[1] && parts[2]) app.innerHTML = specialDetail(decodeURIComponent(parts[1]), decodeURIComponent(parts.slice(2).join("/")));
  else if (parts[0] === "watch" && parts[1] && parts[2]) {
    const animeId = decodeURIComponent(parts[1]);
    const episodeId = decodeURIComponent(parts.slice(2).join("/"));
    app.innerHTML = watchPage(animeId, episodeId);
    setupWatchPlayer(animeId, episodeId);
  }
  else if (parts[0] === "history") app.innerHTML = historyPage();
  else app.innerHTML = home();
}

async function saveProgress(path, position, duration, completed = false, keepalive = false) {
  if (!path || !Number.isFinite(duration) || duration <= 0) return;
  const item = { media_path: path, position_seconds: Math.max(0, position || 0), duration_seconds: duration, completed: completed || (position >= duration * 0.9) };
  progress[path] = { ...progress[path], ...item, last_watched: new Date().toISOString() };
  if (keepalive) {
    try { await fetch("/api/progress", { method: "PUT", credentials: "same-origin", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify(item) }); } catch (_) {}
    return;
  }
  try { await api("/api/progress", { method: "PUT", body: JSON.stringify(item) }); } catch (err) { if (err.status === 401) { authUser = null; renderAuth("login"); } }
}

window.playEpisode = (animeId, episodeId) => {
  location.hash = watchHash(decodeURIComponent(animeId), decodeURIComponent(episodeId));
};

window.addEventListener("beforeunload", () => { saveCurrentProgress(true); });

function updateProfileButton() { if (profileBtn && authUser) profileBtn.textContent = "◉"; }

function closeProfileMenu() { const m = document.getElementById("profileMenu"); if (m) m.remove(); }

function showProfileMenu() {
  closeProfileMenu();
  const menu = document.createElement("div"); menu.id = "profileMenu"; menu.className = "profile-menu";
  menu.innerHTML = `<div class="profile-name">${esc(authUser.username)}</div><button id="historyLink">Watch History</button><button id="logoutBtn">Log Out</button>`;
  document.body.appendChild(menu);
  document.getElementById("historyLink").onclick = () => { closeProfileMenu(); location.hash = "/history"; };
  document.getElementById("logoutBtn").onclick = async () => { closeProfileMenu(); saveCurrentProgress(true); try { await api("/api/auth/logout", { method: "POST" }); } catch (_) {} authUser = null; progress = {}; history = []; anime = []; renderAuth("login"); };
}

if (profileBtn) profileBtn.onclick = showProfileMenu;
document.addEventListener("click", e => { const menu = document.getElementById("profileMenu"); if (menu && !menu.contains(e.target) && e.target !== profileBtn) closeProfileMenu(); });

document.getElementById("searchBtn").onclick = () => { if (!authUser) return; searchOverlay.classList.remove("hidden"); searchInput.focus(); };
document.getElementById("closeSearch").onclick = () => searchOverlay.classList.add("hidden");
searchInput.addEventListener("input", () => { const q = searchInput.value.toLowerCase().trim(); searchResults.innerHTML = q ? anime.filter(a => a.title.toLowerCase().includes(q)).map(a => `<div class="result" onclick="searchOverlay.classList.add('hidden');location.hash='/anime/${encodeURIComponent(a.id)}'"><div class="poster" style="width:48px">${poster(a.poster, a.title)}</div><div><strong>${esc(a.title)}</strong><div class="muted">${a.seasons.length} season${a.seasons.length === 1 ? "" : "s"}</div></div></div>`).join("") : ""; });

window.addEventListener("hashchange", router);

(async () => {
  if (await bootstrapAuth()) await loadUserData().then(loadLibrary);
})();
