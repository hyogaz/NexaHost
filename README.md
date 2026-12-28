# 🟣 NexaHost 0.2.0 — Genesis + máquina parceira

Plataforma de hospedagem de servidores de jogos, inspirada na praticidade do
Aternos, Pterodactyl e FalixNodes, com identidade própria preto/roxo e
interface em português brasileiro. Leve o bastante para um i5-2450M com
Intel HD Graphics 3000.

![Dashboard](docs/previews/02-dashboard-desktop.png)

## A verdade sobre "grátis" (leia antes)

Pesquisamos os provedores um a um (`docs/research/provedores.md`).
**Não existe VPS de jogo gratuita permanente sem cartão** onde rodar uma
frota própria: os genéricos pedem cartão, são temporários, dormem com RAM
insuficiente ou proíbem o uso (GitHub Actions/Codespaces como host viola os
termos). O NexaHost foi desenhado em cima do que existe de legítimo:

1. **Painel grátis sem cartão** — Cloudflare Pages/Workers ou Railway Free,
   banco SQLite embutido (ou PostgreSQL Neon/Supabase), GitHub Actions para
   CI e releases do NexaNode.
2. **Servidor grátis na sua conta Falix** — 1 servidor de 3 GB/10 GB na
   Alemanha, sem cartão, integrado pela **API pública oficial** com a sua
   chave. Ping alto do Brasil, mas é grátis de verdade.
3. **Máquinas parceiras com NexaNode** — um PC/VPS Linux da comunidade
   rodando nosso agente em Go (repositório próprio
   [hyogaz/NexaNode](https://github.com/hyogaz/NexaNode), instalador +
   serviço systemd). **No máximo 5 servidores por máquina**, imposto no
   painel e no agente; o 6º é recusado. É o único caminho com latência
   brasileira real; atrás de NAT, o playit.gg libera a entrada dos
   jogadores. GitHub Codespaces **não** é host (termos do GitHub) — só
   desenvolvimento/teste do NexaNode.

Nada de contornar cota, multiplicar contas, coletar crédito por script ou
tráfego artificial para não dormir. Se não há máquina nem conta conectada,
a interface diz isso — não simula servidor online.

## O que funciona na Genesis

- **Painel completo**: visão geral com métricas reais, servidores, máquinas,
  backups, atividade, configurações, perfil e administração.
- **Criação em painel lateral**: nome, onde roda (máquina automática por
  capacidade/região ou Falix), jogo, software com status honesto
  (funcional/experimental/manual), versão, RAM, CPU, disco, jogadores,
  região, desligamento por inatividade e progresso real de instalação.
- **30 softwares** dos jogos pedidos — Minecraft Java (Paper, Purpur,
  Vanilla, Fabric, Folia, Spigot, Forge, NeoForge, Quilt, Mohist, Arclight),
  proxies (Velocity, BungeeCord, Waterfall), Bedrock (Dedicated,
  PocketMine-MP, PowerNukkitX, Nukkit, Geyser, Floodgate), Terraria
  (Vanilla, tModLoader, TShock) e Luanti, OpenTTD, Mindustry, Factorio,
  Stardew Valley, Don't Starve Together, Project Zomboid. Templates
  declarativos em `templates/catalog.json`, downloads sempre das fontes
  oficiais (PaperMC Fill, Mojang, Purpur, Fabric, GitHub Releases,
  terraria.org, SteamCMD…).
- **Gerenciamento por servidor** com 13 abas: visão geral, console em tempo
  real (WebSocket), arquivos (upload/arrastar, editor, ZIP, renomear,
  excluir com confirmação, jail por instância), jogadores, plugins, mods,
  modpacks, mundos, backups, agendamentos, rede, permissões e configurações.
- **Loja real**: Modrinth e Hangar sem chave, com filtro de compatibilidade
  e dependências obrigatórias; CurseForge com chave de API.
- **Estilo Aternos**: fila de inicialização com posição, ligar sob demanda,
  desligar por inatividade salvando o mundo antes, backup fora da máquina
  de execução e restauração em outra máquina.
- **Auth**: e-mail/senha (scrypt), GitHub e Discord via OAuth quando
  configurados; compartilhamento com amigos (membro/visualizador); limites
  por usuário; registro de atividade.
- **NexaNode (Go, binário único)**: registra a máquina (ARM64/x86_64),
  detecta recursos, instala, inicia/para/reinicia/encerra, console ao vivo,
  arquivos, backups com manifesto, métricas reais de CPU/RAM/disco/
  jogadores, limites via systemd/cgroups quando disponíveis (a interface
  declara quando é só cooperativo), Java Temurin baixado automaticamente
  quando falta, conexão de saída (funciona atrás de NAT).

### Provado de verdade (VM de desenvolvimento, dez/2026)

- **Minecraft Paper 1.21.4**: instalou pela API da PaperMC com SHA-256
  conferido, ligou (`Done`), respondeu `list` no console, métricas reais,
  arquivos e busca na loja Modrinth.
- **Terraria Vanilla 1.4.5.8**: instalou de terraria.org, gerou mundo,
  ligou (`Aguardando na porta…`), backup de 72 MB enviado ao painel,
  parou salvando e restaurou o backup.
- Testes automatizados: 6/6 no painel, suíte Go verde (`go vet` limpo).

Detalhes e limites em `docs/TESTES.md`.

## Rodar localmente

Requer Node.js 22.5+ (painel, zero dependências) e Go 1.22+ só para
compilar o NexaNode.

```bash
./scripts/install.sh          # cria .env com segredo e sobe o painel
# abra http://localhost:8080 — a primeira conta vira administradora
```

Docker:

```bash
cp .env.example .env          # defina PANEL_SECRET
docker compose up -d painel
docker compose --profile node up -d nexanode   # máquina hospedeira opcional
```

Máquina parceira: no painel, **Administração → Cadastrar máquina** gera o
token e o comando exato. O NexaNode não precisa de porta aberta.

## Publicar o painel grátis

- **Railway Free** (US$ 5/mês renováveis, dorme ocioso): deploy do
  `panel/Dockerfile`, volume em `/data`, `PUBLIC_URL` com o domínio.
- **Cloudflare**: frontend no Pages; o backend atual é Node com SQLite —
  para Workers/D1 é preciso o adaptador (próxima fase). Não fingimos que
  já roda lá.
- Banco: SQLite embutido resolve o começo; o schema PostgreSQL equivalente
  está em `db/postgres.sql` para a migração Neon/Supabase.

## Credenciais que só você pode fornecer

Veja `docs/CREDENCIAIS.md`: chave da Falix (grátis), OAuth GitHub/Discord
(opcional), chave CurseForge (opcional). Segredos nunca pelo chat — cole
direto nos campos do painel/provedor.

## Estrutura

```
panel/       backend Node sem dependências + frontend leve (public/)
nexanode/    agente em Go (install.go, runtime.go, files.go)
templates/   catálogo declarativo dos 30 softwares
docs/        arquitetura, pesquisa de provedores, testes, prévias
tests/       testes automatizados do painel
db/          schema PostgreSQL equivalente
scripts/     instaladores
```

## Créditos e licenças

Conceitos estudados em PufferPanel (Apache-2.0), Pterodactyl/Wings (MIT),
Pelican (AGPL-3.0 — nenhum código copiado) e MCSManager (Apache-2.0);
análise em `docs/research/paineis-open-source.md`. Os jogos e softwares
pertencem aos seus donos; downloads sempre das fontes oficiais, respeitando
EULAs (a do Minecraft é aceita ao criar o servidor). Código do NexaHost sob
licença MIT (`LICENSE`).
