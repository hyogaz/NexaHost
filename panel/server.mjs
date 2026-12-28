// NexaHost 0.1.0 — Genesis · Backend do painel
// Node.js sem dependências: node:http + node:sqlite + WebSocket próprio.
// Roda em host gratuito pequeno e serve um frontend leve (HD 3000).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
fs.mkdirSync(path.join(DATA, 'backups'), { recursive: true });
const PORT = +(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SECRET = process.env.PANEL_SECRET || '';
if (!SECRET && process.env.NODE_ENV === 'production')
  console.warn('[nexahost] AVISO: defina PANEL_SECRET (cifra as chaves de integração).');
const ALLOW_REG = process.env.ALLOW_REGISTRATION !== 'false';
const VERSION = '0.2.0';
// Limite duro definido pelo Senhor (2026-12-28): no máximo 5 servidores
// por máquina parceira. Imposto no painel e também no NexaNode.
const MAX_SERVERS_PER_NODE = 5;

const catalog = JSON.parse(fs.readFileSync(
  process.env.CATALOG_PATH || path.join(ROOT, '..', 'templates', 'catalog.json'), 'utf8'));
const templates = new Map(catalog.templates.map(t => [t.id, t]));

// ---------------------------------------------------------------- banco
const db = new DatabaseSync(path.join(DATA, 'nexahost.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,name TEXT NOT NULL,
 pass_hash TEXT,role TEXT NOT NULL DEFAULT 'user',ram_limit_mb INTEGER NOT NULL DEFAULT 4096,
 server_limit INTEGER NOT NULL DEFAULT 3,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL,expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS oauth(provider TEXT NOT NULL,provider_id TEXT NOT NULL,user_id TEXT NOT NULL,
 PRIMARY KEY(provider,provider_id));
CREATE TABLE IF NOT EXISTS integrations(user_id TEXT NOT NULL,provider TEXT NOT NULL,secret_enc TEXT NOT NULL,
 meta TEXT NOT NULL DEFAULT '{}',created_at INTEGER NOT NULL,PRIMARY KEY(user_id,provider));
CREATE TABLE IF NOT EXISTS nodes(id TEXT PRIMARY KEY,name TEXT NOT NULL,token_hash TEXT NOT NULL,
 region TEXT NOT NULL DEFAULT '',provider TEXT NOT NULL DEFAULT 'parceiro',arch TEXT DEFAULT '',
 cpu_cores INTEGER DEFAULT 0,ram_total_mb INTEGER DEFAULT 0,disk_total_mb INTEGER DEFAULT 0,
 port_start INTEGER NOT NULL DEFAULT 25565,port_end INTEGER NOT NULL DEFAULT 25665,
 overcommit REAL NOT NULL DEFAULT 1.0,public_address TEXT DEFAULT '',playit INTEGER DEFAULT 0,
 limits_mode TEXT DEFAULT '',last_seen INTEGER DEFAULT 0,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS servers(id TEXT PRIMARY KEY,owner_id TEXT NOT NULL,name TEXT NOT NULL,
 template_id TEXT NOT NULL,version TEXT NOT NULL DEFAULT 'latest',status TEXT NOT NULL DEFAULT 'offline',
 host_kind TEXT NOT NULL DEFAULT 'nexanode',node_id TEXT,external_id TEXT,ram_mb INTEGER NOT NULL DEFAULT 1024,
 cpu_percent INTEGER NOT NULL DEFAULT 100,disk_mb INTEGER NOT NULL DEFAULT 5120,max_players INTEGER NOT NULL DEFAULT 20,world_size INTEGER NOT NULL DEFAULT 3,
 port INTEGER,address TEXT DEFAULT '',region TEXT DEFAULT '',idle_minutes INTEGER NOT NULL DEFAULT 10,
 install_progress INTEGER DEFAULT 0,error TEXT DEFAULT '',players_online INTEGER DEFAULT 0,
 last_players_at INTEGER DEFAULT 0,queue_since INTEGER DEFAULT 0,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(server_id TEXT NOT NULL,user_id TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'membro',
 PRIMARY KEY(server_id,user_id));
CREATE TABLE IF NOT EXISTS commands(id TEXT PRIMARY KEY,node_id TEXT NOT NULL,server_id TEXT,type TEXT NOT NULL,
 payload TEXT NOT NULL DEFAULT '{}',status TEXT NOT NULL DEFAULT 'pendente',result TEXT DEFAULT '',
 created_at INTEGER NOT NULL,done_at INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS console_lines(id INTEGER PRIMARY KEY AUTOINCREMENT,server_id TEXT NOT NULL,
 ts INTEGER NOT NULL,line TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS metrics(id INTEGER PRIMARY KEY AUTOINCREMENT,server_id TEXT,node_id TEXT,
 ts INTEGER NOT NULL,cpu REAL DEFAULT 0,ram_mb REAL DEFAULT 0,disk_mb REAL DEFAULT 0,players INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS backups(id TEXT PRIMARY KEY,server_id TEXT NOT NULL,name TEXT NOT NULL,
 size_bytes INTEGER DEFAULT 0,location TEXT NOT NULL DEFAULT 'painel',file TEXT DEFAULT '',created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS schedules(id TEXT PRIMARY KEY,server_id TEXT NOT NULL,time TEXT NOT NULL,
 days TEXT NOT NULL DEFAULT '0123456',action TEXT NOT NULL,enabled INTEGER NOT NULL DEFAULT 1,last_run TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS content(id TEXT PRIMARY KEY,server_id TEXT NOT NULL,source TEXT NOT NULL,
 project_id TEXT NOT NULL,name TEXT NOT NULL,version TEXT DEFAULT '',file TEXT DEFAULT '',created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS activity(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id TEXT,server_id TEXT,
 ts INTEGER NOT NULL,action TEXT NOT NULL,detail TEXT DEFAULT '');
CREATE TABLE IF NOT EXISTS providers(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL,
 region TEXT DEFAULT '',notes TEXT DEFAULT '',enabled INTEGER NOT NULL DEFAULT 1,created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS template_state(template_id TEXT PRIMARY KEY,enabled INTEGER NOT NULL DEFAULT 1);
CREATE INDEX IF NOT EXISTS idx_console_server ON console_lines(server_id,id);`);
// migração idempotente (bancos da Genesis 0.1.0)
try { db.exec('ALTER TABLE servers ADD COLUMN external_job TEXT'); } catch {}
try { db.exec('ALTER TABLE nodes ADD COLUMN max_servers INTEGER NOT NULL DEFAULT 5'); } catch {}
try { db.exec('ALTER TABLE backups ADD COLUMN external_id TEXT'); } catch {}
try { db.exec('ALTER TABLE servers ADD COLUMN world_size INTEGER NOT NULL DEFAULT 3'); } catch {}
// playit: estado reportado pelo NexaNode (nunca o secret do agente)
for (const col of ['playit_running INTEGER DEFAULT 0', "playit_status TEXT DEFAULT ''",
  "playit_claim_url TEXT DEFAULT ''", "playit_address TEXT DEFAULT ''"])
  try { db.exec(`ALTER TABLE nodes ADD COLUMN ${col}`); } catch {}
try { db.exec("ALTER TABLE servers ADD COLUMN public_address_manual TEXT DEFAULT ''"); } catch {}
// Terraria: opções do mundo (padrões do Senhor: grande, semente aleatória
// gerada, Corrupção, Clássico). evil: 0=aleatório, 1=Corrupção, 2=Carmesim.
for (const col of ["world_seed TEXT DEFAULT ''", 'world_evil INTEGER NOT NULL DEFAULT 1',
  'world_difficulty INTEGER NOT NULL DEFAULT 0'])
  try { db.exec(`ALTER TABLE servers ADD COLUMN ${col}`); } catch {}
db.exec(`
CREATE INDEX IF NOT EXISTS idx_metrics_server ON metrics(server_id,ts);
CREATE INDEX IF NOT EXISTS idx_commands_node ON commands(node_id,status);`);

const now = () => Date.now();
const uid = () => crypto.randomUUID();
const sha = s => crypto.createHash('sha256').update(s).digest('hex');
const q = (sql, ...a) => db.prepare(sql).get(...a);
const qa = (sql, ...a) => db.prepare(sql).all(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);

function hashPass(p) {
  const salt = crypto.randomBytes(16).toString('hex');
  return salt + ':' + crypto.scryptSync(p, salt, 64).toString('hex');
}
function checkPass(p, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const calc = crypto.scryptSync(p, salt, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(h, 'hex'));
}
const encKey = crypto.createHash('sha256').update(SECRET || 'nexahost-dev-secret-troque').digest();
function encryptSecret(s) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', encKey, iv);
  const enc = Buffer.concat([c.update(s, 'utf8'), c.final()]);
  return [iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}
function decryptSecret(s) {
  const [iv, tag, enc] = s.split('.').map(x => Buffer.from(x, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', encKey, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
function logActivity(userId, serverId, action, detail = '') {
  run('INSERT INTO activity(user_id,server_id,ts,action,detail) VALUES(?,?,?,?,?)',
    userId, serverId, now(), action, detail);
}

// ---------------------------------------------------------------- websocket
const wsClients = new Set();
function wsSend(client, obj) {
  if (client.socket.destroyed) return;
  const data = Buffer.from(JSON.stringify(obj));
  let head;
  if (data.length < 126) head = Buffer.from([0x81, data.length]);
  else if (data.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(data.length, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
  client.socket.write(Buffer.concat([head, data]));
}
function broadcast(event, data, serverId = null) {
  let allowed = null;
  if (serverId) {
    const s = q('SELECT owner_id FROM servers WHERE id=?', serverId);
    if (!s) return;
    allowed = new Set([s.owner_id, ...qa('SELECT user_id FROM members WHERE server_id=?', serverId).map(m => m.user_id)]);
  }
  for (const c of wsClients)
    if (!allowed || allowed.has(c.userId) || c.role === 'admin') wsSend(c, { event, data });
}

// ---------------------------------------------------------------- helpers http
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}
const err = (res, code, msg) => json(res, code, { error: msg });
function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('corpo muito grande')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  const b = await readBody(req);
  if (!b.length) return {};
  return JSON.parse(b.toString('utf8'));
}
function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || '').split(';')) {
    const i = part.indexOf('='); if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function currentUser(req) {
  const token = cookies(req).nexa_session;
  if (!token) return null;
  const s = q('SELECT user_id,expires FROM sessions WHERE token_hash=?', sha(token));
  if (!s || s.expires < now()) return null;
  return q('SELECT id,email,name,role,ram_limit_mb,server_limit,created_at FROM users WHERE id=?', s.user_id) || null;
}
function makeSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  run('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', sha(token), userId, now() + 30 * 864e5);
  const secure = PUBLIC_URL.startsWith('https') ? '; Secure' : '';
  res.setHeader('set-cookie', `nexa_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${30 * 86400}${secure}`);
}
const loginAttempts = new Map();
function rateLimited(key) {
  const t = now(); const arr = (loginAttempts.get(key) || []).filter(x => t - x < 600000);
  arr.push(t); loginAttempts.set(key, arr);
  return arr.length > 12;
}
function serverAccess(user, serverId) {
  const s = q('SELECT * FROM servers WHERE id=?', serverId);
  if (!s) return null;
  if (user.role === 'admin' || s.owner_id === user.id) return { server: s, role: s.owner_id === user.id ? 'dono' : 'admin' };
  const m = q('SELECT role FROM members WHERE server_id=? AND user_id=?', serverId, user.id);
  return m ? { server: s, role: m.role } : null;
}
// playit: só aceita claim/endereço nos formatos reais; nada inventado,
// nenhum secret do agente passa por aqui.
const playitClaimOf = v => /^https:\/\/playit\.gg\/claim\/[A-Za-z0-9-]+$/.test(String(v || '')) ? String(v) : '';
const playitAddressOf = v => /^[a-z0-9][a-z0-9-]*(\.[a-z0-9-]+)*\.(ply\.gg|joinmc\.link)(:\d{2,5})?$/i.test(String(v || '')) ? String(v).toLowerCase() : '';
const manualAddressOf = v => /^[A-Za-z0-9][A-Za-z0-9.-]*(:\d{2,5})?$/.test(String(v || '').trim()) ? String(v).trim().slice(0, 160) : '';
function pubServer(s) {
  const t = templates.get(s.template_id);
  const node = s.node_id ? q(`SELECT name,region,public_address,playit,playit_running,playit_status,
    playit_claim_url,playit_address,last_seen FROM nodes WHERE id=?`, s.node_id) : null;
  // endereço efetivo p/ jogadores (IP principal): túnel playit > manual > endereço
  // público da máquina + porta. Sem nenhum = vazio (aguardando túnel),
  // nunca o domínio do painel.
  const effective = s.host_kind === 'falix' ? (s.address || '')
    : (node?.playit_address || s.public_address_manual ||
       (node?.public_address && s.port ? `${node.public_address}:${s.port}` : ''));
  let queuePosition = null;
  if (s.status === 'na_fila' && s.node_id)
    queuePosition = 1 + q("SELECT COUNT(*) c FROM servers WHERE node_id=? AND status='na_fila' AND queue_since<?",
      s.node_id, s.queue_since).c;
  return { ...s, template_name: t?.name || s.template_id, game: t?.game || '', template_status: t?.status || '',
    protocol: t?.protocol || 'tcp', node_name: node?.name || (s.host_kind === 'falix' ? 'Falix (sua conta)' : null),
    node_online: node ? now() - node.last_seen < 90000 : s.host_kind === 'falix',
    effective_address: effective,
    playit: node ? { running: !!node.playit_running, status: node.playit_status || '',
      claimUrl: node.playit_claim_url || '', address: node.playit_address || '' } : null,
    queue_position: queuePosition };
}
function setStatus(serverId, status, extra = {}) {
  const sets = ['status=?', 'updated_at=?']; const vals = [status, now()];
  for (const [k, v] of Object.entries(extra)) { sets.push(`${k}=?`); vals.push(v); }
  run(`UPDATE servers SET ${sets.join(',')} WHERE id=?`, ...vals, serverId);
  const s = q('SELECT * FROM servers WHERE id=?', serverId);
  if (s) broadcast('server', pubServer(s), serverId);
  return s;
}
function addConsole(serverId, lines) {
  const stmt = db.prepare('INSERT INTO console_lines(server_id,ts,line) VALUES(?,?,?)');
  for (const line of lines.slice(-200)) stmt.run(serverId, now(), String(line).slice(0, 2000));
  if (Math.random() < 0.02) // poda ocasional, não a cada lote (console pode inundar)
    run(`DELETE FROM console_lines WHERE server_id=? AND id NOT IN
       (SELECT id FROM console_lines WHERE server_id=? ORDER BY id DESC LIMIT 2000)`, serverId, serverId);
  broadcast('console', { server_id: serverId, lines }, serverId);
}

// ---------------------------------------------------------------- comandos p/ NexaNode
const waiters = new Map();
function enqueue(nodeId, serverId, type, payload = {}) {
  const id = uid();
  run('INSERT INTO commands(id,node_id,server_id,type,payload,created_at) VALUES(?,?,?,?,?,?)',
    id, nodeId, serverId, type, JSON.stringify(payload), now());
  return id;
}
function enqueueWait(nodeId, serverId, type, payload = {}, timeoutMs = 20000) {
  const id = enqueue(nodeId, serverId, type, payload);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { waiters.delete(id); reject(new Error('A máquina não respondeu a tempo. Ela está online?')); }, timeoutMs);
    waiters.set(id, { resolve, reject, timer });
  });
}
// Terraria: 1=pequeno, 2=médio, 3=grande (autocreate). Padrão grande.
const worldSizeOf = v => [1, 2, 3].includes(+v) ? +v : 3;
const worldEvilOf = v => [0, 1, 2].includes(+v) ? +v : 1; // padrão Corrupção
const worldDifficultyOf = v => [0, 1, 2, 3].includes(+v) ? +v : 0; // padrão Clássico
// Semente: texto curto sem quebra de linha (nunca injeta no serverconfig).
// Vazia = aleatória: gera identificador numérico e guarda (editável depois).
const worldSeedOf = v => String(v ?? '').replace(/[\r\n=]/g, ' ').trim().slice(0, 40);
const randomSeed = () => String(Math.floor(Math.random() * 2147483647));
function templatePayload(s) {
  const t = templates.get(s.template_id);
  return { serverId: s.id, name: s.name, template: t, version: s.version, ramMb: s.ram_mb,
    cpuPercent: s.cpu_percent, diskMb: s.disk_mb, maxPlayers: s.max_players,
    worldSize: worldSizeOf(s.world_size), worldSeed: worldSeedOf(s.world_seed),
    worldEvil: worldEvilOf(s.world_evil), worldDifficulty: worldDifficultyOf(s.world_difficulty),
    port: s.port };
}
async function nodeCommand(s, type, payload = {}, wait = false, timeoutMs) {
  if (!s.node_id) throw new Error('Servidor sem máquina hospedeira.');
  const node = q('SELECT last_seen FROM nodes WHERE id=?', s.node_id);
  if (!node || now() - node.last_seen > 90000) throw new Error('A máquina hospedeira está offline.');
  const full = { ...templatePayload(s), ...payload };
  return wait ? enqueueWait(s.node_id, s.id, type, full, timeoutMs) : enqueue(s.node_id, s.id, type, full);
}

// ---------------------------------------------------------------- Falix (API oficial, chave do usuário)
// Contrato conferido no OpenAPI oficial (client.falixnodes.net/api/v2/openapi.json, 2026-12-28).
// FALIX_API_BASE existe só p/ testes com mock local; produção usa a base oficial.
const FALIX = (process.env.FALIX_API_BASE || 'https://client.falixnodes.net/api/v2').replace(/\/$/, '');
async function falixCall(userId, method, p, body) {
  const row = q("SELECT secret_enc FROM integrations WHERE user_id=? AND provider='falix'", userId);
  if (!row) throw new Error('Conecte sua conta Falix em Configurações (chave de API).');
  const key = decryptSecret(row.secret_enc);
  let r;
  try {
    r = await fetch(FALIX + p, { method, signal: AbortSignal.timeout(20000), headers: {
      authorization: `Bearer ${key}`, 'content-type': 'application/json',
      'idempotency-key': uid() }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' || e.name === 'AbortError'
      ? 'A Falix não respondeu em 20s. Tente de novo.' : `Falha de rede ao falar com a Falix: ${e.message}`);
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = data?.error || {};
    let msg = e.message || `Falix respondeu ${r.status}`;
    if (Array.isArray(e.errors) && e.errors.length)
      msg += ' (' + e.errors.map(x => `${x.field}: ${x.message}`).join('; ') + ')';
    if (e.code === 'verification_required' && e.action_url)
      msg = `A Falix pede uma verificação rápida antes de ligar o servidor grátis. Abra ${e.action_url} no navegador, confirme e ligue de novo em até 5 minutos.`;
    else if (e.action_url) msg += ` Abra: ${e.action_url}`;
    if (r.status === 429) {
      const wait = r.headers.get('retry-after');
      msg = `Limite de requisições da sua chave Falix atingido${wait ? `; aguarde ${wait}s` : ''} e tente de novo.`;
    }
    const err = new Error(msg); err.falixCode = e.code || ''; err.falixStatus = r.status;
    throw err;
  }
  return data.data ?? data;
}
function falixAddress(srv) {
  const a = srv?.allocation;
  if (a?.hostname) return a.port && a.port !== 25565 ? `${a.hostname}:${a.port}` : a.hostname;
  if (a?.ip) return a.port ? `${a.ip}:${a.port}` : a.ip;
  return '';
}
// A criação na Falix é assíncrona: POST /servers devolve um job; o servidor
// só existe quando o job termina. Guardamos o job e resolvemos no sync.
async function falixResolveJob(s) {
  if (s.external_id || !s.external_job) return s;
  const job = await falixCall(s.owner_id, 'GET', `/account/servers/create-jobs/${encodeURIComponent(s.external_job)}`);
  if (job.server?.id) {
    setStatus(s.id, 'offline', { external_id: String(job.server.id),
      address: falixAddress(job.server), error: '' });
  } else if (['failed', 'timed_out'].includes(job.status)) {
    setStatus(s.id, 'erro', { error: job.error || 'A Falix não conseguiu criar o servidor.' });
  }
  return q('SELECT * FROM servers WHERE id=?', s.id);
}
async function falixSync(s) {
  try {
    s = await falixResolveJob(s);
    if (!s.external_id) return s.status;
    const st = await falixCall(s.owner_id, 'GET', `/servers/${s.external_id}/status`);
    const life = String(st.lifecycle_status || '').toLowerCase();
    const state = String(st.state || '').toLowerCase();
    const status = life.includes('install') ? 'instalando'
      : life.includes('restor') || life.includes('transfer') ? 'iniciando'
      : ['online', 'running'].includes(state) ? 'online'
      : ['starting', 'booting'].includes(state) ? 'iniciando'
      : state.includes('queue') ? 'na_fila'
      : ['stopping', 'shutting_down'].includes(state) ? 'parando' : 'offline';
    const extra = {};
    if (st.resources) extra.players_online = s.players_online; // API não expõe jogadores aqui
    if (status !== s.status) setStatus(s.id, status, extra);
    if (!s.address) { // endereço real p/ conectar, uma vez
      const srv = await falixCall(s.owner_id, 'GET', `/servers/${s.external_id}`).catch(() => null);
      const addr = falixAddress(srv);
      if (addr) setStatus(s.id, status, { address: addr });
    }
    return status;
  } catch { return s.status; }
}
function falixSubdomain(name) {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'nexahost';
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

// ---------------------------------------------------------------- energia / fila
function nodeCapacity(nodeId) {
  const node = q('SELECT * FROM nodes WHERE id=?', nodeId);
  if (!node) return { free: 0, total: 0 };
  const used = q(`SELECT COALESCE(SUM(ram_mb),0) s FROM servers WHERE node_id=?
    AND status IN ('online','iniciando','parando')`, nodeId).s;
  const total = Math.floor((node.ram_total_mb || 0) * (node.overcommit || 1));
  return { free: total - used, total, used };
}
function nodeServerCount(nodeId) {
  return q('SELECT COUNT(*) c FROM servers WHERE node_id=?', nodeId).c;
}
function nodeMaxServers(node) {
  return Math.min(Math.max(node?.max_servers || MAX_SERVERS_PER_NODE, 1), MAX_SERVERS_PER_NODE);
}
function nodeFull(node) { return nodeServerCount(node.id) >= nodeMaxServers(node); }
const nodeFullError = node =>
  `Limite de ${nodeMaxServers(node)} servidores por máquina atingido: ${node.name} já tem ${nodeServerCount(node.id)} servidores. Apague um servidor ou conecte outra máquina parceira.`;
async function powerServer(user, s, action) {
  if (action === 'start') {
    if (['online', 'iniciando'].includes(s.status)) return s;
    if (s.host_kind === 'falix') {
      s = await falixResolveJob(s);
      if (!s.external_id) throw new Error('O servidor ainda está sendo criado na Falix. Aguarde a instalação terminar.');
      setStatus(s.id, 'iniciando');
      try {
        await falixCall(s.owner_id, 'POST', `/servers/${s.external_id}/power`, { signal: 'start' });
      } catch (e) { setStatus(s.id, 'offline', { error: e.message }); throw e; }
      logActivity(user?.id, s.id, 'iniciou', 'via Falix');
      return q('SELECT * FROM servers WHERE id=?', s.id);
    }
    if (!s.node_id) { setStatus(s.id, 'aguardando_maquina'); throw new Error('Nenhuma máquina disponível ainda. Conecte uma máquina parceira ou sua conta Falix.'); }
    const cap = nodeCapacity(s.node_id);
    if (cap.total > 0 && cap.free < s.ram_mb) {
      setStatus(s.id, 'na_fila', { queue_since: now() });
      logActivity(user?.id, s.id, 'entrou na fila', `RAM livre ${cap.free} MB de ${cap.total} MB`);
      return q('SELECT * FROM servers WHERE id=?', s.id);
    }
    setStatus(s.id, 'iniciando', { last_players_at: now(), error: '' });
    await nodeCommand(s, 'start');
    logActivity(user?.id, s.id, 'iniciou', '');
  } else if (action === 'stop' || action === 'kill' || action === 'restart') {
    if (s.host_kind === 'falix') {
      s = await falixResolveJob(s);
      if (!s.external_id) throw new Error('O servidor ainda está sendo criado na Falix.');
      await falixCall(s.owner_id, 'POST', `/servers/${s.external_id}/power`,
        { signal: action === 'kill' ? 'kill' : action === 'restart' ? 'restart' : 'stop' });
      setStatus(s.id, action === 'restart' ? 'iniciando' : 'parando');
    } else if (s.status === 'na_fila' && action !== 'restart') {
      setStatus(s.id, 'offline', { queue_since: 0 });
    } else {
      setStatus(s.id, action === 'restart' ? 'iniciando' : 'parando');
      await nodeCommand(s, action);
    }
    logActivity(user?.id, s.id, { stop: 'parou', kill: 'encerrou à força', restart: 'reiniciou' }[action], '');
  } else throw new Error('Ação inválida.');
  return q('SELECT * FROM servers WHERE id=?', s.id);
}
async function promoteQueue() {
  for (const s of qa("SELECT * FROM servers WHERE status='na_fila' AND host_kind='nexanode' ORDER BY queue_since")) {
    const cap = nodeCapacity(s.node_id);
    if (cap.total === 0 || cap.free >= s.ram_mb) {
      try { setStatus(s.id, 'offline', { queue_since: 0 }); await powerServer(null, { ...s, status: 'offline' }, 'start'); }
      catch (e) { setStatus(s.id, 'erro', { error: e.message }); }
    }
  }
}

// ---------------------------------------------------------------- loja (APIs oficiais)
async function storeSearch(source, query, type, gameVersion, loader) {
  if (source === 'modrinth') {
    const facets = [[`project_type:${type || 'plugin'}`]];
    if (gameVersion) facets.push([`versions:${gameVersion}`]);
    if (loader) facets.push([`categories:${loader}`]);
    const url = `https://api.modrinth.com/v2/search?query=${encodeURIComponent(query)}&limit=24&facets=${encodeURIComponent(JSON.stringify(facets))}`;
    const r = await fetch(url, { headers: { 'user-agent': 'NexaHost/0.1.0 (painel comunitario)' } });
    if (!r.ok) throw new Error(`Modrinth respondeu ${r.status}`);
    const d = await r.json();
    return d.hits.map(h => ({ source, id: h.project_id, slug: h.slug, name: h.title,
      description: h.description, icon: h.icon_url, downloads: h.downloads, categories: h.categories }));
  }
  if (source === 'hangar') {
    const url = `https://hangar.papermc.io/api/v1/projects?limit=24&q=${encodeURIComponent(query)}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Hangar respondeu ${r.status}`);
    const d = await r.json();
    return (d.result || []).map(p => ({ source, id: `${p.namespace.owner}/${p.namespace.slug}`,
      slug: p.namespace.slug, name: p.name, description: p.description, icon: p.avatarUrl,
      downloads: p.stats?.downloads || 0, categories: [p.category] }));
  }
  if (source === 'curseforge') {
    if (!process.env.CURSEFORGE_API_KEY)
      throw new Error('CurseForge exige chave de API: defina CURSEFORGE_API_KEY no painel (console.curseforge.com).');
    const r = await fetch(`https://api.curseforge.com/v1/mods/search?gameId=432&searchFilter=${encodeURIComponent(query)}&pageSize=24`,
      { headers: { 'x-api-key': process.env.CURSEFORGE_API_KEY } });
    if (!r.ok) throw new Error(`CurseForge respondeu ${r.status}`);
    const d = await r.json();
    return d.data.map(m => ({ source, id: String(m.id), slug: m.slug, name: m.name,
      description: m.summary, icon: m.logo?.url, downloads: m.downloadCount, categories: [] }));
  }
  throw new Error('Fonte desconhecida. Steam Workshop exige chave da Steam e jogo com Workshop; GitHub Releases entra pelo instalador de templates.');
}
async function resolveDownload(source, projectId, gameVersion, loader) {
  // Retorna {url, fileName, version, dependencies:[{url,fileName,name}]}
  if (source === 'modrinth') {
    const params = new URLSearchParams();
    if (gameVersion) params.set('game_versions', JSON.stringify([gameVersion]));
    if (loader) params.set('loaders', JSON.stringify([loader]));
    const r = await fetch(`https://api.modrinth.com/v2/project/${projectId}/version?${params}`,
      { headers: { 'user-agent': 'NexaHost/0.1.0 (painel comunitario)' } });
    if (!r.ok) throw new Error(`Modrinth respondeu ${r.status}`);
    const versions = await r.json();
    if (!versions.length) throw new Error('Nenhuma versão compatível encontrada no Modrinth.');
    const v = versions[0];
    const file = v.files.find(f => f.primary) || v.files[0];
    const deps = [];
    for (const dep of v.dependencies || []) {
      if (dep.dependency_type !== 'required' || !dep.project_id) continue;
      try { const d = await resolveDownload('modrinth', dep.project_id, gameVersion, loader);
        deps.push({ url: d.url, fileName: d.fileName, name: dep.project_id }); } catch { /* dependência opcional na prática */ }
    }
    return { url: file.url, fileName: file.filename, version: v.version_number, dependencies: deps };
  }
  if (source === 'hangar') {
    const [owner, slug] = projectId.split('/');
    const r = await fetch(`https://hangar.papermc.io/api/v1/projects/${owner}/${slug}/versions?limit=1`);
    if (!r.ok) throw new Error(`Hangar respondeu ${r.status}`);
    const d = await r.json();
    const v = d.result?.[0];
    const dl = v?.downloads?.PAPER || Object.values(v?.downloads || {})[0];
    if (!dl?.downloadUrl) throw new Error('Hangar não retornou arquivo para download.');
    return { url: dl.downloadUrl, fileName: dl.fileInfo?.name || `${slug}.jar`, version: v.name, dependencies: [] };
  }
  throw new Error('Instalação automática disponível para Modrinth e Hangar nesta versão.');
}

// ---------------------------------------------------------------- OAuth GitHub/Discord
const OAUTH = {
  github: { id: process.env.GITHUB_CLIENT_ID, secret: process.env.GITHUB_CLIENT_SECRET,
    auth: 'https://github.com/login/oauth/authorize', scope: 'read:user user:email' },
  discord: { id: process.env.DISCORD_CLIENT_ID, secret: process.env.DISCORD_CLIENT_SECRET,
    auth: 'https://discord.com/oauth2/authorize', scope: 'identify email' },
};
async function oauthUser(provider, code) {
  const cfg = OAUTH[provider];
  const redirect = `${PUBLIC_URL}/auth/${provider}/callback`;
  let token;
  if (provider === 'github') {
    const r = await fetch('https://github.com/login/oauth/access_token', { method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ client_id: cfg.id, client_secret: cfg.secret, code, redirect_uri: redirect }) });
    token = (await r.json()).access_token;
    const u = await (await fetch('https://api.github.com/user', { headers: { authorization: `Bearer ${token}` } })).json();
    let email = u.email;
    if (!email) {
      const emails = await (await fetch('https://api.github.com/user/emails', { headers: { authorization: `Bearer ${token}` } })).json();
      email = emails.find(e => e.primary)?.email || emails[0]?.email;
    }
    return { providerId: String(u.id), name: u.name || u.login, email };
  }
  const r = await fetch('https://discord.com/api/oauth2/token', { method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.id, client_secret: cfg.secret, grant_type: 'authorization_code', code, redirect_uri: redirect }) });
  token = (await r.json()).access_token;
  const u = await (await fetch('https://discord.com/api/users/@me', { headers: { authorization: `Bearer ${token}` } })).json();
  return { providerId: u.id, name: u.global_name || u.username, email: u.email };
}

// ---------------------------------------------------------------- rotas
const routes = [];
const route = (method, pattern, fn) => routes.push({ method, parts: pattern.split('/').filter(Boolean), fn });
function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (const r of routes) {
    if (r.method !== method || r.parts.length !== parts.length) continue;
    const params = {}; let ok = true;
    r.parts.forEach((p, i) => { if (p.startsWith(':')) params[p.slice(1)] = decodeURIComponent(parts[i]);
      else if (p !== parts[i]) ok = false; });
    if (ok) return { fn: r.fn, params };
  }
  return null;
}
const needUser = (req, res) => { const u = currentUser(req); if (!u) err(res, 401, 'Faça login para continuar.'); return u; };
const needAdmin = (req, res) => { const u = needUser(req, res);
  if (u && u.role !== 'admin') { err(res, 403, 'Área exclusiva de administradores.'); return null; } return u; };
const needServer = (req, res, id, write = false) => {
  const u = needUser(req, res); if (!u) return null;
  const acc = serverAccess(u, id);
  if (!acc) { err(res, 404, 'Servidor não encontrado ou sem acesso.'); return null; }
  if (write && acc.role === 'visualizador') { err(res, 403, 'Seu acesso é somente leitura.'); return null; }
  return { user: u, ...acc };
};

route('GET', '/api/status', async (req, res) => json(res, 200, { name: 'NexaHost', version: VERSION,
  registration: ALLOW_REG, oauth: { github: !!(OAUTH.github.id && OAUTH.github.secret),
  discord: !!(OAUTH.discord.id && OAUTH.discord.secret) },
  curseforge: !!process.env.CURSEFORGE_API_KEY,
  nexanode: { maxServersPerMachine: MAX_SERVERS_PER_NODE },
  nodesOnline: qa('SELECT id FROM nodes').filter(n => true).length &&
    qa('SELECT last_seen FROM nodes').filter(n => now() - n.last_seen < 90000).length }));

route('POST', '/api/auth/register', async (req, res) => {
  if (!ALLOW_REG) return err(res, 403, 'Cadastro fechado pelo administrador.');
  const { name, email, password } = await readJson(req);
  if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '') || (password || '').length < 8)
    return err(res, 400, 'Informe nome, e-mail válido e senha com pelo menos 8 caracteres.');
  if (q('SELECT id FROM users WHERE email=?', email.toLowerCase())) return err(res, 409, 'Este e-mail já tem conta.');
  const first = !q('SELECT id FROM users LIMIT 1');
  const role = first || email.toLowerCase() === (process.env.ADMIN_EMAIL || '').toLowerCase() ? 'admin' : 'user';
  const id = uid();
  run('INSERT INTO users(id,email,name,pass_hash,role,created_at) VALUES(?,?,?,?,?,?)',
    id, email.toLowerCase(), name.slice(0, 60), hashPass(password), role, now());
  makeSession(res, id);
  json(res, 201, { user: q('SELECT id,email,name,role FROM users WHERE id=?', id) });
});
route('POST', '/api/auth/login', async (req, res) => {
  const { email, password } = await readJson(req);
  if (rateLimited('login:' + (email || '') + req.socket.remoteAddress))
    return err(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
  const u = q('SELECT * FROM users WHERE email=?', (email || '').toLowerCase());
  if (!u || !checkPass(password || '', u.pass_hash)) return err(res, 401, 'E-mail ou senha incorretos.');
  makeSession(res, u.id);
  json(res, 200, { user: { id: u.id, email: u.email, name: u.name, role: u.role } });
});
route('POST', '/api/auth/logout', async (req, res) => {
  const token = cookies(req).nexa_session;
  if (token) run('DELETE FROM sessions WHERE token_hash=?', sha(token));
  res.setHeader('set-cookie', 'nexa_session=; HttpOnly; Path=/; Max-Age=0');
  json(res, 200, { ok: true });
});
route('GET', '/api/me', async (req, res) => { const u = needUser(req, res); if (u) json(res, 200, { user: u }); });
route('PATCH', '/api/me', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const { name } = await readJson(req);
  if (name) run('UPDATE users SET name=? WHERE id=?', name.slice(0, 60), u.id);
  json(res, 200, { user: q('SELECT id,email,name,role,ram_limit_mb,server_limit FROM users WHERE id=?', u.id) });
});
route('POST', '/api/me/password', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const { current, next } = await readJson(req);
  const row = q('SELECT pass_hash FROM users WHERE id=?', u.id);
  if (row.pass_hash && !checkPass(current || '', row.pass_hash)) return err(res, 401, 'Senha atual incorreta.');
  if ((next || '').length < 8) return err(res, 400, 'A nova senha precisa de pelo menos 8 caracteres.');
  run('UPDATE users SET pass_hash=? WHERE id=?', hashPass(next), u.id);
  json(res, 200, { ok: true });
});
for (const provider of ['github', 'discord']) {
  route('GET', `/auth/${provider}`, async (req, res) => {
    const cfg = OAUTH[provider];
    if (!cfg.id || !cfg.secret) return err(res, 501,
      `Login com ${provider} não configurado: defina ${provider.toUpperCase()}_CLIENT_ID e ${provider.toUpperCase()}_CLIENT_SECRET no painel.`);
    const state = crypto.randomBytes(16).toString('hex');
    res.writeHead(302, { location: `${cfg.auth}?client_id=${cfg.id}&redirect_uri=${encodeURIComponent(`${PUBLIC_URL}/auth/${provider}/callback`)}&response_type=code&scope=${encodeURIComponent(cfg.scope)}&state=${state}`,
      'set-cookie': `nexa_oauth_state=${state}; HttpOnly; Path=/; Max-Age=600; SameSite=Lax` });
    res.end();
  });
  route('GET', `/auth/${provider}/callback`, async (req, res, params, url) => {
    const cfg = OAUTH[provider];
    if (!cfg.id || url.searchParams.get('state') !== cookies(req).nexa_oauth_state)
      return err(res, 400, 'Estado OAuth inválido. Tente entrar de novo.');
    try {
      const info = await oauthUser(provider, url.searchParams.get('code'));
      if (!info.email) return err(res, 400, 'O provedor não retornou e-mail.');
      let link = q('SELECT user_id FROM oauth WHERE provider=? AND provider_id=?', provider, info.providerId);
      let userId = link?.user_id;
      if (!userId) {
        const existing = q('SELECT id FROM users WHERE email=?', info.email.toLowerCase());
        if (existing) userId = existing.id;
        else {
          if (!ALLOW_REG) return err(res, 403, 'Cadastro fechado pelo administrador.');
          userId = uid();
          const first = !q('SELECT id FROM users LIMIT 1');
          run('INSERT INTO users(id,email,name,role,created_at) VALUES(?,?,?,?,?)',
            userId, info.email.toLowerCase(), info.name, first ? 'admin' : 'user', now());
        }
        run('INSERT OR REPLACE INTO oauth(provider,provider_id,user_id) VALUES(?,?,?)', provider, info.providerId, userId);
      }
      makeSession(res, userId);
      res.writeHead(302, { location: '/' }); res.end();
    } catch (e) { err(res, 502, `Falha no login ${provider}: ${e.message}`); }
  });
}

// integrações do usuário (Falix)
route('GET', '/api/me/integrations', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  json(res, 200, { integrations: qa('SELECT provider,meta,created_at FROM integrations WHERE user_id=?', u.id)
    .map(r => ({ provider: r.provider, meta: JSON.parse(r.meta), created_at: r.created_at })) });
});
route('POST', '/api/me/integrations/falix', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const { apiKey } = await readJson(req);
  if (!apiKey || apiKey.length < 10) return err(res, 400, 'Cole a chave de API da sua conta Falix.');
  run('INSERT OR REPLACE INTO integrations(user_id,provider,secret_enc,meta,created_at) VALUES(?,?,?,?,?)',
    u.id, 'falix', encryptSecret(apiKey.trim()), '{}', now());
  try {
    const me = await falixCall(u.id, 'GET', '/me');
    const meta = { account: me.account?.username || 'conta Falix', scopes: me.key?.scopes || [] };
    run("UPDATE integrations SET meta=? WHERE user_id=? AND provider='falix'", JSON.stringify(meta), u.id);
    json(res, 200, { ok: true, meta });
  } catch (e) {
    run("DELETE FROM integrations WHERE user_id=? AND provider='falix'", u.id);
    err(res, 400, `A Falix recusou a chave: ${e.message}`);
  }
});
route('DELETE', '/api/me/integrations/falix', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  run("DELETE FROM integrations WHERE user_id=? AND provider='falix'", u.id);
  json(res, 200, { ok: true });
});
route('GET', '/api/me/integrations/falix/servers', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  try { json(res, 200, { servers: await falixCall(u.id, 'GET', '/servers?limit=100') }); }
  catch (e) { err(res, 502, e.message); }
});

