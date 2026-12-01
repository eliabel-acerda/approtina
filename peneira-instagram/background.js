// Service worker da Peneira.
//
// As listas de seguidores e de quem você segue NÃO são lidas aqui: elas vêm
// do arquivo oficial que você baixa do Instagram e importa no painel. O
// background só executa o unfollow que você clicar, em 2 pedidos (descobrir
// o número da conta pelo @ e deixar de seguir), com limites conservadores
// aplicados aqui pra valerem mesmo com o painel fechado.

const IG_APP_ID = "936619743392459"; // id público da web app do Instagram
const BASE = "https://www.instagram.com";

const SAFETY_KEY = "igSafetyState";
const DAILY_KEY = "pnDaily";
const UNFOLLOW_INTERVAL_BASE_MS = 60 * 1000; // 60-90s entre unfollows
const UNFOLLOW_INTERVAL_JITTER_MS = 30 * 1000;
const DAILY_UNFOLLOW_CAP = 30;
const RATE_LIMIT_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h após um 429
const ACCOUNT_LIMITED_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias após sinal de limitação
// Busca da foto/número do perfil da vez na fila: no máximo 1 a cada 10s e 60 por dia.
const LOOKUP_MIN_INTERVAL_MS = 10 * 1000;
const DAILY_LOOKUP_CAP = 60;

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

async function getDaily() {
  const { [DAILY_KEY]: s } = await chrome.storage.local.get(DAILY_KEY);
  return s && s.day === todayKey() ? { count: s.count || 0, lookups: s.lookups || 0 } : { count: 0, lookups: 0 };
}

async function getDailyCount() {
  return (await getDaily()).count;
}

// field: "count" (unfollows) ou "lookups" (buscas de perfil)
async function bumpDaily(field) {
  const daily = await getDaily();
  daily[field] += 1;
  await chrome.storage.local.set({ [DAILY_KEY]: { day: todayKey(), ...daily } });
  return daily[field];
}

async function getSafetyState() {
  const { [SAFETY_KEY]: state } = await chrome.storage.local.get(SAFETY_KEY);
  return state || {};
}

async function patchSafetyState(patch) {
  const next = { ...(await getSafetyState()), ...patch };
  await chrome.storage.local.set({ [SAFETY_KEY]: next });
  return next;
}

// Os erros de espera levam o horário de liberação (timestamp), pro painel
// mostrar "até hoje às 18:40".
async function assertNotBlocked() {
  const state = await getSafetyState();
  if (state.blockedUntil && state.blockedUntil > Date.now()) {
    throw new Error(`BLOCKED:${state.blockedUntil}:${state.blockedReason || "segurança"}`);
  }
}

async function getCookie(name) {
  const cookie = await chrome.cookies.get({ url: BASE, name });
  return cookie ? cookie.value : null;
}

async function igFetch(url, { headers = {}, ...options } = {}) {
  const res = await fetch(url, {
    credentials: "include",
    ...options,
    headers: { "X-IG-App-ID": IG_APP_ID, "X-Requested-With": "XMLHttpRequest", ...headers },
  });
  if (res.status === 401) throw new Error("NOT_LOGGED_IN");
  if (res.status === 429) {
    await patchSafetyState({ blockedUntil: Date.now() + RATE_LIMIT_COOLDOWN_MS, blockedReason: "limite de pedidos do Instagram" });
    throw new Error("RATE_LIMITED");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (/checkpoint_required|feedback_required|challenge_required/i.test(body)) {
      await patchSafetyState({ blockedUntil: Date.now() + ACCOUNT_LIMITED_COOLDOWN_MS, blockedReason: "limitação de ação na conta" });
      throw new Error("ACCOUNT_LIMITED");
    }
    if (res.status === 404) throw new Error("NOT_FOUND");
    throw new Error(`HTTP_${res.status}`);
  }
  try {
    return await res.json();
  } catch (_) {
    // Resposta que não é JSON costuma ser a página de login.
    throw new Error("NOT_LOGGED_IN");
  }
}

// Pergunta ao Instagram o número, a foto e se você ainda segue a conta.
// null = a conta não existe mais (ou mudou de @).
async function fetchProfile(username) {
  try {
    const info = await igFetch(`${BASE}/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`);
    const user = info && info.data && info.data.user;
    if (!user || !user.id) return null;
    return { id: String(user.id), avatar: user.profile_pic_url || "", following: user.followed_by_viewer !== false };
  } catch (err) {
    if (err.message === "NOT_FOUND") return null;
    throw err;
  }
}

