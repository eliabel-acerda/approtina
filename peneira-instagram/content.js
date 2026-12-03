// Painel da Peneira, injetado no instagram.com (Shadow DOM, pra não vazar
// nem sofrer interferência do CSS do site).
//
// As listas vêm do arquivo oficial que você baixa do Instagram (Central de
// Contas › Baixar suas informações › Seguidores e seguindo, em JSON). Nada
// de lista é pedido ao Instagram. O painel só pede ao background o unfollow
// que você clicar, um por vez.
(function () {
  const HOST_ID = "pn-peneira-host";
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement("div");
  host.id = HOST_ID;
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
    <style>
      :host{
        all: initial;
        --bg:#f7f9f8; --panel:#fff; --ink:#1f2321; --ink-soft:#5f6763;
        --line:#dfe5e2; --accent:#2f6b5c; --danger:#b3543f;
        --warn:#8a5a1f; --warn-bg:#fbf1de; --warn-line:#eddcb6;
      }
      *{ box-sizing:border-box; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif; }
      [hidden]{display:none !important;}
      button{ font-family:inherit; cursor:pointer; border-radius:8px; font-weight:600; }
      button:disabled{opacity:.55; cursor:default;}
      .panel{
        position:fixed; top:16px; right:16px; width:390px; max-height:calc(100vh - 32px);
        background:var(--bg); color:var(--ink); border:1px solid var(--line); border-radius:14px;
        box-shadow:0 12px 32px rgba(0,0,0,.25); z-index:2147483647; overflow:hidden;
        display:flex; flex-direction:column; font-size:13.5px;
      }
      header{padding:12px 14px 10px; border-bottom:1px solid var(--line); background:var(--panel); display:flex; align-items:flex-start; justify-content:space-between; gap:8px;}
      header h1{font-size:15px; margin:0 0 2px; font-weight:800; letter-spacing:.01em;}
      header .who{color:var(--ink-soft); font-size:12px;}
      .close-btn{background:none; border:none; color:var(--ink-soft); font-size:18px; line-height:1; padding:2px 4px;}
      .close-btn:hover{color:var(--ink);}
      .warn{margin:10px 14px 0; padding:8px 10px; background:var(--warn-bg); color:var(--warn); border:1px solid var(--warn-line); border-radius:8px; font-size:11.5px; line-height:1.4;}
      .status{padding:0 14px 8px; color:var(--ink-soft); font-size:11.5px; min-height:14px; line-height:1.4;}
      .status.alert{color:var(--warn);}
      .link-btn{background:none; border:none; color:var(--accent); font-size:12px; text-decoration:underline; padding:2px 0; font-weight:600;}
      .link-btn.confirm{color:var(--danger); font-weight:700;}

      .import{margin:10px 14px 12px; padding:14px; background:var(--panel); border:1px solid var(--line); border-radius:12px; display:flex; flex-direction:column; gap:10px;}
      .import h2{margin:0; font-size:14px; font-weight:800;}
      .import ol{margin:0; padding-left:20px; font-size:12.5px; line-height:1.45; color:var(--ink);}
      .import ol li{margin:0 0 6px;}
      .import .note{font-size:11.5px; color:var(--ink-soft); line-height:1.4;}
      #fileBtn{background:var(--accent); color:#fff; border:none; padding:10px 12px; font-size:13px;}
      .import-foot{display:flex; justify-content:space-between; align-items:center; gap:8px;}

      .listbar{display:flex; align-items:center; justify-content:space-between; gap:8px; padding:10px 14px 6px;}
      .search{padding:0 14px 8px; display:flex; gap:8px;}
      .search input{flex:1; min-width:0; padding:7px 9px; border:1px solid var(--line); border-radius:8px; font-size:12.5px;}
      .search select{flex:none; padding:6px; border:1px solid var(--line); border-radius:8px; font-size:12px; background:#fff; color:var(--ink);}
      .summary{padding:0 14px 6px; color:var(--ink-soft); font-size:11.5px;}
      .selbar{display:flex; align-items:center; justify-content:space-between; gap:8px; padding:0 14px 8px;}
      .selbar label{display:flex; align-items:center; gap:6px; font-size:12px; color:var(--ink-soft); cursor:pointer;}
      .selbar input{width:16px; height:16px; accent-color:var(--accent);}
      #queueBtn{background:var(--accent); color:#fff; border:none; padding:7px 11px; font-size:12px;}

      ul#list{list-style:none; margin:0; padding:0 8px 12px; overflow-y:auto; flex:1;}
      ul#list li{display:flex; align-items:center; gap:8px; padding:6px; border-radius:8px;}
      ul#list li:hover{background:var(--panel);}
      ul#list li input[type=checkbox]{width:16px; height:16px; flex:none; accent-color:var(--accent); cursor:pointer;}
      .avatar{width:32px; height:32px; border-radius:50%; flex:none; overflow:hidden; display:flex; align-items:center; justify-content:center; color:#fff; font-weight:700; font-size:13px;}
      .avatar img{width:100%; height:100%; object-fit:cover; display:block;}
      .u-info{flex:1; min-width:0;}
      .uname{display:block; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; color:var(--ink); text-decoration:none;}
      .uname:hover{color:var(--accent); text-decoration:underline;}
      .since{color:var(--ink-soft); font-size:11px;}
      .unfollow-btn{flex:none; background:#fff; color:var(--danger); border:1px solid var(--danger); padding:6px 9px; font-size:11.5px; border-radius:7px;}
      .unfollow-btn.confirm{background:var(--danger); color:#fff;}
      .empty{padding:24px 14px; text-align:center; color:var(--ink-soft); font-size:12.5px;}

      .queue{margin:10px 14px 12px; padding:14px; background:var(--panel); border:1px solid var(--line); border-radius:12px; display:flex; flex-direction:column; gap:12px;}
      .q-top{display:flex; align-items:center; justify-content:space-between; gap:8px;}
      .q-top strong{font-size:13.5px;}
      .q-progress{font-size:12px; color:var(--ink-soft); font-variant-numeric:tabular-nums;}
      .q-bar{height:6px; border-radius:6px; background:#e6ece9; overflow:hidden;}
      .q-bar div{height:100%; width:0; background:var(--accent); transition:width .25s ease;}
      .q-card{display:flex; align-items:center; gap:12px; min-height:56px;}
      .q-card .avatar{width:52px; height:52px; font-size:20px;}
      .q-card .uname{font-size:15px;}
      .q-card .since{font-size:12px;}
      .q-actions{display:flex; gap:8px;}
      #qUnfollow{flex:1; background:var(--danger); color:#fff; border:none; padding:12px 10px; font-size:14px; font-variant-numeric:tabular-nums;}
      #qSkip{background:#fff; color:var(--ink); border:1px solid var(--line); padding:12px 14px; font-size:13px;}
      .q-meta{font-size:12px; color:var(--ink-soft); line-height:1.45; min-height:16px;}
      .q-meta.alert{color:var(--warn); background:var(--warn-bg); border:1px solid var(--warn-line); border-radius:8px; padding:8px 10px;}
      .q-foot{display:flex; align-items:center; justify-content:space-between; gap:8px;}
      .q-foot label{display:flex; align-items:center; gap:6px; font-size:11.5px; color:var(--ink-soft); cursor:pointer;}
      .q-foot input{accent-color:var(--accent);}
      .q-foot .link-btn{color:var(--ink-soft);}
      .q-done{display:flex; flex-direction:column; gap:10px; font-size:13px; line-height:1.5;}
      #qClose{align-self:flex-start; background:var(--accent); color:#fff; border:none; padding:8px 12px; font-size:12.5px;}
    </style>
    <div class="panel" id="panel" hidden>
      <header>
        <div>
          <h1>Peneira</h1>
          <div class="who" id="whoLine">Nenhum arquivo importado ainda.</div>
        </div>
        <button class="close-btn" id="closeBtn" title="Fechar" aria-label="Fechar">×</button>
      </header>
      <div class="warn">
        A lista vem do arquivo oficial que você baixa do Instagram. O botão de
        unfollow usa a sua sessão do instagram.com (2 pedidos por unfollow), com
        limite de 30 por dia e 60–90 s entre cada um — essa parte ainda vai
        contra os Termos do Instagram.
      </div>

      <section class="import" id="importView" hidden>
        <h2>Importe seus dados do Instagram</h2>
        <ol>
          <li>No Instagram, abra Central de Contas › Suas informações e permissões › Baixar suas informações.</li>
          <li>Escolha Algumas das suas informações › Seguidores e seguindo.</li>
          <li>Formato: JSON · Período: Todo o período. Peça o download.</li>
          <li>Quando o Instagram avisar que está pronto, baixe o arquivo .zip e selecione aqui.</li>
        </ol>
        <input id="fileInput" type="file" accept=".zip,.json,application/zip,application/json" multiple hidden />
        <button id="fileBtn">Selecionar arquivo (.zip ou .json)</button>
        <div class="status" id="importStatus" style="padding:0"></div>
        <div class="import-foot">
          <span class="note">A lista é do dia em que você baixou o arquivo. Pra atualizar, baixe um novo.</span>
          <button class="link-btn" id="importBack" hidden>Voltar para a lista</button>
        </div>
      </section>

      <section class="queue" id="queueBox" hidden>
        <div class="q-top">
          <strong>Fila de unfollow</strong>
          <span class="q-progress" id="qProgress"></span>
        </div>
        <div class="q-bar"><div id="qBarFill"></div></div>
        <div id="qActive"><div class="q-card" id="qCard"></div></div>
        <div class="q-actions" id="qActions">
          <button id="qUnfollow">Deixar de seguir</button>
          <button id="qSkip">Pular</button>
        </div>
        <div class="q-meta" id="qMeta"></div>
        <div class="q-done" id="qDone" hidden>
          <div id="qDoneText"></div>
          <button id="qClose">Voltar para a lista</button>
        </div>
        <div class="q-foot" id="qFoot">
          <label><input type="checkbox" id="qSound" checked /> Avisar quando liberar</label>
          <button class="link-btn" id="qExit">Sair da fila</button>
        </div>
      </section>

      <div id="listView" hidden>
        <div class="listbar">
          <span class="summary" id="summaryLine" style="padding:0"></span>
          <button class="link-btn" id="importAgain">Importar arquivo novo</button>
        </div>
        <div class="status" id="statusLine"></div>
        <div class="search">
          <input id="searchInput" type="text" placeholder="Filtrar por usuário..." aria-label="Filtrar por usuário" />
          <select id="sortSelect" aria-label="Ordenar lista">
            <option value="recent">Seguidos por último</option>
            <option value="oldest">Seguidos há mais tempo</option>
            <option value="name">Nome (A–Z)</option>
          </select>
        </div>
        <div class="selbar" id="selBar">
          <label><input type="checkbox" id="selAll" /> Selecionar todos</label>
          <button id="queueBtn" disabled>Montar fila (0)</button>
        </div>
      </div>
      <ul id="list" hidden></ul>
    </div>
  `;

  const $ = (id) => shadow.getElementById(id);
  const panel = $("panel");
  const whoLine = $("whoLine");
  const importView = $("importView");
  const fileInput = $("fileInput");
  const fileBtn = $("fileBtn");
  const importStatus = $("importStatus");
  const importBack = $("importBack");
  const listView = $("listView");
  const summaryLine = $("summaryLine");
  const statusLine = $("statusLine");
  const searchInput = $("searchInput");
  const sortSelect = $("sortSelect");
  const selBar = $("selBar");
  const selAll = $("selAll");
  const queueBtn = $("queueBtn");
  const listEl = $("list");
  const queueBox = $("queueBox");
  const qProgress = $("qProgress");
  const qBarFill = $("qBarFill");
  const qActive = $("qActive");
  const qCard = $("qCard");
  const qActions = $("qActions");
  const qUnfollow = $("qUnfollow");
  const qSkip = $("qSkip");
  const qMeta = $("qMeta");
  const qDone = $("qDone");
  const qDoneText = $("qDoneText");
  const qFoot = $("qFoot");
  const qSound = $("qSound");
  const qExit = $("qExit");

  const DATA_KEY = "pnData";
  const QUEUE_KEY = "pnQueue";
  const PREFS_KEY = "pnPrefs";

  let data = null; // { importedAt, fileDate, followingCount, followersCount, notFollowingBack: [{ username, href, followedAt }] }
  let queue = null; // { pending: [conta], total, done, skipped }
  let showImport = false;
  let filterText = "";
  let sortMode = "recent"; // "recent" | "oldest" | "name"
  const selected = new Set(); // @ em minúsculas
  let dailyCount = 0;
  let dailyCap = 30;
  let cooldownTimer = null;

  // --- Textos e formatação -------------------------------------------------

  const ERROR_MESSAGES = {
    NOT_LOGGED_IN: "Entre no instagram.com nesta aba pra usar o botão de unfollow.",
    RATE_LIMITED: "O Instagram limitou os pedidos. A Peneira ficou pausada por 6 horas.",
    ACCOUNT_LIMITED: "O Instagram sinalizou uma limitação de ação nesta conta. A Peneira ficou pausada por 7 dias. Siga o que o app pedir.",
    UNFOLLOW_FAILED: "O Instagram não confirmou esse unfollow. Tente de novo mais tarde ou pule.",
    DAILY_CAP: "Limite de hoje atingido. A fila fica salva — continue amanhã.",
    FILE_HTML: "Este arquivo está em HTML. Baixe de novo escolhendo o formato JSON.",
    FILE_NO_FOLLOWING: "Não encontrei a lista de quem você segue nesse arquivo. Confira se escolheu Seguidores e seguindo.",
    FILE_NO_FOLLOWERS: "Não encontrei a lista dos seus seguidores nesse arquivo. Confira se escolheu Seguidores e seguindo.",
    FILE_BAD: "Não consegui abrir esse arquivo.",
  };

  // "hoje às 18:40", "amanhã às 09:15" ou "03/12 às 10:00".
  function formatWhen(ts) {
    const d = new Date(Number(ts));
    const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    if (d.toDateString() === today.toDateString()) return `hoje às ${time}`;
    if (d.toDateString() === tomorrow.toDateString()) return `amanhã às ${time}`;
    return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${time}`;
  }

  const formatDate = (ts) => new Date(ts).toLocaleDateString("pt-BR");

  function friendlyError(err) {
    if (err.startsWith("BLOCKED:")) return `Pausado por segurança até ${formatWhen(err.split(":")[1])}.`;
    if (err.startsWith("COOLDOWN_UNFOLLOW:")) return `Espere ${err.split(":")[1]}s antes do próximo unfollow.`;
    if (/extension context invalidated/i.test(err)) return "A extensão foi atualizada. Atualize esta página (F5) e tente de novo.";
    return ERROR_MESSAGES[err] || `Erro: ${err}`;
  }

  // Mensagem pra quando a conta não existe mais ou você já não a segue.
  function removedNote(status, username) {
    return status === "not_found"
      ? `@${username} não existe mais ou mudou de nome. Tirado da lista.`
      : `Você já não segue @${username}. Tirado da lista.`;
  }

  function colorFromUsername(username) {
    let hash = 0;
    for (let i = 0; i < username.length; i++) hash = (hash * 31 + username.charCodeAt(i)) >>> 0;
    return `hsl(${hash % 360}, 45%, 42%)`;
  }

  // Inicial do @; se a fila já buscou a foto, ela entra no lugar quando
  // carregar (se falhar, fica a inicial).
  function makeAvatar(u) {
    const el = document.createElement("div");
    el.className = "avatar";
    el.style.background = colorFromUsername(u.username);
    el.textContent = (u.username[0] || "?").toUpperCase();
    if (u.avatar) {
      const img = document.createElement("img");
      img.alt = "";
      img.addEventListener("load", () => el.replaceChildren(img), { once: true });
      img.src = u.avatar;
    }
    return el;
  }

  function makeInfo(u) {
    const info = document.createElement("div");
    info.className = "u-info";
    const link = document.createElement("a");
    link.className = "uname";
    link.href = `https://www.instagram.com/${encodeURIComponent(u.username)}/`;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "@" + u.username;
    info.appendChild(link);
    if (u.followedAt) {
      const since = document.createElement("div");
      since.className = "since";
      since.textContent = `seguiu em ${formatDate(u.followedAt)}`;
      info.appendChild(since);
    }
    return info;
  }

  // --- Leitura do arquivo oficial ------------------------------------------

  // Leitor de .zip mínimo (sem bibliotecas): lê o diretório central e
  // descompacta só os arquivos pedidos, com o descompressor do próprio Chrome.
  async function readZip(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error("FILE_BAD");
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const entries = [];
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("FILE_BAD");
      const method = dv.getUint16(p + 10, true);
      const compSize = dv.getUint32(p + 20, true);
      const nameLen = dv.getUint16(p + 28, true);
      const extraLen = dv.getUint16(p + 30, true);
      const commentLen = dv.getUint16(p + 32, true);
      const localOffset = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
      entries.push({
        name,
        read: async () => {
          if (dv.getUint32(localOffset, true) !== 0x04034b50) throw new Error("FILE_BAD");
          const start = localOffset + 30 + dv.getUint16(localOffset + 26, true) + dv.getUint16(localOffset + 28, true);
          const raw = buf.subarray(start, start + compSize);
          if (method === 0) return new TextDecoder().decode(raw);
          if (method !== 8) throw new Error("FILE_BAD");
          const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
          return new TextDecoder().decode(await new Response(stream).arrayBuffer());
        },
      });
      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  const baseName = (path) => path.split("/").pop().toLowerCase();
  const isFollowingFile = (path) => baseName(path) === "following.json";
  const isFollowersFile = (path) => /^followers(_\d+)?\.json$/.test(baseName(path));
  const isHtmlExportFile = (path) => /^(following|followers(_\d+)?)\.html$/.test(baseName(path));

  // Formatos do export variam entre versões: lista direta ou objeto com
  // "relationships_*"; o @ pode estar em "value", em "title" ou só no link.
  function entriesOf(json) {
    if (Array.isArray(json)) return json;
    if (json && typeof json === "object") {
      for (const key of Object.keys(json)) {
        if (key.startsWith("relationships_") && Array.isArray(json[key])) return json[key];
      }
    }
    return null;
  }

  function toAccount(item) {
    const s = (item && Array.isArray(item.string_list_data) && item.string_list_data[0]) || {};
    let username = s.value || (item && item.title) || "";
    if (!username && s.href) username = s.href.replace(/\/+$/, "").split("/").pop();
    username = String(username).replace(/^@/, "").trim();
    if (!username) return null;
    return { username, followedAt: s.timestamp ? s.timestamp * 1000 : null };
  }

  async function importFiles(fileList) {
    const files = Array.from(fileList);
    let followingText = null;
    const followersTexts = [];
    let sawHtml = false;
    let fileDate = 0;

    for (const file of files) {
      fileDate = Math.max(fileDate, file.lastModified || 0);
      const name = file.name.toLowerCase();
      if (name.endsWith(".zip")) {
        for (const entry of await readZip(file)) {
          if (isFollowingFile(entry.name)) followingText = await entry.read();
          else if (isFollowersFile(entry.name)) followersTexts.push(await entry.read());
          else if (isHtmlExportFile(entry.name)) sawHtml = true;
        }
      } else if (isFollowingFile(name)) {
        followingText = await file.text();
      } else if (isFollowersFile(name)) {
        followersTexts.push(await file.text());
      } else if (name.endsWith(".html")) {
        sawHtml = true;
      }
    }

    if (!followingText && !followersTexts.length && sawHtml) throw new Error("FILE_HTML");
    if (!followingText) throw new Error("FILE_NO_FOLLOWING");
    if (!followersTexts.length) throw new Error("FILE_NO_FOLLOWERS");

    const parse = (text) => {
      try { return entriesOf(JSON.parse(text)); } catch (_) { throw new Error("FILE_BAD"); }
    };
    const followingRaw = parse(followingText);
    if (!followingRaw || !followingRaw.length) throw new Error("FILE_NO_FOLLOWING");
    const following = followingRaw.map(toAccount).filter(Boolean);
    const followers = followersTexts.flatMap((t) => parse(t) || []).map(toAccount).filter(Boolean);

    const followerSet = new Set(followers.map((u) => u.username.toLowerCase()));
    const seen = new Set();
    const notFollowingBack = [];
    for (const u of following) {
      const key = u.username.toLowerCase();
      if (followerSet.has(key) || seen.has(key)) continue;
      seen.add(key);
      notFollowingBack.push(u);
    }

    return {
      importedAt: Date.now(),
      fileDate: fileDate || Date.now(),
      followingCount: following.length,
      followersCount: followers.length,
      notFollowingBack,
    };
  }

  fileBtn.addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    if (!fileInput.files.length) return;
    fileBtn.disabled = true;
    importStatus.classList.remove("alert");
    importStatus.textContent = "Lendo o arquivo...";
    try {
      data = await importFiles(fileInput.files);
      await chrome.storage.local.set({ [DATA_KEY]: data });
      selected.clear();
      showImport = false;
      importStatus.textContent = "";
      statusLine.classList.remove("alert");
      statusLine.textContent = `Arquivo importado: você segue ${data.followingCount} e é seguido por ${data.followersCount} — ${data.notFollowingBack.length} não seguem de volta.`;
      render();
    } catch (err) {
      importStatus.classList.add("alert");
      importStatus.textContent = friendlyError(err.message || String(err));
    } finally {
      fileBtn.disabled = false;
      fileInput.value = "";
    }
  });

  // --- Lista -----------------------------------------------------------------

  function sortUsers(users) {
    const list = [...users];
    if (sortMode === "name") return list.sort((a, b) => a.username.localeCompare(b.username));
    const t = (u) => u.followedAt || 0;
    return list.sort((a, b) => (sortMode === "oldest" ? t(a) - t(b) : t(b) - t(a)));
  }

  function filteredUsers() {
    if (!data) return [];
    return sortUsers(data.notFollowingBack).filter((u) => !filterText || u.username.toLowerCase().includes(filterText));
  }

  function updateSelectionUi() {
    const visible = filteredUsers();
    const visibleSelected = visible.filter((u) => selected.has(u.username.toLowerCase())).length;
    selAll.checked = visible.length > 0 && visibleSelected === visible.length;
    selAll.indeterminate = visibleSelected > 0 && visibleSelected < visible.length;
    queueBtn.textContent = `Montar fila (${selected.size})`;
    queueBtn.disabled = selected.size === 0;
  }

  function updateHeader() {
    whoLine.textContent = data
      ? `Arquivo de ${formatDate(data.fileDate)} · importado ${formatWhen(data.importedAt)}`
      : "Nenhum arquivo importado ainda.";
    if (data) summaryLine.textContent = `Você segue ${data.followingCount} · é seguido por ${data.followersCount} · ${data.notFollowingBack.length} não seguem de volta`;
  }

  async function removeAccount(username) {
    if (!data) return;
    const key = username.toLowerCase();
    data.notFollowingBack = data.notFollowingBack.filter((u) => u.username.toLowerCase() !== key);
    selected.delete(key);
    await chrome.storage.local.set({ [DATA_KEY]: data });
    updateHeader();
  }

  function render() {
    const view = queue ? "queue" : !data || showImport ? "import" : "list";
    importView.hidden = view !== "import";
    queueBox.hidden = view !== "queue";
    listView.hidden = view !== "list";
    listEl.hidden = view !== "list";
    importBack.hidden = !data;
    updateHeader();
    if (view === "queue") return renderQueue();
    if (view !== "list") return;

    const ids = new Set(data.notFollowingBack.map((u) => u.username.toLowerCase()));
    for (const k of [...selected]) if (!ids.has(k)) selected.delete(k);
    selBar.hidden = data.notFollowingBack.length === 0;
    updateSelectionUi();

    const filtered = filteredUsers();
    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="empty">${data.notFollowingBack.length === 0 ? "Todo mundo que você segue, te segue de volta." : "Nenhum resultado para o filtro."}</div>`;
      return;
    }
    listEl.innerHTML = "";
    for (const u of filtered) {
      const key = u.username.toLowerCase();
      const li = document.createElement("li");
      const check = document.createElement("input");
      check.type = "checkbox";
      check.checked = selected.has(key);
      check.setAttribute("aria-label", `Selecionar @${u.username}`);
      check.addEventListener("change", () => {
        if (check.checked) selected.add(key);
        else selected.delete(key);
        updateSelectionUi();
      });
      const btn = document.createElement("button");
      btn.className = "unfollow-btn";
      btn.textContent = "Deixar de seguir";
      btn.addEventListener("click", () => handleListUnfollowClick(u, btn, li));
      li.append(check, makeAvatar(u), makeInfo(u), btn);
      listEl.appendChild(li);
    }
  }

  // --- Unfollow avulso, direto na lista (dois cliques) ----------------------

  function startListCooldown(seconds) {
    const buttons = () => Array.from(listEl.querySelectorAll(".unfollow-btn"));
    let remaining = seconds;
    const tick = () => {
      for (const b of buttons()) {
        b.disabled = true;
        b.textContent = `Aguarde ${remaining}s`;
      }
      remaining -= 1;
      if (remaining < 0) {
        clearInterval(timer);
        for (const b of buttons()) {
          b.disabled = false;
          b.textContent = "Deixar de seguir";
        }
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
  }

  function handleListUnfollowClick(user, btn, li) {
    if (btn.dataset.armed !== "1") {
      btn.dataset.armed = "1";
      btn.textContent = "Confirmar?";
      btn.classList.add("confirm");
      setTimeout(() => {
        if (btn.dataset.armed === "1" && btn.isConnected) {
          btn.dataset.armed = "0";
          btn.textContent = "Deixar de seguir";
          btn.classList.remove("confirm");
        }
      }, 3000);
      return;
    }
    performListUnfollow(user, btn, li);
  }

  async function performListUnfollow(user, btn, li) {
    btn.disabled = true;
    btn.textContent = "...";
    statusLine.classList.remove("alert");
    try {
      const res = await chrome.runtime.sendMessage({ type: "UNFOLLOW_BY_USERNAME", username: user.username });
      if (!res.ok) throw new Error(res.error);
      await removeAccount(user.username);
      li.remove();
      updateSelectionUi();
      if (res.status === "done") {
        dailyCount = res.dailyCount ?? dailyCount;
        statusLine.textContent = `@${user.username} deixou de ser seguido. Hoje: ${dailyCount} de ${dailyCap}.`;
      } else {
        statusLine.textContent = removedNote(res.status, user.username);
      }
      if (res.cooldownSeconds) startListCooldown(res.cooldownSeconds);
    } catch (err) {
      statusLine.classList.add("alert");
      statusLine.textContent = friendlyError(err.message || String(err));
      btn.disabled = false;
      btn.dataset.armed = "0";
      btn.classList.remove("confirm");
      btn.textContent = "Deixar de seguir";
    }
  }

  // --- Fila assistida -------------------------------------------------------

  async function saveQueue() {
    if (queue) await chrome.storage.local.set({ [QUEUE_KEY]: queue });
    else await chrome.storage.local.remove(QUEUE_KEY);
  }

  async function startQueue() {
    // A fila segue a mesma ordem escolhida na lista.
    const users = sortUsers(data.notFollowingBack).filter((u) => selected.has(u.username.toLowerCase()));
    if (users.length === 0) return;
    queue = { pending: users, total: users.length, done: 0, skipped: 0 };
    selected.clear();
    await saveQueue();
    setMeta("");
    render();
  }

  function setMeta(text, alert = false) {
    qMeta.textContent = text;
    qMeta.classList.toggle("alert", alert);
  }

  const capReached = () => dailyCount >= dailyCap;

  function dailyNote() {
    if (capReached()) return { text: `Limite de hoje atingido (${dailyCount} de ${dailyCap}). A fila fica salva — continue amanhã.`, alert: true };
    return { text: `Hoje: ${dailyCount} de ${dailyCap} unfollows.`, alert: false };
  }

  function renderQueue() {
    const handled = queue.done + queue.skipped;
    const finished = queue.pending.length === 0;
    qProgress.textContent = finished ? `${queue.total} de ${queue.total}` : `${handled + 1} de ${queue.total}`;
    qBarFill.style.width = `${Math.round((handled / queue.total) * 100)}%`;
    qActive.hidden = finished;
    qActions.hidden = finished;
    qFoot.hidden = finished;
    qDone.hidden = !finished;

    if (finished) {
      clearCooldown();
      qDoneText.textContent = `Fila concluída: ${queue.done} deixado${queue.done === 1 ? "" : "s"} de seguir, ${queue.skipped} pulado${queue.skipped === 1 ? "" : "s"}.`;
      if (!qMeta.dataset.sticky) {
        const note = dailyNote();
        setMeta(note.text, note.alert);
      }
      return;
    }

    const u = queue.pending[0];
    qCard.replaceChildren(makeAvatar(u), makeInfo(u));
    lookupCurrent();
    if (capReached()) {
      clearCooldown();
      qUnfollow.disabled = true;
      qUnfollow.textContent = "Limite de hoje atingido";
    } else if (!cooldownTimer) {
      qUnfollow.disabled = false;
      qUnfollow.textContent = "Deixar de seguir";
    }
    if (!qMeta.dataset.sticky) {
      const note = dailyNote();
      setMeta(note.text, note.alert);
    }
  }

  function clearCooldown() {
    if (cooldownTimer) clearInterval(cooldownTimer);
    cooldownTimer = null;
  }

  function startQueueCooldown(seconds) {
    clearCooldown();
    if (capReached()) return;
    let remaining = seconds;
    qUnfollow.disabled = true;
    const tick = () => {
      if (remaining <= 0) {
        clearCooldown();
        qUnfollow.disabled = false;
        qUnfollow.textContent = "Deixar de seguir";
        if (queue && queue.pending.length) announceReady(queue.pending[0]);
        return;
      }
      qUnfollow.textContent = `Liberado em ${remaining}s`;
      remaining -= 1;
    };
    tick();
    cooldownTimer = setInterval(tick, 1000);
  }

  // Aviso de "próximo liberado": bipe curto e, com a aba em segundo plano,
  // notificação do sistema e "(Liberado)" no título da aba.
  let originalTitle = null;
  function announceReady(user) {
    if (!qSound.checked) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
      osc.onended = () => ctx.close();
    } catch (_) {}
    if (document.hidden) {
      chrome.runtime.sendMessage({ type: "NOTIFY_READY", username: user.username }).catch(() => {});
      if (originalTitle === null) originalTitle = document.title;
      document.title = `(Liberado) ${originalTitle}`;
    }
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && originalTitle !== null) {
      document.title = originalTitle;
      originalTitle = null;
    }
  });

  // Busca a foto e o número do perfil da vez (1 pedido), uma vez por perfil.
  // Se você já não segue a conta, ou ela não existe mais, ela sai sozinha.
  let lookupInFlight = null;
  async function lookupCurrent() {
    const u = queue && queue.pending[0];
    if (!u || u.lookedUp || lookupInFlight === u.username) return;
    lookupInFlight = u.username;
    const stillCurrent = () => queue && queue.pending[0] && queue.pending[0].username === u.username;
    try {
      const res = await chrome.runtime.sendMessage({ type: "LOOKUP", username: u.username });
      if (!stillCurrent()) return;
      if (!res || !res.ok) {
        const err = (res && res.error) || "";
        if (err.startsWith("LOOKUP_WAIT:")) {
          const wait = (Number(err.split(":")[1]) || 10) * 1000 + 200;
          setTimeout(() => { if (stillCurrent()) lookupCurrent(); }, wait);
        } else {
          // Limite de buscas, pausa ou sem login: fica a inicial; o clique
          // de unfollow faz a busca e mostra o erro, se houver.
          queue.pending[0].lookedUp = true;
        }
        return;
      }
      if (res.status === "found" && res.following) {
        Object.assign(queue.pending[0], { id: res.id, avatar: res.avatar, lookedUp: true });
        await saveQueue();
        qCard.replaceChildren(makeAvatar(queue.pending[0]), makeInfo(queue.pending[0]));
        return;
      }
      await removeAccount(u.username);
      queue.pending.shift();
      queue.skipped += 1;
      qMeta.dataset.sticky = "1";
      setMeta(removedNote(res.status === "found" ? "already" : "not_found", u.username));
      await saveQueue();
      renderQueue();
    } catch (_) {
      // extensão recarregada no meio: tenta de novo na próxima vez que a fila aparecer
    } finally {
      if (lookupInFlight === u.username) lookupInFlight = null;
    }
  }

  async function queueUnfollow() {
    const user = queue.pending[0];
    qUnfollow.disabled = true;
    qUnfollow.textContent = "...";
    delete qMeta.dataset.sticky;
    try {
      const res = await chrome.runtime.sendMessage({ type: "UNFOLLOW_BY_USERNAME", username: user.username, id: user.id });
      if (!res.ok) throw new Error(res.error);
      await removeAccount(user.username);
      queue.pending.shift();
      if (res.status === "done") {
        queue.done += 1;
        dailyCount = res.dailyCount ?? dailyCount;
      } else {
        queue.skipped += 1;
        qMeta.dataset.sticky = "1";
        setMeta(removedNote(res.status, user.username));
      }
      await saveQueue();
      if (queue.pending.length && res.cooldownSeconds) startQueueCooldown(res.cooldownSeconds);
      renderQueue();
    } catch (err) {
      const msg = err.message || String(err);
      if (msg.startsWith("COOLDOWN_UNFOLLOW:")) {
        startQueueCooldown(Number(msg.split(":")[1]) || 60);
        return;
      }
      if (msg === "DAILY_CAP") {
        dailyCount = Math.max(dailyCount, dailyCap);
        renderQueue();
        return;
      }
      qUnfollow.disabled = false;
      qUnfollow.textContent = "Deixar de seguir";
      qMeta.dataset.sticky = "1";
      setMeta(friendlyError(msg), true);
    }
  }

  async function queueSkip() {
    queue.pending.shift();
    queue.skipped += 1;
    delete qMeta.dataset.sticky;
    await saveQueue();
    renderQueue();
  }

  let exitArmTimer = null;
  async function queueExit() {
    if (qExit.dataset.armed !== "1") {
      qExit.dataset.armed = "1";
      qExit.textContent = `Confirmar saída (${queue.pending.length} na fila)`;
      qExit.classList.add("confirm");
      exitArmTimer = setTimeout(() => {
        qExit.dataset.armed = "0";
        qExit.textContent = "Sair da fila";
        qExit.classList.remove("confirm");
      }, 3000);
      return;
    }
    clearTimeout(exitArmTimer);
    qExit.dataset.armed = "0";
    qExit.textContent = "Sair da fila";
    qExit.classList.remove("confirm");
    await closeQueue();
  }

  async function closeQueue() {
    clearCooldown();
    queue = null;
    delete qMeta.dataset.sticky;
    await saveQueue();
    render();
  }

  // --- Carregamento e eventos ----------------------------------------------

  async function savePrefs() {
    await chrome.storage.local.set({ [PREFS_KEY]: { sound: qSound.checked, sort: sortMode } });
  }

  async function loadFromStorage() {
    const stored = await chrome.storage.local.get([DATA_KEY, QUEUE_KEY, PREFS_KEY]);
    if (stored[DATA_KEY]) data = stored[DATA_KEY];
    if (stored[QUEUE_KEY]) queue = stored[QUEUE_KEY];
    const prefs = stored[PREFS_KEY] || {};
    if (typeof prefs.sound === "boolean") qSound.checked = prefs.sound;
    if (["recent", "oldest", "name"].includes(prefs.sort)) sortMode = prefs.sort;
    sortSelect.value = sortMode;
    try {
      const res = await chrome.runtime.sendMessage({ type: "GET_DAILY" });
      if (res && res.ok) {
        dailyCount = res.dailyCount;
        if (res.dailyCap) dailyCap = res.dailyCap;
      }
    } catch (_) {}
    render();
  }

  // Outra aba importou um arquivo novo: atualiza aqui também.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[DATA_KEY] && !queue) {
      data = changes[DATA_KEY].newValue || null;
      render();
    }
  });

  $("importAgain").addEventListener("click", () => {
    showImport = true;
    importStatus.textContent = "";
    render();
  });
  importBack.addEventListener("click", () => {
    showImport = false;
    render();
  });
  selAll.addEventListener("change", () => {
    for (const u of filteredUsers()) {
      const key = u.username.toLowerCase();
      if (selAll.checked) selected.add(key);
      else selected.delete(key);
    }
    render();
  });
  queueBtn.addEventListener("click", startQueue);
  qUnfollow.addEventListener("click", queueUnfollow);
  qSkip.addEventListener("click", queueSkip);
  qExit.addEventListener("click", queueExit);
  $("qClose").addEventListener("click", closeQueue);
  qSound.addEventListener("change", savePrefs);
  sortSelect.addEventListener("change", () => {
    sortMode = sortSelect.value;
    savePrefs();
    render();
  });
  searchInput.addEventListener("input", () => {
    filterText = searchInput.value.trim().toLowerCase();
    render();
  });
  $("closeBtn").addEventListener("click", () => { panel.hidden = true; });

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "TOGGLE_PANEL") panel.hidden = !panel.hidden;
  });

  loadFromStorage();
})();