// templates / dashboard / provedores
route('GET', '/api/templates', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const state = new Map(qa('SELECT * FROM template_state').map(r => [r.template_id, r.enabled]));
  json(res, 200, { templates: catalog.templates.map(t => ({ ...t, enabled: state.get(t.id) !== 0 })) });
});
route('GET', '/api/providers', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  json(res, 200, { providers: qa('SELECT * FROM providers WHERE enabled=1 ORDER BY created_at'),
    falixConnected: !!q("SELECT 1 FROM integrations WHERE user_id=? AND provider='falix'", u.id) });
});
route('GET', '/api/dashboard', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const servers = qa(`SELECT s.* FROM servers s WHERE s.owner_id=? OR s.id IN
    (SELECT server_id FROM members WHERE user_id=?) ORDER BY s.created_at DESC`, u.id, u.id).map(pubServer);
  const since = now() - 24 * 3600e3;
  const history = qa(`SELECT ts,AVG(cpu) cpu,SUM(ram_mb) ram,SUM(players) players FROM metrics
    WHERE server_id IN (SELECT id FROM servers WHERE owner_id=?) AND ts>? GROUP BY ts/300000 ORDER BY ts`, u.id, since);
  const latest = servers.map(s => q('SELECT * FROM metrics WHERE server_id=? ORDER BY ts DESC LIMIT 1', s.id));
  json(res, 200, { servers, history,
    totals: { servers: servers.length, online: servers.filter(s => s.status === 'online').length,
      players: servers.reduce((a, s) => a + (s.players_online || 0), 0),
      ramMb: latest.reduce((a, m) => a + (m?.ram_mb || 0), 0),
      diskMb: latest.reduce((a, m) => a + (m?.disk_mb || 0), 0),
      cpu: latest.reduce((a, m) => a + (m?.cpu || 0), 0) } });
});
route('GET', '/api/activity', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  json(res, 200, { activity: qa(`SELECT a.*,s.name server_name,u.name user_name FROM activity a
    LEFT JOIN servers s ON s.id=a.server_id LEFT JOIN users u ON u.id=a.user_id
    WHERE a.user_id=? OR s.owner_id=? ORDER BY a.id DESC LIMIT 100`, u.id, u.id) });
});

