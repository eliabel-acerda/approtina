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

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

async function getDailyCount() {
  const { [DAILY_KEY]: s } = await chrome.storage.local.get(DAILY_KEY);
  return s && s.day === todayKey() ? s.count : 0;
}

async function bumpDailyCount() {
  const count = (await getDailyCount()) + 1;
  await chrome.storage.local.set({ [DAILY_KEY]: { day: todayKey(), count } });
  return count;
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

// Um clique = um unfollow, em 2 pedidos. Bloqueio, limite do dia e pausa
// entre unfollows são checados antes de qualquer pedido sair.
async function unfollowByUsername(username) {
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

  // 1) descobre o número da conta pelo @ (o arquivo oficial não traz).
  let user;
  try {
    const info = await igFetch(`${BASE}/api/v1/users/web_profile_info/?username=${encodeURIComponent(username)}`);
    user = info && info.data && info.data.user;
  } catch (err) {
    if (err.message === "NOT_FOUND") return { status: "not_found", cooldownSeconds };
    throw err;
  }
  if (!user || !user.id) return { status: "not_found", cooldownSeconds };
  if (user.followed_by_viewer === false) return { status: "already", cooldownSeconds };

  // 2) deixa de seguir.
  const data = await igFetch(`${BASE}/api/v1/web/friendships/${user.id}/unfollow/`, {
    method: "POST",
    headers: { "X-CSRFToken": csrftoken, "Content-Type": "application/x-www-form-urlencoded", Referer: `${BASE}/` },
    body: "",
  });
  if (data.status && data.status !== "ok") throw new Error("UNFOLLOW_FAILED");
  const dailyCount = await bumpDailyCount();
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
    unfollowByUsername(String(msg.username || ""))
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true; // resposta assíncrona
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
