// Service worker do Crivo.
//
// Lê as listas de seguidores e de quem você segue direto do Instagram (com a
// sua sessão do instagram.com), no máximo 1 vez por dia, e faz o unfollow que
// você clicar. A lista de "seguindo" já traz foto e número de cada conta, então
// o unfollow é 1 pedido. Se o Instagram devolver a lista vazia, o painel
// oferece importar o arquivo oficial no lugar; nesse modo o número da conta é
// buscado pelo @ (2 pedidos por unfollow). Os limites ficam aqui pra valerem
// mesmo com o painel fechado.

const IG_APP_ID = "936619743392459"; // id público da web app do Instagram
const BASE = "https://www.instagram.com";
const PAGE_SIZE = 25;

const SAFETY_KEY = "crSafety";
const DAILY_KEY = "crDaily";
const DATA_KEY = "crData";
const PARTIAL_KEY = "crSyncPartial";
const STATUS_KEY = "crSyncStatus";

const MIN_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 sincronização completa por dia
const UNFOLLOW_INTERVAL_BASE_MS = 60 * 1000; // 60-90s entre unfollows
const UNFOLLOW_INTERVAL_JITTER_MS = 30 * 1000;
const DAILY_UNFOLLOW_CAP = 30;
const LOOKUP_MIN_INTERVAL_MS = 10 * 1000; // modo arquivo: busca do perfil da vez
const DAILY_LOOKUP_CAP = 60;
const RATE_LIMIT_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h após um 429
const ACCOUNT_LIMITED_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias após sinal de limitação

// --- Contadores e travas -----------------------------------------------------

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

async function getDaily() {
  const { [DAILY_KEY]: s } = await chrome.storage.local.get(DAILY_KEY);
  return s && s.day === todayKey() ? { count: s.count || 0, lookups: s.lookups || 0 } : { count: 0, lookups: 0 };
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

const pause = () => new Promise((r) => setTimeout(r, 2500 + Math.random() * 2000));

// Texto de erro que o Instagram manda no corpo (JSON "message"), curto.
function igErrorMessage(body) {
  let message = "";
  try {
    const data = JSON.parse(body);
    message = typeof data.message === "string" ? data.message : "";
  } catch (_) {
    // Corpo em HTML (página de erro) não tem mensagem útil.
  }
  return message.replace(/\s+/g, " ").trim().slice(0, 160);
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
    const message = igErrorMessage(body);
    if (/checkpoint_required|feedback_required|challenge_required/i.test(body)) {
      await patchSafetyState({ blockedUntil: Date.now() + ACCOUNT_LIMITED_COOLDOWN_MS, blockedReason: "limitação de ação na conta" });
      throw new Error("ACCOUNT_LIMITED");
    }
    // O Instagram também avisa limite com 400 ("Please wait a few minutes
    // before you try again."). Trata igual ao 429: pausa e não tenta de novo.
    if (/please wait|try again later|few minutes|spam|rate.?limit/i.test(message)) {
      await patchSafetyState({ blockedUntil: Date.now() + RATE_LIMIT_COOLDOWN_MS, blockedReason: "limite de pedidos do Instagram" });
      throw new Error("RATE_LIMITED");
    }
    if (/"require_login"\s*:\s*true/.test(body)) throw new Error("NOT_LOGGED_IN");
    if (res.status === 404) throw new Error("NOT_FOUND");
    throw new Error(message ? `HTTP_${res.status}:${message}` : `HTTP_${res.status}`);
  }
  try {
    return await res.json();
  } catch (_) {
    // Resposta que não é JSON costuma ser a página de login.
    throw new Error("NOT_LOGGED_IN");
  }
}

// --- Sincronização direta ----------------------------------------------------
// Roda no fundo e grava o andamento no storage (o painel acompanha por lá).
// O progresso de cada lista é salvo página a página: se a sincronização cair,
// a próxima continua de onde parou em vez de baixar tudo de novo.

let syncRunning = false;

async function setSyncStatus(status) {
  await chrome.storage.local.set({ [STATUS_KEY]: { ...status, at: Date.now() } });
}