// servidores
route('GET', '/api/servers', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  json(res, 200, { servers: qa(`SELECT s.* FROM servers s WHERE s.owner_id=? OR s.id IN
    (SELECT server_id FROM members WHERE user_id=?) ORDER BY s.created_at DESC`, u.id, u.id).map(pubServer) });
});
function pickNode(user, ramMb, region, nodeId) {
  const nodes = qa('SELECT * FROM nodes').filter(n => now() - n.last_seen < 90000 && !nodeFull(n));
  const scored = nodes.map(n => {
    const cap = nodeCapacity(n.id);
    let score = cap.free;
    if (region && n.region.toLowerCase().includes(region.toLowerCase())) score += 1e9;
    if (nodeId && n.id === nodeId) score += 1e12;
    return { n, cap, score };
  }).filter(x => x.cap.total === 0 || x.cap.free >= ramMb || (nodeId && x.n.id === nodeId))
    .sort((a, b) => b.score - a.score);
  return scored[0]?.n || null;
}
function allocPort(node) {
  const used = new Set(qa('SELECT port FROM servers WHERE node_id=? AND port IS NOT NULL', node.id).map(r => r.port));
  for (let p = node.port_start; p <= node.port_end; p++) if (!used.has(p)) return p;
  return null;
}
route('POST', '/api/servers', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const b = await readJson(req);
  const t = templates.get(b.templateId);
  if (!t) return err(res, 400, 'Software inválido.');
  const state = q('SELECT enabled FROM template_state WHERE template_id=?', t.id);
  if (state && !state.enabled) return err(res, 403, 'Este software foi desativado pelo administrador.');
  const count = q('SELECT COUNT(*) c FROM servers WHERE owner_id=?', u.id).c;
  if (u.role !== 'admin' && count >= u.server_limit)
    return err(res, 403, `Limite de ${u.server_limit} servidores atingido. Fale com o administrador.`);
  const ramMb = Math.min(Math.max(+b.ramMb || t.minRamMb, 256), 65536);
  if (u.role !== 'admin' && ramMb > u.ram_limit_mb)
    return err(res, 403, `RAM acima do seu limite (${u.ram_limit_mb} MB).`);
  const id = uid();
  const base = { id, owner_id: u.id, name: (b.name || 'Meu servidor').slice(0, 60), template_id: t.id,
    version: (b.version || 'latest').slice(0, 40), ram_mb: ramMb,
    cpu_percent: Math.min(Math.max(+b.cpuPercent || 100, 10), 800),
    disk_mb: Math.min(Math.max(+b.diskMb || 5120, 512), 1048576),
    max_players: Math.min(Math.max(+b.maxPlayers || 20, 1), 1000),
    world_size: worldSizeOf(b.worldSize),
    world_seed: worldSeedOf(b.worldSeed) || randomSeed(),
    world_evil: worldEvilOf(b.worldEvil), world_difficulty: worldDifficultyOf(b.worldDifficulty),
    idle_minutes: Math.min(Math.max(Number.isFinite(+b.idleMinutes) ? +b.idleMinutes : 10, 0), 1440),
    region: (b.region || '').slice(0, 60) };

  if (b.hostKind === 'falix') {
    // Cria na conta Falix do próprio usuário, pela API oficial, plano grátis.
    // Contrato: {name, subdomain, application:{id}, plan:{type:'free'}} -> job assíncrono.
    try {
      const apps = await falixCall(u.id, 'GET', '/applications?kind=game&free_tier=true');
      const list = Array.isArray(apps) ? apps : [];
      const wanted = String(b.falixApplication || t.name).toLowerCase();
      const app = list.find(a => a.slug?.toLowerCase() === wanted || a.name?.toLowerCase() === wanted)
        || list.find(a => a.name?.toLowerCase().includes(wanted) || wanted.includes(a.slug?.toLowerCase() || '\0'));
      if (!app) return err(res, 400, `A Falix não listou aplicação gratuita compatível com ${t.name}. Importe um servidor existente ou escolha outro software.`);
      const body = { name: base.name, subdomain: falixSubdomain(base.name),
        application: { id: app.id }, plan: { type: 'free' } };
      if (t.game.startsWith('Minecraft')) {
        if (!b.eulaAccepted) return err(res, 400, 'Para criar Minecraft na Falix é preciso aceitar a EULA da Mojang no formulário.');
        body.eula_accepted = true;
      }
      const job = await falixCall(u.id, 'POST', '/servers', body);
      const ext = job.server?.id ? String(job.server.id) : null;
      run(`INSERT INTO servers(id,owner_id,name,template_id,version,status,host_kind,external_id,external_job,address,ram_mb,
        cpu_percent,disk_mb,max_players,world_size,world_seed,world_evil,world_difficulty,region,idle_minutes,created_at,updated_at)
        VALUES(?,?,?,?,?,'instalando','falix',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, u.id, base.name, t.id, base.version, ext, job.job_id || null,
        falixAddress(job.server), 3072, base.cpu_percent,
        10240, base.max_players, base.world_size, base.world_seed, base.world_evil, base.world_difficulty, 'Alemanha (Falix)', base.idle_minutes, now(), now());
      logActivity(u.id, id, 'criou servidor', `${t.name} na Falix (${app.name})`);
      return json(res, 201, { server: pubServer(q('SELECT * FROM servers WHERE id=?', id)) });
    } catch (e) { return err(res, 502, `Falix: ${e.message}`); }
  }

  if (b.nodeId) {
    const chosen = q('SELECT * FROM nodes WHERE id=?', b.nodeId);
    if (!chosen) return err(res, 404, 'Máquina não encontrada.');
    if (nodeFull(chosen)) return err(res, 409, nodeFullError(chosen));
  }
  const node = pickNode(u, ramMb, base.region, b.nodeId);
  if (!node && !b.nodeId) {
    const online = qa('SELECT * FROM nodes').filter(n => now() - n.last_seen < 90000);
    if (online.length && online.every(n => nodeFull(n)))
      return err(res, 409, 'Limite de ' + MAX_SERVERS_PER_NODE + ' servidores por máquina atingido: todas as máquinas online estão lotadas (' +
        online.map(n => n.name + ': ' + nodeServerCount(n.id) + '/' + nodeMaxServers(n)).join(', ') +
        '). Apague um servidor ou conecte outra máquina parceira.');
  }
  const port = node ? allocPort(node) : null;
  const status = !node ? 'aguardando_maquina' : t.status === 'manual' ? 'manual_pendente' : 'instalando';
  run(`INSERT INTO servers(id,owner_id,name,template_id,version,status,host_kind,node_id,ram_mb,cpu_percent,
    disk_mb,max_players,world_size,world_seed,world_evil,world_difficulty,port,region,idle_minutes,created_at,updated_at)
    VALUES(?,?,?,?,?,?,'nexanode',?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id, u.id, base.name, t.id, base.version, status, node?.id || null, ramMb, base.cpu_percent,
    base.disk_mb, base.max_players, base.world_size, base.world_seed, base.world_evil, base.world_difficulty, port, node?.region || base.region, base.idle_minutes, now(), now());
  const s = q('SELECT * FROM servers WHERE id=?', id);
  if (node && t.status !== 'manual') {
    enqueue(node.id, id, 'install', templatePayload(s));
    addConsole(id, [`[NexaHost] Instalando ${t.name} (${base.version}) em ${node.name}…`]);
  } else if (!node) {
    addConsole(id, ['[NexaHost] Nenhuma máquina online no momento. O servidor foi criado e a instalação começa quando uma máquina parceira conectar, ou conecte sua conta Falix e crie por lá.']);
  } else {
    addConsole(id, [`[NexaHost] ${t.name} exige arquivos seus: ${t.notes}`]);
  }
  logActivity(u.id, id, 'criou servidor', t.name);
  json(res, 201, { server: pubServer(s) });
});
route('POST', '/api/servers/import-falix', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  const { falixId, name, templateId } = await readJson(req);
  if (!falixId) return err(res, 400, 'Informe o servidor da Falix.');
  if (q("SELECT id FROM servers WHERE host_kind='falix' AND external_id=?", String(falixId)))
    return err(res, 409, 'Este servidor já foi importado.');
  let srv;
  try { srv = await falixCall(u.id, 'GET', `/servers/${encodeURIComponent(falixId)}`); }
  catch (e) { return err(res, 502, `Não consegui confirmar esse servidor na sua conta Falix: ${e.message}`); }
  const id = uid();
  run(`INSERT INTO servers(id,owner_id,name,template_id,status,host_kind,external_id,address,ram_mb,disk_mb,region,created_at,updated_at)
    VALUES(?,?,?,?,'offline','falix',?,?,?,?,?,?,?)`,
    id, u.id, (name || srv.name || 'Servidor Falix').slice(0, 60),
    templates.has(templateId) ? templateId : 'paper', String(srv.id ?? falixId),
    falixAddress(srv), srv.limits?.memory_mib || 3072, srv.limits?.disk_mib || 10240,
    'Alemanha (Falix)', now(), now());
  logActivity(u.id, id, 'importou da Falix', String(falixId));
  json(res, 201, { server: pubServer(q('SELECT * FROM servers WHERE id=?', id)) });
});
route('GET', '/api/servers/:id', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  if (acc.server.host_kind === 'falix') await falixSync(acc.server);
  json(res, 200, { server: pubServer(q('SELECT * FROM servers WHERE id=?', p.id)), role: acc.role });
});
route('PATCH', '/api/servers/:id', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const b = await readJson(req);
  const fields = { name: v => String(v).slice(0, 60), ram_mb: v => +v, cpu_percent: v => +v,
    disk_mb: v => +v, max_players: v => +v, world_size: v => worldSizeOf(v), world_seed: v => worldSeedOf(v) || randomSeed(),
    world_evil: v => worldEvilOf(v), world_difficulty: v => worldDifficultyOf(v),
    idle_minutes: v => +v, version: v => String(v).slice(0, 40),
    public_address_manual: v => manualAddressOf(v) };
  const sets = [], vals = [];
  for (const [k, fn] of Object.entries(fields)) if (b[k] !== undefined) { sets.push(`${k}=?`); vals.push(fn(b[k])); }
  if (sets.length) run(`UPDATE servers SET ${sets.join(',')},updated_at=? WHERE id=?`, ...vals, now(), p.id);
  logActivity(acc.user.id, p.id, 'alterou configurações', Object.keys(b).join(', '));
  json(res, 200, { server: pubServer(q('SELECT * FROM servers WHERE id=?', p.id)) });
});
route('DELETE', '/api/servers/:id', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  if (acc.role !== 'dono' && acc.role !== 'admin') return err(res, 403, 'Só o dono pode excluir o servidor.');
  const s = acc.server;
  try {
    if (s.host_kind === 'falix' && s.external_id) await falixCall(s.owner_id, 'DELETE', `/servers/${s.external_id}`);
    else if (s.node_id) await nodeCommand(s, 'delete').catch(() => {});
  } catch (e) { return err(res, 502, e.message); }
  for (const b of qa('SELECT file FROM backups WHERE server_id=?', p.id))
    if (b.file) fs.rmSync(path.join(DATA, 'backups', b.file), { force: true });
  run('DELETE FROM servers WHERE id=?', p.id);
  run('DELETE FROM members WHERE server_id=?', p.id);
  run('DELETE FROM console_lines WHERE server_id=?', p.id);
  logActivity(acc.user.id, null, 'excluiu servidor', s.name);
  json(res, 200, { ok: true });
});
route('POST', '/api/servers/:id/power', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const { action } = await readJson(req);
  try { const s = await powerServer(acc.user, acc.server, action); json(res, 200, { server: pubServer(s) }); }
  catch (e) { err(res, 502, e.message); }
});
route('POST', '/api/servers/:id/reinstall', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const s = acc.server;
  try {
    if (s.host_kind === 'falix') { if (!s.external_id) throw new Error('Servidor ainda sendo criado na Falix.'); await falixCall(s.owner_id, 'POST', `/servers/${s.external_id}/reinstall`, {}); }
    else { setStatus(p.id, 'instalando', { install_progress: 0 }); await nodeCommand(s, 'install'); }
    logActivity(acc.user.id, p.id, 'reinstalou', '');
    json(res, 200, { ok: true });
  } catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/servers/:id/console', async (req, res, p, url) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  if (acc.server.host_kind === 'falix') {
    try {
      const log = await falixCall(acc.server.owner_id, 'GET', `/servers/${acc.server.external_id}/console/log`);
      const text = typeof log === 'string' ? log : log.log || log.lines?.join('\n') || JSON.stringify(log);
      return json(res, 200, { lines: text.split('\n').slice(-300) });
    } catch (e) { return err(res, 502, e.message); }
  }
  const rows = qa('SELECT line FROM console_lines WHERE server_id=? ORDER BY id DESC LIMIT 300', p.id).reverse();
  json(res, 200, { lines: rows.map(r => r.line) });
});
route('POST', '/api/servers/:id/console', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const { command } = await readJson(req);
  if (!command || command.length > 500) return err(res, 400, 'Comando inválido.');
  try {
    if (acc.server.host_kind === 'falix')
      await falixCall(acc.server.owner_id, 'POST', `/servers/${acc.server.external_id}/commands`, { command });
    else await nodeCommand(acc.server, 'console', { command });
    addConsole(p.id, [`> ${command}`]);
    json(res, 200, { ok: true });
  } catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/servers/:id/metrics', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  json(res, 200, { metrics: qa('SELECT ts,cpu,ram_mb,disk_mb,players FROM metrics WHERE server_id=? AND ts>? ORDER BY ts',
    p.id, now() - 24 * 3600e3),
    latest: q('SELECT * FROM metrics WHERE server_id=? ORDER BY ts DESC LIMIT 1', p.id) || null });
});
route('GET', '/api/servers/:id/players', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  if (acc.server.host_kind === 'falix')
    return json(res, 200, { online: acc.server.players_online, names: [], note: 'Lista de nomes não exposta pela API da Falix nesta versão.' });
  try {
    const r = await nodeCommand(acc.server, 'players', {}, true, 8000);
    json(res, 200, r);
  } catch (e) { json(res, 200, { online: acc.server.players_online, names: [], note: e.message }); }
});

