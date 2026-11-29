// Service worker: busca (somente leitura) seguidores/seguindo usando a sessão
// já autenticada do próprio usuário no instagram.com, e executa unfollow
// individual apenas quando explicitamente solicitado pelo painel injetado na
// página (um clique do usuário = uma ação). Os limites de segurança abaixo
// (intervalo mínimo entre sincronizações, intervalo mínimo entre unfollows,
// e pausa longa automática ao primeiro sinal de limitação do Instagram)
// existem porque esta conta já recebeu uma limitação — o objetivo é reduzir
// o padrão de tráfego que se parece com automação, não é uma garantia.

const IG_APP_ID = "936619743392459"; // id público da web app do Instagram, usado pelo próprio site
const BASE = "https://www.instagram.com";
const PAGE_SIZE = 25; // parecido com o tamanho de página que o próprio site pede ao rolar a lista

// --- Limites de segurança -------------------------------------------------
// O Instagram já aplicou uma limitação nesta conta, então estes controles
// vivem aqui no background (não na UI) para valerem mesmo que o painel seja
// fechado e reaberto: uma sincronização não pode começar antes de um
// intervalo mínimo, um unfollow não pode ser disparado logo depois do
// anterior, e qualquer sinal de limitação vindo do Instagram (429, ou um
// corpo de resposta com checkpoint/feedback/challenge_required) trava a
// extensão inteira por um bom tempo, sem tentar de novo sozinha.
// Limites conservadores: a conta já foi limitada pelo Instagram várias
// vezes, então a extensão gera o mínimo de requisições possível.
const SAFETY_KEY = "igSafetyState";
const MIN_SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 sincronização completa por dia
const UNFOLLOW_INTERVAL_BASE_MS = 60 * 1000; // 60-90s entre unfollows
const UNFOLLOW_INTERVAL_JITTER_MS = 30 * 1000;
const DAILY_UNFOLLOW_CAP = 30; // teto diário, aplicado aqui (não só um aviso)
const RATE_LIMIT_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6h após um 429
const ACCOUNT_LIMITED_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 dias após sinal de limitação da conta

const DAILY_KEY = "pnDaily";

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
  const state = await getSafetyState();
  const next = { ...state, ...patch };
  await chrome.storage.local.set({ [SAFETY_KEY]: next });
  return next;
}

// Os erros de espera levam o horário de liberação (timestamp), pro painel
// mostrar "até hoje às 18:40" / "até 03/12".
async function assertNotBlocked() {
  const state = await getSafetyState();
  if (state.blockedUntil && state.blockedUntil > Date.now()) {
    throw new Error(`BLOCKED:${state.blockedUntil}:${state.blockedReason || "seguranca"}`);
  }
}

async function getCookie(name) {
  const cookie = await chrome.cookies.get({ url: BASE, name });
  return cookie ? cookie.value : null;
}

function igHeaders(extra = {}) {
  return {
    "X-IG-App-ID": IG_APP_ID,
    "X-Requested-With": "XMLHttpRequest",
    ...extra,
  };
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, { credentials: "include", ...options, headers: igHeaders(options.headers) });
  if (res.status === 401) throw new Error("NOT_LOGGED_IN");
  if (res.status === 429) {
    await patchSafetyState({ blockedUntil: Date.now() + RATE_LIMIT_COOLDOWN_MS, blockedReason: "limite de requisições do Instagram" });
    throw new Error("RATE_LIMITED");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (/checkpoint_required|feedback_required|challenge_required/i.test(body)) {
      await patchSafetyState({ blockedUntil: Date.now() + ACCOUNT_LIMITED_COOLDOWN_MS, blockedReason: "limitação de ação na conta" });
      throw new Error("ACCOUNT_LIMITED");
    }
    throw new Error(`HTTP_${res.status}${body ? `: ${body.slice(0, 200)}` : ""}`);
  }
  return res.json();
}

// --- Sincronização ---------------------------------------------------------
// Roda no fundo e grava o andamento no storage (o painel acompanha por lá),
// em vez de segurar uma mensagem aberta por minutos — o Chrome derruba essa
// espera em listas grandes. O progresso de cada lista é salvo página a
// página: se a sincronização for interrompida, a próxima continua de onde
// parou em vez de baixar tudo de novo.
const PARTIAL_KEY = "pnSyncPartial";
const STATUS_KEY = "pnSyncStatus";
let syncRunning = false;

