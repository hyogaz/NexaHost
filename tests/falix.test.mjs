// Adaptador Falix contra mock fiel ao OpenAPI oficial (2026-12-28).
// Sem conta real: prova o contrato (corpos, job assíncrono, erros), não a Falix.
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18098, MOCK = 18097;
const BASE = `http://localhost:${PORT}`;
let proc, mock, cookie = '';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexahost-falix-'));
const seen = []; // {method,path,body,auth}
let jobPolls = 0, powerFails = false, falixState = 'online';

function mockHandler(req, res) {
  const chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    const raw = Buffer.concat(chunks).toString();
    let body = null; try { body = JSON.parse(raw); } catch {}
    const url = new URL(req.url, 'http://x');
    seen.push({ method: req.method, path: url.pathname + url.search, body,
      auth: req.headers.authorization, raw });
    const send = (code, obj) => { res.writeHead(code, { 'content-type': 'application/json' });
      res.end(JSON.stringify(obj)); };
    const p = url.pathname;
    if (req.headers.authorization !== 'Bearer flx_live_teste123456')
      return send(401, { error: { code: 'unauthorized', message: 'chave inválida' }, request_id: 'r1' });
    if (p === '/me') return send(200, { data: { account: { object: 'account', id: 42, username: 'senhor_teste' },
      key: { object: 'api_key', id: 1, name: 'nexa', prefix: 'flx_live_', scopes: ['servers:read', 'servers:power'], rate_limit_per_minute: 60, created_at: '2026-12-28T00:00:00Z' } } });
    if (p === '/applications') return send(200, { data: [
      { object: 'application', id: 7, slug: 'paper', name: 'Paper', kind: 'game', icon: 'paper', free_tier: true },
      { object: 'application', id: 9, slug: 'terraria', name: 'Terraria', kind: 'game', icon: 't', free_tier: true }] });
    if (p === '/servers' && req.method === 'POST') {
      // valida o contrato oficial: campos obrigatórios e nada além
      const ok = body?.name && body?.subdomain && body?.application?.id === 7 &&
        body?.plan?.type === 'free' && body?.eula_accepted === true &&
        !('application_id' in body) && !('memory' in body);
      if (!ok) return send(422, { error: { code: 'validation_failed', message: 'inválido',
        errors: [{ field: 'subdomain', message: 'obrigatório' }] }, request_id: 'r2' });
      return send(202, { data: { object: 'server_creation', job_id: 'job-1', status: 'running',
        application: 'paper', plan: 'free', name: body.name, subdomain: body.subdomain,
        server: null, created_at: '2026-12-28T00:00:00Z', updated_at: '2026-12-28T00:00:00Z' } });
    }
    if (p === '/account/servers/create-jobs/job-1') {
      jobPolls++;
      if (jobPolls < 2) return send(200, { data: { object: 'server_creation', job_id: 'job-1',
        status: 'running', application: 'paper', plan: 'free', name: 'Meu servidor', server: null,
        created_at: '2026-12-28T00:00:00Z', updated_at: '2026-12-28T00:00:00Z' } });
      return send(200, { data: { object: 'server_creation', job_id: 'job-1', status: 'completed',
        application: 'paper', plan: 'free', name: 'Meu servidor',
        server: { id: 555, allocation: { hostname: 'meu.falixsrv.me', ip: '1.2.3.4', port: 25565 } },
        created_at: '2026-12-28T00:00:00Z', updated_at: '2026-12-28T00:01:00Z' } });
    }
    if (p === '/servers/555' && req.method === 'GET') return send(200, { data: { object: 'server', id: 555,
      uuid: 'u', short_uuid: 's', name: 'Meu servidor',
      limits: { memory_mib: 3072, disk_mib: 10240, cpu_percent: 100, backups: 1, allocations: 1, databases: 0 },
      software: {}, allocation: { hostname: 'meu.falixsrv.me', ip: '1.2.3.4', port: 25565 } } });
    if (p === '/servers/555/status') return send(200, { data: { state: falixState, node_ready: true,
      storage_node: false, resources: { cpu_percent: 12.5, memory_bytes: 1e9, disk_bytes: 2e9,
        network_rx_bytes: 1, network_tx_bytes: 2, uptime_seconds: 60 } } });
    if (p === '/servers/555/power') {
      if (powerFails) return send(403, { error: { code: 'verification_required',
        message: 'verify', action_url: 'https://client.falixnodes.net/verify/abc' }, request_id: 'r3' });
      return send(202, { data: { object: 'power', signal: body.signal, state: 'starting' } });
    }
    if (p === '/servers/555/files' && req.method === 'GET') {
      assert.match(url.search, /directory=/);
      return send(200, { data: [{ object: 'file', name: 'world', path: '/world', is_file: false,
        is_directory: true, is_symlink: false, size: 0 },
        { object: 'file', name: 'server.properties', path: '/server.properties', is_file: true,
          is_directory: false, is_symlink: false, size: 123 }],
        pagination: { total: 2, limit: 100, offset: 0, has_more: false }, directory: '/' });
    }
    if (p === '/servers/555/files/folder') return send(201, { data: { object: 'file_action', action: 'folder', paths: ['/nova'] } });
    if (p === '/servers/555/files/compress') return send(200, { data: { object: 'file_action', action: 'compress', paths: ['/world.zip'] } });
    if (p === '/servers/555/backups' && req.method === 'POST')
      return send(202, { data: { object: 'server_backup', id: 'bk-uuid-1', name: body.name || 'b',
        status: 'creating', locked: false, automatic: false, disk: 'falcon', size: 0 } });
    if (p === '/servers/555/backups' && req.method === 'GET')
      return send(200, { data: [{ object: 'server_backup', id: 'bk-uuid-1', name: 'antes',
        status: 'completed', locked: false, automatic: false, disk: 'falcon', size: 999,
        created_at: '2026-12-28T01:00:00Z' }], limits: {}, pagination: { total: 1, limit: 100, offset: 0, has_more: false } });
    if (p === '/servers/555/backups/bk-uuid-1/restore') return send(202, { data: { ok: true } });
    if (p === '/servers/999') return send(404, { error: { code: 'not_found', message: 'não existe' }, request_id: 'r4' });
    return send(404, { error: { code: 'not_found', message: 'rota mock: ' + p }, request_id: 'r5' });
  });
}