// arquivos (proxy p/ NexaNode ou Falix)
async function fileOp(acc, op, payload, wait = true) {
  const s = acc.server;
  if (s.host_kind === 'falix') {
    if (!s.external_id) throw new Error('Servidor ainda sendo criado na Falix.');
    const base = `/servers/${s.external_id}/files`;
    const rel = p => String(p || '').replace(/^\/+/, '');
    if (op === 'list') {
      const dir = rel(payload.path);
      const items = await falixCall(s.owner_id, 'GET',
        `${base}?directory=${encodeURIComponent(dir ? '/' + dir : '/')}&limit=100`);
      const list = Array.isArray(items) ? items : [];
      return { path: dir, items: list.map(it => ({ name: it.name,
        dir: !!it.is_directory, size: it.size || 0,
        modified: it.modified_at ? Date.parse(it.modified_at) : 0 })) };
    }
    if (op === 'read') return falixCall(s.owner_id, 'GET', `${base}/content?path=${encodeURIComponent('/' + rel(payload.path))}`);
    if (op === 'write') return falixCall(s.owner_id, 'PUT', `${base}/content`,
      { path: '/' + rel(payload.path), content: payload.content ?? '' });
    if (op === 'delete') return falixCall(s.owner_id, 'POST', `${base}/delete`, { paths: ['/' + rel(payload.path)] });
    if (op === 'mkdir') {
      const full = rel(payload.path); const i = full.lastIndexOf('/');
      return falixCall(s.owner_id, 'POST', `${base}/folder`,
        { path: i >= 0 ? '/' + full.slice(0, i) : '/', name: i >= 0 ? full.slice(i + 1) : full });
    }
    if (op === 'rename') return falixCall(s.owner_id, 'POST', `${base}/rename`,
      { from: '/' + rel(payload.from), to: '/' + rel(payload.to) });
    if (op === 'compress') return falixCall(s.owner_id, 'POST', `${base}/compress`,
      { paths: ['/' + rel(payload.path)] });
    if (op === 'extract') return falixCall(s.owner_id, 'POST', `${base}/decompress`,
      { path: '/' + rel(payload.path) });
    if (op === 'download') {
      const t = await falixCall(s.owner_id, 'POST', `${base}/download`, { path: '/' + rel(payload.path) });
      const r = await fetch(t.url, { method: t.method || 'GET', signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error(`Download da Falix falhou (${r.status}).`);
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > 64 * 1024 * 1024) throw new Error('Arquivo maior que 64 MB: compacte em ZIP ou use backup.');
      return { dataBase64: buf.toString('base64') };
    }
    throw new Error('Operação não suportada na Falix.');
  }
  return nodeCommand(s, 'file_' + op, payload, wait, 30000);
}
route('GET', '/api/servers/:id/files', async (req, res, p, url) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  try { json(res, 200, await fileOp(acc, 'list', { path: url.searchParams.get('path') || '' })); }
  catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/servers/:id/files/content', async (req, res, p, url) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  try { json(res, 200, await fileOp(acc, 'read', { path: url.searchParams.get('path') || '' })); }
  catch (e) { err(res, 502, e.message); }
});
route('PUT', '/api/servers/:id/files/content', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  try { json(res, 200, await fileOp(acc, 'write', await readJson(req))); }
  catch (e) { err(res, 502, e.message); }
});
for (const op of ['mkdir', 'rename', 'delete', 'compress', 'extract'])
  route('POST', `/api/servers/:id/files/${op}`, async (req, res, p) => {
    const acc = needServer(req, res, p.id, true); if (!acc) return;
    try { json(res, 200, await fileOp(acc, op, await readJson(req))); }
    catch (e) { err(res, 502, e.message); }
  });
