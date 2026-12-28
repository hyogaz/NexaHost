# Publicação do NexaHost — roteiro

Estado em 2026-12-28: pacote revisado e pronto. Nada foi publicado ainda;
os passos marcados **[Senhor]** dependem de decisão ou login dele.
Segredos nunca pelo chat: cada valor é colado direto no campo do provedor.

## O que já está pronto (não depende de ninguém)

- Sem segredos no pacote (varredura feita; só `.env.example` com campos vazios).
- `.gitignore` cobre `.env`, dados, `.tools/`, `dist/` (binários do NexaNode
  saem pelo CI/Release, não vão no Git) e ZIPs. `.dockerignore` equivalente.
- `LICENSE` MIT, README de publicação com prévias reais e limites honestos.
- CI (`.github/workflows/ci.yml`): testes do painel + `go vet/test` e build
  do NexaNode linux amd64/arm64 a cada push/PR.
- `railway.json`: deploy pelo `panel/Dockerfile`, healthcheck `/api/status`.
- Validado localmente em 2026-12-28: painel 6/6 testes, Go vet/test verde,
  build arm64 OK, compose YAML OK, painel subiu e respondeu
  `GET /api/status` (0.1.0). Docker não existe na VM de desenvolvimento,
  então o build da imagem em si só confirma no primeiro deploy/CI.

## Passo 1 — GitHub **[Senhor decide]**

1. Decidir: repositório **público ou privado** em `Salabimsgoat/NexaHost`
   (nome sugerido). Público combina com MIT e CI grátis ilimitado;
   privado também funciona no plano free.
2. Com o "sim" dele, a Sexta Feira cria o repo e sobe os arquivos pelo
   navegador logado na conta dele (conta Google/GitHub já permitida,
   segundo ele em 2026-12-28) — ele só confirma se o GitHub pedir
   verificação (sudo mode/código por e-mail).
3. Conferir: Actions verde (painel + nexanode) e, se quiser, Release
   v0.1.0 com os binários do NexaNode gerados pelo CI.

## Passo 2 — Painel no Railway Free **[Senhor cola 2 valores]**

Sem cartão: plano Free com US$ 5/mês renováveis; o painel dorme ocioso e
acorda no acesso (limite honesto do grátis).

1. railway.com → Login with GitHub (conta dele).
2. New Project → Deploy from GitHub repo → `Salabimsgoat/NexaHost`.
   O `railway.json` já aponta o Dockerfile e o healthcheck.
3. No serviço: **Volumes → Add Volume**, mount path `/data`
   (sem isso o SQLite some a cada redeploy).
4. **Variables** — colar direto nos campos:
   - `PANEL_SECRET`: gerar um valor longo e aleatório e colar lá
     (nunca mandar pelo chat; ele cifra as chaves de integração).
   - `ADMIN_EMAIL`: e-mail que ele vai usar no cadastro (vira admin).
   - `ALLOW_REGISTRATION`: deixar `true` só até ele criar a conta.
   - `PUBLIC_URL`: depois do passo 5, a URL pública gerada.
5. **Settings → Networking → Generate Domain** e copiar a URL para
   `PUBLIC_URL`; redeploy.
6. Abrir a URL, **criar a primeira conta na hora** (ela vira admin) e
   voltar em Variables para `ALLOW_REGISTRATION=false` se o painel for
   só dele/comunidade fechada.
7. Conferir `https://<dominio>/api/status` respondendo `0.1.0`.

Alternativa Cloudflare: o frontend iria no Pages, mas o backend Node +
SQLite não roda em Workers sem adaptador — não é caminho de hoje.
Railway é a rota pronta.

## Passo 3 — Servidor grátis de verdade **[Senhor, opcional]**

- **Falix**: criar conta grátis em falixnodes.net (sem cartão), gerar a
  chave de API e colar no painel em Perfil/Integrações — a chave fica
  cifrada com o `PANEL_SECRET`. 1 servidor 3 GB na Alemanha.
- **Máquina parceira**: Administração → Cadastrar máquina gera o token e
  o comando do NexaNode; rodar na máquina da comunidade (latência BR).
  Atrás de NAT, playit.gg para os jogadores entrarem.
- OAuth GitHub/Discord e chave CurseForge são opcionais
  (`docs/CREDENCIAIS.md`); sem eles, e-mail/senha e Modrinth/Hangar
  já funcionam.

## Decisões que faltam dele

1. Repo público ou privado? Nome `NexaHost` confirmado?
2. Publicar o painel no Railway agora ou deixar local por enquanto?
3. Conectar a conta Falix dele já na estreia ou depois?
