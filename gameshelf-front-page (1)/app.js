import { updateFavorites } from "./user_activity.js";

const RAWG = "https://api.rawg.io/api";
const KEY = (window.RAWG_API_KEY || "").trim();
const LIVE = KEY.length > 0;

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function crop(url, w = 640) {
  if (!url) return "";
  const size = w <= 420 ? 420 : w <= 640 ? 640 : 1280;
  return url.replace(/\/media\/(games|screenshots)\//, `/media/resize/${size}/-/$1/`);
}

function isoDay(offset = 0) {
  return new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
}

async function rawg(path, params = {}) {
  const url = new URL(RAWG + path);
  url.searchParams.set("key", KEY);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") url.searchParams.set(k, v);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`RAWG ${res.status}`);
  return res.json();
}

let snapshot = null;
async function snap() {
  if (!snapshot) snapshot = await fetch("data/snapshot.json").then((r) => r.json());
  return snapshot;
}

const LISTS = {
  trending: { dates: `${isoDay(-365)},${isoDay()}`, ordering: "-added" },
  newReleases: { dates: `${isoDay(-90)},${isoDay()}`, ordering: "-added" },
  topRated: { ordering: "-metacritic", metacritic: "90,100" },
  upcoming: { dates: `${isoDay(1)},${isoDay(365)}`, ordering: "-added" },
};

const api = {
  async list(name) {
    if (LIVE) {
      const d = await rawg("/games", { ...LISTS[name], page_size: 20 });
      return d.results.filter((g) => g.background_image);
    }
    const s = await snap();
    return (s.lists[name] || []).map((id) => s.pool[id]);
  },
  async genres() {
    if (LIVE) return (await rawg("/genres", { page_size: 40 })).results;
    return (await snap()).genres;
  },
  async browse({ q, genre, platform, sort }) {
    if (LIVE) {
      const d = await rawg("/games", {
        search: q, search_precise: q ? true : null, genres: genre, parent_platforms: platform,
        ordering: sort || (q ? null : "-added"), page_size: 24,
      });
      return d.results.filter((g) => q || g.background_image);
    }
    const s = await snap();
    const needle = (q || "").toLowerCase();
    const pool = !q && genre && !platform && s.lists["genre:" + genre]
      ? s.lists["genre:" + genre].map((id) => s.pool[id])
      : Object.values(s.pool);
    const games = pool.filter((g) =>
      (!needle || g.name.toLowerCase().includes(needle)) &&
      (!genre || g.genres?.some((x) => x.slug === genre)) &&
      (!platform || g.parent_platforms?.some((x) => String(x.platform.id) === String(platform))));
    return sortGames(games, sort);
  },
  async details(id) {
    if (LIVE) {
      const d = await rawg(`/games/${id}`);
      return {
        description_raw: d.description_raw,
        developers: d.developers?.map((x) => x.name) ?? [],
        publishers: d.publishers?.map((x) => x.name) ?? [],
        website: d.website,
      };
    }
    return (await snap()).details[id] || {};
  },
};

const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name),
  "-released": (a, b) => (b.released || "").localeCompare(a.released || ""),
  released: (a, b) => (a.released || "9999").localeCompare(b.released || "9999"),
  "-rating": (a, b) => (b.rating || 0) - (a.rating || 0),
  "-metacritic": (a, b) => (b.metacritic || 0) - (a.metacritic || 0),
};
function sortGames(games, sort) {
  return SORTS[sort] ? [...games].sort(SORTS[sort]) : games;
}

const PLATFORMS = [
  { id: 1, slug: "pc", name: "PC" },
  { id: 2, slug: "playstation", name: "PlayStation" },
  { id: 3, slug: "xbox", name: "Xbox" },
  { id: 7, slug: "nintendo", name: "Nintendo" },
  { id: 4, slug: "ios", name: "iOS" },
  { id: 8, slug: "android", name: "Android" },
  { id: 5, slug: "mac", name: "Mac" },
  { id: 6, slug: "linux", name: "Linux" },
];
const platformName = (id) => PLATFORMS.find((p) => String(p.id) === String(id))?.name ?? "";