route('POST', '/api/servers/:id/files/upload', async (req, res, p, url) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const name = path.basename(url.searchParams.get('name') || 'arquivo');
  const dir = url.searchParams.get('path') || '';
  try {
    const body = await readBody(req, 256 * 1024 * 1024);
    if (acc.server.host_kind === 'falix') {
      const srv = await falixResolveJob(acc.server);
      if (!srv.external_id) return err(res, 409, 'Servidor ainda sendo criado na Falix.');
      const t = await falixCall(srv.owner_id, 'POST', `/servers/${srv.external_id}/files/upload`, {});
      const form = new FormData();
      form.append('file', new Blob([body]), name);
      const sep = t.url.includes('?') ? '&' : '?';
      const r = await fetch(`${t.url}${sep}directory=${encodeURIComponent(dir ? '/' + dir.replace(/^\/+/, '') : '/')}`,
        { method: 'POST', body: form, signal: AbortSignal.timeout(180000) });
      if (!r.ok) return err(res, 502, `Upload para a Falix falhou (${r.status}): ${(await r.text()).slice(0, 200)}`);
      logActivity(acc.user.id, p.id, 'enviou arquivo', name);
      return json(res, 200, { ok: true, size: body.length });
    }
    const r = await nodeCommand(acc.server, 'file_upload',
      { path: dir ? `${dir}/${name}` : name, dataBase64: body.toString('base64') }, true, 120000);
    logActivity(acc.user.id, p.id, 'enviou arquivo', name);
    json(res, 200, r);
  } catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/servers/:id/files/download', async (req, res, p, url) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  const filePath = url.searchParams.get('path') || '';
  try {
    const r = await fileOp(acc, 'download', { path: filePath });
    const buf = Buffer.from(r.dataBase64, 'base64');
    res.writeHead(200, { 'content-type': 'application/octet-stream',
      'content-disposition': `attachment; filename="${path.basename(filePath)}"` });
    res.end(buf);
  } catch (e) { err(res, 502, e.message); }
});