async function fetchPage(kind, userId, maxId, byDate) {
  const url = new URL(`${BASE}/api/v1/friendships/${userId}/${kind}/`);
  url.searchParams.set("count", String(PAGE_SIZE));
  // Pede "seguindo" na ordem em que você seguiu (mais recente primeiro). O
  // Instagram só respeita isso na lista do próprio dono da conta e não
  // devolve a data, só a ordem.
  if (byDate) url.searchParams.set("order", "date_followed_latest");
  if (maxId) url.searchParams.set("max_id", maxId);
  return igFetch(url.toString());
}

async function fetchEdgesResumable(kind, partial) {
  // kind: "followers" | "following"
  const part = partial[kind] || { done: false, maxId: "", list: [], byDate: kind === "following" };
  while (!part.done) {
    let page;
    try {
      page = await fetchPage(kind, partial.userId, part.maxId, part.byDate);
    } catch (err) {
      // Se o Instagram recusar a ordem por data logo no primeiro pedido,
      // tenta uma vez sem ela (a lista sai sem posição e o painel ordena por
      // nome). Limite e outros erros sobem direto.
      const firstPage = kind === "following" && part.byDate && !part.maxId && part.list.length === 0;
      if (!firstPage || !String(err.message).startsWith("HTTP_400")) throw err;
      part.byDate = false;
      await pause();
      page = await fetchPage(kind, partial.userId, "", false);
    }
    let users = page.users || [];
    // "Seguindo" vazio logo na primeira página não é resultado real: tenta
    // uma vez sem a ordem; se continuar vazio, para com erro sem gravar nada.
    if (kind === "following" && !part.maxId && part.list.length === 0 && users.length === 0) {
      if (part.byDate) {
        part.byDate = false;
        await pause();
        page = await fetchPage(kind, partial.userId, "", false);
        users = page.users || [];
      }
      if (users.length === 0) throw new Error("EMPTY_FOLLOWING");
    }
    for (const u of users) {
      const user = { id: String(u.pk || u.id), username: u.username, fullName: u.full_name || "", avatar: u.profile_pic_url || "" };
      // 0 = seguido mais recentemente. Sem a ordem, fica sem posição e o
      // painel ordena por nome.
      if (part.byDate) user.rank = part.list.length;
      part.list.push(user);
    }
    part.maxId = page.next_max_id || "";
    part.done = !page.next_max_id || users.length === 0;
    partial[kind] = part;
    await chrome.storage.local.set({ [PARTIAL_KEY]: partial });
    await setSyncStatus({ state: "running", stage: kind, count: part.list.length });
    if (!part.done) await pause();
  }
  return part.list;
}

async function runSync(partial) {
  await setSyncStatus({ state: "running", stage: "following", count: partial.following ? partial.following.list.length : 0 });
  const following = await fetchEdgesResumable("following", partial);
  const followers = await fetchEdgesResumable("followers", partial);

  const followerIds = new Set(followers.map((u) => u.id));
  await chrome.storage.local.set({
    [DATA_KEY]: {
      source: "sync",
      updatedAt: Date.now(),
      followingCount: following.length,
      followersCount: followers.length,
      notFollowingBack: following.filter((u) => !followerIds.has(u.id)),
    },
  });
  await chrome.storage.local.remove(PARTIAL_KEY);
  await patchSafetyState({ nextSyncAllowedAt: Date.now() + MIN_SYNC_INTERVAL_MS });
  await setSyncStatus({ state: "done" });
}

async function startSync() {
  if (syncRunning) return { started: true, resumed: true };
  await assertNotBlocked();
  // O número da conta logada fica no cookie "ds_user_id".
  const userId = await getCookie("ds_user_id");
  if (!userId) throw new Error("NOT_LOGGED_IN");

  const { [PARTIAL_KEY]: saved } = await chrome.storage.local.get(PARTIAL_KEY);
  const resumed = !!saved && saved.userId === userId;
  if (!resumed) {
    // Sincronização nova (do zero): 1 por dia. Continuar uma interrompida
    // não conta, porque não repete o que já foi lido.
    const state = await getSafetyState();
    if (state.nextSyncAllowedAt && Date.now() < state.nextSyncAllowedAt) {
      throw new Error(`COOLDOWN_SYNC:${state.nextSyncAllowedAt}`);
    }
  }
  const partial = resumed ? saved : { userId, startedAt: Date.now() };

  syncRunning = true;
  runSync(partial)
    .catch((err) => setSyncStatus({ state: "error", error: String(err.message || err) }))
    .finally(() => { syncRunning = false; });
  return { started: true, resumed };
}

