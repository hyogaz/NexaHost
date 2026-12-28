'use strict';
/* NexaHost Genesis — frontend leve, sem framework (HD 3000). Dados sempre do backend. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const state = { user: null, status: null, templates: [], nodes: [], providers: [], falix: false,
  view: 'dashboard', serverId: null, tab: 'visao', servers: [], ws: null };
if (localStorage.getItem('nexa-eco') === '1') document.body.classList.add('eco');

async function api(path, opts = {}) {
  const r = await fetch(path, { headers: { 'content-type': 'application/json' }, ...opts,
    body: opts.body && typeof opts.body !== 'string' && !(opts.body instanceof Blob) ? JSON.stringify(opts.body) : opts.body });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erro ${r.status}`);
  return data;
}
function toast(msg, err = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  $('#toast-root').appendChild(t);
  setTimeout(() => t.remove(), err ? 6000 : 3500);
}
const icon = (p, size = 19) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const I = {
  grid: icon('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>'),
  server: icon('<rect x="2" y="3" width="20" height="7" rx="2"/><rect x="2" y="14" width="20" height="7" rx="2"/><path d="M6 6.5h.01M6 17.5h.01"/>'),
  cpu: icon('<rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/>'),
  backup: icon('<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>'),
  activity: icon('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'),
  gear: icon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 1.9.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0-.3 1.9v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  user: icon('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>'),
  shield: icon('<path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>', 17),
  play: icon('<polygon points="6 3 20 12 6 21" fill="currentColor" stroke="none"/>', 16),
  stop: icon('<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor" stroke="none"/>', 15),
  restart: icon('<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>', 16),
  copy: icon('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>', 14),
  folder: icon('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', 17),
  file: icon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>', 17),
  trash: icon('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>', 16),
  download: icon('<path d="M12 3v12M6 11l6 6 6-6M4 21h16"/>', 16),
  x: icon('<path d="M18 6 6 18M6 6l12 12"/>', 18),
  users: icon('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.3 2.9-5 6.5-5s6.5 1.7 6.5 5"/><path d="M16 5a3.5 3.5 0 0 1 0 6.6M18.5 15.3c1.8.7 3 2.2 3 4.7"/>'),
  ram: icon('<rect x="2" y="7" width="20" height="9" rx="1"/><path d="M6 16v3M10 16v3M14 16v3M18 16v3M6 11h.01M10 11h.01M14 11h.01"/>'),
  disk: icon('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
};
const logoSvg = `<svg width="34" height="34" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#A855F7"/><stop offset="1" stop-color="#8538FF"/></linearGradient></defs><rect width="64" height="64" rx="14" fill="#171721"/><path d="M18 46V18l28 28V18" stroke="url(#lg)" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const STATUS = { online: 'Online', offline: 'Offline', iniciando: 'Iniciando', parando: 'Parando',
  instalando: 'Instalando', na_fila: 'Na fila', erro: 'Erro', aguardando_maquina: 'Aguardando máquina',
  manual_pendente: 'Aguardando arquivos' };
const statusBadge = s => `<span class="badge ${s.status === 'online' ? 'ok' : s.status === 'erro' ? 'err' : ['offline'].includes(s.status) ? '' : 'warn'}"><span class="dot ${s.status}"></span>${STATUS[s.status] || s.status}${s.status === 'na_fila' && s.queue_position ? ` · posição ${s.queue_position}` : ''}</span>`;
const templateStatus = t => t.status === 'funcional' ? '<span class="badge ok">Funcional</span>'
  : t.status === 'experimental' ? '<span class="badge warn">Experimental</span>' : '<span class="badge err">Manual</span>';
const fmtMb = mb => mb >= 1024 ? (mb / 1024).toFixed(1).replace('.', ',') + ' GB' : Math.round(mb) + ' MB';
const fmtDate = ts => new Date(ts).toLocaleString('pt-BR');
function serverAddress(s) {
  // IP principal p/ jogadores: túnel playit > manual > máquina pública.
  // Nunca o domínio do painel (não é o servidor do jogo).
  if (s.effective_address) return s.effective_address;
  const node = state.nodes.find(n => n.id === s.node_id);
  if (node?.playit_address) return node.playit_address;
  if (s.playit?.address) return s.playit.address;
  if (s.public_address_manual) return s.public_address_manual;
  if (node?.public_address && s.port) return `${node.public_address}:${s.port}`;
  if (s.host_kind === 'falix') return s.address || 'endereço na Falix (veja Rede)';
  return 'aguardando túnel playit / endereço público';
}
function playitHtml(pl) {
  if (!pl) return '';
  if (pl.address) return `<p class="small">Túnel playit: <strong class="mono">${esc(pl.address)}</strong>
    <button class="copy-btn" data-copy="${esc(pl.address)}">${I.copy}</button></p>`;
  if (pl.claimUrl) return `<p class="small">playit aguardando resgate:
    <a class="btn small primary" href="${esc(pl.claimUrl)}" target="_blank" rel="noopener">Resgatar agente playit</a></p>`;
  if (pl.running) return '<p class="small muted">playit rodando — aguardando túnel (crie em playit.gg → Tunnels → TCP).</p>';
  return '<p class="small muted">playit desligado nesta máquina.</p>';
}
function bindCopyButtons(root = document) {
  $$('[data-copy]', root).forEach(b => b.onclick = () => copyText(b.dataset.copy));
}
function coverHtml(s) {
  const initials = (s.game || 'NX').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return `<div class="cover"><span class="ini">${esc(initials)}</span><span class="game">${esc(s.game)} · ${esc(s.template_name)}</span></div>`;
}
async function copyText(text, msg = 'Endereço copiado!') {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast(text); }
}
function confirmModal(title, body, confirmLabel = 'Confirmar') {
  return new Promise(resolve => {
    const root = $('#drawer-root');
    root.innerHTML = `<div class="overlay open"></div><div class="modal"><div class="box">
      <h2>${esc(title)}</h2><p class="muted" style="margin-bottom:20px">${body}</p>
      <div class="row" style="justify-content:flex-end">
        <button class="btn ghost" id="cm-no">Cancelar</button>
        <button class="btn primary" id="cm-yes">${esc(confirmLabel)}</button></div></div></div>`;
    const done = v => { root.innerHTML = ''; resolve(v); };
    $('#cm-no').onclick = () => done(false);
    $('#cm-yes').onclick = () => done(true);
    $('.overlay', root).onclick = () => done(false);
  });
}

/* ---------------- autenticação ---------------- */
function renderAuth(mode = 'login') {
  const st = state.status || {};
  $('#app').innerHTML = `<div class="auth">
    <section class="auth-hero">
      <div class="logo" style="padding:0">${logoSvg} Nexa<span>Host</span></div>
      <h1>Seu servidor de jogo, <span>sem deixar o PC ligado.</span></h1>
      <p class="muted" style="max-width:520px">Minecraft, Terraria e outros jogos em infraestrutura gratuita e máquinas parceiras — com console, arquivos, backups, fila inteligente e desligamento por inatividade, no estilo Aternos, mas com painel seu.</p>
      <div class="row">
        <span class="badge purple">Sem cartão</span><span class="badge">30 softwares</span>
        <span class="badge">Leve p/ PC antigo</span><span class="badge">${st.nodesOnline || 0} máquina(s) online</span>
      </div>
    </section>
    <section class="auth-form"><div class="auth-box">
      <h2>${mode === 'login' ? 'Entrar' : 'Criar conta'}</h2>
      <p class="muted small" style="margin-bottom:18px">${mode === 'login' ? 'Bem-vindo de volta ao NexaHost.' : 'A primeira conta criada vira administradora.'}</p>
      ${st.oauth?.github ? '<a class="btn oauth-btn" href="/auth/github">Continuar com GitHub</a>' : ''}
      ${st.oauth?.discord ? '<a class="btn oauth-btn" href="/auth/discord">Continuar com Discord</a>' : ''}
      ${!st.oauth?.github && !st.oauth?.discord ? '<p class="small muted" style="margin-bottom:14px">Login com GitHub/Discord aparece aqui quando o administrador configurar as credenciais OAuth.</p>' : '<p class="small muted" style="text-align:center;margin:8px 0 14px">ou com e-mail</p>'}
      <form id="auth-form">
        ${mode === 'register' ? '<div class="field"><label>Nome</label><input name="name" required autocomplete="name"></div>' : ''}
        <div class="field"><label>E-mail</label><input name="email" type="email" required autocomplete="email"></div>
        <div class="field"><label>Senha</label><input name="password" type="password" required minlength="8" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}"></div>
        <button class="btn primary" style="width:100%;justify-content:center;padding:12px">${mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
      </form>
      <p class="small muted" style="margin-top:16px;text-align:center">
        ${mode === 'login' ? 'Ainda não tem conta? <a href="#" id="auth-switch">Criar conta</a>'
          : 'Já tem conta? <a href="#" id="auth-switch">Entrar</a>'}
      </p>
    </div></section></div>`;
  $('#auth-switch').onclick = e => { e.preventDefault(); renderAuth(mode === 'login' ? 'register' : 'login'); };
  $('#auth-form').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(`/api/auth/${mode}`, { method: 'POST', body: fd });
      state.user = r.user;
      await boot();
    } catch (err) { toast(err.message, true); }
  };
}