// backups
route('GET', '/api/servers/:id/backups', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  const local = qa('SELECT id,name,size_bytes,location,created_at,external_id FROM backups WHERE server_id=? ORDER BY created_at DESC', p.id);
  if (acc.server.host_kind === 'falix' && acc.server.external_id) {
    try {
      const remote = await falixCall(acc.server.owner_id, 'GET',
        `/servers/${acc.server.external_id}/backups?limit=100`);
      const known = new Set(local.map(b => b.external_id));
      for (const b of (Array.isArray(remote) ? remote : []))
        if (!known.has(b.id)) local.push({ id: 'falix:' + b.id, name: b.name, size_bytes: b.size || 0,
          location: 'falix', created_at: b.created_at ? Date.parse(b.created_at) : 0, external_id: b.id });
      local.sort((a, b) => b.created_at - a.created_at);
    } catch { /* lista local continua válida; erro da Falix não esconde backups */ }
  }
  json(res, 200, { backups: local });
});
route('POST', '/api/servers/:id/backups', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const { name } = await readJson(req);
  const bid = uid(); const file = `${bid}.zip`;
  const token = crypto.randomBytes(24).toString('hex');
  run('INSERT INTO backups(id,server_id,name,location,file,created_at) VALUES(?,?,?,?,?,?)',
    bid, p.id, (name || `Backup ${new Date().toLocaleString('pt-BR')}`).slice(0, 80),
    acc.server.host_kind === 'falix' ? 'falix' : 'painel', file, now());
  try {
    if (acc.server.host_kind === 'falix') {
      const srv = await falixResolveJob(acc.server);
      if (!srv.external_id) throw new Error('Servidor ainda sendo criado na Falix.');
      const created = await falixCall(srv.owner_id, 'POST', `/servers/${srv.external_id}/backups`, { name });
      run('UPDATE backups SET external_id=?, size_bytes=? WHERE id=?', created.id || null, created.size || 0, bid);
    } else {
      run('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', sha('backup:' + token), 'backup:' + bid, now() + 3600e3);
      await nodeCommand(acc.server, 'backup_create',
        { backupId: bid, uploadUrl: `${PUBLIC_URL}/api/node/backup-upload/${bid}`, uploadToken: token });
    }
    logActivity(acc.user.id, p.id, 'criou backup', name || '');
    json(res, 201, { backup: q('SELECT id,name,size_bytes,location,created_at FROM backups WHERE id=?', bid) });
  } catch (e) { run('DELETE FROM backups WHERE id=?', bid); err(res, 502, e.message); }
});
route('POST', '/api/node/backup-upload/:bid', async (req, res, p) => {
  const token = req.headers['x-backup-token'] || '';
  const s = q('SELECT user_id FROM sessions WHERE token_hash=? AND expires>?', sha('backup:' + token), now());
  if (!s || s.user_id !== 'backup:' + p.bid) return err(res, 401, 'Token de backup inválido.');
  const body = await readBody(req, 2 * 1024 * 1024 * 1024);
  fs.writeFileSync(path.join(DATA, 'backups', `${p.bid}.zip`), body);
  run('UPDATE backups SET size_bytes=? WHERE id=?', body.length, p.bid);
  run('DELETE FROM sessions WHERE token_hash=?', sha('backup:' + token));
  const b = q('SELECT server_id,name FROM backups WHERE id=?', p.bid);
  if (b) { addConsole(b.server_id, [`[NexaHost] Backup "${b.name}" salvo no painel (${(body.length / 1048576).toFixed(1)} MB).`]);
    broadcast('backup', { server_id: b.server_id, backup_id: p.bid }, b.server_id); }
  json(res, 200, { ok: true, size: body.length });
});
route('GET', '/api/servers/:id/backups/:bid/download', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  const b = q('SELECT * FROM backups WHERE id=? AND server_id=?', p.bid, p.id);
  if (!b || !b.file || !fs.existsSync(path.join(DATA, 'backups', b.file)))
    return err(res, 404, 'Backup ainda não chegou ao painel ou fica no provedor.');
  res.writeHead(200, { 'content-type': 'application/zip',
    'content-disposition': `attachment; filename="${b.name.replace(/[^\w.-]+/g, '_')}.zip"` });
  fs.createReadStream(path.join(DATA, 'backups', b.file)).pipe(res);
});
route('POST', '/api/servers/:id/backups/:bid/restore', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const b = q('SELECT * FROM backups WHERE id=? AND server_id=?', p.bid, p.id)
    || (String(p.bid).startsWith('falix:') ? { name: 'backup Falix', external_id: String(p.bid).slice(6) } : null);
  if (!b) return err(res, 404, 'Backup não encontrado.');
  try {
    if (acc.server.host_kind === 'falix') {
      const ext = b.external_id || (String(p.bid).startsWith('falix:') ? String(p.bid).slice(6) : null);
      if (!ext) throw new Error('Backup sem referência na Falix.');
      await falixCall(acc.server.owner_id, 'POST',
        `/servers/${acc.server.external_id}/backups/${encodeURIComponent(ext)}/restore`, {});
      logActivity(acc.user.id, p.id, 'restaurou backup', b.name);
      return json(res, 200, { ok: true, note: 'Restauração iniciada na Falix; acompanhe o status do servidor.' });
    }
    const token = crypto.randomBytes(24).toString('hex');
    run('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', sha('backup:' + token), 'backup:' + p.bid, now() + 3600e3);
    await nodeCommand(acc.server, 'backup_restore',
      { downloadUrl: `${PUBLIC_URL}/api/node/backup-download/${p.bid}`, downloadToken: token });
    logActivity(acc.user.id, p.id, 'restaurou backup', b.name);
    json(res, 200, { ok: true });
  } catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/node/backup-download/:bid', async (req, res, p) => {
  const token = req.headers['x-backup-token'] || '';
  const s = q('SELECT user_id FROM sessions WHERE token_hash=? AND expires>?', sha('backup:' + token), now());
  if (!s || s.user_id !== 'backup:' + p.bid) return err(res, 401, 'Token inválido.');
  const file = path.join(DATA, 'backups', `${p.bid}.zip`);
  if (!fs.existsSync(file)) return err(res, 404, 'Arquivo não encontrado.');
  res.writeHead(200, { 'content-type': 'application/zip' });
  fs.createReadStream(file).pipe(res);
});
route('DELETE', '/api/servers/:id/backups/:bid', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const b = q('SELECT * FROM backups WHERE id=? AND server_id=?', p.bid, p.id);
  const ext = b?.external_id || (String(p.bid).startsWith('falix:') ? String(p.bid).slice(6) : null);
  if (acc.server.host_kind === 'falix' && ext) {
    try { await falixCall(acc.server.owner_id, 'DELETE',
      `/servers/${acc.server.external_id}/backups/${encodeURIComponent(ext)}`); }
    catch (e) { return err(res, 502, e.message); }
  }
  if (b?.file) fs.rmSync(path.join(DATA, 'backups', b.file), { force: true });
  run('DELETE FROM backups WHERE id=? AND server_id=?', p.bid, p.id);
  json(res, 200, { ok: true });
});