// Busca do perfil da vez na fila (1 pedido), feita quando ele aparece na
// tela. Assim o clique de unfollow só precisa do segundo pedido.
async function lookupUser(username) {
  await assertNotBlocked();
  const state = await getSafetyState();
  const now = Date.now();
  if (state.nextLookupAllowedAt && now < state.nextLookupAllowedAt) {
    throw new Error(`LOOKUP_WAIT:${Math.ceil((state.nextLookupAllowedAt - now) / 1000)}`);
  }
  if ((await getDaily()).lookups >= DAILY_LOOKUP_CAP) throw new Error("LOOKUP_CAP");
  await patchSafetyState({ nextLookupAllowedAt: now + LOOKUP_MIN_INTERVAL_MS });
  await bumpDaily("lookups");
  const profile = await fetchProfile(username);
  return profile ? { status: "found", ...profile } : { status: "not_found" };
}

// Um clique = um unfollow. Com o número da conta já buscado na fila, é 1
// pedido; sem ele (lista), são 2. Bloqueio, limite do dia e pausa entre
// unfollows são checados antes de qualquer pedido sair.
async function unfollowByUsername(username, knownId) {
  await assertNotBlocked();
  if ((await getDailyCount()) >= DAILY_UNFOLLOW_CAP) throw new Error("DAILY_CAP");
  const state = await getSafetyState();
  const now = Date.now();
  if (state.nextUnfollowAllowedAt && now < state.nextUnfollowAllowedAt) {
    throw new Error(`COOLDOWN_UNFOLLOW:${Math.ceil((state.nextUnfollowAllowedAt - now) / 1000)}`);
  }
  const csrftoken = await getCookie("csrftoken");
  if (!csrftoken) throw new Error("NOT_LOGGED_IN");

  // A pausa começa a contar já no primeiro pedido, mesmo que a conta não
  // exista mais ou você já não a siga.
  const cooldownMs = UNFOLLOW_INTERVAL_BASE_MS + Math.random() * UNFOLLOW_INTERVAL_JITTER_MS;
  const cooldownSeconds = Math.ceil(cooldownMs / 1000);
  await patchSafetyState({ nextUnfollowAllowedAt: now + cooldownMs });

  // 1) descobre o número da conta pelo @ (o arquivo oficial não traz),
  //    a menos que a fila já tenha buscado.
  let userId = /^\d+$/.test(String(knownId || "")) ? String(knownId) : null;
  if (!userId) {
    const profile = await fetchProfile(username);
    if (!profile) return { status: "not_found", cooldownSeconds };
    if (!profile.following) return { status: "already", cooldownSeconds };
    userId = profile.id;
  }

  // 2) deixa de seguir.
  let data;
  try {
    data = await igFetch(`${BASE}/api/v1/web/friendships/${userId}/unfollow/`, {
      method: "POST",
      headers: { "X-CSRFToken": csrftoken, "Content-Type": "application/x-www-form-urlencoded", Referer: `${BASE}/` },
      body: "",
    });
  } catch (err) {
    if (err.message === "NOT_FOUND") return { status: "not_found", cooldownSeconds };
    throw err;
  }
  if (data.status && data.status !== "ok") throw new Error("UNFOLLOW_FAILED");
  const dailyCount = await bumpDaily("count");
  return { status: "done", cooldownSeconds, dailyCount };
}

// O ícone liga/desliga o painel na aba do instagram.com; fora dele, abre o site.
chrome.action.onClicked.addListener((tab) => {
  if (tab.url && tab.url.startsWith(BASE)) {
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PANEL" }).catch(() => {});
  } else {
    chrome.tabs.create({ url: `${BASE}/` });
  }
});

// Versões antigas liam as listas pela API e guardavam outros dados.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === "update") {
    chrome.storage.local.remove(["igUnfollowCheckerResult", "pnSyncPartial", "pnSyncStatus"]);
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "UNFOLLOW_BY_USERNAME") {
    unfollowByUsername(String(msg.username || ""), msg.id)
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true; // resposta assíncrona
  }

  if (msg?.type === "LOOKUP") {
    lookupUser(String(msg.username || ""))
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true;
  }

  if (msg?.type === "GET_DAILY") {
    getDailyCount().then((dailyCount) => sendResponse({ ok: true, dailyCount, dailyCap: DAILY_UNFOLLOW_CAP }));
    return true;
  }

  // Aviso de "próximo liberado" quando a aba está em segundo plano; clicar
  // na notificação volta pra aba.
  if (msg?.type === "NOTIFY_READY") {
    const tabId = sender.tab && sender.tab.id;
    const windowId = sender.tab && sender.tab.windowId;
    chrome.notifications.create(
      `pn-ready-${tabId}-${windowId}`,
      {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon128.png"),
        title: "Peneira",
        message: msg.username ? `Próximo liberado: @${msg.username}` : "Próximo unfollow liberado.",
        priority: 0,
      },
      () => sendResponse({ ok: true })
    );
    return true;
  }
});

chrome.notifications.onClicked.addListener((id) => {
  const m = /^pn-ready-(\d+)-(\d+)$/.exec(id);
  if (m) {
    chrome.tabs.update(Number(m[1]), { active: true }).catch(() => {});
    chrome.windows.update(Number(m[2]), { focused: true }).catch(() => {});
  }
  chrome.notifications.clear(id);
});
