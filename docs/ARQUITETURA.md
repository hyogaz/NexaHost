# NexaHost 0.1.0 — Genesis · Arquitetura

## Verdade da infraestrutura (resumo da pesquisa)

A pesquisa completa está em `docs/research/provedores.md` e
`docs/research/paineis-open-source.md`. Conclusões que moldam o desenho:

1. **Não existe, em dez/2026, VPS de jogo gratuita permanente sem cartão**
   onde possamos rodar nossa própria frota. Genéricos pedem cartão
   (Google Cloud, Fly.io, Koyeb p/ contas novas, Northflank, Cloudflare
   Containers), são temporários (AWS, trial da Railway), dormem com RAM
   insuficiente (Render/Railway free) ou proíbem o uso (GitHub Actions e
   Codespaces como host violam os termos).
2. **O painel roda grátis sem cartão**: Cloudflare Pages/Workers ou
   Railway Free + Neon/Supabase (banco), GitHub Actions/Releases para CI e
   distribuição do NexaNode.
3. **O servidor de jogo gratuito legítimo roda na conta do próprio
   usuário** num host de jogos gratuito. Desses, só a **Falix** publica API
   oficial completa (criar, power, console, arquivos, backups) — 1 servidor
   grátis de 3 GB/10 GB na Alemanha, sem cartão. Aternos proíbe automação;
   AxentHost/Minehut não têm API pública confirmada.
4. **Latência brasileira de verdade** só com máquina parceira no Brasil
   rodando o **NexaNode** (comunidade, um amigo com PC/servidor sobrando,
   uma VPS que alguém já tenha). Atrás de NAT, playit.gg resolve a porta.

Portanto a arquitetura é **substituível por desenho**, com adaptadores:

```
┌──────────────────────────── Painel NexaHost ────────────────────────────┐
│  Frontend leve (HTML/CSS/JS, sem framework pesado — HD 3000)            │
│  Backend Node.js sem dependências (node:http + node:sqlite)             │
│  Auth e-mail/senha + GitHub + Discord (OAuth) · WebSocket · fila        │
│  Banco: SQLite (dev/grátis) ou PostgreSQL (Neon/Supabase)               │
└──────┬──────────────────┬──────────────────┬────────────────────────────┘
       │ conexão de saída │ API oficial      │ API oficial (opcional)
       │ (atrás de NAT)   │ chave do usuário │ chave do usuário
┌──────▼───────┐   ┌──────▼───────┐   ┌──────▼──────────────────────────┐
│   NexaNode   │   │    Falix     │   │ exaroton / Railway / Fly / AWS  │
│  (Go, 1 bin) │   │ 1 srv grátis │   │ pagos/temporários, se houver    │
│ máquinas     │   │ 3 GB, DE     │   │ conta — nunca dependência       │
│ parceiras    │   └──────────────┘   └─────────────────────────────────┘
└──────────────┘
```

## Decisões técnicas e justificativas

- **Backend Node.js sem dependências** em vez de Go/Rust + React/Tailwind:
  o painel precisa rodar em host gratuito pequeno e abrir liso num
  i5-2450M/HD 3000. Zero dependências = zero `node_modules`, boot rápido,
  SQLite embutido (`node:sqlite`), WebSocket próprio. O **NexaNode é em
  Go** (binário único, como PufferPanel/Wings), que é onde desempenho e
  portabilidade importam. A API é REST + WebSocket, então um frontend
  React pode substituir o atual sem tocar no backend.
- **Conexão de saída nó→painel** (polling de comandos + push de
  console/métricas): funciona atrás de NAT e em infra gratuita, ao
  contrário do Wings, que exige nó público com TLS.
- **Templates declarativos** (`templates/catalog.json`): nenhum script
  arbitrário de template. Cada software declara estratégia de download
  oficial (API da PaperMC, manifesto Mojang, GitHub Releases, SteamCMD,
  manual), runtime, porta, comando de parada e status honesto:
  `funcional`, `experimental` ou `manual`.
- **Isolamento em camadas no NexaNode**: diretório próprio por instância,
  jail de arquivos (sem sair da pasta), limites via `systemd-run`/cgroups
  quando disponíveis e `prlimit` como reserva — a interface declara quando
  o limite é apenas cooperativo. Docker é opcional, nunca obrigatório.
- **Fila e sono estilo Aternos**: inicialização sob demanda, fila quando a
  máquina está cheia (com posição e estimativa rotulada), desligamento por
  inatividade com salvamento antes, restauração na próxima abertura.
  Nenhum tráfego artificial para manter serviço gratuito acordado.
- **Credenciais do usuário cifradas** (AES-256-GCM com `PANEL_SECRET`):
  chave da Falix/exaroton é do dono da conta; o NexaHost não cria contas
  nem multiplica cotas gratuitas.
- **Persistência independente da máquina**: backups em ZIP com manifesto,
  baixáveis e restauráveis em outra máquina; host gratuito pode apagar por
  inatividade, então backup fora dele é parte do desenho.

## O que cada fase entrega

- **Genesis 0.1.0 (esta)**: painel completo, auth, NexaNode, adaptador
  Falix, templates dos 30 softwares pedidos com status real, console,
  arquivos, backups, fila, loja Modrinth/Hangar, admin. Paper e Terraria
  testados de verdade na VM de desenvolvimento.
- **Próximas**: publicar painel (Cloudflare/Railway) com as contas do
  dono, primeira máquina parceira no Brasil, CurseForge com chave,
  modpacks .mrpack completos, mais testes por template.