// membros / agendamentos / conteúdo
route('GET', '/api/servers/:id/members', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  const owner = q('SELECT id,name,email FROM users WHERE id=?', acc.server.owner_id);
  json(res, 200, { owner, members: qa(`SELECT m.user_id,m.role,u.name,u.email FROM members m
    JOIN users u ON u.id=m.user_id WHERE m.server_id=?`, p.id) });
});
route('POST', '/api/servers/:id/members', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  if (acc.role !== 'dono' && acc.role !== 'admin') return err(res, 403, 'Só o dono compartilha o servidor.');
  const { email, role } = await readJson(req);
  const target = q('SELECT id FROM users WHERE email=?', (email || '').toLowerCase());
  if (!target) return err(res, 404, 'Nenhuma conta NexaHost com este e-mail. Peça para a pessoa criar a conta primeiro.');
  run('INSERT OR REPLACE INTO members(server_id,user_id,role) VALUES(?,?,?)',
    p.id, target.id, role === 'visualizador' ? 'visualizador' : 'membro');
  logActivity(acc.user.id, p.id, 'compartilhou', email);
  json(res, 200, { ok: true });
});
route('DELETE', '/api/servers/:id/members/:userId', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  if (acc.role !== 'dono' && acc.role !== 'admin') return err(res, 403, 'Só o dono gerencia acessos.');
  run('DELETE FROM members WHERE server_id=? AND user_id=?', p.id, p.userId);
  json(res, 200, { ok: true });
});
route('GET', '/api/servers/:id/schedules', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  json(res, 200, { schedules: qa('SELECT * FROM schedules WHERE server_id=?', p.id) });
});
route('POST', '/api/servers/:id/schedules', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const { time, days, action } = await readJson(req);
  if (!/^\d{2}:\d{2}$/.test(time || '') || !['start', 'stop', 'restart', 'backup'].includes(action))
    return err(res, 400, 'Agendamento inválido.');
  const id = uid();
  run('INSERT INTO schedules(id,server_id,time,days,action) VALUES(?,?,?,?,?)',
    id, p.id, time, (days || '0123456').replace(/[^0-6]/g, ''), action);
  json(res, 201, { schedule: q('SELECT * FROM schedules WHERE id=?', id) });
});
route('DELETE', '/api/servers/:id/schedules/:sid', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  run('DELETE FROM schedules WHERE id=? AND server_id=?', p.sid, p.id);
  json(res, 200, { ok: true });
});
route('GET', '/api/store/search', async (req, res, p, url) => {
  const u = needUser(req, res); if (!u) return;
  try { json(res, 200, { results: await storeSearch(url.searchParams.get('source') || 'modrinth',
    url.searchParams.get('q') || '', url.searchParams.get('type') || 'plugin',
    url.searchParams.get('gameVersion') || '', url.searchParams.get('loader') || '') }); }
  catch (e) { err(res, 502, e.message); }
});
route('GET', '/api/servers/:id/content', async (req, res, p) => {
  const acc = needServer(req, res, p.id); if (!acc) return;
  json(res, 200, { content: qa('SELECT * FROM content WHERE server_id=? ORDER BY created_at DESC', p.id) });
});
route('POST', '/api/servers/:id/content/install', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const { source, projectId, name, kind } = await readJson(req);
  const s = acc.server;
  const loader = { paper: 'paper', purpur: 'purpur', folia: 'folia', fabric: 'fabric', quilt: 'quilt',
    forge: 'forge', neoforge: 'neoforge', velocity: 'velocity' }[s.template_id] || '';
  try {
    const dl = await resolveDownload(source, projectId, s.version === 'latest' ? '' : s.version, loader);
    const folder = kind === 'modpack' ? '' : (templates.get(s.template_id)?.addons?.includes('mods') && kind === 'mod' ? 'mods' : 'plugins');
    if (s.host_kind === 'falix') throw new Error('Instalação pela loja na Falix: use a aba de conteúdo da Falix nesta versão.');
    await nodeCommand(s, 'download_file', { url: dl.url, path: folder ? `${folder}/${dl.fileName}` : dl.fileName });
    for (const dep of dl.dependencies)
      await nodeCommand(s, 'download_file', { url: dep.url, path: folder ? `${folder}/${dep.fileName}` : dep.fileName });
    const id = uid();
    run('INSERT INTO content(id,server_id,source,project_id,name,version,file,created_at) VALUES(?,?,?,?,?,?,?,?)',
      id, p.id, source, projectId, name || projectId, dl.version, dl.fileName, now());
    logActivity(acc.user.id, p.id, 'instalou conteúdo', `${name || projectId} (${source})`);
    json(res, 201, { ok: true, version: dl.version, dependencies: dl.dependencies.length });
  } catch (e) { err(res, 502, e.message); }
});
route('DELETE', '/api/servers/:id/content/:cid', async (req, res, p) => {
  const acc = needServer(req, res, p.id, true); if (!acc) return;
  const c = q('SELECT * FROM content WHERE id=? AND server_id=?', p.cid, p.id);
  if (!c) return err(res, 404, 'Conteúdo não encontrado.');
  try {
    const folder = templates.get(acc.server.template_id)?.addons?.includes('mods') ? 'mods' : 'plugins';
    await fileOp(acc, 'delete', { path: `${folder}/${c.file}` }).catch(() =>
      fileOp(acc, 'delete', { path: `plugins/${c.file}` }));
  } catch { /* arquivo pode já ter sido removido manualmente */ }
  run('DELETE FROM content WHERE id=?', p.cid);
  json(res, 200, { ok: true });
});

// máquinas / admin
route('GET', '/api/nodes', async (req, res) => {
  const u = needUser(req, res); if (!u) return;
  json(res, 200, { maxServersPerMachine: MAX_SERVERS_PER_NODE,
    nodes: qa(`SELECT id,name,region,provider,arch,cpu_cores,ram_total_mb,disk_total_mb,port_start,port_end,
      public_address,playit,playit_running,playit_status,playit_claim_url,playit_address,
      limits_mode,last_seen,max_servers FROM nodes ORDER BY created_at`)
    .map(n => { const servers = nodeServerCount(n.id); const max = nodeMaxServers(n);
      return { ...n, max_servers: max, online: now() - n.last_seen < 90000, capacity: nodeCapacity(n.id),
        servers, slotsFree: Math.max(max - servers, 0), full: servers >= max }; }) });
});
route('POST', '/api/nodes', async (req, res) => {
  const u = needAdmin(req, res); if (!u) return;
  const b = await readJson(req);
  const id = uid(); const token = 'nexanode_' + crypto.randomBytes(24).toString('hex');
  const maxServers = Math.min(Math.max(+b.maxServers || MAX_SERVERS_PER_NODE, 1), MAX_SERVERS_PER_NODE);
  run(`INSERT INTO nodes(id,name,token_hash,region,provider,port_start,port_end,public_address,max_servers,created_at)
    VALUES(?,?,?,?,?,?,?,?,?,?)`, id, (b.name || 'Máquina').slice(0, 60), sha(token),
    (b.region || '').slice(0, 60), (b.provider || 'parceiro').slice(0, 40),
    +b.portStart || 25565, +b.portEnd || 25665, (b.publicAddress || '').slice(0, 120), maxServers, now());
  logActivity(u.id, null, 'cadastrou máquina', b.name || '');
  json(res, 201, { node: { id, name: b.name, max_servers: maxServers }, token,
    install: `curl -fsSL https://raw.githubusercontent.com/hyogaz/NexaNode/main/install.sh | sudo NEXAHOST_PANEL=${PUBLIC_URL} NEXANODE_TOKEN=${token} bash`,
    installManual: `NEXAHOST_PANEL=${PUBLIC_URL} NEXANODE_TOKEN=${token} ./nexanode` });
});
route('PATCH', '/api/nodes/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  const b = await readJson(req);
  if (b.max_servers !== undefined)
    b.max_servers = Math.min(Math.max(+b.max_servers || MAX_SERVERS_PER_NODE, 1), MAX_SERVERS_PER_NODE);
  const fields = ['name', 'region', 'provider', 'public_address', 'port_start', 'port_end', 'overcommit', 'max_servers'];
  const sets = [], vals = [];
  for (const f of fields) if (b[f] !== undefined) { sets.push(`${f}=?`); vals.push(b[f]); }
  if (sets.length) run(`UPDATE nodes SET ${sets.join(',')} WHERE id=?`, ...vals, p.id);
  json(res, 200, { ok: true });
});
route('DELETE', '/api/nodes/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  run("UPDATE servers SET node_id=NULL,status='aguardando_maquina' WHERE node_id=?", p.id);
  run('DELETE FROM nodes WHERE id=?', p.id);
  json(res, 200, { ok: true });
});
route('GET', '/api/admin/overview', async (req, res) => {
  const u = needAdmin(req, res); if (!u) return;
  json(res, 200, {
    users: qa('SELECT id,email,name,role,ram_limit_mb,server_limit,created_at FROM users ORDER BY created_at'),
    servers: qa('SELECT * FROM servers ORDER BY created_at DESC').map(pubServer),
    queue: qa("SELECT * FROM servers WHERE status='na_fila' ORDER BY queue_since").map(pubServer),
    providers: qa('SELECT * FROM providers ORDER BY created_at'),
    activity: qa(`SELECT a.*,s.name server_name,u.name user_name FROM activity a
      LEFT JOIN servers s ON s.id=a.server_id LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 100`),
    stats: { users: q('SELECT COUNT(*) c FROM users').c, servers: q('SELECT COUNT(*) c FROM servers').c,
      online: q("SELECT COUNT(*) c FROM servers WHERE status='online'").c,
      nodes: q('SELECT COUNT(*) c FROM nodes').c,
      nodesOnline: qa('SELECT last_seen FROM nodes').filter(n => now() - n.last_seen < 90000).length } });
});
route('PATCH', '/api/admin/users/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  const b = await readJson(req);
  if (b.role && ['user', 'admin'].includes(b.role)) run('UPDATE users SET role=? WHERE id=?', b.role, p.id);
  if (b.ram_limit_mb) run('UPDATE users SET ram_limit_mb=? WHERE id=?', +b.ram_limit_mb, p.id);
  if (b.server_limit) run('UPDATE users SET server_limit=? WHERE id=?', +b.server_limit, p.id);
  json(res, 200, { ok: true });
});
route('POST', '/api/admin/providers', async (req, res) => {
  const u = needAdmin(req, res); if (!u) return;
  const b = await readJson(req);
  const id = uid();
  run('INSERT INTO providers(id,name,kind,region,notes,created_at) VALUES(?,?,?,?,?,?)',
    id, (b.name || '').slice(0, 60), (b.kind || 'manual').slice(0, 40), (b.region || '').slice(0, 60),
    (b.notes || '').slice(0, 300), now());
  json(res, 201, { provider: q('SELECT * FROM providers WHERE id=?', id) });
});
route('PATCH', '/api/admin/providers/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  const b = await readJson(req);
  if (b.enabled !== undefined) run('UPDATE providers SET enabled=? WHERE id=?', b.enabled ? 1 : 0, p.id);
  if (b.notes !== undefined) run('UPDATE providers SET notes=? WHERE id=?', String(b.notes).slice(0, 300), p.id);
  json(res, 200, { ok: true });
});
route('DELETE', '/api/admin/providers/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  run('DELETE FROM providers WHERE id=?', p.id);
  json(res, 200, { ok: true });
});
route('PATCH', '/api/admin/templates/:id', async (req, res, p) => {
  const u = needAdmin(req, res); if (!u) return;
  const { enabled } = await readJson(req);
  run('INSERT OR REPLACE INTO template_state(template_id,enabled) VALUES(?,?)', p.id, enabled ? 1 : 0);
  json(res, 200, { ok: true });
});

