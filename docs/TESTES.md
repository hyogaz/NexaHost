# Relatório de testes — Genesis 0.1.0

Ambiente: VM de desenvolvimento (4 núcleos compartilhados, 8 GB), painel e
NexaNode reais, downloads oficiais. Não é a máquina do Yuri nem prova de
latência brasileira.

## Ponta a ponta (real, sem simulação)

### Minecraft Paper 1.21.4 — ✅
- Criado pelo painel, instalado pelo NexaNode via API Fill da PaperMC
  (SHA-256 conferido) + jar oficial da Mojang pré-baixado para o cache do
  Paperclip.
- Ligou até `Done (84.863s)`, console ao vivo, comando `list` respondido
  (`There are 0 of a max of 10 players online`), métricas reais
  (CPU/RAM/disco), listagem de arquivos e busca Modrinth (EssentialsX).
- Achados corrigidos no caminho: proxy do Java, pipe de console do
  processo, query UDP como opt-in (`NEXANODE_QUERY=1`) porque host
  restrito derrubava a thread de query.

### Terraria Vanilla 1.4.5.8 — ✅ ciclo completo
- Instalou de terraria.org, gerou mundo, ligou
  (`Aguardando na porta… Servidor inicializado.`), backup de **72 MB**
  enviado e guardado no painel, parou salvando (`Salvando antes de
  sair...`) e **restaurou** o backup.
- Achados corrigidos: detector de "online" em pt-BR, coalescer linhas de
  progresso da geração de mundo, mundo pequeno por padrão, poda do
  console no banco sem travar o painel.

## Automatizados
- Painel: 6/6 (`node --test tests/panel.test.mjs`) — status, auth,
  primeira conta admin, catálogo com 30 softwares, servidor sem máquina
  aguardando (sem fingir online), senha errada, OAuth sem credencial
  explicando o que falta.
- NexaNode: `go vet` limpo, `go test ./...` verde (jail de arquivos,
  comparação de versões, ZIP/restauração).

## Não provado ainda (honestidade)
- Falix de ponta a ponta: adaptador implementado contra a API oficial
  documentada, mas falta testar com uma conta/chave real.
- Demais templates experimentais: instaladores implementados pelas fontes
  oficiais, sem teste individual de boot nesta versão.
- Login OAuth GitHub/Discord: fluxo implementado, falta credencial real.
- Publicação: painel ainda não está no ar em host público.
- Jogador real conectando de fora (NAT/playit) e latência no Brasil.

## Rodada 2026-12-28 (frente Falix + NexaNode, sem conta real)

- **Adaptador Falix auditado contra o OpenAPI oficial** (`/api/v2/openapi.json`):
  a criação estava com o corpo errado (`application_id`/`memory`) e falharia
  sempre — corrigido p/ `{name, subdomain, application:{id}, plan:{type:'free'},
  eula_accepted}` com job assíncrono resolvido no sync; `/me` lia
  `username` no lugar errado; arquivos usavam `path=` em vez de `directory=` e
  formatos de mkdir/compress fora do contrato; importar não confirmava que o
  servidor era da conta. Também: timeout, erro 429/`verification_required`
  com link de verificação, upload/download por URL assinada, backup
  listar/criar/restaurar/excluir pela API.
- **Mock fiel à spec**: `tests/falix.test.mjs` 9/9 (chave errada não salva,
  EULA obrigatória, corpo oficial, job→external_id/endereço, verificação no
  power, arquivos, backup sem duplicar, importação alheia recusada).
  Mock prova o contrato, **não** a conta real.
- **NexaNode**: bug real achado pelo teste novo — `systemd-run` "iniciava" e
  morria sem bus, e o fallback nunca disparava; agora há janela de graça +
  reserva direta. Kill derruba o grupo de processos; corridas de
  status/jogadores/console corrigidas (`go test -race` verde); jail bloqueia
  symlink p/ fora; unzip ignora symlink e tem teto anti zip-bomb.
- **Ciclo automatizado** (`nexanode/lifecycle_test.go`): servidor fake do
  template Terraria ligou→online→backup com upload→parou→restaurou mundo.
- Binários `dist/nexanode-linux-{amd64,arm64}` rebuildados desta fonte.

### Só a conta/máquina real confirma
- Falix com chave real do Senhor: criar o servidor grátis, verificação de
  start, upload multipart (campo `file` não documentado na spec), latência
  Alemanha→Brasil. Passo exato: ele gera a chave em
  client.falixnodes.net/tools/api-keys e cola **no painel** (Configurações),
  nunca no chat.
- NexaNode em máquina parceira real atrás de NAT/playit e jogador externo.

## Rodada 2026-12-28 (0.2.0 — máquina parceira, limite de 5)

- **Rota Codespace-como-host descartada**: termos oficiais do GitHub
  proíbem hospedar aplicação de produção / atividade alheia a
  desenvolvimento e teste no Codespaces (penalidade: restrição de acesso
  e desativação de repo); quota grátis 60 h/mês (2 núcleos), idle desliga
  sozinho e porta pública é só HTTP/HTTPS. Devcontainer do repo NexaNode
  é só p/ desenvolver/testar o agente.
- **Limite de 5 servidores por máquina** imposto no painel
  (`tests/limite.test.mjs`: máquina online via heartbeat real, 5 criados,
  6º recusado 409 com erro em pt-BR escolhendo a máquina e no automático,
  teto não sobe pedindo 99) e no NexaNode (`limit_test.go`: 6º recusado,
  existente passa, env não sobe o teto). Painel 17/17, Go vet + race verdes.
- **Prévia executada**: painel local 0.2.0 + binário NexaNode amd64 real
  conectou com token gerado pela API e apareceu Online 0/5 no
  `GET /api/nodes`. Não provado: instalação systemd em máquina real do
  Senhor/amigo, jogador externo via playit, release pública do NexaNode
  (repo ainda não publicado nesta rodada).