async function call(method, p, body) {
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie },
    body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
let serverId;
before(async () => {
  mock = http.createServer(mockHandler);
  await new Promise(r => mock.listen(MOCK, r));
  proc = spawn('node', ['panel/server.mjs'], { cwd: path.join(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, PUBLIC_URL: BASE,
      PANEL_SECRET: 'teste', FALIX_API_BASE: `http://localhost:${MOCK}` } });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/api/status'); if (r.ok) break; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  await call('POST', '/api/auth/register', { name: 'Teste', email: 'falix@nexa.dev', password: 'senha12345' });
});
after(() => { proc.kill(); mock.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('chave errada é recusada e não fica salva', async () => {
  const r = await call('POST', '/api/me/integrations/falix', { apiKey: 'flx_live_errada000000' });
  assert.equal(r.status, 400);
  const list = await call('GET', '/api/me/integrations');
  assert.equal(list.data.integrations.length, 0);
});
test('conectar lê account.username e escopos do /me oficial', async () => {
  const r = await call('POST', '/api/me/integrations/falix', { apiKey: 'flx_live_teste123456' });
  assert.equal(r.status, 200);
  assert.equal(r.data.meta.account, 'senhor_teste');
  assert.deepEqual(r.data.meta.scopes, ['servers:read', 'servers:power']);
});
test('Minecraft sem EULA não cria', async () => {
  const r = await call('POST', '/api/servers', { name: 'Meu servidor', templateId: 'paper', hostKind: 'falix' });
  assert.equal(r.status, 400); assert.match(r.data.error, /EULA/);
});
test('criar manda o corpo oficial e guarda o job assíncrono', async () => {
  const r = await call('POST', '/api/servers',
    { name: 'Meu servidor', templateId: 'paper', hostKind: 'falix', eulaAccepted: true });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  serverId = r.data.server.id;
  assert.equal(r.data.server.status, 'instalando');
  assert.equal(r.data.server.ram_mb, 3072); // plano grátis real, não o slider
  const post = seen.find(x => x.method === 'POST' && x.path === '/servers');
  assert.equal(post.body.application.id, 7);
  assert.equal(post.body.plan.type, 'free');
  assert.match(post.body.subdomain, /^meu-servidor-[0-9a-f]{6}$/);
  const apps = seen.find(x => x.path.startsWith('/applications'));
  assert.match(apps.path, /free_tier=true/);
});
test('sync resolve o job, grava external_id/endereço e lê state online', async () => {
  await call('GET', `/api/servers/${serverId}`); // job ainda running
  const r = await call('GET', `/api/servers/${serverId}`); // job completed + status
  assert.equal(r.data.server.external_id, '555');
  assert.equal(r.data.server.address, 'meu.falixsrv.me');
  assert.equal(r.data.server.status, 'online');
});
test('power verification_required vira instrução com link, sem fingir ligando', async () => {
  falixState = 'offline';
  await call('GET', `/api/servers/${serverId}`); // sync p/ offline
  powerFails = true;
  const r = await call('POST', `/api/servers/${serverId}/power`, { action: 'start' });
  powerFails = false; falixState = 'online';
  assert.notEqual(r.status, 200, JSON.stringify(r.data));
  assert.match(r.data.error, /verificação rápida/);
  assert.match(r.data.error, /falixnodes\.net\/verify\/abc/);
  const after = await call('GET', `/api/servers/${serverId}`);
  assert.equal(after.data.server.status, 'online'); // sync real, não 'iniciando' preso
});
test('arquivos: list usa directory= e normaliza dir/size; mkdir/compress no formato oficial', async () => {
  const list = await call('GET', `/api/servers/${serverId}/files?path=`);
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.equal(list.data.items[0].dir, true);
  assert.equal(list.data.items[1].size, 123);
  const mk = await call('POST', `/api/servers/${serverId}/files/mkdir`, { path: 'plugins/nova' });
  assert.equal(mk.status, 200, JSON.stringify(mk.data));
  const folder = seen.find(x => x.path === '/servers/555/files/folder');
  assert.deepEqual(folder.body, { path: '/plugins', name: 'nova' });
  await call('POST', `/api/servers/${serverId}/files/compress`, { path: 'world' });
  const comp = seen.find(x => x.path === '/servers/555/files/compress');
  assert.deepEqual(comp.body, { paths: ['/world'] });
});
test('backup Falix guarda uuid, lista mescla e restore chama a API', async () => {
  const c = await call('POST', `/api/servers/${serverId}/backups`, { name: 'antes' });
  assert.equal(c.status, 201, JSON.stringify(c.data));
  const list = await call('GET', `/api/servers/${serverId}/backups`);
  assert.equal(list.data.backups.length, 1); // sem duplicar o remoto
  assert.equal(list.data.backups[0].external_id, 'bk-uuid-1');
  const r = await call('POST', `/api/servers/${serverId}/backups/${list.data.backups[0].id}/restore`, {});
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(seen.some(x => x.path === '/servers/555/backups/bk-uuid-1/restore'));
});
test('importar servidor que não é da conta é recusado', async () => {
  const r = await call('POST', '/api/servers/import-falix', { falixId: 999, name: 'Alheio' });
  assert.equal(r.status, 502);
  assert.match(r.data.error, /confirmar/);
});