async function getSyncInfo() {
  const state = await getSafetyState();
  return { nextSyncAllowedAt: state.nextSyncAllowedAt || 0 };
}

// --- Perfil e unfollow -------------------------------------------------------

// Número, foto e se você ainda segue a conta. null = não existe mais.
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

// Modo arquivo: busca o perfil da vez na fila (1 pedido) quando ele aparece.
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

// Um clique = um unfollow. Com o número da conta (sincronização ou busca da
// fila) é 1 pedido; sem ele, 2. Bloqueio, limite do dia e pausa entre
// unfollows são checados antes de qualquer pedido sair.
async function unfollow(username, knownId) {
  await assertNotBlocked();
  if ((await getDaily()).count >= DAILY_UNFOLLOW_CAP) throw new Error("DAILY_CAP");
  const state = await getSafetyState();
  const now = Date.now();
  if (state.nextUnfollowAllowedAt && now < state.nextUnfollowAllowedAt) {
    throw new Error(`COOLDOWN_UNFOLLOW:${Math.ceil((state.nextUnfollowAllowedAt - now) / 1000)}`);
  }
  const csrftoken = await getCookie("csrftoken");
  if (!csrftoken) throw new Error("NOT_LOGGED_IN");

  const cooldownMs = UNFOLLOW_INTERVAL_BASE_MS + Math.random() * UNFOLLOW_INTERVAL_JITTER_MS;
  const cooldownSeconds = Math.ceil(cooldownMs / 1000);
  await patchSafetyState({ nextUnfollowAllowedAt: now + cooldownMs });

  let userId = /^\d+$/.test(String(knownId || "")) ? String(knownId) : null;
  if (!userId) {
    const profile = await fetchProfile(username);
    if (!profile) return { status: "not_found", cooldownSeconds };
    if (!profile.following) return { status: "already", cooldownSeconds };
    userId = profile.id;
  }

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

// --- Mensagens ---------------------------------------------------------------

// O ícone liga/desliga o painel na aba do instagram.com; fora dele, abre o site.
chrome.action.onClicked.addListener((tab) => {
  if (tab.url && tab.url.startsWith(BASE)) {
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PANEL" }).catch(() => {});
  } else {
    chrome.tabs.create({ url: `${BASE}/` });
  }
});

const reply = (promise, sendResponse) => {
  promise
    .then((r) => sendResponse({ ok: true, ...r }))
    .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
  return true; // resposta assíncrona
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  switch (msg?.type) {
    case "SYNC":
      return reply(startSync(), sendResponse);
    case "SYNC_INFO":
      return reply(getSyncInfo(), sendResponse);
    case "UNFOLLOW":
      return reply(unfollow(String(msg.username || ""), msg.id), sendResponse);
    case "LOOKUP":
      return reply(lookupUser(String(msg.username || "")), sendResponse);
    case "GET_DAILY":
      return reply(getDaily().then((d) => ({ dailyCount: d.count, dailyCap: DAILY_UNFOLLOW_CAP })), sendResponse);
    case "NOTIFY_READY": {
      // Aviso de "próximo liberado" com a aba em segundo plano; clicar na
      // notificação volta pra aba.
      const tabId = sender.tab && sender.tab.id;
      const windowId = sender.tab && sender.tab.windowId;
      chrome.notifications.create(
        `cr-ready-${tabId}-${windowId}`,
        {
          type: "basic",
          iconUrl: chrome.runtime.getURL("icons/icon128.png"),
          title: "Crivo",
          message: msg.username ? `Próximo liberado: @${msg.username}` : "Próximo unfollow liberado.",
          priority: 0,
        },
        () => sendResponse({ ok: true })
      );
      return true;
    }
  }
});

chrome.notifications.onClicked.addListener((id) => {
  const m = /^cr-ready-(\d+)-(\d+)$/.exec(id);
  if (m) {
    chrome.tabs.update(Number(m[1]), { active: true }).catch(() => {});
    chrome.windows.update(Number(m[2]), { focused: true }).catch(() => {});
  }
  chrome.notifications.clear(id);
});
