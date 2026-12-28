import { test, before, after } from 'node:test';
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 18099;
const BASE = `http://localhost:${PORT}`;
let proc, cookie = '';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexahost-test-'));

async function call(method, p, body) {
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', cookie },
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

test('status público', async () => {
  const { status, data } = await call('GET', '/api/status');
  assert.equal(status, 200); assert.equal(data.name, 'NexaHost');
});
test('sem login não acessa API', async () => {
  cookie = '';
  const { status } = await call('GET', '/api/servers');
  assert.equal(status, 401);
});
test('primeira conta vira admin e catálogo tem 30 softwares', async () => {
  const reg = await call('POST', '/api/auth/register',
    { name: 'Teste', email: 'teste@nexa.dev', password: 'senha12345' });
  assert.equal(reg.status, 201); assert.equal(reg.data.user.role, 'admin');
  const { data } = await call('GET', '/api/templates');
  assert.equal(data.templates.length, 30);
  const byStatus = {};
  for (const t of data.templates) byStatus[t.status] = (byStatus[t.status] || 0) + 1;
  assert.ok(byStatus.funcional >= 8, JSON.stringify(byStatus));
});
test('criar servidor sem máquina fica aguardando, sem fingir online', async () => {
  const { status, data } = await call('POST', '/api/servers',
    { name: 'Sem máquina', templateId: 'paper', version: '1.21.4', ramMb: 1024 });
  assert.equal(status, 201);
  assert.equal(data.server.status, 'aguardando_maquina');
});
test('senha errada é recusada', async () => {
  cookie = '';
  const { status } = await call('POST', '/api/auth/login',
    { email: 'teste@nexa.dev', password: 'errada123' });
  assert.equal(status, 401);
});
test('OAuth não configurado explica a credencial que falta', async () => {
  const r = await fetch(BASE + '/auth/github');
  assert.equal(r.status, 501);
  const d = await r.json();
  assert.match(d.error, /GITHUB_CLIENT_ID/);
});
test('Terraria: tamanho do mundo 1/2/3, padrão grande, troca nas configurações', async () => {
  const login = await call('POST', '/api/auth/login',
    { email: 'teste@nexa.dev', password: 'senha12345' });
  assert.equal(login.status, 200);
  for (const size of [1, 2, 3]) {
    const { status, data } = await call('POST', '/api/servers',
      { name: 'Terraria ' + size, templateId: 'terraria', ramMb: 1024, worldSize: size });
    assert.equal(status, 201);
    assert.equal(data.server.world_size, size);
  }
  // sem informar: padrão grande (3); inválido também cai no grande
  const padrao = await call('POST', '/api/servers',
    { name: 'Terraria padrão', templateId: 'terraria', ramMb: 1024 });
  assert.equal(padrao.data.server.world_size, 3);
  const invalido = await call('POST', '/api/servers',
    { name: 'Terraria inválido', templateId: 'terraria', ramMb: 1024, worldSize: 9 });
  assert.equal(invalido.data.server.world_size, 3);
  // trocar nas configurações persiste (vale pro próximo mundo gerado)
  const id = padrao.data.server.id;
  const patch = await call('PATCH', '/api/servers/' + id, { world_size: 2 });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.server.world_size, 2);
});
