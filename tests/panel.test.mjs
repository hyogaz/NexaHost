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
  // padrões do Senhor: Corrupção, Clássico, semente aleatória gerada e guardada
  assert.equal(padrao.data.server.world_evil, 1);
  assert.equal(padrao.data.server.world_difficulty, 0);
  assert.match(padrao.data.server.world_seed, /^\d+$/);
  // opções editáveis persistem; inválidos caem nos padrões
  const opt = await call('PATCH', '/api/servers/' + id,
    { world_seed: 'minha-seed', world_evil: 2, world_difficulty: 2 });
  assert.equal(opt.data.server.world_seed, 'minha-seed');
  assert.equal(opt.data.server.world_evil, 2);
  assert.equal(opt.data.server.world_difficulty, 2);
  const inv = await call('PATCH', '/api/servers/' + id, { world_evil: 9, world_difficulty: 9 });
  assert.equal(inv.data.server.world_evil, 1);
  assert.equal(inv.data.server.world_difficulty, 0);
});
test('playit: heartbeat guarda claim/endereço, servidor expõe endereço efetivo e manual', async () => {
  await call('POST', '/api/auth/login', { email: 'teste@nexa.dev', password: 'senha12345' });
  const nodeRes = await call('POST', '/api/nodes', { name: 'pcmachine-teste', region: 'Virginia' });
  assert.equal(nodeRes.status, 201);
  const token = nodeRes.data.token;
  const hb = body => fetch(BASE + '/api/node/heartbeat', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
    body: JSON.stringify(body) });
  // aguardando claim
  let r = await hb({ arch: 'amd64', maxServers: 5, playit: { running: true,
    status: 'aguardando_claim', claimUrl: 'https://playit.gg/claim/TESTE123' } });
  assert.equal(r.status, 200);
  let nodes = (await call('GET', '/api/nodes')).data.nodes;
  let node = nodes.find(n => n.name === 'pcmachine-teste');
  assert.equal(node.playit_status, 'aguardando_claim');
  assert.equal(node.playit_claim_url, 'https://playit.gg/claim/TESTE123');
  // túnel ativo + tentativa de injetar claim/endereço inválidos é barrada
  r = await hb({ arch: 'amd64', maxServers: 5, playit: { running: true, status: 'tunel_ativo',
    claimUrl: 'https://evil.example/claim/x', address: 'terraria-teste.gl.at.ply.gg:25565' } });
  assert.equal(r.status, 200);
  nodes = (await call('GET', '/api/nodes')).data.nodes;
  node = nodes.find(n => n.name === 'pcmachine-teste');
  assert.equal(node.playit_address, 'terraria-teste.gl.at.ply.gg:25565');
  assert.equal(node.playit_claim_url, '');
  // servidor nesta máquina expõe o endereço do túnel (máquina nova p/
  // não esbarrar no limite de 5 já preenchido pelos aguardando acima)
  const node2Res = await call('POST', '/api/nodes', { name: 'pcmachine-teste-2', region: 'Virginia' });
  const srv = await call('POST', '/api/servers',
    { name: 'Terraria playit', templateId: 'terraria', ramMb: 1024, nodeId: node2Res.data.node.id });
  assert.equal(srv.status, 201, JSON.stringify(srv.data));
  const hb2 = await fetch(BASE + '/api/node/heartbeat', { method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + node2Res.data.token },
    body: JSON.stringify({ arch: 'amd64', maxServers: 5, playit: { running: true,
      status: 'tunel_ativo', address: 'terraria-teste.gl.at.ply.gg:25565' } }) });
  assert.equal(hb2.status, 200);
  const got = await call('GET', '/api/servers/' + srv.data.server.id);
  assert.equal(got.data.server.effective_address, 'terraria-teste.gl.at.ply.gg:25565');
  assert.equal(got.data.server.playit.address, 'terraria-teste.gl.at.ply.gg:25565');
  // IP principal é o do playit; manual é só fallback, inválido é limpo
  const patch = await call('PATCH', '/api/servers/' + srv.data.server.id,
    { public_address_manual: 'meu.gl.at.ply.gg:12345' });
  assert.equal(patch.data.server.public_address_manual, 'meu.gl.at.ply.gg:12345');
  assert.equal(patch.data.server.effective_address, 'terraria-teste.gl.at.ply.gg:25565');
  const bad = await call('PATCH', '/api/servers/' + srv.data.server.id,
    { public_address_manual: 'javascript:alert(1)' });
  assert.equal(bad.data.server.public_address_manual, '');
});