// ---------------------------------------------------------------- API do NexaNode
function nodeAuth(req, res) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const node = token && q('SELECT * FROM nodes WHERE token_hash=?', sha(token));
  if (!node) { err(res, 401, 'Token de máquina inválido.'); return null; }
  return node;
}
route('POST', '/api/node/heartbeat', async (req, res) => {
  const node = nodeAuth(req, res); if (!node) return;
  const b = await readJson(req);
  const reportedMax = +b.maxServers > 0
    ? Math.min(nodeMaxServers(node), +b.maxServers) : nodeMaxServers(node);
  // playit: objeto {running,status,claimUrl,address} do NexaNode novo;
  // booleano do antigo continua aceito. Claim/endereço validados aqui.
  const pl = (b.playit && typeof b.playit === 'object') ? b.playit : null;
  const plStatus = pl && ['desligado', 'aguardando_claim', 'aguardando_tunel', 'tunel_ativo'].includes(pl.status)
    ? pl.status : (pl?.running ? 'aguardando_tunel' : '');
  run(`UPDATE nodes SET last_seen=?,arch=?,cpu_cores=?,ram_total_mb=?,disk_total_mb=?,playit=?,
    playit_running=?,playit_status=?,playit_claim_url=?,playit_address=?,limits_mode=?,max_servers=?
    WHERE id=?`, now(), b.arch || '', +b.cpuCores || 0, +b.ramTotalMb || 0, +b.diskTotalMb || 0,
    (pl ? pl.running : b.playit) ? 1 : 0, pl?.running ? 1 : 0, plStatus,
    playitClaimOf(pl?.claimUrl), playitAddressOf(pl?.address),
    b.limitsMode || '', reportedMax, node.id);
  node.max_servers = reportedMax;
  // servidores aguardando máquina entram nesta, se couberem
  for (const s of qa("SELECT * FROM servers WHERE status='aguardando_maquina' AND host_kind='nexanode' ORDER BY created_at")) {
    if (nodeFull(node)) break; // limite de 5: o resto continua aguardando outra máquina
    const port = allocPort(node); if (!port) break;
    setStatus(s.id, templates.get(s.template_id)?.status === 'manual' ? 'manual_pendente' : 'instalando',
      { node_id: node.id, port, region: node.region });
    const fresh = q('SELECT * FROM servers WHERE id=?', s.id);
    if (fresh.status === 'instalando') enqueue(node.id, s.id, 'install', templatePayload(fresh));
    addConsole(s.id, [`[NexaHost] Máquina ${node.name} conectou. Instalação iniciada.`]);
  }
  json(res, 200, { ok: true, nodeId: node.id, name: node.name,
    maxServers: nodeMaxServers(node), servers: nodeServerCount(node.id) });
});
route('GET', '/api/node/commands', async (req, res) => {
  const node = nodeAuth(req, res); if (!node) return;
  run('UPDATE nodes SET last_seen=? WHERE id=?', now(), node.id);
  const cmds = qa("SELECT * FROM commands WHERE node_id=? AND status='pendente' ORDER BY created_at LIMIT 20", node.id);
  for (const c of cmds) run("UPDATE commands SET status='executando' WHERE id=?", c.id);
  json(res, 200, { commands: cmds.map(c => ({ id: c.id, type: c.type, serverId: c.server_id,
    payload: JSON.parse(c.payload) })) });
});
route('POST', '/api/node/commands/:id/result', async (req, res, p) => {
  const node = nodeAuth(req, res); if (!node) return;
  const b = await readJson(req);
  run('UPDATE commands SET status=?,result=?,done_at=? WHERE id=? AND node_id=?',
    b.ok ? 'concluido' : 'erro', JSON.stringify(b.result || {}), now(), p.id, node.id);
  const w = waiters.get(p.id);
  if (w) { clearTimeout(w.timer); waiters.delete(p.id);
    b.ok ? w.resolve(b.result || {}) : w.reject(new Error(b.error || 'A máquina retornou erro.')); }
  const cmd = q('SELECT * FROM commands WHERE id=?', p.id);
  if (cmd?.server_id && !b.ok) addConsole(cmd.server_id, [`[NexaHost] Erro em ${cmd.type}: ${b.error || 'desconhecido'}`]);
  json(res, 200, { ok: true });
});
route('POST', '/api/node/events', async (req, res) => {
  const node = nodeAuth(req, res); if (!node) return;
  const b = await readJson(req);
  run('UPDATE nodes SET last_seen=? WHERE id=?', now(), node.id);
  for (const ev of b.events || []) {
    const s = ev.serverId && q('SELECT * FROM servers WHERE id=? AND node_id=?', ev.serverId, node.id);
    if (ev.type === 'console' && s) addConsole(s.id, ev.lines || []);
    else if (ev.type === 'status' && s) {
      const extra = {};
      if (ev.address) extra.address = ev.address;
      if (ev.error) extra.error = ev.error;
      if (ev.installProgress !== undefined) extra.install_progress = ev.installProgress;
      setStatus(s.id, ev.status, extra);
      if (ev.status === 'online') run('UPDATE servers SET last_players_at=? WHERE id=?', now(), s.id);
    } else if (ev.type === 'metrics' && s) {
      run('INSERT INTO metrics(server_id,node_id,ts,cpu,ram_mb,disk_mb,players) VALUES(?,?,?,?,?,?,?)',
        s.id, node.id, now(), +ev.cpu || 0, +ev.ramMb || 0, +ev.diskMb || 0, +ev.players || 0);
      const players = +ev.players || 0;
      run('UPDATE servers SET players_online=? WHERE id=?', players, s.id);
      if (players > 0) run('UPDATE servers SET last_players_at=? WHERE id=?', now(), s.id);
      broadcast('metrics', { server_id: s.id, cpu: ev.cpu, ram_mb: ev.ramMb, disk_mb: ev.diskMb, players }, s.id);
    } else if (ev.type === 'node_metrics') {
      run('INSERT INTO metrics(server_id,node_id,ts,cpu,ram_mb,disk_mb,players) VALUES(NULL,?,?,?,?,?,0)',
        node.id, now(), +ev.cpu || 0, +ev.ramMb || 0, +ev.diskMb || 0);
    }
  }
  run('DELETE FROM metrics WHERE ts<?', now() - 7 * 864e5);
  json(res, 200, { ok: true });
});

// provedores padrão (informativos, da pesquisa — sem integração inventada)
if (!q('SELECT id FROM providers LIMIT 1')) {
  const seed = [
    ['Falix (conta do usuário)', 'falix', 'Alemanha', '1 servidor grátis de 3 GB/10 GB sem cartão, API oficial. Conecte sua chave em Configurações.'],
    ['Máquina parceira (NexaNode)', 'nexanode', 'Onde estiver a máquina', 'PC/VPS Linux da comunidade com o NexaNode (repo hyogaz/NexaNode), até 5 servidores por máquina. Melhor latência no Brasil; playit.gg atrás de NAT. GitHub Codespaces não é host: os termos do GitHub proíbem hospedar aplicação de produção nele — serve só p/ desenvolver/testar o NexaNode.'],
    ['exaroton (opcional pago)', 'exaroton', 'EU/NA', 'API oficial, pago por uso em créditos. Não é dependência.'],
    ['Railway/Fly/AWS (opcional)', 'cloud', 'Várias', 'Para quem já tem conta; trial/créditos temporários, não base gratuita permanente.'],
  ];
  for (const [name, kind, region, notes] of seed)
    run('INSERT INTO providers(id,name,kind,region,notes,created_at) VALUES(?,?,?,?,?,?)', uid(), name, kind, region, notes, now());
}

// ---------------------------------------------------------------- tarefas periódicas
setInterval(async () => {
  try {
    await promoteQueue();
    // desligamento por inatividade (salva antes via comando stop do template)
    for (const s of qa("SELECT * FROM servers WHERE status='online' AND idle_minutes>0 AND players_online=0")) {
      if (s.last_players_at && now() - s.last_players_at > s.idle_minutes * 60000) {
        addConsole(s.id, [`[NexaHost] Sem jogadores há ${s.idle_minutes} min. Salvando e desligando para liberar a máquina.`]);
        await powerServer(null, s, 'stop').catch(() => {});
        logActivity(null, s.id, 'desligou por inatividade', '');
      }
    }
    // agendamentos
    const d = new Date();
    const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const today = d.toISOString().slice(0, 10) + ' ' + hhmm;
    for (const sch of qa('SELECT * FROM schedules WHERE enabled=1 AND time=?', hhmm)) {
      if (!sch.days.includes(String(d.getDay())) || sch.last_run === today) continue;
      run('UPDATE schedules SET last_run=? WHERE id=?', today, sch.id);
      const s = q('SELECT * FROM servers WHERE id=?', sch.server_id);
      if (!s) continue;
      if (sch.action === 'backup') {
        const bid = uid(); const token = crypto.randomBytes(24).toString('hex');
        run('INSERT INTO backups(id,server_id,name,location,file,created_at) VALUES(?,?,?,?,?,?)',
          bid, s.id, `Automático ${today}`, 'painel', `${bid}.zip`, now());
        run('INSERT INTO sessions(token_hash,user_id,expires) VALUES(?,?,?)', sha('backup:' + token), 'backup:' + bid, now() + 3600e3);
        await nodeCommand(s, 'backup_create', { backupId: bid,
          uploadUrl: `${PUBLIC_URL}/api/node/backup-upload/${bid}`, uploadToken: token }).catch(() => {});
      } else await powerServer(null, s, sch.action).catch(() => {});
      logActivity(null, s.id, 'agendamento executado', sch.action);
    }
    // status Falix
    for (const s of qa("SELECT * FROM servers WHERE host_kind='falix' AND status IN ('online','iniciando','na_fila','parando','instalando')"))
      await falixSync(s);
  } catch (e) { console.error('[nexahost] tarefa periódica:', e.message); }
}, 30000);

// ---------------------------------------------------------------- servidor HTTP + estáticos
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json' };
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, PUBLIC_URL);
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'same-origin');
  try {
    const m = matchRoute(req.method, url.pathname);
    if (m) return await m.fn(req, res, m.params, url);
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/'))
      return err(res, 404, 'Rota não encontrada.');
    // estático com SPA fallback
    let file = path.join(ROOT, 'public', url.pathname === '/' ? 'index.html' : url.pathname);
    if (!file.startsWith(path.join(ROOT, 'public')) || !fs.existsSync(file) || fs.statSync(file).isDirectory())
      file = path.join(ROOT, 'public', 'index.html');
    const ext = path.extname(file);
    const data = fs.readFileSync(file);
    const headers = { 'content-type': MIME[ext] || 'application/octet-stream',
      'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=86400' };
    if ((req.headers['accept-encoding'] || '').includes('gzip') && data.length > 1024) {
      headers['content-encoding'] = 'gzip';
      res.writeHead(200, headers); return res.end(zlib.gzipSync(data));
    }
    res.writeHead(200, headers); res.end(data);
  } catch (e) {
    console.error('[nexahost]', req.method, url.pathname, e);
    if (!res.headersSent) err(res, 500, e.message || 'Erro interno.');
  }
});
server.on('upgrade', (req, socket) => {
  const url = new URL(req.url, PUBLIC_URL);
  if (url.pathname !== '/ws') return socket.destroy();
  const user = currentUser(req);
  if (!user) return socket.destroy();
  const accept = crypto.createHash('sha1')
    .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const client = { socket, userId: user.id, role: user.role };
  wsClients.add(client);
  wsSend(client, { event: 'hello', data: { version: VERSION } });
  socket.on('data', buf => { if (buf[0] === 0x88) socket.end(); }); // close frame
  socket.on('close', () => wsClients.delete(client));
  socket.on('error', () => wsClients.delete(client));
});
server.listen(PORT, HOST, () => console.log(`[nexahost] painel ${VERSION} em ${PUBLIC_URL} (porta ${PORT})`));