/* ---------------- layout ---------------- */
const NAV = [
  ['dashboard', 'Visão geral', I.grid], ['servers', 'Servidores', I.server],
  ['machines', 'Máquinas', I.cpu], ['backups', 'Backups', I.backup],
  ['activity', 'Atividade', I.activity], ['settings', 'Configurações', I.gear],
  ['profile', 'Perfil', I.user],
];
function renderLayout(content) {
  const u = state.user;
  $('#app').innerHTML = `<div class="layout">
    <aside class="sidebar">
      <div class="logo">${logoSvg} Nexa<span>Host</span></div>
      ${NAV.map(([v, label, ic]) => `<button class="nav-item ${state.view === v ? 'active' : ''}" data-nav="${v}">${ic}${label}</button>`).join('')}
      ${u.role === 'admin' ? `<button class="nav-item ${state.view === 'admin' ? 'active' : ''}" data-nav="admin">${I.shield}Administração</button>` : ''}
      <div class="foot">
        <div class="user-chip"><div class="avatar">${esc((u.name || '?')[0].toUpperCase())}</div>
          <div style="min-width:0"><div style="font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.name)}</div>
          <div class="small muted">${u.role === 'admin' ? 'Administrador' : 'Usuário'}</div></div></div>
        <button class="nav-item" id="logout">${icon('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>')}Sair</button>
      </div>
    </aside>
    <main class="main">${content}</main></div>`;
  $$('[data-nav]').forEach(b => b.onclick = () => go(b.dataset.nav));
  $('#logout').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.reload(); };
}
function topbar(title, sub = '') {
  return `<div class="topbar"><div><h1>${esc(title)}</h1>${sub ? `<p class="muted small">${esc(sub)}</p>` : ''}</div>
    <div class="spacer"></div>
    <input class="search" id="global-search" placeholder="Buscar servidor…" aria-label="Buscar servidor">
    <button class="btn primary" id="btn-create">${I.plus} Novo servidor</button></div>`;
}
function bindTopbar() {
  const b = $('#btn-create'); if (b) b.onclick = openCreateDrawer;
  const s = $('#global-search');
  if (s) s.oninput = () => {
    const q = s.value.toLowerCase();
    $$('.server-row').forEach(r => r.style.display = r.textContent.toLowerCase().includes(q) ? '' : 'none');
  };
}
function go(view, serverId = null, tab = 'visao') {
  state.view = view; state.serverId = serverId; state.tab = tab;
  const views = { dashboard: viewDashboard, servers: viewServers, machines: viewMachines,
    backups: viewBackups, activity: viewActivity, settings: viewSettings, profile: viewProfile,
    admin: viewAdmin, server: viewServer };
  (views[view] || viewDashboard)().catch(e => toast(e.message, true));
  window.scrollTo(0, 0);
}
function connectWS() {
  if (state.ws) state.ws.close();
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/ws`);
  state.ws = ws;
  ws.onmessage = ev => {
    try {
      const { event, data } = JSON.parse(ev.data);
      if (event === 'server') {
        const i = state.servers.findIndex(s => s.id === data.id);
        if (i >= 0) state.servers[i] = data;
        if (state.view === 'server' && state.serverId === data.id) refreshServerHeader(data);
        else if (['dashboard', 'servers'].includes(state.view)) go(state.view);
      }
      if (event === 'console' && state.view === 'server' && state.serverId === data.server_id) appendConsole(data.lines);
      if (event === 'metrics' && state.view === 'server' && state.serverId === data.server_id) updateLiveMetrics(data);
    } catch { /* ignora */ }
  };
  ws.onclose = () => setTimeout(() => { if (state.user) connectWS(); }, 4000);
}
function drawChart(canvas, series, color = '#A855F7') {
  if (!canvas || document.hidden) return;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = w * dpr; canvas.height = h * dpr;
  const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);
  if (!series.length) {
    ctx.fillStyle = '#A1A1B5'; ctx.font = '13px Inter,system-ui';
    ctx.fillText('Sem métricas ainda — inicie um servidor para ver o histórico real.', 12, h / 2);
    return;
  }
  const max = Math.max(...series, 1) * 1.15;
  ctx.beginPath();
  series.forEach((v, i) => {
    const x = series.length === 1 ? w / 2 : i / (series.length - 1) * (w - 16) + 8;
    const y = h - 10 - v / max * (h - 26);
    i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
  });
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.stroke();
  ctx.lineTo(w - 8, h - 8); ctx.lineTo(8, h - 8); ctx.closePath();
  ctx.fillStyle = color + '2e'; ctx.fill();
}

/* ---------------- visão geral / servidores ---------------- */
function serverRow(s) {
  const addr = serverAddress(s);
  return `<article class="server-row" data-server="${s.id}">
    ${coverHtml(s)}
    <div class="info">
      <div class="name">${esc(s.name)} ${statusBadge(s)}
        ${s.template_status !== 'funcional' ? `<span class="badge ${s.template_status === 'experimental' ? 'warn' : 'err'}">${esc(s.template_status)}</span>` : ''}</div>
      <div class="small muted">${esc(s.template_name)} ${esc(s.version)} · ${fmtMb(s.ram_mb)} RAM · ${esc(s.node_name || 'sem máquina')}${s.region ? ' · ' + esc(s.region) : ''} · ${s.players_online || 0}/${s.max_players} jogadores</div>
      <span class="addr">${esc(addr)}<button class="copy-btn" data-copy="${esc(addr)}" title="Copiar endereço">${I.copy}</button></span>
      ${s.status === 'instalando' ? `<div class="progress" style="margin-top:8px;max-width:340px"><i style="width:${s.install_progress || 0}%"></i></div>` : ''}
      ${s.error ? `<div class="small" style="color:#fca5a5">${esc(s.error)}</div>` : ''}
    </div>
    <div class="row">
      ${s.status === 'online'
        ? `<button class="btn small" data-power="restart" data-id="${s.id}">${I.restart} Reiniciar</button>
           <button class="btn small danger" data-power="stop" data-id="${s.id}">${I.stop} Parar</button>`
        : `<button class="btn small primary" data-power="start" data-id="${s.id}" ${['instalando', 'iniciando', 'parando'].includes(s.status) ? 'disabled' : ''}>${I.play} Iniciar</button>`}
      <button class="btn small" data-open="${s.id}">Gerenciar</button>
    </div></article>`;
}
function bindServerRows() {
  $$('[data-open]').forEach(b => b.onclick = () => go('server', b.dataset.open));
  $$('[data-copy]').forEach(b => b.onclick = () => copyText(b.dataset.copy));
  $$('[data-power]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    try {
      const r = await api(`/api/servers/${b.dataset.id}/power`, { method: 'POST', body: { action: b.dataset.power } });
      toast(r.server.status === 'na_fila' ? `Servidor na fila (posição ${r.server.queue_position}).` : 'Comando enviado.');
      go(state.view, state.serverId, state.tab);
    } catch (e) { toast(e.message, true); b.disabled = false; }
  });
}
async function viewDashboard() {
  const d = await api('/api/dashboard');
  state.servers = d.servers;
  const t = d.totals;
  renderLayout(`${topbar('Visão geral', `Olá, ${state.user.name}. Seus servidores, sem depender do seu PC ligado.`)}
    <section class="grid stats">
      <div class="card stat"><div class="label">${I.cpu} CPU em uso</div><div class="value">${t.cpu.toFixed(0)}%</div><div class="sub">soma dos servidores</div></div>
      <div class="card stat"><div class="label">${I.ram} Memória</div><div class="value">${fmtMb(t.ramMb)}</div><div class="sub">medida nas máquinas</div></div>
      <div class="card stat"><div class="label">${I.disk} Armazenamento</div><div class="value">${fmtMb(t.diskMb)}</div><div class="sub">mundos e arquivos</div></div>
      <div class="card stat"><div class="label">${I.users} Jogadores</div><div class="value">${t.players}</div><div class="sub">conectados agora</div></div>
      <div class="card stat"><div class="label">${I.server} Servidores</div><div class="value">${t.online}/${t.servers}</div><div class="sub">online / total</div></div>
    </section>
    <section class="card" style="margin-bottom:16px">
      <div class="row"><h3 style="margin:0">Histórico (24 h)</h3><span class="badge">memória dos seus servidores</span></div>
      <canvas id="dash-chart" style="width:100%;height:150px;margin-top:10px"></canvas>
    </section>
    <div class="row" style="margin-bottom:12px"><h2 style="margin:0">Meus servidores</h2><div class="spacer"></div>
      <button class="btn small primary" id="quick-create">${I.plus} Criação rápida</button></div>
    ${d.servers.length ? d.servers.map(serverRow).join('')
      : `<div class="card empty"><div class="big">🟣</div><p>Nenhum servidor ainda.</p>
         <p class="small">Crie o primeiro: conecte sua conta Falix gratuita ou uma máquina parceira com o NexaNode.</p>
         <button class="btn primary" id="empty-create" style="margin-top:14px">${I.plus} Criar servidor</button></div>`}`);
  bindTopbar(); bindServerRows();
  const qc = $('#quick-create'); if (qc) qc.onclick = openCreateDrawer;
  const ec = $('#empty-create'); if (ec) ec.onclick = openCreateDrawer;
  drawChart($('#dash-chart'), d.history.map(h => h.ram || 0));
}
async function viewServers() {
  const d = await api('/api/servers');
  state.servers = d.servers;
  renderLayout(`${topbar('Servidores', 'Todos os servidores que você criou ou que compartilharam com você.')}
    ${d.servers.length ? d.servers.map(serverRow).join('')
      : '<div class="card empty"><div class="big">🎮</div><p>Nenhum servidor por aqui ainda.</p></div>'}`);
  bindTopbar(); bindServerRows();
}
async function viewMachines() {
  const [{ nodes }, prov] = await Promise.all([api('/api/nodes'), api('/api/providers')]);
  state.nodes = nodes; state.providers = prov.providers; state.falix = prov.falixConnected;
  renderLayout(`${topbar('Máquinas', 'Onde seus servidores rodam: máquinas parceiras com NexaNode e provedores conectados.')}
    <div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr));margin-bottom:16px">
      ${nodes.map(n => `<div class="card">
        <div class="row"><h3 style="margin:0">${esc(n.name)}</h3><span class="dot ${n.online ? 'online' : ''}"></span>
          <span class="badge ${n.online ? 'ok' : ''}">${n.online ? 'Online' : 'Offline'}</span></div>
        <p class="small muted" style="margin:8px 0">${esc(n.provider)} · ${esc(n.region || 'região não informada')} · ${esc(n.arch || '')}</p>
        <p class="small">${n.cpu_cores} núcleos · ${fmtMb(n.ram_total_mb)} RAM · ${fmtMb(n.disk_total_mb)} livres</p>
        <p class="small muted">RAM livre p/ servidores: ${fmtMb(Math.max(n.capacity.free, 0))} de ${fmtMb(n.capacity.total)}</p>
        <p class="small"><strong>${n.servers}/${n.max_servers || 5} servidores</strong> nesta máquina
          ${n.full ? '<span class="badge warn">lotada — limite de 5 atingido</span>'
                   : `<span class="badge ok">${n.slotsFree} vaga(s) livre(s)</span>`}</p>
        <p class="small muted">Portas ${n.port_start}–${n.port_end}${n.public_address ? ' · ' + esc(n.public_address) : ''}</p>
        ${playitHtml({ running: !!n.playit_running, status: n.playit_status, claimUrl: n.playit_claim_url, address: n.playit_address })}
        <p class="small muted">Limites: ${esc(n.limits_mode || '—')}</p>
      </div>`).join('') || '<div class="card empty">Nenhuma máquina parceira cadastrada ainda.</div>'}
    </div>
    <section class="card" style="margin-bottom:16px"><h2>Máquina parceira (NexaNode)</h2>
      <p class="muted small" style="margin-bottom:10px">Um PC ou VPS Linux qualquer (amd64/arm64) rodando o <strong>NexaNode</strong> —
      repositório <a href="https://github.com/hyogaz/NexaNode" target="_blank" rel="noopener">hyogaz/NexaNode</a>.
      Cada máquina aceita <strong>no máximo 5 servidores</strong>; o 6º é recusado pelo painel e pela máquina.
      A conexão é de saída (funciona atrás de NAT); para os jogadores entrarem, endereço público ou túnel playit.gg na máquina.
      GitHub Codespaces <strong>não</strong> é host — os termos do GitHub proíbem hospedar aplicação de produção nele; ele serve só para desenvolver/testar o NexaNode.</p>
      ${state.user.role === 'admin' ? '<button class="btn small primary" id="add-node-2">Conectar máquina parceira (gerar token)</button>' : '<p class="small muted">Peça a um administrador para cadastrar a máquina e gerar o token.</p>'}
    </section>
    <section class="card"><h2>Provedores e caminhos gratuitos</h2>
      <p class="muted small" style="margin-bottom:14px">Pesquisa honesta: não existe VPS de jogo grátis permanente sem cartão. O NexaHost usa a conta gratuita da Falix (API oficial), máquinas parceiras com NexaNode e provedores opcionais — sem contornar termos nem multiplicar cotas.</p>
      ${prov.providers.map(p => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1"><strong>${esc(p.name)}</strong> <span class="badge">${esc(p.region)}</span>
        <div class="small muted">${esc(p.notes)}</div></div></div>`).join('')}
      <div class="row" style="margin-top:16px">
        <span class="badge ${state.falix ? 'ok' : 'warn'}">Falix: ${state.falix ? 'conta conectada' : 'não conectada'}</span>
        <button class="btn small" id="goto-settings">Conectar em Configurações</button>
        ${state.user.role === 'admin' ? '<button class="btn small primary" id="add-node">Cadastrar máquina parceira</button>' : ''}
      </div>
    </section>`);
  bindTopbar(); bindCopyButtons();
  $('#goto-settings').onclick = () => go('settings');
  const add = $('#add-node');
  if (add) add.onclick = () => nodeFormModal();
  const add2 = $('#add-node-2');
  if (add2) add2.onclick = () => nodeFormModal();
}
function nodeFormModal() {
  const root = $('#drawer-root');
  root.innerHTML = `<div class="overlay open"></div><div class="modal"><div class="box">
    <h2>Cadastrar máquina parceira</h2>
    <p class="muted small" style="margin-bottom:16px">Um PC ou VPS Linux da comunidade rodando o <strong>NexaNode</strong> (binário único em Go, repo hyogaz/NexaNode).
    Limite de <strong>5 servidores por máquina</strong>. A conexão é de saída, funciona atrás de NAT; com playit.gg os jogadores entram de fora.</p>
    <form id="node-form">
      <div class="field"><label>Nome</label><input name="name" required placeholder="Ex.: PC do mimas"></div>
      <div class="field"><label>Região</label><input name="region" placeholder="Ex.: São Paulo, Brasil"></div>
      <div class="field"><label>Endereço público (opcional)</label><input name="publicAddress" placeholder="Ex.: casa.exemplo.com ou IP"></div>
      <div class="row"><div class="field" style="flex:1"><label>Porta inicial</label><input name="portStart" type="number" value="25565"></div>
      <div class="field" style="flex:1"><label>Porta final</label><input name="portEnd" type="number" value="25665"></div>
      <div class="field" style="flex:1"><label>Máx. servidores (até 5)</label><input name="maxServers" type="number" value="5" min="1" max="5"></div></div>
      <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" id="nf-cancel">Cancelar</button>
      <button class="btn primary">Gerar token</button></div>
    </form><div id="node-result"></div></div></div>`;
  $('#nf-cancel').onclick = () => root.innerHTML = '';
  $('#node-form').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api('/api/nodes', { method: 'POST', body: fd });
      $('#node-result').innerHTML = `<div class="card" style="margin-top:16px">
        <h3>Token criado (mostrado uma vez)</h3>
        <p class="small muted">Na máquina parceira (Linux amd64/arm64), rode este comando — ele instala o NexaNode como serviço systemd já conectado neste painel (token mostrado uma vez, não compartilhe):</p>
        <pre class="mono small" style="white-space:pre-wrap;background:var(--bg);padding:12px;border-radius:10px;margin:10px 0">${esc(r.install)}</pre>
        <button class="btn small" id="copy-install">${I.copy} Copiar comando</button>
        <button class="btn small primary" id="node-done">Pronto</button></div>`;
      $('#copy-install').onclick = () => copyText(r.install, 'Comando copiado!');
      $('#node-done').onclick = () => { root.innerHTML = ''; go('machines'); };
    } catch (err) { toast(err.message, true); }
  };
}
async function viewBackups() {
  const { servers } = await api('/api/servers');
  const all = [];
  for (const s of servers) {
    const { backups } = await api(`/api/servers/${s.id}/backups`).catch(() => ({ backups: [] }));
    backups.forEach(b => all.push({ ...b, server: s }));
  }
  renderLayout(`${topbar('Backups', 'Cópias guardadas no painel, independentes da máquina que roda o jogo.')}
    ${all.length ? `<div class="card" style="padding:6px 18px"><table><thead><tr><th>Backup</th><th>Servidor</th><th>Tamanho</th><th>Data</th><th></th></tr></thead>
      <tbody>${all.map(b => `<tr><td>${esc(b.name)}</td><td>${esc(b.server.name)}</td>
        <td>${b.size_bytes ? fmtMb(b.size_bytes / 1048576) : 'enviando…'}</td><td>${fmtDate(b.created_at)}</td>
        <td class="row"><a class="btn small" href="/api/servers/${b.server.id}/backups/${b.id}/download">${I.download} Baixar</a>
        <button class="btn small" data-restore="${b.server.id}:${b.id}">Restaurar</button></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty"><div class="big">💾</div><p>Nenhum backup ainda. Crie um na aba Backups de um servidor.</p></div>'}`);
  bindTopbar();
  $$('[data-restore]').forEach(b => b.onclick = async () => {
    const [sid, bid] = b.dataset.restore.split(':');
    if (!await confirmModal('Restaurar backup', 'O servidor será parado e os arquivos atuais serão substituídos pelos do backup.', 'Restaurar')) return;
    try { await api(`/api/servers/${sid}/backups/${bid}/restore`, { method: 'POST' }); toast('Restauração iniciada.'); }
    catch (e) { toast(e.message, true); }
  });
}
async function viewActivity() {
  const { activity } = await api('/api/activity');
  renderLayout(`${topbar('Atividade', 'Registro do que aconteceu nos seus servidores.')}
    <div class="card" style="padding:6px 18px">${activity.length ? `<table><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>Servidor</th><th>Detalhe</th></tr></thead>
      <tbody>${activity.map(a => `<tr><td>${fmtDate(a.ts)}</td><td>${esc(a.user_name || 'sistema')}</td>
      <td>${esc(a.action)}</td><td>${esc(a.server_name || '—')}</td><td class="muted">${esc(a.detail)}</td></tr>`).join('')}</tbody></table>`
      : '<div class="empty">Nada por aqui ainda.</div>'}</div>`);
  bindTopbar();
}
async function viewSettings() {
  const [integ, prov] = await Promise.all([api('/api/me/integrations'), api('/api/providers')]);
  const falix = integ.integrations.find(i => i.provider === 'falix');
  renderLayout(`${topbar('Configurações', 'Integrações, desempenho da interface e provedores.')}
    <section class="card" style="margin-bottom:16px"><h2>Conta Falix (servidor grátis)</h2>
      <p class="muted small" style="margin-bottom:14px">A Falix oferece <strong>1 servidor gratuito de 3 GB</strong> na Alemanha, sem cartão, com API oficial. Crie sua conta em
      <a href="https://falixnodes.net" target="_blank" rel="noopener">falixnodes.net</a>, gere uma chave em
      <a href="https://client.falixnodes.net/tools/api-keys" target="_blank" rel="noopener">client.falixnodes.net/tools/api-keys</a>
      e cole aqui. A chave fica cifrada no painel e só gerencia a sua conta.</p>
      ${falix ? `<div class="row"><span class="badge ok">Conectada: ${esc(falix.meta.account || 'conta Falix')}</span>
        <button class="btn small" id="falix-import">Importar servidor existente</button>
        <button class="btn small danger" id="falix-disconnect">Desconectar</button></div>
        <div id="falix-list" style="margin-top:14px"></div>`
      : `<form id="falix-form" class="row"><input name="apiKey" placeholder="Cole sua chave de API da Falix" style="flex:1;min-width:220px" autocomplete="off">
         <button class="btn primary">Conectar</button></form>`}
    </section>
    <section class="card" style="margin-bottom:16px"><h2>Desempenho</h2>
      <label class="row" style="color:var(--text);font-size:15px"><input type="checkbox" id="eco" style="width:auto" ${document.body.classList.contains('eco') ? 'checked' : ''}>
      Modo econômico (sem animações — recomendado p/ HD 3000 e PCs antigos)</label>
    </section>
    <section class="card"><h2>Provedores conhecidos</h2>
      ${prov.providers.map(p => `<div style="padding:9px 0;border-bottom:1px solid var(--border)">
        <strong>${esc(p.name)}</strong> <span class="badge">${esc(p.region)}</span>
        <div class="small muted">${esc(p.notes)}</div></div>`).join('')}
    </section>`);
  bindTopbar();
  $('#eco').onchange = e => {
    document.body.classList.toggle('eco', e.target.checked);
    localStorage.setItem('nexa-eco', e.target.checked ? '1' : '0');
  };
  const form = $('#falix-form');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    try { await api('/api/me/integrations/falix', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
      toast('Conta Falix conectada!'); go('settings'); }
    catch (err) { toast(err.message, true); }
  };
  const disc = $('#falix-disconnect');
  if (disc) disc.onclick = async () => { await api('/api/me/integrations/falix', { method: 'DELETE' }); go('settings'); };
  const imp = $('#falix-import');
  if (imp) imp.onclick = async () => {
    imp.disabled = true;
    try {
      const { servers } = await api('/api/me/integrations/falix/servers');
      const list = Array.isArray(servers) ? servers : servers.items || [];
      $('#falix-list').innerHTML = list.length ? list.map(s => `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1"><strong>${esc(s.name || s.id)}</strong><div class="small muted mono">${esc(s.id)}</div></div>
        <button class="btn small primary" data-import="${esc(s.id)}" data-name="${esc(s.name || 'Servidor Falix')}">Importar</button></div>`).join('')
        : '<p class="muted small">Nenhum servidor na sua conta Falix. Crie um pelo botão Novo servidor escolhendo Falix.</p>';
      $$('[data-import]').forEach(b => b.onclick = async () => {
        try { const r = await api('/api/servers/import-falix', { method: 'POST',
          body: { falixId: b.dataset.import, name: b.dataset.name } });
          toast('Servidor importado!'); go('server', r.server.id); }
        catch (e) { toast(e.message, true); }
      });
    } catch (e) { toast(e.message, true); }
    imp.disabled = false;
  };
}
async function viewProfile() {
  const u = state.user;
  renderLayout(`${topbar('Perfil', 'Sua conta NexaHost.')}
    <section class="card" style="max-width:560px;margin-bottom:16px"><h2>Dados</h2>
      <form id="profile-form">
        <div class="field"><label>Nome</label><input name="name" value="${esc(u.name)}"></div>
        <div class="field"><label>E-mail</label><input value="${esc(u.email)}" disabled></div>
        <div class="field"><label>Limites</label><input value="${u.server_limit} servidores · até ${fmtMb(u.ram_limit_mb)} de RAM por servidor" disabled></div>
        <button class="btn primary">Salvar</button></form></section>
    <section class="card" style="max-width:560px"><h2>Senha</h2>
      <form id="pass-form">
        <div class="field"><label>Senha atual</label><input name="current" type="password" autocomplete="current-password"></div>
        <div class="field"><label>Nova senha</label><input name="next" type="password" minlength="8" autocomplete="new-password"></div>
        <button class="btn primary">Trocar senha</button></form></section>`);
  bindTopbar();
  $('#profile-form').onsubmit = async e => {
    e.preventDefault();
    const r = await api('/api/me', { method: 'PATCH', body: Object.fromEntries(new FormData(e.target)) });
    state.user = { ...state.user, ...r.user }; toast('Perfil salvo.'); go('profile');
  };
  $('#pass-form').onsubmit = async e => {
    e.preventDefault();
    try { await api('/api/me/password', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
      toast('Senha trocada.'); e.target.reset(); }
    catch (err) { toast(err.message, true); }
  };
}

/* ---------------- criar servidor (painel lateral) ---------------- */
async function openCreateDrawer() {
  const [{ templates }, { nodes }, prov] = await Promise.all([
    api('/api/templates'), api('/api/nodes'), api('/api/providers')]);
  state.templates = templates; state.nodes = nodes; state.falix = prov.falixConnected;
  const onlineNodes = nodes.filter(n => n.online);
  const games = [...new Set(templates.map(t => t.game))];
  let sel = templates.find(t => t.id === 'paper') || templates[0];
  let hostKind = onlineNodes.length ? 'nexanode' : 'falix';
  const root = $('#drawer-root');
  root.innerHTML = `<div class="overlay"></div><aside class="drawer" role="dialog" aria-label="Criar servidor">
    <header><div><h2 style="margin:0">Novo servidor</h2><p class="small muted">Instalação real, com progresso no console.</p></div>
      <div class="spacer"></div><button class="btn ghost small" id="dr-close">${I.x}</button></header>
    <div class="body">
      <div class="field"><label>Nome do servidor</label><input id="c-name" value="Meu servidor" maxlength="60"></div>
      <div class="field"><label>Onde vai rodar</label>
        <div class="seg" id="c-host">
          <button data-host="nexanode" class="${hostKind === 'nexanode' ? 'sel' : ''}">Máquina parceira${onlineNodes.length ? ` (${onlineNodes.length} online)` : ' (nenhuma online)'}</button>
          <button data-host="falix" class="${hostKind === 'falix' ? 'sel' : ''}">Minha conta Falix grátis</button>
        </div>
        <p class="small muted" id="c-host-note" style="margin-top:8px"></p>
        <label class="row small" id="c-eula-wrap" style="display:none;color:var(--muted)">
          <input type="checkbox" id="c-eula" style="width:auto">
          Aceito a <a href="https://www.minecraft.net/pt-br/eula" target="_blank" rel="noopener">EULA da Mojang</a> (exigida pela Falix p/ Minecraft)</label></div>
      <div class="field" id="c-node-wrap"><label>Máquina hospedeira</label>
        <select id="c-node"><option value="">Automática (melhor capacidade e região)</option>
        ${nodes.map(n => `<option value="${n.id}" ${n.full ? 'disabled' : ''}>${esc(n.name)} · ${esc(n.region || '')} · ${n.online ? 'online' : 'offline'} · ${n.servers}/${n.max_servers || 5} servidores${n.full ? ' (lotada)' : ''} · ${fmtMb(Math.max(n.capacity.free, 0))} livres</option>`).join('')}</select>
        <p class="small muted" style="margin-top:6px">Limite de 5 servidores por máquina — máquina lotada não aceita servidor novo.</p></div>
      <div class="field"><label>Jogo</label><select id="c-game">${games.map(g => `<option ${g === sel.game ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
      <div class="field"><label>Software</label><div class="template-grid" id="c-templates"></div>
        <p class="small muted" id="c-template-note" style="margin-top:8px"></p></div>
      <div class="row">
        <div class="field" style="flex:1"><label>Versão</label><input id="c-version" value="latest">
          <p class="small muted">latest = mais recente estável</p></div>
        <div class="field" style="flex:1"><label>Jogadores</label><input id="c-players" type="number" value="20" min="1" max="1000"></div>
      </div>
      <div id="c-world-wrap" style="display:none"><label style="font-weight:600">Mundo do Terraria</label>
        ${terrariaWorldFields('c')}
        <p class="small muted">Padrão: Grande, Corrupção, Clássico e semente aleatória. Vale para o mundo novo, gerado na primeira abertura.</p></div>
      <div class="field"><label>Memória RAM: <strong id="c-ram-label">2 GB</strong></label>
        <input type="range" id="c-ram" min="512" max="8192" step="512" value="2048"></div>
      <details><summary style="cursor:pointer;color:var(--muted);font-weight:600;margin-bottom:12px">Configurações avançadas</summary>
        <div class="row">
          <div class="field" style="flex:1"><label>Limite de CPU (%)</label><input id="c-cpu" type="number" value="100" min="10" max="800"></div>
          <div class="field" style="flex:1"><label>Armazenamento (MB)</label><input id="c-disk" type="number" value="5120" min="512"></div>
        </div>
        <div class="row">
          <div class="field" style="flex:1"><label>Região preferida</label><input id="c-region" placeholder="Ex.: São Paulo"></div>
          <div class="field" style="flex:1"><label>Desligar sem jogadores (min, 0 = nunca)</label><input id="c-idle" type="number" value="10" min="0" max="1440"></div>
        </div>
        <p class="small muted">Mundo novo é criado na primeira abertura. Para usar um mundo existente, envie o ZIP na aba Mundos/Arquivos depois de criar.</p>
      </details>
    </div>
    <footer><button class="btn ghost" id="dr-cancel">Cancelar</button>
      <button class="btn primary" id="dr-create" style="flex:1;justify-content:center">${I.plus} Criar e instalar</button></footer>
  </aside>`;
  requestAnimationFrame(() => { $('.overlay', root).classList.add('open'); $('.drawer', root).classList.add('open'); });
  const close = () => { $('.drawer', root).classList.remove('open'); $('.overlay', root).classList.remove('open');
    setTimeout(() => root.innerHTML = '', 240); };
  $('#dr-close').onclick = close; $('#dr-cancel').onclick = close; $('.overlay', root).onclick = close;

  function renderTemplates() {
    const game = $('#c-game').value;
    const list = templates.filter(t => t.game === game);
    if (!list.find(t => t.id === sel.id)) sel = list[0];
    $('#c-templates').innerHTML = list.map(t => `<button type="button" class="template-opt ${t.id === sel.id ? 'sel' : ''}" data-t="${t.id}" ${t.enabled ? '' : 'disabled'}>
      <span class="tname">${esc(t.name)} ${templateStatus(t)}</span>
      <span class="small muted">porta ${t.port}/${esc(t.protocol)} · mín. ${fmtMb(t.minRamMb)}</span></button>`).join('');
    $$('#c-templates [data-t]').forEach(b => b.onclick = () => {
      sel = templates.find(t => t.id === b.dataset.t); renderTemplates();
      const ram = $('#c-ram');
      if (+ram.value < sel.minRamMb) { ram.value = sel.minRamMb; $('#c-ram-label').textContent = fmtMb(+ram.value); }
    });
    $('#c-template-note').textContent = sel.notes;
    const ww = $('#c-world-wrap'); if (ww) ww.style.display = sel.game === 'Terraria' ? '' : 'none';
    const ew = $('#c-eula-wrap'); if (ew) ew.style.display = hostKind === 'falix' && sel.game.startsWith('Minecraft') ? '' : 'none';
  }
  function renderHost() {
    $$('#c-host button').forEach(b => b.classList.toggle('sel', b.dataset.host === hostKind));
    $('#c-node-wrap').style.display = hostKind === 'nexanode' ? '' : 'none';
    $('#c-eula-wrap').style.display = hostKind === 'falix' && sel.game.startsWith('Minecraft') ? '' : 'none';
    $('#c-host-note').textContent = hostKind === 'falix'
      ? (state.falix ? 'Cria na sua conta Falix (1 servidor grátis de 3 GB, Alemanha — ping alto do Brasil, mas grátis e sem cartão).'
        : 'Você ainda não conectou a Falix: conecte em Configurações ou a criação vai pedir a chave.')
      : (onlineNodes.length ? 'A máquina é escolhida por capacidade livre e região. Atrás de NAT, playit.gg libera a entrada.'
        : 'Nenhuma máquina online agora: o servidor fica aguardando e instala quando uma conectar. Ou use sua conta Falix.');
  }
  $$('#c-host button').forEach(b => b.onclick = () => { hostKind = b.dataset.host; renderHost(); });
  $('#c-game').onchange = renderTemplates;
  $('#c-ram').oninput = e => $('#c-ram-label').textContent = fmtMb(+e.target.value);
  renderTemplates(); renderHost();

  $('#dr-create').onclick = async () => {
    const btn = $('#dr-create');
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Criando…';
    try {
      const r = await api('/api/servers', { method: 'POST', body: {
        name: $('#c-name').value, templateId: sel.id, version: $('#c-version').value || 'latest',
        ramMb: +$('#c-ram').value, cpuPercent: +$('#c-cpu').value, diskMb: +$('#c-disk').value,
        maxPlayers: +$('#c-players').value, worldSize: +$('#c-world').value,
        worldSeed: $('#c-seed').value, worldEvil: +$('#c-evil').value, worldDifficulty: +$('#c-difficulty').value,
        region: $('#c-region').value, idleMinutes: +$('#c-idle').value,
        hostKind, eulaAccepted: $('#c-eula').checked, nodeId: hostKind === 'nexanode' ? $('#c-node').value || undefined : undefined } });
      close();
      toast(r.server.status === 'aguardando_maquina'
        ? 'Servidor criado, aguardando uma máquina conectar.'
        : 'Servidor criado! Acompanhe a instalação no console.');
      go('server', r.server.id, 'console');
    } catch (e) {
      toast(e.message, true);
      btn.disabled = false; btn.innerHTML = `${I.plus} Criar e instalar`;
    }
  };
}

/* ---------------- administração ---------------- */
async function viewAdmin() {
  const [ov, { templates }, { nodes }] = await Promise.all([
    api('/api/admin/overview'), api('/api/templates'), api('/api/nodes')]);
  state.nodes = nodes;
  renderLayout(`${topbar('Administração', 'Usuários, máquinas, provedores, fila e templates.')}
    <section class="grid stats">
      <div class="card stat"><div class="label">Usuários</div><div class="value">${ov.stats.users}</div></div>
      <div class="card stat"><div class="label">Servidores</div><div class="value">${ov.stats.online}/${ov.stats.servers}</div><div class="sub">online / total</div></div>
      <div class="card stat"><div class="label">Máquinas</div><div class="value">${ov.stats.nodesOnline}/${ov.stats.nodes}</div><div class="sub">online / total</div></div>
      <div class="card stat"><div class="label">Na fila</div><div class="value">${ov.queue.length}</div></div>
    </section>
    <section class="card" style="margin-bottom:16px"><div class="row"><h2 style="margin:0">Máquinas</h2><div class="spacer"></div>
      <button class="btn small primary" id="adm-node">${I.plus} Cadastrar máquina</button></div>
      ${nodes.map(n => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--border)">
        <span class="dot ${n.online ? 'online' : ''}"></span><div style="flex:1"><strong>${esc(n.name)}</strong>
        <div class="small muted">${esc(n.region)} · ${fmtMb(Math.max(n.capacity.free, 0))} livres de ${fmtMb(n.capacity.total)} · ${n.servers} servidor(es) · limites: ${esc(n.limits_mode || '—')}</div></div>
        <button class="btn small danger" data-del-node="${n.id}">Remover</button></div>`).join('') || '<p class="muted small">Nenhuma máquina.</p>'}
    </section>
    <section class="card" style="margin-bottom:16px"><h2>Usuários e limites</h2>
      <table><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>RAM máx.</th><th>Servidores</th><th></th></tr></thead>
      <tbody>${ov.users.map(u => `<tr><td>${esc(u.name)}</td><td class="muted">${esc(u.email)}</td>
        <td><select data-user-role="${u.id}" style="width:auto;padding:5px 8px">
          <option value="user" ${u.role === 'user' ? 'selected' : ''}>Usuário</option>
          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option></select></td>
        <td><input data-user-ram="${u.id}" type="number" value="${u.ram_limit_mb}" style="width:100px;padding:5px 8px"></td>
        <td><input data-user-limit="${u.id}" type="number" value="${u.server_limit}" style="width:70px;padding:5px 8px"></td>
        <td><button class="btn small" data-user-save="${u.id}">Salvar</button></td></tr>`).join('')}</tbody></table>
    </section>
    <section class="card" style="margin-bottom:16px"><div class="row"><h2 style="margin:0">Provedores</h2><div class="spacer"></div>
      <button class="btn small" id="adm-provider">${I.plus} Adicionar</button></div>
      ${ov.providers.map(p => `<div class="row" style="padding:10px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1"><strong>${esc(p.name)}</strong> <span class="badge">${esc(p.kind)}</span> <span class="badge">${esc(p.region)}</span>
        <div class="small muted">${esc(p.notes)}</div></div>
        <label class="row small" style="color:var(--muted)"><input type="checkbox" data-provider="${p.id}" ${p.enabled ? 'checked' : ''} style="width:auto"> ativo</label>
        <button class="btn small danger" data-del-provider="${p.id}">Excluir</button></div>`).join('')}
    </section>
    <section class="card" style="margin-bottom:16px"><h2>Templates</h2>
      <div class="template-grid">${templates.map(t => `<label class="template-opt" style="display:block">
        <span class="tname">${esc(t.game)} · ${esc(t.name)} ${templateStatus(t)}</span>
        <span class="row small muted" style="margin-top:8px"><input type="checkbox" data-template="${t.id}" ${t.enabled ? 'checked' : ''} style="width:auto"> disponível p/ criação</span>
        </label>`).join('')}</div>
    </section>
    <section class="card"><h2>Atividade recente / erros</h2>
      ${ov.activity.slice(0, 30).map(a => `<div class="small" style="padding:7px 0;border-bottom:1px solid var(--border)">
        <span class="muted">${fmtDate(a.ts)}</span> · <strong>${esc(a.user_name || 'sistema')}</strong> ${esc(a.action)}
        ${a.server_name ? 'em <em>' + esc(a.server_name) + '</em>' : ''} <span class="muted">${esc(a.detail)}</span></div>`).join('') || '<p class="muted small">Sem atividade.</p>'}
    </section>`);
  bindTopbar();
  $('#adm-node').onclick = nodeFormModal;
  $$('[data-del-node]').forEach(b => b.onclick = async () => {
    if (!await confirmModal('Remover máquina', 'Os servidores dela voltam para "aguardando máquina". Os arquivos ficam na máquina.', 'Remover')) return;
    await api(`/api/nodes/${b.dataset.delNode}`, { method: 'DELETE' }); go('admin');
  });
  $$('[data-user-save]').forEach(b => b.onclick = async () => {
    const id = b.dataset.userSave;
    await api(`/api/admin/users/${id}`, { method: 'PATCH', body: {
      role: $(`[data-user-role="${id}"]`).value,
      ram_limit_mb: +$(`[data-user-ram="${id}"]`).value,
      server_limit: +$(`[data-user-limit="${id}"]`).value } });
    toast('Usuário atualizado.');
  });
  $$('[data-provider]').forEach(c => c.onchange = () =>
    api(`/api/admin/providers/${c.dataset.provider}`, { method: 'PATCH', body: { enabled: c.checked } }));
  $$('[data-del-provider]').forEach(b => b.onclick = async () => {
    await api(`/api/admin/providers/${b.dataset.delProvider}`, { method: 'DELETE' }); go('admin');
  });
  $$('[data-template]').forEach(c => c.onchange = () =>
    api(`/api/admin/templates/${c.dataset.template}`, { method: 'PATCH', body: { enabled: c.checked } }));
  $('#adm-provider').onclick = async () => {
    const name = prompt('Nome do provedor:'); if (!name) return;
    const kind = prompt('Tipo (falix, nexanode, cloud, manual):', 'manual') || 'manual';
    const region = prompt('Região:', '') || '';
    const notes = prompt('Observações (limites, cartão, sono):', '') || '';
    await api('/api/admin/providers', { method: 'POST', body: { name, kind, region, notes } });
    go('admin');
  };
}

/* ---------------- página do servidor ---------------- */
// Rede logo após Visão geral: com 13 abas em overflow-x sem scrollbar,
// ela ficava fora da tela (desktop e mobile) e o Senhor não a via.
const TABS = [['visao', 'Visão geral'], ['rede', 'Rede'], ['console', 'Console'], ['arquivos', 'Arquivos'],
  ['jogadores', 'Jogadores'], ['plugins', 'Plugins'], ['mods', 'Mods'], ['modpacks', 'Modpacks'],
  ['mundos', 'Mundos'], ['backups', 'Backups'], ['agendamentos', 'Agendamentos'],
  ['permissoes', 'Permissões'], ['config', 'Configurações']];
const terrariaWorldFields = (p, s = {}) => `
  <div class="row">
    <div class="field" style="flex:1;min-width:140px"><label>Tamanho do mundo</label>
      <select id="${p}-world" name="world_size">
        <option value="3" ${(+s.world_size || 3) === 3 ? 'selected' : ''}>Grande</option>
        <option value="2" ${+s.world_size === 2 ? 'selected' : ''}>Médio</option>
        <option value="1" ${+s.world_size === 1 ? 'selected' : ''}>Pequeno</option></select></div>
    <div class="field" style="flex:1;min-width:140px"><label>Mal do mundo</label>
      <select id="${p}-evil" name="world_evil">
        <option value="1" ${(s.world_evil ?? 1) == 1 ? 'selected' : ''}>Corrupção</option>
        <option value="2" ${s.world_evil == 2 ? 'selected' : ''}>Carmesim</option>
        <option value="0" ${s.world_evil == 0 ? 'selected' : ''}>Aleatório</option></select></div>
    <div class="field" style="flex:1;min-width:140px"><label>Dificuldade</label>
      <select id="${p}-difficulty" name="world_difficulty">
        <option value="0" ${(s.world_difficulty ?? 0) == 0 ? 'selected' : ''}>Clássico</option>
        <option value="1" ${s.world_difficulty == 1 ? 'selected' : ''}>Especialista</option>
        <option value="2" ${s.world_difficulty == 2 ? 'selected' : ''}>Mestre</option>
        <option value="3" ${s.world_difficulty == 3 ? 'selected' : ''}>Jornada</option></select></div>
  </div>
  <div class="field"><label>Semente do mundo (vazio = aleatória)</label>
    <input id="${p}-seed" name="world_seed" value="${esc(s.world_seed || '')}" maxlength="40"
      placeholder="Aleatória (gerada ao criar)"></div>`;
let currentServer = null;
function refreshServerHeader(s) {
  currentServer = s;
  const el = $('#server-header');
  if (el) el.innerHTML = serverHeaderHtml(s);
  bindServerHeader();
}
function serverHeaderHtml(s) {
  const addr = serverAddress(s);
  return `<div class="row" style="align-items:flex-start">
    ${coverHtml(s)}
    <div style="flex:1;min-width:220px">
      <h1 style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${esc(s.name)} ${statusBadge(s)}</h1>
      <p class="muted small">${esc(s.game)} · ${esc(s.template_name)} ${esc(s.version)} · ${esc(s.node_name || 'sem máquina')}${s.region ? ' · ' + esc(s.region) : ''}</p>
      <span class="small muted">IP para entrar${s.playit?.address || s.effective_address?.includes('ply.gg') ? ' (playit)' : ''}:</span>
      <span class="addr" style="font-size:16px;font-weight:700">${esc(addr)}
        <button class="copy-btn" id="copy-addr" title="Copiar endereço">${I.copy}</button></span>
      ${s.status === 'instalando' ? `<div class="progress" style="margin-top:10px;max-width:420px"><i style="width:${s.install_progress || 0}%"></i></div>
        <p class="small muted">Instalando… ${s.install_progress || 0}%</p>` : ''}
      ${s.status === 'na_fila' ? `<p class="small" style="color:#fcd34d">Na fila de inicialização (posição ${s.queue_position || '—'}). Estimativa depende de quem sair ou do desligamento por inatividade dos outros.</p>` : ''}
      ${s.error ? `<p class="small" style="color:#fca5a5">${esc(s.error)}</p>` : ''}
    </div>
    <div class="row">
      ${s.status === 'online'
        ? `<button class="btn" data-spower="restart">${I.restart} Reiniciar</button>
           <button class="btn danger" data-spower="stop">${I.stop} Parar</button>
           <button class="btn ghost" data-spower="kill" title="Encerra sem salvar">Forçar</button>`
        : `<button class="btn primary" data-spower="start" ${['instalando', 'iniciando', 'parando'].includes(s.status) ? 'disabled' : ''}>${I.play} Iniciar</button>`}
      <button class="btn" id="share-server">Compartilhar</button>
    </div></div>`;
}
function bindServerHeader() {
  const s = currentServer;
  const cp = $('#copy-addr'); if (cp) cp.onclick = () => copyText(serverAddress(s));
  const sh = $('#share-server'); if (sh) sh.onclick = () => go('server', s.id, 'permissoes');
  $$('[data-spower]').forEach(b => b.onclick = async () => {
    if (b.dataset.spower === 'kill' &&
      !await confirmModal('Encerrar à força', 'O servidor fecha sem salvar. O mundo pode voltar ao último salvamento.', 'Encerrar à força')) return;
    b.disabled = true;
    try {
      const r = await api(`/api/servers/${s.id}/power`, { method: 'POST', body: { action: b.dataset.spower } });
      refreshServerHeader(r.server);
      if (r.server.status === 'na_fila') toast(`Na fila, posição ${r.server.queue_position}.`);
    } catch (e) { toast(e.message, true); b.disabled = false; }
  });
}
async function viewServer() {
  const [{ server, role }, { nodes }] = await Promise.all([
    api(`/api/servers/${state.serverId}`), api('/api/nodes')]);
  state.nodes = nodes; currentServer = server;
  renderLayout(`<button class="btn ghost small" id="back" style="margin-bottom:14px">← Servidores</button>
    <div id="server-header">${serverHeaderHtml(server)}</div>
    <nav class="tabs">${TABS.map(([id, label]) =>
      `<button class="tab ${state.tab === id ? 'active' : ''}" data-tab="${id}">${label}</button>`).join('')}</nav>
    <section id="tab-body"><p class="muted">Carregando…</p></section>`);
  $('#back').onclick = () => go('servers');
  bindServerHeader();
  $$('[data-tab]').forEach(b => b.onclick = () => go('server', state.serverId, b.dataset.tab));
  const renderers = { visao: tabOverview, console: tabConsole, arquivos: tabFiles, jogadores: tabPlayers,
    plugins: () => tabStore('plugin'), mods: () => tabStore('mod'), modpacks: () => tabStore('modpack'),
    mundos: tabWorlds, backups: tabBackups, agendamentos: tabSchedules, rede: tabNetwork,
    permissoes: tabMembers, config: tabConfig };
  await (renderers[state.tab] || tabOverview)(server, role);
}
async function tabOverview(s) {
  const m = await api(`/api/servers/${s.id}/metrics`);
  const latest = m.latest || {};
  $('#tab-body').innerHTML = `
    <section class="grid stats">
      <div class="card stat"><div class="label">${I.cpu} CPU</div><div class="value" id="live-cpu">${(latest.cpu || 0).toFixed(0)}%</div><div class="sub">limite ${s.cpu_percent}%</div></div>
      <div class="card stat"><div class="label">${I.ram} Memória</div><div class="value" id="live-ram">${fmtMb(latest.ram_mb || 0)}</div><div class="sub">de ${fmtMb(s.ram_mb)}</div></div>
      <div class="card stat"><div class="label">${I.disk} Disco</div><div class="value" id="live-disk">${fmtMb(latest.disk_mb || 0)}</div><div class="sub">de ${fmtMb(s.disk_mb)}</div></div>
      <div class="card stat"><div class="label">${I.users} Jogadores</div><div class="value" id="live-players">${s.players_online || 0}</div><div class="sub">de ${s.max_players}</div></div>
    </section>
    <section class="card" style="margin-bottom:16px"><h3>Memória nas últimas 24 h</h3>
      <canvas id="srv-chart" style="width:100%;height:160px"></canvas></section>
    <section class="card"><h3>Resumo</h3>
      <table><tbody>
      <tr><td class="muted">Software</td><td>${esc(s.template_name)} ${esc(s.version)} <span class="badge">${esc(s.template_status)}</span></td></tr>
      <tr><td class="muted">Hospedagem</td><td>${esc(s.node_name || 'aguardando máquina')}${s.region ? ' · ' + esc(s.region) : ''}</td></tr>
      <tr><td class="muted">Endereço</td><td class="mono">${esc(serverAddress(s))} (${esc(s.protocol)})</td></tr>
      <tr><td class="muted">Desligamento por inatividade</td><td>${s.idle_minutes ? s.idle_minutes + ' min sem jogadores (salva antes)' : 'desativado'}</td></tr>
      <tr><td class="muted">Criado em</td><td>${fmtDate(s.created_at)}</td></tr>
      </tbody></table></section>`;
  drawChart($('#srv-chart'), m.metrics.map(x => x.ram_mb));
}
function updateLiveMetrics(d) {
  const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
  set('#live-cpu', (d.cpu || 0).toFixed(0) + '%');
  set('#live-ram', fmtMb(d.ram_mb || 0));
  set('#live-disk', fmtMb(d.disk_mb || 0));
  set('#live-players', d.players || 0);
}
function appendConsole(lines) {
  const box = $('#console-box');
  if (!box) return;
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  box.textContent += lines.join('\n') + '\n';
  if (nearBottom) box.scrollTop = box.scrollHeight;
}
async function tabConsole(s) {
  $('#tab-body').innerHTML = `<div class="console" id="console-box">Carregando console…</div>
    <form class="console-input" id="console-form">
      <input id="console-cmd" placeholder="Digite um comando do servidor (ex.: say Olá, list, op SeuNome)" autocomplete="off">
      <button class="btn primary">Enviar</button></form>
    <p class="small muted" style="margin-top:8px">Console em tempo real via WebSocket. Comandos vão direto para o processo do jogo.</p>`;
  try {
    const { lines } = await api(`/api/servers/${s.id}/console`);
    const box = $('#console-box');
    box.textContent = lines.join('\n') + (lines.length ? '\n' : 'Sem saída ainda. Inicie o servidor.\n');
    box.scrollTop = box.scrollHeight;
  } catch (e) { $('#console-box').textContent = e.message; }
  $('#console-form').onsubmit = async e => {
    e.preventDefault();
    const input = $('#console-cmd');
    const command = input.value.trim();
    if (!command) return;
    input.value = '';
    try { await api(`/api/servers/${s.id}/console`, { method: 'POST', body: { command } }); }
    catch (err) { toast(err.message, true); }
  };
}
let filePath = '';
async function tabFiles(s) {
  $('#tab-body').innerHTML = `<div id="files-root"><p class="muted">Carregando arquivos…</p></div>`;
  await renderFiles(s);
}
async function renderFiles(s) {
  const root = $('#files-root'); if (!root) return;
  let data;
  try { data = await api(`/api/servers/${s.id}/files?path=${encodeURIComponent(filePath)}`); }
  catch (e) { root.innerHTML = `<div class="card empty">${esc(e.message)}</div>`; return; }
  const items = data.items || data.files || [];
  const crumbs = filePath.split('/').filter(Boolean);
  root.innerHTML = `
    <div class="crumbs"><button data-crumb="">raiz</button>
      ${crumbs.map((c, i) => `<span class="muted">/</span><button data-crumb="${esc(crumbs.slice(0, i + 1).join('/'))}">${esc(c)}</button>`).join('')}
      <div class="spacer"></div>
      <button class="btn small" id="f-mkdir">Nova pasta</button>
      <label class="btn small" style="margin:0;color:var(--text)">Enviar arquivo<input type="file" id="f-upload" hidden></label>
    </div>
    <div class="dropzone" id="f-drop" style="margin-bottom:14px">Arraste arquivos para cá para enviar (mundos, plugins, configs)</div>
    <div class="card" style="padding:6px 18px"><table><thead><tr><th>Nome</th><th>Tamanho</th><th>Modificado</th><th></th></tr></thead>
    <tbody>${items.map(it => {
      const p = filePath ? `${filePath}/${it.name}` : it.name;
      return `<tr><td><span class="file-name">${it.dir ? I.folder : I.file}
        ${it.dir ? `<a href="#" data-dir="${esc(p)}">${esc(it.name)}</a>` : esc(it.name)}</span></td>
        <td class="muted">${it.dir ? '—' : fmtMb(it.size / 1048576)}</td>
        <td class="muted">${it.modified ? fmtDate(it.modified) : '—'}</td>
        <td><div class="row" style="justify-content:flex-end">
          ${!it.dir && /\.(txt|properties|yml|yaml|json|toml|cfg|conf|log|md)$/i.test(it.name)
            ? `<button class="btn small" data-edit="${esc(p)}">Editar</button>` : ''}
          ${!it.dir ? `<a class="btn small" href="/api/servers/${s.id}/files/download?path=${encodeURIComponent(p)}">${I.download}</a>` : ''}
          ${it.dir ? `<button class="btn small" data-zip="${esc(p)}">ZIP</button>` : ''}
          ${/\.zip$/i.test(it.name) ? `<button class="btn small" data-unzip="${esc(p)}">Extrair</button>` : ''}
          <button class="btn small" data-rename="${esc(p)}">Renomear</button>
          <button class="btn small danger" data-del="${esc(p)}">${I.trash}</button>
        </div></td></tr>`;
    }).join('') || '<tr><td colspan="4" class="muted">Pasta vazia.</td></tr>'}</tbody></table></div>`;
  $$('[data-crumb]', root).forEach(b => b.onclick = () => { filePath = b.dataset.crumb; renderFiles(s); });
  $$('[data-dir]', root).forEach(a => a.onclick = e => { e.preventDefault(); filePath = a.dataset.dir; renderFiles(s); });
  const upload = async file => {
    toast(`Enviando ${file.name}…`);
    try {
      await api(`/api/servers/${s.id}/files/upload?path=${encodeURIComponent(filePath)}&name=${encodeURIComponent(file.name)}`,
        { method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream' } });
      toast('Arquivo enviado.'); renderFiles(s);
    } catch (e) { toast(e.message, true); }
  };
  $('#f-upload').onchange = e => { if (e.target.files[0]) upload(e.target.files[0]); };
  const dz = $('#f-drop');
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
  dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over');
    [...e.dataTransfer.files].forEach(upload); };
  $('#f-mkdir').onclick = async () => {
    const name = prompt('Nome da pasta:'); if (!name) return;
    await api(`/api/servers/${s.id}/files/mkdir`, { method: 'POST',
      body: { path: filePath ? `${filePath}/${name}` : name } }).catch(e => toast(e.message, true));
    renderFiles(s);
  };
  $$('[data-edit]', root).forEach(b => b.onclick = () => editFile(s, b.dataset.edit));
  $$('[data-zip]', root).forEach(b => b.onclick = async () => {
    await api(`/api/servers/${s.id}/files/compress`, { method: 'POST', body: { path: b.dataset.zip } })
      .then(() => { toast('ZIP criado.'); renderFiles(s); }).catch(e => toast(e.message, true));
  });
  $$('[data-unzip]', root).forEach(b => b.onclick = async () => {
    await api(`/api/servers/${s.id}/files/extract`, { method: 'POST', body: { path: b.dataset.unzip } })
      .then(() => { toast('Extraído.'); renderFiles(s); }).catch(e => toast(e.message, true));
  });
  $$('[data-rename]', root).forEach(b => b.onclick = async () => {
    const name = prompt('Novo nome:', b.dataset.rename.split('/').pop()); if (!name) return;
    const dir = b.dataset.rename.split('/').slice(0, -1).join('/');
    await api(`/api/servers/${s.id}/files/rename`, { method: 'POST',
      body: { from: b.dataset.rename, to: dir ? `${dir}/${name}` : name } })
      .catch(e => toast(e.message, true));
    renderFiles(s);
  });
  $$('[data-del]', root).forEach(b => b.onclick = async () => {
    if (!await confirmModal('Excluir', `Excluir <strong>${esc(b.dataset.del)}</strong> para sempre?`, 'Excluir')) return;
    await api(`/api/servers/${s.id}/files/delete`, { method: 'POST', body: { path: b.dataset.del } })
      .catch(e => toast(e.message, true));
    renderFiles(s);
  });
}
async function editFile(s, path) {
  let data;
  try { data = await api(`/api/servers/${s.id}/files/content?path=${encodeURIComponent(path)}`); }
  catch (e) { return toast(e.message, true); }
  const root = $('#drawer-root');
  root.innerHTML = `<div class="overlay open"></div><div class="modal"><div class="box" style="max-width:860px">
    <div class="row"><h2 style="margin:0" class="mono">${esc(path)}</h2><div class="spacer"></div>
    <button class="btn ghost small" id="ed-close">${I.x}</button></div>
    <p class="small muted" style="margin:8px 0">JSON, YAML, TOML e properties. Salvar não reinicia o servidor.</p>
    <textarea class="editor" id="ed-content" spellcheck="false">${esc(data.content ?? data.data ?? '')}</textarea>
    <div class="row" style="justify-content:flex-end;margin-top:14px">
      <button class="btn ghost" id="ed-cancel">Cancelar</button>
      <button class="btn primary" id="ed-save">Salvar</button></div></div></div>`;
  const close = () => root.innerHTML = '';
  $('#ed-close').onclick = close; $('#ed-cancel').onclick = close;
  $('#ed-save').onclick = async () => {
    const content = $('#ed-content').value;
    if (path.endsWith('.json')) { try { JSON.parse(content); }
      catch { return toast('JSON inválido: corrija antes de salvar.', true); } }
    try { await api(`/api/servers/${s.id}/files/content`, { method: 'PUT', body: { path, content } });
      toast('Arquivo salvo.'); close(); }
    catch (e) { toast(e.message, true); }
  };
}
async function tabPlayers(s) {
  const p = await api(`/api/servers/${s.id}/players`);
  $('#tab-body').innerHTML = `<section class="card"><h2>Jogadores online: ${p.online}</h2>
    ${p.names?.length ? `<div class="row">${p.names.map(n => `<span class="badge purple">${esc(n)}</span>`).join('')}</div>`
      : '<p class="muted">Ninguém conectado agora (ou o jogo não expõe a lista).</p>'}
    ${p.note ? `<p class="small muted" style="margin-top:10px">${esc(p.note)}</p>` : ''}
    <p class="small muted" style="margin-top:10px">Fonte: ${esc(p.source || 'console')}. Para gerenciar (op, kick, ban), use o Console.</p></section>`;
}

async function tabStore(kind) {
  const s = currentServer;
  const titles = { plugin: 'Plugins', mod: 'Mods', modpack: 'Modpacks' };
  const { content } = await api(`/api/servers/${s.id}/content`);
  $('#tab-body').innerHTML = `
    <section class="card" style="margin-bottom:16px"><h2>Instalados pelo NexaHost</h2>
      ${content.length ? content.map(c => `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
        <div style="flex:1"><strong>${esc(c.name)}</strong> <span class="badge">${esc(c.source)}</span>
        <div class="small muted mono">${esc(c.file)} · versão ${esc(c.version)}</div></div>
        <button class="btn small danger" data-uninstall="${c.id}">Desinstalar</button></div>`).join('')
        : '<p class="muted small">Nada instalado pela loja ainda. Arquivos enviados manualmente aparecem na aba Arquivos.</p>'}
    </section>
    <section class="card"><h2>Loja de ${titles[kind].toLowerCase()}</h2>
      <form id="store-form" class="row" style="margin-bottom:16px">
        <select id="store-source" style="width:auto">
          <option value="modrinth">Modrinth</option><option value="hangar">Hangar (PaperMC)</option>
          <option value="curseforge">CurseForge ${state.status.curseforge ? '' : '(exige chave)'}</option>
        </select>
        <input id="store-q" placeholder="Buscar ${titles[kind].toLowerCase()}…" style="flex:1;min-width:180px">
        <button class="btn primary">Buscar</button></form>
      <p class="small muted" style="margin-bottom:14px">Compatibilidade filtrada pela versão do servidor (${esc(s.version)}). Dependências obrigatórias do Modrinth são instaladas junto. Steam Workshop exige chave da Steam e jogo compatível — não incluído nesta versão.</p>
      <div id="store-results"><p class="muted">Busque para ver resultados reais das lojas.</p></div>
    </section>`;
  $$('[data-uninstall]').forEach(b => b.onclick = async () => {
    await api(`/api/servers/${s.id}/content/${b.dataset.uninstall}`, { method: 'DELETE' })
      .then(() => { toast('Desinstalado. Reinicie para aplicar.'); go('server', s.id, state.tab); })
      .catch(e => toast(e.message, true));
  });
  $('#store-form').onsubmit = async e => {
    e.preventDefault();
    const source = $('#store-source').value, q = $('#store-q').value;
    const box = $('#store-results');
    box.innerHTML = '<p class="muted"><span class="spin"></span> Buscando…</p>';
    try {
      const type = kind === 'modpack' ? 'modpack' : kind;
      const { results } = await api(`/api/store/search?source=${source}&q=${encodeURIComponent(q)}&type=${type}&gameVersion=${s.version === 'latest' ? '' : encodeURIComponent(s.version)}`);
      box.innerHTML = results.length ? `<div class="store-grid">${results.map(r => `
        <article class="store-card">
          <div class="row">${r.icon ? `<img src="${esc(r.icon)}" alt="" loading="lazy">` : ''}
            <div style="flex:1;min-width:0"><strong>${esc(r.name)}</strong>
            <div class="small muted">${(r.downloads || 0).toLocaleString('pt-BR')} downloads</div></div></div>
          <p class="desc">${esc(r.description || '')}</p>
          <div class="row">${(r.categories || []).slice(0, 3).map(c => `<span class="badge">${esc(c)}</span>`).join('')}</div>
          <button class="btn primary small" data-install="${esc(r.id)}" data-name="${esc(r.name)}" data-source="${source}">Instalar</button>
        </article>`).join('')}</div>` : '<p class="muted">Nada encontrado para essa busca/versão.</p>';
      $$('[data-install]', box).forEach(b => b.onclick = async () => {
        b.disabled = true; b.innerHTML = '<span class="spin"></span> Instalando…';
        try {
          const r = await api(`/api/servers/${s.id}/content/install`, { method: 'POST', body: {
            source: b.dataset.source, projectId: b.dataset.install, name: b.dataset.name, kind } });
          toast(`Instalado (versão ${r.version}${r.dependencies ? `, +${r.dependencies} dependência(s)` : ''}). Reinicie o servidor.`);
          go('server', s.id, state.tab);
        } catch (err) { toast(err.message, true); b.disabled = false; b.textContent = 'Instalar'; }
      });
    } catch (err) { box.innerHTML = `<p style="color:#fca5a5">${esc(err.message)}</p>`; }
  };
}
async function tabWorlds(s) {
  let items = [];
  try { items = (await api(`/api/servers/${s.id}/files?path=`)).items || []; } catch { /* offline */ }
  const worlds = items.filter(i => i.dir && /world|mundo/i.test(i.name));
  $('#tab-body').innerHTML = `<section class="card" style="margin-bottom:16px"><h2>Mundos</h2>
    ${worlds.length ? worlds.map(w => `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
      <span class="file-name">${I.folder} ${esc(w.name)}</span><div class="spacer"></div>
      <button class="btn small" id="world-backup">Backup agora</button></div>`).join('')
      : '<p class="muted small">Nenhuma pasta de mundo detectada ainda — o mundo nasce na primeira abertura do servidor.</p>'}
    </section>
    <section class="card"><h2>Importar mundo existente</h2>
      <p class="muted small" style="margin-bottom:12px">Envie o ZIP do mundo; depois extraia na aba Arquivos e ajuste o nome da pasta (ex.: <span class="mono">world</span>) nas configurações do jogo. Faça backup antes de substituir.</p>
      <label class="btn primary" style="color:#fff">Enviar ZIP do mundo<input type="file" id="world-upload" accept=".zip" hidden></label>
    </section>`;
  const wb = $('#world-backup');
  if (wb) wb.onclick = () => go('server', s.id, 'backups');
  $('#world-upload').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    toast(`Enviando ${file.name}…`);
    try {
      await api(`/api/servers/${s.id}/files/upload?name=${encodeURIComponent(file.name)}`,
        { method: 'POST', body: file, headers: { 'content-type': 'application/octet-stream' } });
      toast('Mundo enviado. Extraia na aba Arquivos.');
      filePath = ''; go('server', s.id, 'arquivos');
    } catch (err) { toast(err.message, true); }
  };
}
async function tabBackups(s) {
  const { backups } = await api(`/api/servers/${s.id}/backups`);
  $('#tab-body').innerHTML = `<section class="card">
    <div class="row"><h2 style="margin:0">Backups</h2><div class="spacer"></div>
      <button class="btn primary" id="bk-create">${I.plus} Criar backup</button></div>
    <p class="muted small" style="margin:10px 0 14px">O mundo é salvo antes de compactar e o ZIP fica guardado no painel — se a máquina sumir, o backup continua aqui e pode ser restaurado em outra.</p>
    ${backups.length ? `<table><thead><tr><th>Nome</th><th>Tamanho</th><th>Onde</th><th>Data</th><th></th></tr></thead>
      <tbody>${backups.map(b => `<tr><td>${esc(b.name)}</td>
        <td>${b.size_bytes ? fmtMb(b.size_bytes / 1048576) : 'enviando…'}</td>
        <td>${b.location === 'falix' ? 'Falix' : 'Painel NexaHost'}</td><td>${fmtDate(b.created_at)}</td>
        <td><div class="row" style="justify-content:flex-end">
          <a class="btn small" href="/api/servers/${s.id}/backups/${b.id}/download">${I.download} Baixar</a>
          <button class="btn small" data-bk-restore="${b.id}">Restaurar</button>
          <button class="btn small danger" data-bk-del="${b.id}">${I.trash}</button></div></td></tr>`).join('')}</tbody></table>`
      : '<p class="muted">Nenhum backup ainda.</p>'}
    </section>`;
  $('#bk-create').onclick = async () => {
    const name = prompt('Nome do backup:', `Backup ${new Date().toLocaleDateString('pt-BR')}`);
    if (name === null) return;
    try { await api(`/api/servers/${s.id}/backups`, { method: 'POST', body: { name } });
      toast('Backup iniciado — acompanhe no console.'); setTimeout(() => go('server', s.id, 'backups'), 2500); }
    catch (e) { toast(e.message, true); }
  };
  $$('[data-bk-restore]').forEach(b => b.onclick = async () => {
    if (!await confirmModal('Restaurar backup', 'O servidor para e os arquivos são substituídos pelos do backup.', 'Restaurar')) return;
    try { await api(`/api/servers/${s.id}/backups/${b.dataset.bkRestore}/restore`, { method: 'POST' });
      toast('Restauração iniciada.'); } catch (e) { toast(e.message, true); }
  });
  $$('[data-bk-del]').forEach(b => b.onclick = async () => {
    if (!await confirmModal('Excluir backup', 'Esta cópia será apagada do painel.', 'Excluir')) return;
    await api(`/api/servers/${s.id}/backups/${b.dataset.bkDel}`, { method: 'DELETE' });
    go('server', s.id, 'backups');
  });
}
async function tabSchedules(s) {
  const { schedules } = await api(`/api/servers/${s.id}/schedules`);
  const dayNames = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  $('#tab-body').innerHTML = `<section class="card" style="margin-bottom:16px"><h2>Agendamentos</h2>
    ${schedules.length ? schedules.map(x => `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
      <strong class="mono">${esc(x.time)}</strong><span class="badge">${{ start: 'iniciar', stop: 'parar', restart: 'reiniciar', backup: 'backup' }[x.action]}</span>
      <span class="muted small">${x.days.split('').map(d => dayNames[+d]).join(', ')}</span>
      <div class="spacer"></div><button class="btn small danger" data-sch-del="${x.id}">${I.trash}</button></div>`).join('')
      : '<p class="muted small">Nenhum agendamento. Ex.: reiniciar todo dia às 05:00 e backup às 04:30.</p>'}
    </section>
    <section class="card"><h2>Novo agendamento</h2>
      <form id="sch-form" class="row">
        <input type="time" name="time" required style="width:auto">
        <select name="action" style="width:auto"><option value="restart">Reiniciar</option>
          <option value="start">Iniciar</option><option value="stop">Parar</option><option value="backup">Backup</option></select>
        <span class="row small">${dayNames.map((d, i) => `<label style="color:var(--muted);margin:0">
          <input type="checkbox" name="day" value="${i}" checked style="width:auto"> ${d}</label>`).join('')}</span>
        <button class="btn primary">Adicionar</button></form></section>`;
  $$('[data-sch-del]').forEach(b => b.onclick = async () => {
    await api(`/api/servers/${s.id}/schedules/${b.dataset.schDel}`, { method: 'DELETE' });
    go('server', s.id, 'agendamentos');
  });
  $('#sch-form').onsubmit = async e => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try { await api(`/api/servers/${s.id}/schedules`, { method: 'POST', body: {
      time: fd.get('time'), action: fd.get('action'), days: fd.getAll('day').join('') } });
      go('server', s.id, 'agendamentos'); }
    catch (err) { toast(err.message, true); }
  };
}
async function tabNetwork(s) {
  const node = state.nodes.find(n => n.id === s.node_id);
  const pl = s.playit || (node ? { running: !!node.playit_running, status: node.playit_status,
    claimUrl: node.playit_claim_url, address: node.playit_address } : null);
  const addr = serverAddress(s);
  const hasAddr = !!s.effective_address;
  $('#tab-body').innerHTML = `<section class="card"><h2>Rede</h2>
    <p class="small muted" style="margin-bottom:6px">Endereço para os jogadores entrarem:</p>
    <p class="mono" style="font-size:1.35rem;font-weight:700;margin:0 0 12px">${esc(addr)}
      ${hasAddr ? `<button class="btn small primary" id="net-copy">${I.copy} Copiar endereço</button>` : ''}</p>
    ${playitHtml(pl)}
    <table><tbody>
      <tr><td class="muted">Porta local / protocolo</td><td>${s.port || '—'} / ${esc(s.protocol)}</td></tr>
      <tr><td class="muted">Hospedagem</td><td>${esc(s.node_name || '—')}${s.region ? ' · ' + esc(s.region) : ''}</td></tr>
    </tbody></table>
    <form id="net-manual" class="row" style="margin-top:16px">
      <div class="field" style="flex:1;min-width:220px;margin:0">
        <label>Endereço público manual (fallback, opcional)</label>
        <input name="public_address_manual" value="${esc(s.public_address_manual || '')}"
          placeholder="Ex.: meu-servidor.gl.at.ply.gg:25565"></div>
      <button class="btn">Salvar endereço</button>
    </form>
    <p class="small muted">Sem túnel ainda? Rode o setup do playit na máquina
      (<span class="mono">scripts/playit-setup.sh</span> do NexaNode), resgate o agente pelo
      link que aparece aqui e crie o túnel TCP p/ <span class="mono">127.0.0.1:${s.port || 25565}</span>
      em playit.gg → Tunnels. O endereço entra sozinho nesta tela.</p>
    <div class="row" style="margin-top:16px">
      <button class="btn" id="net-share">Copiar convite para amigos</button>
    </div></section>`;
  bindCopyButtons();
  const copyBtn = $('#net-copy');
  if (copyBtn) copyBtn.onclick = () => copyText(addr);
  $('#net-share').onclick = () => copyText(
    `Bora jogar? Servidor "${s.name}" (${s.template_name}) no NexaHost: ${addr}`, 'Convite copiado!');
  $('#net-manual').onsubmit = async e => {
    e.preventDefault();
    try {
      const r = await api(`/api/servers/${s.id}`, { method: 'PATCH',
        body: Object.fromEntries(new FormData(e.target)) });
      toast('Endereço manual salvo.'); go('server', s.id, 'rede');
      return r;
    } catch (err) { toast(err.message, true); }
  };
}
async function tabMembers(s, role) {
  const { owner, members } = await api(`/api/servers/${s.id}/members`);
  $('#tab-body').innerHTML = `<section class="card" style="margin-bottom:16px"><h2>Quem tem acesso</h2>
    <div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
      <div class="avatar">${esc((owner.name || '?')[0].toUpperCase())}</div>
      <div style="flex:1"><strong>${esc(owner.name)}</strong><div class="small muted">${esc(owner.email)}</div></div>
      <span class="badge purple">dono</span></div>
    ${members.map(m => `<div class="row" style="padding:9px 0;border-bottom:1px solid var(--border)">
      <div class="avatar">${esc((m.name || '?')[0].toUpperCase())}</div>
      <div style="flex:1"><strong>${esc(m.name)}</strong><div class="small muted">${esc(m.email)}</div></div>
      <span class="badge">${esc(m.role)}</span>
      ${role === 'dono' || role === 'admin' ? `<button class="btn small danger" data-member-del="${m.user_id}">Remover</button>` : ''}
    </div>`).join('')}
    </section>
    ${role === 'dono' || role === 'admin' ? `<section class="card"><h2>Compartilhar com um amigo</h2>
      <p class="muted small" style="margin-bottom:12px">A pessoa precisa ter conta no NexaHost com esse e-mail. <strong>Membro</strong> gerencia tudo; <strong>visualizador</strong> só olha.</p>
      <form id="member-form" class="row">
        <input name="email" type="email" placeholder="e-mail do amigo" required style="flex:1;min-width:200px">
        <select name="role" style="width:auto"><option value="membro">Membro</option><option value="visualizador">Visualizador</option></select>
        <button class="btn primary">Compartilhar</button></form></section>` : ''}`;
  $$('[data-member-del]').forEach(b => b.onclick = async () => {
    await api(`/api/servers/${s.id}/members/${b.dataset.memberDel}`, { method: 'DELETE' });
    go('server', s.id, 'permissoes');
  });
  const form = $('#member-form');
  if (form) form.onsubmit = async e => {
    e.preventDefault();
    try { await api(`/api/servers/${s.id}/members`, { method: 'POST',
      body: Object.fromEntries(new FormData(form)) });
      toast('Acesso compartilhado.'); go('server', s.id, 'permissoes'); }
    catch (err) { toast(err.message, true); }
  };
}
async function tabConfig(s, role) {
  $('#tab-body').innerHTML = `<section class="card" style="margin-bottom:16px"><h2>Configurações</h2>
    <form id="cfg-form">
      <div class="row">
        <div class="field" style="flex:2"><label>Nome</label><input name="name" value="${esc(s.name)}"></div>
        <div class="field" style="flex:1"><label>Versão do software</label><input name="version" value="${esc(s.version)}"></div>
      </div>
      <div class="row">
        <div class="field" style="flex:1"><label>RAM (MB)</label><input name="ram_mb" type="number" value="${s.ram_mb}" min="256"></div>
        <div class="field" style="flex:1"><label>CPU (%)</label><input name="cpu_percent" type="number" value="${s.cpu_percent}" min="10"></div>
        <div class="field" style="flex:1"><label>Disco (MB)</label><input name="disk_mb" type="number" value="${s.disk_mb}" min="512"></div>
        <div class="field" style="flex:1"><label>Jogadores</label><input name="max_players" type="number" value="${s.max_players}" min="1"></div>
        <div class="field" style="flex:1"><label>Desligar sem jogadores (min)</label><input name="idle_minutes" type="number" value="${s.idle_minutes}" min="0"></div>
      </div>
      ${s.game === 'Terraria' ? `<h3 style="margin:14px 0 8px">Mundo do Terraria</h3>${terrariaWorldFields('cfg', s)}
        <p class="small muted">Opções valem para o <strong>próximo mundo gerado</strong>. Se já existe um mundo, ele <strong>não</strong> muda nem é apagado automaticamente: para aplicar, apague o mundo atual (aba Arquivos, pasta <span class="mono">worlds</span>) e reinicie o servidor. Semente vazia gera uma aleatória nova.</p>` : ''}
      <p class="small muted">Mudanças de RAM/CPU valem na próxima inicialização. Trocar a versão exige reinstalar.</p>
      <button class="btn primary" style="margin-top:12px">Salvar</button>
    </form></section>
    <section class="card"><h2>Zona de perigo</h2>
      <div class="row">
        <button class="btn" id="cfg-reinstall">Reinstalar software</button>
        ${role === 'dono' || role === 'admin' ? '<button class="btn danger" id="cfg-delete">Excluir servidor</button>' : ''}
      </div>
      <p class="small muted" style="margin-top:10px">Reinstalar baixa o software de novo sem apagar o mundo. Excluir apaga o servidor e os arquivos da máquina (backups do painel também).</p>
    </section>`;
  $('#cfg-form').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    for (const k of ['ram_mb', 'cpu_percent', 'disk_mb', 'max_players', 'idle_minutes', 'world_size', 'world_evil', 'world_difficulty']) if (fd[k] !== undefined) fd[k] = +fd[k];
    try { const r = await api(`/api/servers/${s.id}`, { method: 'PATCH', body: fd });
      currentServer = r.server; refreshServerHeader(r.server); toast('Configurações salvas.'); }
    catch (err) { toast(err.message, true); }
  };
  $('#cfg-reinstall').onclick = async () => {
    if (!await confirmModal('Reinstalar', 'O software será baixado de novo. O mundo e os arquivos ficam.', 'Reinstalar')) return;
    try { await api(`/api/servers/${s.id}/reinstall`, { method: 'POST' });
      toast('Reinstalação iniciada.'); go('server', s.id, 'console'); }
    catch (e) { toast(e.message, true); }
  };
  const del = $('#cfg-delete');
  if (del) del.onclick = async () => {
    if (!await confirmModal('Excluir servidor', `Excluir <strong>${esc(s.name)}</strong> e todos os arquivos? Faça backup antes se quiser guardar o mundo.`, 'Excluir para sempre')) return;
    try { await api(`/api/servers/${s.id}`, { method: 'DELETE' });
      toast('Servidor excluído.'); go('servers'); }
    catch (e) { toast(e.message, true); }
  };
}

/* ---------------- boot ---------------- */
async function boot() {
  const [{ templates }, { nodes }, prov] = await Promise.all([
    api('/api/templates'), api('/api/nodes'), api('/api/providers')]);
  state.templates = templates; state.nodes = nodes;
  state.providers = prov.providers; state.falix = prov.falixConnected;
  connectWS();
  go('dashboard');
}
(async function init() {
  try { state.status = await api('/api/status'); } catch { state.status = {}; }
  try {
    const { user } = await api('/api/me');
    state.user = user;
    await boot();
  } catch { renderAuth('login'); }
})();