async function setSyncStatus(status) {
  await chrome.storage.local.set({ [STATUS_KEY]: { ...status, at: Date.now() } });
}

async function fetchPage(kind, userId, maxId, byDate) {
  const url = new URL(`${BASE}/api/v1/friendships/${userId}/${kind}/`);
  url.searchParams.set("count", String(PAGE_SIZE));
  // Na lista de quem você segue, pede a ordem por data em que você seguiu
  // (mais recente primeiro). O Instagram só respeita isso na lista do
  // próprio dono da conta e não devolve a data em si, só a ordem.
  if (byDate) url.searchParams.set("order", "date_followed_latest");
  if (maxId) url.searchParams.set("max_id", maxId);
  return fetchJSON(url.toString());
}

async function fetchEdgesResumable(kind, partial) {
  // kind: "followers" | "following"
  const part = partial[kind] || { done: false, maxId: "", list: [], byDate: kind === "following" };
  while (!part.done) {
    let page = await fetchPage(kind, partial.userId, part.maxId, part.byDate);
    let users = page.users || [];
    // "Seguindo" vazio logo na primeira página não é um resultado real.
    // Tenta uma vez sem a ordem por data; se continuar vazio, para com erro
    // em vez de concluir que todo mundo te segue de volta.
    if (kind === "following" && !part.maxId && part.list.length === 0 && users.length === 0) {
      if (part.byDate) {
        part.byDate = false;
        await new Promise((r) => setTimeout(r, 2500 + Math.random() * 2000));
        page = await fetchPage(kind, partial.userId, "", false);
        users = page.users || [];
      }
      if (users.length === 0) throw new Error("EMPTY_FOLLOWING");
    }
    for (const u of users) {
      const user = { id: u.pk || u.id, username: u.username, fullName: u.full_name || "", avatar: u.profile_pic_url || "" };
      // 0 = seguido mais recentemente. Sem a ordem por data, fica sem
      // posição e o painel ordena por nome.
      if (part.byDate) user.followRank = part.list.length;
      part.list.push(user);
    }
    part.maxId = page.next_max_id || "";
    part.done = !page.next_max_id || users.length === 0;
    partial[kind] = part;
    await chrome.storage.local.set({ [PARTIAL_KEY]: partial });
    await setSyncStatus({ state: "running", stage: kind, count: part.list.length });
    if (!part.done) await new Promise((r) => setTimeout(r, 2500 + Math.random() * 2000));
  }
  return part.list;
}

async function runSync(partial) {
  await setSyncStatus({ state: "running", stage: "following", count: partial.following ? partial.following.list.length : 0 });
  const following = await fetchEdgesResumable("following", partial);
  const followers = await fetchEdgesResumable("followers", partial);

  const followerIds = new Set(followers.map((u) => String(u.id)));
  // Mantém a ordem da lista de "seguindo" (data em que você seguiu); o
  // painel decide como exibir.
  const notFollowingBack = following.filter((u) => !followerIds.has(String(u.id)));

  await chrome.storage.local.set({
    igUnfollowCheckerResult: {
      me: null,
      updatedAt: Date.now(),
      followingCount: following.length,
      followersCount: followers.length,
      notFollowingBack,
    },
  });
  await chrome.storage.local.remove(PARTIAL_KEY);
  await patchSafetyState({ nextSyncAllowedAt: Date.now() + MIN_SYNC_INTERVAL_MS });
  await setSyncStatus({ state: "done" });
}