const TWITCH_ID = (window.TWITCH_CLIENT_ID || "").trim();
const TWITCH_TOKEN = (window.TWITCH_TOKEN || "").trim();
async function twitch(path, params) {
  const url = new URL("https://api.twitch.tv/helix" + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url, { headers: { "Client-Id": TWITCH_ID, Authorization: "Bearer " + TWITCH_TOKEN } });
  if (!res.ok) throw new Error(`Twitch ${res.status}`);
  return (await res.json()).data;
}
async function liveStreams(name) {
  if (!TWITCH_ID || !TWITCH_TOKEN) return null;
  const [game] = await twitch("/games", { name });
  if (!game) return [];
  return twitch("/streams", { game_id: game.id, first: 4 });
}

const cache = new Map();
const remember = (games) => { for (const g of games) if (g) cache.set(g.id, g); return games; };

function year(g) {
  if (g.tba || !g.released) return "TBA";
  return g.released.slice(0, 4);
}

function niceDate(s) {
  if (!s) return "TBA";
  return new Date(s + "T00:00:00").toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function platformNames(g) {
  const list = g.parent_platforms?.length ? g.parent_platforms : g.platforms;
  return (list || []).map((p) => p.platform.name);
}

function mcClass(score) {
  if (score >= 75) return "mc-good";
  if (score >= 50) return "mc-mid";
  return "mc-bad";
}

function cardHTML(g) {
  const plats = platformNames(g).slice(0, 4).map((p) => `<span class="plat">${esc(p)}</span>`).join("");
  const mc = g.metacritic ? `<span class="meta-badge ${mcClass(g.metacritic)}" title="Metacritic">${g.metacritic}</span>` : "";
  const genre = g.genres?.[0]?.name ?? "";
  return `
    <button class="card" type="button" data-id="${g.id}">
      <div class="card-img">
        ${g.background_image ? `<img src="${esc(crop(g.background_image))}" alt="" loading="lazy">` : ""}
        ${mc}
      </div>
      <div class="card-body">
        <div class="plats">${plats}</div>
        <div class="card-title">${esc(g.name)}</div>
        <div class="card-sub"><span>${esc(genre)}</span><span>${year(g)}</span></div>
      </div>
    </button>`;
}

function skeletons(n) {
  return Array.from({ length: n }, () => `<div class="skeleton"></div>`).join("");
}

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

const LIB_KEY = "gamelib.library";
const library = {
  read() {
    try { return JSON.parse(localStorage.getItem(LIB_KEY)) || {}; } catch { return {}; }
  },
  write(data) {
    localStorage.setItem(LIB_KEY, JSON.stringify(data));
    renderLibCount();
  },
  async add(genre, g) {
    const data = this.read();
    data[genre] ??= [];
    if (data[genre].some((x) => x.id === g.id)) return false;
    data[genre].push({ id: g.id, name: g.name, image: g.background_image });
    this.write(data);
    await updateFavorites(data)
    return true;
  },
  async remove(genre, id) {
    const data = this.read();
    data[genre] = (data[genre] || []).filter((x) => x.id !== id);
    if (!data[genre].length) delete data[genre];
    this.write(data);
    await updateFavorites(data)
  },
  dropGenre(genre) {
    const data = this.read();
    delete data[genre];
    this.write(data);
  },
};

function renderLibCount() {
  const total = Object.values(library.read()).reduce((n, list) => n + list.length, 0);
  $("libCount").textContent = total;
}

let allGenres = [];
const genreName = (slug) => allGenres.find((x) => x.slug === slug)?.name ?? slug;

async function addToLibrary(g, genre) {
  const slug = genre || g.genres?.[0]?.slug || "other";
  const added = await library.add(slug, g);
  toast(added ? `Added to ${genreName(slug)}` : `Already in ${genreName(slug)}`);
}

let heroGame = null;
function setHero(g, picks) {
  heroGame = g;
  $("heroBg").style.backgroundImage = `url("${crop(g.background_image, 1280)}")`;
  $("heroTitle").textContent = g.name;
  const bits = [g.genres?.map((x) => x.name).slice(0, 3).join(", "), niceDate(g.released)];
  if (g.rating) bits.push(`★ ${g.rating.toFixed(1)}`);
  $("heroMeta").textContent = bits.filter(Boolean).join("  ·  ");
  for (const b of picks.querySelectorAll(".hero-pick")) b.classList.toggle("on", Number(b.dataset.id) === g.id);
}

async function renderHero(trending) {
  const top = trending.slice(0, 5);
  if (!top.length) return;
  const picks = $("heroPicks");
  picks.innerHTML = top.map((g) => `
    <button class="hero-pick" type="button" data-id="${g.id}" aria-label="${esc(g.name)}">
      <img src="${esc(crop(g.background_image, 240))}" alt="">
    </button>`).join("");
  picks.addEventListener("click", (e) => {
    const b = e.target.closest(".hero-pick");
    if (b) setHero(cache.get(Number(b.dataset.id)), picks);
  });
  setHero(top[0], picks);
}

async function renderRow(section) {
  const rail = section.querySelector(".rail");
  rail.innerHTML = skeletons(6);
  try {
    const games = remember(await api.list(section.dataset.list));
    rail.innerHTML = games.map(cardHTML).join("");
    return games;
  } catch (err) {
    console.error(err);
    rail.innerHTML = `<p class="empty">Couldn't load these games.</p>`;
    return [];
  }
}

let activeGenre = "";
let activePlatform = "";
let activeSort = "";
function renderChips() {
  const chips = [{ slug: "", name: "All genres" }, ...allGenres];
  $("chips").innerHTML = chips.map((g) =>
    `<button class="chip${g.slug === activeGenre ? " on" : ""}" type="button" data-genre="${g.slug}">${esc(g.name)}</button>`).join("");
  const plats = [{ id: "", name: "All platforms" }, ...PLATFORMS];
  $("platChips").innerHTML = plats.map((p) =>
    `<button class="chip${String(p.id) === String(activePlatform) ? " on" : ""}" type="button" data-platform="${p.id}">${esc(p.name)}</button>`).join("");
}

async function renderPlatformGrid() {
  const counts = {};
  if (!LIVE) for (const g of Object.values((await snap()).pool)) for (const p of g.parent_platforms || []) counts[p.platform.id] = (counts[p.platform.id] || 0) + 1;
  $("platformGrid").innerHTML = PLATFORMS.map((p) => `
    <button class="plat-tile" type="button" data-platform="${p.id}">
      <span>${esc(p.name)}${counts[p.id] ? `<small>${counts[p.id]} games</small>` : ""}</span>
    </button>`).join("");
}

function renderGenreGrid() {
  $("genreGrid").innerHTML = allGenres.map((g) => `
    <button class="genre-tile" type="button" data-genre="${g.slug}" style="background-image:url('${esc(crop(g.image_background, 420))}')">
      <span>${esc(g.name)}<small>${g.games_count?.toLocaleString() ?? ""} games</small></span>
    </button>`).join("");
}

function showResults(title, games) {
  $("home").hidden = true;
  $("hero").hidden = true;
  $("results").hidden = false;
  $("resultsTitle").textContent = title;
  $("resultsGrid").innerHTML = games.map(cardHTML).join("");
  $("resultsEmpty").hidden = games.length > 0;
}

function showHome() {
  activeGenre = "";
  activePlatform = "";
  activeSort = "";
  $("sortSelect").value = "";
  $("searchInput").value = "";
  $("home").hidden = false;
  $("hero").hidden = false;
  $("results").hidden = true;
  renderChips();
}

let searchSeq = 0;
async function runQuery() {
  const q = $("searchInput").value.trim();
  if (!q && !activeGenre && !activePlatform && !activeSort) return showHome();
  const seq = ++searchSeq;
  $("home").hidden = true;
  $("hero").hidden = true;
  $("results").hidden = false;
  $("resultsGrid").innerHTML = skeletons(8);
  $("resultsEmpty").hidden = true;
  try {
    const games = remember(await api.browse({ q, genre: activeGenre, platform: activePlatform, sort: activeSort }));
    if (seq !== searchSeq) return;
    const tags = [activeGenre && genreName(activeGenre), activePlatform && platformName(activePlatform)].filter(Boolean).join(" · ");
    const title = q ? `Results for "${q}"${tags ? " in " + tags : ""}` : tags || "All games";
    showResults(title, games);
  } catch (err) {
    console.error(err);
    if (seq === searchSeq) showResults("Search failed, try again", []);
  }
}

function pickGenre(slug) {
  activeGenre = slug;
  renderChips();
  runQuery();
  window.scrollTo({ top: 0 });
}

function pickPlatform(id) {
  activePlatform = id;
  renderChips();
  runQuery();
  window.scrollTo({ top: 0 });
}

async function renderTwitch(g) {
  const box = $("modalTwitch");
  const twitchName = g.name.replace(/\s*\(\d{4}\)$/, "");
  const searchUrl = `https://www.twitch.tv/search?term=${encodeURIComponent(twitchName)}`;
  const link = `<a class="btn btn-ghost" href="${searchUrl}" target="_blank" rel="noopener">Watch ${esc(twitchName)} live on Twitch</a>`;
  box.innerHTML = `<h3>Live gameplay</h3>${TWITCH_ID ? `<p class="empty">Checking Twitch…</p>` : link}`;
  if (!TWITCH_ID) return;
  try {
    const streams = await liveStreams(twitchName);
    if ($("modalTitle").textContent !== g.name) return;
    if (!streams?.length) { box.innerHTML = `<h3>Live gameplay</h3><p class="empty">Nobody's live in this one right now.</p>${link}`; return; }
    const [top, ...rest] = streams;
    box.innerHTML = `<h3>Live gameplay</h3>
      <div class="twitch-player"><iframe src="https://player.twitch.tv/?channel=${encodeURIComponent(top.user_login)}&parent=${location.hostname}&muted=true" allowfullscreen title="${esc(top.user_name)} on Twitch"></iframe></div>
      <p class="twitch-now">${esc(top.user_name)} · ${top.viewer_count.toLocaleString()} watching</p>
      ${rest.map((st) => `<a class="link" href="https://www.twitch.tv/${encodeURIComponent(st.user_login)}" target="_blank" rel="noopener">${esc(st.user_name)} · ${st.viewer_count.toLocaleString()}</a>`).join(" ")}`;
  } catch (err) {
    console.error(err);
    box.innerHTML = `<h3>Live gameplay</h3>${link}`;
  }
}

async function openGame(id) {
  const g = cache.get(id);
  if (!g) return;
  const modal = $("gameModal");
  const shots = (g.short_screenshots?.length ? g.short_screenshots.map((s) => s.image) : [g.background_image]).slice(0, 3);
  $("modalMedia").innerHTML = shots.map((src, i) => `<img src="${esc(crop(src, i ? 420 : 1280))}" alt="">`).join("");
  $("modalTitle").textContent = g.name;
  $("modalDesc").textContent = "Loading…";
  const facts = (extra = {}) => {
    const rows = [
      ["Released", niceDate(g.released)],
      ["Genres", g.genres?.map((x) => x.name).join(", ")],
      ["Platforms", platformNames(g).join(", ")],
      ["Rating", g.rating ? `${g.rating.toFixed(2)} / 5 (${g.ratings_count?.toLocaleString() ?? 0})` : ""],
      ["Metacritic", g.metacritic],
      ["ESRB", g.esrb_rating?.name],
      ["Developer", extra.developers?.join(", ")],
      ["Publisher", extra.publishers?.join(", ")],
      ["Avg playtime", g.playtime ? `${g.playtime} h` : ""],
    ];
    $("modalFacts").innerHTML = rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("");
  };
  facts();
  const options = [...new Set([...(g.genres || []).map((x) => x.slug), ...allGenres.map((x) => x.slug)])];
  $("modalGenre").innerHTML = options.map((s) => `<option value="${s}">${esc(genreName(s))}</option>`).join("");
  $("modalAdd").onclick = () => addToLibrary(g, $("modalGenre").value);
  renderTwitch(g);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  try {
    const d = await api.details(id);
    if ($("modalTitle").textContent !== g.name) return;
    facts(d);
    $("modalDesc").textContent = d.description_raw || "No description yet.";
  } catch {
    $("modalDesc").textContent = "Couldn't load the description.";
  }
}

function openLibrary() {
  const data = library.read();
  const genres = Object.keys(data);
  $("libBody").innerHTML = genres.length ? genres.map((slug) => `
    <div class="lib-group">
      <h3>${esc(genreName(slug))} <button class="link" type="button" data-drop="${slug}">Delete library</button></h3>
      ${data[slug].map((g) => `
        <div class="lib-item">
          <img src="${esc(crop(g.image, 160))}" alt="">
          <span>${esc(g.name)}</span>
          <button class="link" type="button" data-remove="${slug}:${g.id}">Remove</button>
        </div>`).join("")}
    </div>`).join("") : `<p class="empty">Nothing here yet. Open a game and hit Add to library.</p>`;
  if (!$("libModal").open) $("libModal").showModal();
}

function wire() {
  document.addEventListener("click", (e) => {
    const card = e.target.closest(".card");
    if (card) return openGame(Number(card.dataset.id));
    const chip = e.target.closest("[data-genre]");
    if (chip) return pickGenre(chip.dataset.genre);
    const plat = e.target.closest("[data-platform]");
    if (plat) return pickPlatform(plat.dataset.platform);
    const drop = e.target.closest("[data-drop]");
    if (drop) { library.dropGenre(drop.dataset.drop); return openLibrary(); }
    const rm = e.target.closest("[data-remove]");
    if (rm) {
      const [slug, id] = rm.dataset.remove.split(":");
      library.remove(slug, Number(id));
      return openLibrary();
    }
    if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
  });

  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  }
  $("modalClose").addEventListener("click", () => $("gameModal").close());
  $("heroDetails").addEventListener("click", () => heroGame && openGame(heroGame.id));
  $("heroAdd").addEventListener("click", () => heroGame && addToLibrary(heroGame));
  $("favButton").addEventListener("click", () => window.location.href='favorites.html')
  $("libButton").addEventListener("click", openLibrary);
  $("signInButton").addEventListener("click", () => window.location.href='login.html');
  $("clearResults").addEventListener("click", showHome);
  $("sortSelect").addEventListener("change", (e) => { activeSort = e.target.value; runQuery(); });

  let t;
  $("searchInput").addEventListener("input", () => {
    clearTimeout(t);
    t = setTimeout(runQuery, 350);
  });
  $("searchForm").addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(t);
    runQuery();
  });
}

async function init() {
  wire();
  renderLibCount();
  api.genres().then((g) => {
    allGenres = g;
    renderChips();
    renderGenreGrid();
  }).catch(console.error);
  renderChips();
  renderPlatformGrid().catch(console.error);

  const rows = [...document.querySelectorAll(".row")];
  const [trending] = await Promise.all(rows.map(renderRow));
  renderHero(trending);
}

init();

export {esc, crop, rawg, api}