// Limite de 5 servidores por máquina parceira, imposto pelo painel:
// cria máquina, simula heartbeat dela (token real da API), cria 5
// servidores nela e prova que o 6º é recusado com erro claro em pt-BR,
// tanto escolhendo a máquina quanto no automático.
import { test, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18101;
const BASE = `http://localhost:${PORT}`;
let proc, cookie = '', nodeId = '', nodeToken = '';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexahost-limite-'));

async function call(method, p, body, headers = {}) {
  const r = await fetch(BASE + p, { method,
    headers: { 'content-type': 'application/json', cookie, ...headers },
    body: body ? JSON.stringify(body) : undefined });
  const set = r.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  return { status: r.status, data: await r.json().catch(() => ({})) };
}
before(async () => {
  proc = spawn('node', ['panel/server.mjs'], { cwd: path.join(import.meta.dirname, '..'),
    env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, PUBLIC_URL: BASE, PANEL_SECRET: 'teste' } });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE + '/api/status'); if (r.ok) return; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('painel não subiu');
});
after(() => { proc.kill(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test('status anuncia limite de 5 por máquina', async () => {
  const { status, data } = await call('GET', '/api/status');
  assert.equal(status, 200);
  assert.equal(data.nexanode.maxServersPerMachine, 5);
});

test('5 servidores entram, o 6º é recusado (escolhendo a máquina e no automático)', async () => {
  const reg = await call('POST', '/api/auth/register',
    { name: 'Teste', email: 'limite@nexa.dev', password: 'senha12345' });
  assert.equal(reg.status, 201); assert.equal(reg.data.user.role, 'admin');

  const created = await call('POST', '/api/nodes', { name: 'PC parceiro', region: 'Brasil', maxServers: 99 });
  assert.equal(created.status, 201);
  assert.equal(created.data.node.max_servers, 5, 'teto não passa de 5 nem pedindo 99');
  nodeId = created.data.node.id; nodeToken = created.data.token;
  assert.match(created.data.install, /hyogaz\/NexaNode/);

  const hb = await call('POST', '/api/node/heartbeat',
    { arch: 'amd64', cpuCores: 4, ramTotalMb: 16384, diskTotalMb: 50000, maxServers: 5 },
    { authorization: `Bearer ${nodeToken}` });
  assert.equal(hb.status, 200);
  assert.equal(hb.data.maxServers, 5);

  for (let i = 1; i <= 5; i++) {
    const r = await call('POST', '/api/servers',
      { name: `Servidor ${i}`, templateId: 'paper', version: '1.21.4', ramMb: 1024, nodeId });
    assert.equal(r.status, 201, `servidor ${i}: ${JSON.stringify(r.data)}`);
    assert.equal(r.data.server.node_id, nodeId);
  }
  const sixth = await call('POST', '/api/servers',
    { name: 'Servidor 6', templateId: 'paper', version: '1.21.4', ramMb: 1024, nodeId });
  assert.equal(sixth.status, 409);
  assert.match(sixth.data.error, /Limite de 5 servidores por máquina atingido/);

  const auto = await call('POST', '/api/servers',
    { name: 'Servidor 7', templateId: 'paper', version: '1.21.4', ramMb: 1024 });
  assert.equal(auto.status, 409);
  assert.match(auto.data.error, /todas as máquinas online estão lotadas/);

  const { data } = await call('GET', '/api/nodes');
  const node = data.nodes.find(n => n.id === nodeId);
  assert.equal(node.servers, 5);
  assert.equal(node.max_servers, 5);
  assert.equal(node.slotsFree, 0);
  assert.equal(node.full, true);
});