async function startSync() {
  if (syncRunning) return { started: true, resumed: true };
  await assertNotBlocked();
  // O id da conta logada fica no cookie "ds_user_id"; não precisa de
  // nenhuma requisição extra pra descobrir.
  const userId = await getCookie("ds_user_id");
  if (!userId) throw new Error("NOT_LOGGED_IN");

  const { [PARTIAL_KEY]: saved, igUnfollowCheckerResult: last } = await chrome.storage.local.get([PARTIAL_KEY, "igUnfollowCheckerResult"]);
  const resumed = !!saved && saved.userId === userId;
  // Uma sincronização salva com 0 "seguindo" não valeu (veio vazia), então
  // não conta pro limite diário.
  const lastWasEmpty = !!last && last.followingCount === 0;
  if (!resumed && !lastWasEmpty) {
    // Uma sincronização nova (do zero) só uma vez por dia. Continuar uma
    // que foi interrompida não conta, porque não repete o que já foi lido.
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

async function unfollowUser(userId) {
  await assertNotBlocked();
  if ((await getDailyCount()) >= DAILY_UNFOLLOW_CAP) throw new Error("DAILY_CAP");
  const state = await getSafetyState();
  const now = Date.now();
  if (state.nextUnfollowAllowedAt && now < state.nextUnfollowAllowedAt) {
    throw new Error(`COOLDOWN_UNFOLLOW:${Math.ceil((state.nextUnfollowAllowedAt - now) / 1000)}`);
  }
  const csrftoken = await getCookie("csrftoken");
  if (!csrftoken) throw new Error("NOT_LOGGED_IN");

  const cooldownMs = UNFOLLOW_INTERVAL_BASE_MS + Math.random() * UNFOLLOW_INTERVAL_JITTER_MS;
  await patchSafetyState({ nextUnfollowAllowedAt: now + cooldownMs });

  const res = await fetch(`${BASE}/api/v1/web/friendships/${userId}/unfollow/`, {
    method: "POST",
    credentials: "include",
    headers: igHeaders({
      "X-CSRFToken": csrftoken,
      "Content-Type": "application/x-www-form-urlencoded",
      Referer: `${BASE}/`,
    }),
    body: "",
  });
  if (res.status === 401) throw new Error("NOT_LOGGED_IN");
  if (res.status === 429) {
    await patchSafetyState({ blockedUntil: Date.now() + RATE_LIMIT_COOLDOWN_MS, blockedReason: "limite de requisições do Instagram" });
    throw new Error("RATE_LIMITED");
  }
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    if (/checkpoint_required|feedback_required|challenge_required/i.test(body)) {
      await patchSafetyState({ blockedUntil: Date.now() + ACCOUNT_LIMITED_COOLDOWN_MS, blockedReason: "limitação de ação na conta" });
      throw new Error("ACCOUNT_LIMITED");
    }
    throw new Error(`HTTP_${res.status}`);
  }
  const data = await res.json().catch(() => ({}));
  if (data.status && data.status !== "ok") throw new Error("UNFOLLOW_FAILED");
  return { cooldownSeconds: Math.ceil(cooldownMs / 1000) };
}

// O ícone da extensão não abre popup: ele liga/desliga o painel que o
// content script já injetou na própria página do instagram.com. Fora do
// instagram.com, abre o site numa aba nova em vez de tentar injetar.
chrome.action.onClicked.addListener((tab) => {
  if (tab.url && tab.url.startsWith(BASE)) {
    chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_PANEL" }).catch(() => {});
  } else {
    chrome.tabs.create({ url: `${BASE}/` });
  }
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  // Responde na hora se a sincronização começou (ou continuou); o andamento
  // e o resultado chegam ao painel pelo storage.
  if (msg?.type === "SYNC") {
    startSync()
      .then((r) => sendResponse({ ok: true, ...r }))
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true; // resposta assíncrona
  }

  if (msg?.type === "UNFOLLOW") {
    unfollowUser(msg.userId)
      .then(async ({ cooldownSeconds }) => {
        const { igUnfollowCheckerResult } = await chrome.storage.local.get("igUnfollowCheckerResult");
        if (igUnfollowCheckerResult) {
          igUnfollowCheckerResult.notFollowingBack = igUnfollowCheckerResult.notFollowingBack.filter(
            (u) => String(u.id) !== String(msg.userId)
          );
          await chrome.storage.local.set({ igUnfollowCheckerResult });
        }
        const dailyCount = await bumpDailyCount();
        sendResponse({ ok: true, cooldownSeconds, dailyCount });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err.message || err) }));
    return true;
  }

  if (msg?.type === "GET_DAILY") {
    getDailyCount().then((dailyCount) => sendResponse({ ok: true, dailyCount, dailyCap: DAILY_UNFOLLOW_CAP }));
    return true;
  }

  // O painel pede o aviso quando o próximo unfollow da fila é liberado e a
  // aba não está visível. Clicar na notificação volta pra aba.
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
