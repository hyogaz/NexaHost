# NexaHost — Análise de painéis open source

> Pesquisa feita em 28/12/2026 a partir dos repositórios oficiais no GitHub
> (README, metadados de licença e releases) e da documentação oficial de cada
> projeto. Nenhum repositório foi clonado. O que não foi confirmado nessas
> fontes está marcado como **não confirmado**. Este documento é análise e
> recomendação — não afirma que nenhum recurso abaixo já exista no NexaHost.

## Resumo executivo

Os cinco projetos se dividem em três modelos:

1. **Binário único leve** — PufferPanel: painel + nó no mesmo binário Go,
   templates JSON, Docker **opcional** (processo no host com `unshare`).
   É o modelo mais próximo do que o NexaNode precisa ser.
2. **Painel + daemon Docker obrigatório** — Pterodactyl (Panel + Wings) e
   Pelican (fork do Pterodactyl, Panel + Wings próprio): isolamento forte
   por contêiner, ecossistema enorme de "eggs", mas exigem Docker, TLS
   válido nos nós e uma stack PHP/Laravel pesada no painel.
3. **Painel + daemon em Node/TypeScript** — MCSManager: instâncias como
   processo **ou** Docker, sem banco de dados externo, multiusuário por
   atribuição de instâncias, marketplace de presets. Leve de instalar,
   porém o daemon em Node é mais pesado que um binário Go e o isolamento
   sem Docker é fraco.

**Recomendação central:** NexaNode em Go como binário único, inspirado no
PufferPanel (templates declarativos, ambientes plugáveis, escopos de
permissão) e no Wings (API HTTP do daemon, SFTP embutido, console via
WebSocket, backups com checksum), mas **sem Docker obrigatório** e com
conexão **de saída** do nó para o painel (o Wings exige conexão de entrada
e FQDN público, o que quebra em provedores gratuitos/NAT). Do Pelican,
aproveitar só **conceitos** (papéis de admin por nó, backup hosts S3/local,
eggs em YAML) — o código do Panel é AGPL-3.0 e copiá-lo obrigaria o
NexaHost a abrir o código modificado sob AGPL ou comprar licença comercial.

## Tabela comparativa

| Projeto | Licença (painel / daemon) | Stack | Instâncias | Docker obrigatório? |
|---|---|---|---|---|
| PufferPanel | Apache-2.0 / mesmo binário | Go + Vue.js | Processo no host (`unshare`) ou Docker | Não |
| Pelican | **AGPL-3.0** / MIT (Wings) | Laravel 13 + Filament 5 + PHP 8.4 / Go | Docker via Wings | Sim |
| Pterodactyl Panel | MIT / — | PHP/Laravel + React (+Go no ecossistema) | Docker via Wings | Sim |
| Pterodactyl Wings | — / MIT | Go | Docker (um contêiner por servidor) | Sim |
| MCSManager | Apache-2.0 / Apache-2.0 | TypeScript/Node.js (painel + daemon) | Processo direto ou Docker | Não |

---

## 1. PufferPanel

- **Repositório:** https://github.com/PufferPanel/PufferPanel
  (branch padrão `v3` na data da pesquisa; 108 releases)
- **Licença exata:** Apache License 2.0 (Apache-2.0), conforme metadados do
  GitHub. O README avisa que parte do JS/CSS de terceiros é MIT, Apache 2.0
  ou GPL — ao reutilizar código, conferir o cabeçalho de cada arquivo.

### Stack e arquitetura

- Binário único, estaticamente linkado, em **Go**, que serve a UI web
  (**Vue.js**), a API e atua como nó/daemon ("command runner") — painel e
  nó podem rodar no mesmo processo/máquina, e há suporte a nós remotos
  (detalhes do protocolo painel↔nó remoto: **não confirmado** nesta leitura;
  a API é descrita como interface "for both the panel and daemon").
- Escopo deliberadamente estreito, declarado na documentação: **não** é
  plataforma genérica de contêineres, **não** faz accounting de recursos
  (cgroups), **não** gerencia rede/port-forwarding, **não** gerencia bancos
  de dados e **não** tem integração comercial/billing.
- Portas padrão: 8080 (web) e 5657 (SFTP). Suporte a Windows foi removido
  na linha v3; pacotes Linux amd64/arm64 e imagem Docker.
- Banco de dados: **não confirmado** nesta leitura (a estrutura do repo tem
  `database/` e `models/`; não afirmar SQLite/MySQL sem conferir a doc de
  instalação da versão alvo).

### Instâncias, console, arquivos, backups

- **Ambientes plugáveis por servidor:** "standard/host" (processo direto na
  máquina, executado com `unshare` por padrão na v3 para melhorar o
  isolamento — a própria doc diz que isso **não** substitui Docker e que o
  ambiente standard "não é seguro", pois o servidor pode acessar arquivos
  do host) ou **Docker** (um contêiner por servidor, recomendado).
  Se o painel é instalado via Docker, por padrão só o ambiente Docker fica
  disponível.
- **Console em tempo real** com comandos via stdin e suporte a **Telnet e
  RCON** para jogos que exigem esses protocolos (novidade da v3).
- **Arquivos:** gerenciador web + servidor **SFTP embutido** (porta 5657);
  admins podem acessar via SFTP sem serem declarados explicitamente no
  servidor (v3).
- **Backups:** sistema básico introduzido na v3 — cópia compactada do
  servidor gravada num caminho configurado em disco (a doc recomenda
  caminho de rede para não perder tudo se a máquina falhar). Backup remoto
  S3 nativo: **não confirmado** (comparativos de terceiros indicam que não
  há; tratar como ausente até confirmar). Backup/restauração com servidor
  ligado: **não confirmado** nesta leitura.
- **Tarefas agendadas** por servidor existem (escopos `server.tasks.*`).

### Templates

- **Templates JSON** com 4 seções principais: `install`, `run`,
  `environment` e `data` (variáveis). A seção `run` define comando de
  início, comando de parada enviado ao console, pré/pós-processadores e
  variáveis de ambiente.
- **Operators** declarativos nas etapas de instalação/pré-start/pós-stop:
  `download`, `move`, `command`, `writefile`, `mkdir`, entre outros, com
  **condições** (expressões CEL, ex.: `file_exists`, `is_server_running`).
- Templates da comunidade ficam num repositório GitHub separado e são
  **baixados sob demanda** ao usar (v3), em vez de copiados localmente.
  Há operators especializados que baixam JVM e jogos Steam sem exigir
  Java/SteamCMD pré-instalados no host (linha 2.6+).

### Autenticação e permissões

- Usuários próprios com servidores próprios ou acesso a servidores de
  outros; primeiro admin criado via CLI (`pufferpanel user add`).
- **OAuth2** com **escopos granulares** por ação e por servidor, por
  exemplo: `server.view`, `server.start`, `server.stop`, `server.kill`,
  `server.console`, `server.console.send`, `server.files.view`,
  `server.files.edit`, `server.sftp`, `server.stats`, `server.status`,
  `server.backup.view/create/restore/delete`, `server.tasks.*`,
  `server.users.view/edit`, além de escopos globais (`admin`, `login`,
  `nodes.view/create/deploy`, `users.perms.view/edit`, `templates.*`,
  `settings.edit`). Clientes OAuth2 podem pertencer a um usuário ou a um
  servidor — bom modelo para bots/scripts sem compartilhar senha.
- 2FA/TOTP: **não confirmado** nas fontes oficiais lidas (citado apenas por
  terceiros).

### Pontos fortes / fracos

- **Fortes:** leveza extrema (um binário, sem stack web separada);
  Docker opcional — roda onde só há processo; templates declarativos
  simples de auditar; escopos de permissão muito bem desenhados; Apache-2.0
  permite reaproveitar código com atribuição; arm64 suportado.
- **Fracos:** sem accounting/limites de recursos de verdade (declarado);
  ambiente host é inseguro por desenho; backup básico e local; sem
  billing/provisionamento automático; ecossistema de templates menor que
  o de eggs do Pterodactyl/Pelican; sem Windows na v3.

### O que o NexaHost pode reaproveitar

- **Conceito (livre):** ambientes plugáveis por instância
  (`processo` / `docker` / futuro `provedor externo`); template declarativo
  com install/run/environment/data + operators com condições; console com
  adaptadores stdin/RCON/Telnet; SFTP embutido no agente; escopos de
  permissão por ação+servidor; templates buscados de repositório remoto
  com cache.
- **Código (Apache-2.0):** pode ser reutilizado/modificado inclusive
  comercialmente, mantendo avisos de copyright/licença e o arquivo NOTICE
  se existir, e marcando alterações. Conferir licenças de JS/CSS de
  terceiros arquivo a arquivo. Não usar a marca/logo PufferPanel.

---

## 2. Pelican Panel (+ Pelican Wings)

- **Repositórios:** https://github.com/pelican-dev/panel (hoje também
  referenciado como `pelican/panel`) e o daemon em
  https://github.com/pelican/wings
- **Licença exata:** Panel sob **GNU AGPL-3.0**; Wings sob **MIT**.
  O projeto declara que forkou do Pterodactyl e **relicenciou o Panel de
  MIT para AGPLv3**: modificações num painel **público** precisam ser
  abertas sob AGPL (painéis privados não têm essa exigência; plugins/temas
  não caem na licença do core). Quem modifica o core, não abre o código e
  expõe publicamente precisa de **licença comercial**, segundo o FAQ
  oficial. A release v1.0.0 (após ~2,5 anos de betas) promete semver sem
  quebras de API/formato de egg até a 2.0.

### Stack e arquitetura

- **Panel:** Laravel 13 + Filament 5 + PHP 8.4 (release 1.0.0); admin e
  área do cliente unificados em Filament. Banco: SQLite, MySQL, MariaDB ou
  PostgreSQL (doc de comparação oficial). Instalação direta exige PHP +
  servidor web (Apache/Nginx/Caddy) + banco; há instalador Docker com
  Traefik/HTTPS automático.
- **Wings (daemon):** binário Go em cada máquina, API HTTP para ciclo de
  vida/logs/backups e **SFTP embutido** autenticando com as credenciais do
  painel. Cada servidor roda num **contêiner Docker isolado** — Docker é
  obrigatório e Wings não roda em Windows.
- Modelo de dados herdado do Pterodactyl: **nodes** (máquinas),
  **allocations** (IP+porta por servidor), **eggs** (templates),
  limites de CPU/memória/disco por servidor, overallocation por nó.

### Instâncias, console, arquivos, backups

- Criação em 3 passos no admin (informações/dono/nó/allocation → egg,
  script de instalação, comando de start e variáveis → limites de
  recursos); o script de instalação do egg roda **dentro de contêiner**
  pelo Wings.
- **Console** em tempo real via WebSocket com gráficos ao vivo (CPU,
  memória, rede, I/O de disco) na 1.0.
- **Arquivos:** gerenciador web (com busca global de arquivos) + SFTP.
- **Backups:** hosts de backup **locais ou S3**, múltiplos, atribuídos por
  nó, com uploads concorrentes e requisições pré-assinadas; criar servidor
  a partir de backup; backups acompanham transferências entre nós;
  notificações de backup concluído; agendamentos (cron, no fuso do
  usuário) para comandos/restarts/backups.
- **Eggs:** importar/exportar em **YAML**, importar do índice de eggs ou
  direto do GitHub pelo painel, múltiplos comandos de start por egg,
  imagens do egg, `update_url` para atualização, variáveis ordenáveis.
  Catálogo oficial amplo (Minecraft, SteamCMD, standalone como Terraria/
  Factorio/Mindustry/Project Zomboid, bots, voz, bancos etc. — lista do
  README; quantidade exata de eggs: **não confirmado** nesta leitura).

### Autenticação e permissões

- **Subusers** por servidor com permissões granulares (incl. schedules e
  bancos na 1.0); **papéis de admin** com permissões e **restrição por
  nó** (o limite cobre servidores, backup hosts, database hosts e mounts);
  OAuth com verificação de e-mail endurecida na 1.0; passkeys citados na
  doc de comparação oficial (detalhes: **não confirmado**).
- Health checks (`/health`, fila, aviso de Wings desatualizado),
  transferências de servidor entre nós (inclusive em massa/enfileiradas),
  diagnósticos de nó.

### Pontos fortes / fracos

- **Fortes:** o mais moderno dos "Pterodactyl-like" (Filament, papéis por
  nó, backup hosts S3/local por nó, eggs YAML importáveis do GitHub,
  console com gráficos); compatível com o ecossistema de eggs/Wings
  original (FAQ: o Wings original mais recente continua compatível);
  desenvolvimento ativo até a 1.0.
- **Fracos:** **AGPL-3.0 no Panel** — risco jurídico direto para um
  produto próprio que copie código; stack PHP/Laravel/Filament pesada para
  hospedagem gratuita e para hardware antigo; Docker + Linux obrigatórios
  nos nós; mesma exigência de rede do Wings (nó alcançável, TLS).

### O que o NexaHost pode reaproveitar

- **Conceito (livre):** papéis de admin restritos por máquina; backup
  hosts (local/S3) atribuídos por máquina; egg/template em YAML com
  `update_url` e importação por URL/GitHub; múltiplos comandos de start;
  health checks e aviso de agente desatualizado; criar servidor a partir
  de backup; agendamentos no fuso do usuário.
- **Código:** do **Panel, não copiar** sem aceitar AGPL-3.0 para o
  derivado ou licença comercial. Do **Wings (MIT)**, código pode ser
  reutilizado com atribuição (aviso de copyright + licença). Plugins do
  Pelican têm licenças próprias (repo de plugins aparece como GPL-3.0) —
  conferir caso a caso. Não usar marca/logo Pelican.

---

## 3. Pterodactyl Panel

- **Repositório:** https://github.com/pterodactyl/panel
- **Licença exata:** **MIT** (README: "Code released under the MIT
  License", copyright Dane Everitt e contribuidores; a v2 se declara
  "MIT licensed, as always"). Atenção: os metadados do GitHub mostram
  "Other (NOASSERTION)" porque o `LICENSE.md` não é detectado
  automaticamente — vale o texto do README/arquivo de licença.
- **Estado:** branch padrão `2.0-develop` (v2 em desenvolvimento ativo;
  linha estável em `1.0-develop`). A v2 anuncia: Extension SDK versionado,
  Vite + React 19 + TanStack Router/Query + Tailwind 4 + Laravel 13,
  admin e cliente num único app React, importador de eggs em um clique,
  temas por design tokens.

### Stack e arquitetura

- **Panel:** PHP/Laravel (site) + React/TypeScript (UI); na 1.x, MariaDB/
  MySQL + Redis (sessões, cache, filas) atrás de Nginx/Apache/Caddy.
  O Panel **nunca roda jogos** — é o plano de controle (usuários, nós,
  servidores, allocations, eggs, schedules, backups).
- **Nodes/locations/allocations:** nó = máquina com Wings; location =
  agrupamento (região/datacenter; na v2, tags substituem nests e também
  decidem em quais nós um servidor pode ser implantado); allocation =
  IP+porta atribuível a um servidor (cada servidor precisa de ao menos
  uma; alias de IP opcional para exibição). Nó define memória/disco
  totais e **overallocação** percentual que o Panel respeita ao posicionar
  servidores.
- Comunicação: Panel→Wings (API do daemon, porta 8080), Wings→Panel
  (configuração/resultados/SFTP login, 443), **navegador→Wings direto**
  (console WebSocket, upload/download de arquivos e de backups, com token
  emitido pelo Panel) e SFTP→Wings (2022). Servidores continuam rodando
  com o Panel fora do ar.

### Instâncias, console, arquivos, backups

- Um **contêiner Docker isolado por servidor**, com limites de CPU,
  memória e disco; imagem definida pelo egg.
- **Console** ao vivo no navegador (stream via Wings), gerenciador de
  arquivos web + **SFTP por servidor**, schedules (comandos, restarts,
  backups), transferências entre nós (detalhes por versão: parcialmente
  **não confirmado** nesta leitura).
- **Backups:** driver configurável — local via Wings (diretório no
  `config.yml` do nó) ou **S3/compatível** com upload multipart e URLs
  pré-assinadas; backups antigos continuam baixáveis ao trocar de driver.

### Templates (eggs/nests)

- **Egg** = configuração de um tipo de servidor: imagem Docker, comando de
  start, script de instalação e **variáveis** (expostas como variáveis de
  ambiente; há variáveis padrão como `SERVER_MEMORY`, `SERVER_IP`,
  `SERVER_PORT`, `STARTUP`, `HOME=/home/container`). Na 1.x os eggs se
  agrupam em **nests** (Minecraft: Paper/Sponge/BungeeCord/Waterfall etc.;
  Rust, Terraria, TeamSpeak, Mumble, TF2, CS:GO, Garry's Mod, ARK; e via
  comunidade Factorio, PocketMine-MP, bots Node/Python e centenas de
  outros). Arquivos de configuração do servidor podem ser reescritos pelo
  Wings antes do boot a partir de parsers declarados no egg (conceito
  documentado também no Pelican).

### Autenticação e permissões

- Usuários com **subusers** por servidor e permissões granulares
  (console, arquivos, backups, ligar/desligar etc.), 2FA disponível,
  chaves de API com escopo (Application API e Client API; detalhes de
  escopos por versão: **não confirmado** nesta leitura). Admins globais
  vs. donos de servidor.

### Pontos fortes / fracos

- **Fortes:** referência de mercado e maior ecossistema de eggs; modelo
  Panel/Wings maduro e bem documentado; MIT permite reaproveitar código e
  conceitos sem copyleft; isolamento Docker forte com limites reais;
  jogos seguem no ar sem o Panel.
- **Fracos:** instalação/operação pesadas (PHP + MariaDB + Redis + filas +
  TLS válido **nos dois lados** — navegador conecta direto no Wings, então
  FQDN público e certificado válido no nó são praticamente obrigatórios;
  quebra atrás de NAT/provedor gratuito sem porta pública); Docker
  obrigatório; v2 ainda em desenvolvimento (não é a linha estável).

### O que o NexaHost pode reaproveitar

- **Conceito (livre):** allocations IP+porta como recurso de primeira
  classe; overallocation controlada; egg com variáveis tipadas + parsers
  de config pré-boot; subusers granulares; schedules; backup driver
  local/S3; token de curta duração para o navegador falar com o nó
  **quando o nó for público** (e relay pelo painel quando não for).
- **Código (MIT):** reutilizável com atribuição. Eggs da comunidade têm
  licenças próprias por repositório — importar egg ≠ licença do Panel;
  conferir cada egg e os termos do jogo/software que ele baixa.
  Não usar a marca Pterodactyl®.

---

## 4. Pterodactyl Wings

- **Repositório:** https://github.com/pterodactyl/wings
- **Licença exata:** **MIT** (metadados do GitHub).
- **Stack:** daemon em **Go** (binário único por nó), pastas `environment`,
  `server`, `router`, `remote`, `sftp`, `parser`, `events`, `system`.

### Arquitetura e responsabilidades

- "Server control plane": **API HTTP** para interagir com instâncias,
  buscar logs, gerar backups e controlar todo o ciclo de vida; **SFTP
  embutido** autenticando com as credenciais do Panel (sem dependência de
  contas do sistema).
- Recebe configuração do Panel (`config.yml` gerado pelo Panel: uuid,
  token, API host/porta/SSL, diretório de dados, porta SFTP, mounts
  permitidos, URL remota do Panel) e busca a configuração de cada servidor
  no Panel — o estado "verdadeiro" mora no Panel, o Wings executa.
- Cria um **contêiner Docker por servidor** com limites de recursos,
  transmite console/stats ao navegador via WebSocket, serve arquivos
  (upload/download direto navegador↔Wings), faz backups locais ou para S3
  (via URLs pré-assinadas emitidas pelo Panel) e transferências
  nó↔nó.
- Portas padrão: 8080/8443 (HTTP/HTTPS da API e do WebSocket) e 2022
  (SFTP). Exige Docker no nó e, na prática, FQDN + TLS válido para o
  console funcionar no navegador.

### Pontos fortes / fracos

- **Fortes:** Go, binário único, performático; separação limpa
  controle/execução; SFTP e console sem serviços extras; maduro e testado
  em produção por hosts reais; MIT.
- **Fracos:** acoplado ao modelo Docker-obrigatório e ao protocolo do
  Panel; exige entrada de rede pública no nó (API + WebSocket + SFTP);
  não serve, como está, para provedores gratuitos sem porta pública, sem
  Docker ou com filesystem efêmero; complexidade alta para reimplementar
  igual (transferências, parsers, throttles).

### O que o NexaHost pode reaproveitar

- **Conceito (livre):** daemon Go com API própria + SFTP embutido
  autenticado pelo painel; config do nó gerada/rotacionada pelo painel;
  buffer de linhas do console para reconexão; detecção de crash por saída
  limpa inesperada; limites por instância aplicados no agente; backups
  com destino local ou S3 pré-assinado.
- **Código (MIT):** reutilizável com atribuição — inclusive como
  referência de implementação para SFTP/console/backup. Se o NexaNode
  quiser compatibilidade com eggs, o parser de configs e o formato de
  variáveis são os trechos mais valiosos; mesmo assim, um schema próprio
  mais simples tende a ser melhor para a 0.1.0 (ver recomendações).

---

## 5. MCSManager

- **Repositório:** https://github.com/MCSManager/MCSManager
  (README também em pt-BR no repo)
- **Licença exata:** **Apache License 2.0** (README e metadados do GitHub).
- **Stack:** monorepo **TypeScript/Node.js** (Node ≥ 22.23.4 no README
  atual) com três módulos: `frontend`, `panel` (backend web) e `daemon`.
  Framework do frontend: **não confirmado** nas fontes oficiais lidas
  (terceiros citam Vue). **Sem banco de dados externo** — dados em arquivos
  (`web/data`, `daemon/data`). Roda em **Windows e Linux** (ZIP pronto no
  Windows; script de uma linha no Linux; Docker Compose opcional).

### Arquitetura painel ↔ daemon

- **Panel (porta 23333):** gestão de usuários, conexão com daemons,
  autenticação/autorização da maioria das operações e API.
- **Daemon (porta 24444):** gestão de processos das instâncias, operações
  Docker, sistema de arquivos e terminal em tempo real. Um painel gerencia
  **várias máquinas** (daemons locais/remotos), conectadas por IP + chave
  secreta do daemon.
- **Tráfego direto navegador→daemon** após autorização do painel (upload
  de arquivos, logs do console), para o painel não virar gargalo — o que
  exige o daemon alcançável pelo navegador (IP público; a doc alerta que
  o endereço do daemon não pode ser só de LAN para acesso externo).
  Modo relay pelo painel: citado por terceiros, **não confirmado** na doc
  oficial lida.

### Instâncias, console, arquivos, backups

- **Instância** roda **como processo direto ou em contêiner Docker**
  (Linux), a partir de templates/marketplace, de qualquer imagem do Docker
  Hub ou de comando arbitrário. Docker opcional; isolamento forte só com
  Docker. Instâncias Docker têm configurações de memória/CPU/portas/
  volumes (detalhes de enforcement: **não confirmado**).
- **Marketplace/presets** de instalação em um clique para Minecraft e
  jogos Steam (Palworld, Squad, Project Zomboid, Terraria etc.), com
  lista de presets vinda de endereço configurável (`presetPackAddr`).
  Gerenciador de mods/plugins (Modrinth/CurseForge): citado por terceiros
  como beta, **não confirmado** na doc oficial lida.
- **Console/terminal web** em tempo real por instância; **gerenciador de
  arquivos** web (upload/download, compactar/descompactar com limites de
  tarefas/tamanho por instância); dados da instância em
  `daemon/data/InstanceData/<id>` e config em
  `daemon/data/InstanceConfig/<id>.json` (inclui comandos de start).
- **Tarefas agendadas/eventos** por instância (comandos, restarts) e
  auto-start/auto-restart: agendamentos confirmados por terceiros e pela
  estrutura de API; **sistema de backups nativo** (criar/restaurar com
  retenção): **não confirmado** — na atualização do próprio painel, o
  backup dos dados é manual (copiar pastas). Não prometer backup nativo
  do MCSManager sem confirmar na versão alvo.

### Autenticação e permissões

- Admin cria usuários comuns e **atribui instâncias** a eles; o usuário só
  acessa as instâncias atribuídas, com checagens de permissão de arquivo
  e isolamento Docker quando usado. Permissões granulares por ação dentro
  da instância: **não confirmado** (o modelo confirmado é atribuição de
  instância + interruptor global de gerenciador de arquivos
  `canFileManager`). 2FA/TOTP e chaves de API: citados por terceiros,
  **não confirmado** na doc oficial lida. SSO: há referências a login/SSO
  na estrutura do painel, detalhes **não confirmado**.

### Pontos fortes / fracos

- **Fortes:** instalação mais simples de todos (sem banco, Windows+Linux,
  um comando); processo **ou** Docker por instância; marketplace de
  presets; distribuído de verdade (um painel, vários daemons); Apache-2.0;
  pensado também para uso comercial/IDC.
- **Fracos:** daemon e painel em Node (mais pesados e com mais superfície
  que um binário Go; exige runtime Node 22+); sem Docker, isolamento é
  fraco (processo com acesso ao host, inclusive rodar `bash`/`cmd` como
  "instância"); backup nativo não confirmado; permissões menos granulares
  que PufferPanel/Pterodactyl; histórico de segurança a acompanhar
  (terceiros citam correções de bypass de permissão em 2026 — verificar
  advisories oficiais antes de qualquer reaproveitamento de código).

### O que o NexaHost pode reaproveitar

- **Conceito (livre):** instância como unidade (processo ou contêiner)
  com config JSON própria; presets/marketplace com fonte configurável;
  tráfego pesado (arquivo/console) fora do painel **quando** o nó é
  público, com relay como fallback; atribuição de instâncias a usuários
  como modelo simples de compartilhamento; operação sem banco externo no
  modo dev/single-node.
- **Código (Apache-2.0):** reutilizável com atribuição/NOTICE; por ser
  TypeScript, o reaproveitamento direto no NexaNode (Go) é improvável —
  vale mais como referência de comportamento e de API. Não usar marca/logo
  MCSManager.

---

## Recomendações concretas para o NexaHost

### NexaNode (Go, leve, sem Docker obrigatório)

1. **Binário único estático** (amd64/arm64), como PufferPanel/Wings: API
   local, supervisor de processos, console, arquivos, backups, métricas e
   SFTP opcional no mesmo executável. Sem runtime externo (nada de Node/
   PHP no nó) — essencial para provedores gratuitos e hardware antigo.
2. **Conexão de saída do nó para o painel** (WebSocket/mTLS com token
   rotativo), invertendo o modelo Wings/MCSManager: o nó disca para o
   painel, recebe comandos e transmite console/arquivos por esse túnel.
   Isso funciona atrás de NAT, sem FQDN/TLS no nó e sem porta pública —
   requisito para infraestrutura gratuita. Modo "nó público" opcional
   (navegador→nó direto com token curto, como Pterodactyl) só como
   otimização quando houver endereço público válido.
3. **Ambientes plugáveis por instância** (conceito PufferPanel/MCSManager):
   `process` (padrão), `docker` (quando disponível) e, no futuro,
   `external-provider`. A interface do ambiente expõe install/start/stop/
   kill/console/stats/files; o resto do NexaNode não sabe qual está em uso.
4. **Isolamento em camadas, sem prometer o que não há:**
   - usuário de sistema dedicado por instância (ou um usuário `nexahost`
     com diretórios 0700 por instância, quando não houver root);
   - `chdir` + jail de caminhos em toda operação de arquivo (rejeitar
     `..`, symlinks para fora da instância — lição de todos os painéis);
   - namespaces via `unshare` (mount/pid/net quando permitido) como
     reforço opcional, rotulado honestamente como "não substitui Docker"
     (como faz o PufferPanel);
   - **cgroups v2** quando disponíveis (systemd-run/scope ou escrita
     direta): `memory.max`, `cpu.max`, `pids.max`; sem cgroups, aplicar
     limites via flags do próprio jogo (ex.: `-Xmx`) e `ulimit`/`setrlimit`
     (arquivos abertos, tamanho de arquivo, processos) e **declarar na UI**
     que o limite é cooperativo, não garantido;
   - disco: quota quando houver suporte do filesystem; senão, medição
     periódica + bloqueio de start/upload ao estourar, sem fingir quota.
5. **Supervisor de processo próprio:** process group por instância,
   stdin/stdout/stderr com **ring buffer** de linhas (reconexão do console
   sem perder o boot), adaptadores de comando (stdin, RCON, Telnet),
   stop gracioso com comando do template → timeout → SIGTERM → SIGKILL
   (com confirmação para kill na UI), detecção de crash (saída inesperada
   + padrões de log do template), restart com backoff e limite de tentativas.
6. **Templates declarativos próprios** (JSON/YAML versionado), inspirados
   em PufferPanel (install/run/environment/data + operators com condições)
   e em eggs (variáveis tipadas, parsers de config pré-boot, comando de
   parada, detecção de "pronto" por regex de log), mas **sem script de
   instalação arbitrário**: operators de uma allowlist (`download` com
   checksum, `extract`, `writefile`, `mkdir`, `move`, `java`/`steam`
   gerenciados) — script livre de egg é execução remota de código e não
   combina com hospedagem gratuita compartilhada. Template assinado/
   versionado, com estado honesto: funcional / experimental / indisponível.
7. **Arquivos:** API de arquivos com jail (listar, ler, escrever, upload
   em chunks com retomada, download, zip/unzip com limites anti zip-bomb,
   editor com limite de tamanho) + **SFTP embutido opcional** autenticado
   por token do painel (conceito Wings/PufferPanel), desligado por padrão
   em nós sem porta pública.
8. **Backups:** tar (com compressão leve, ex.: zstd nível baixo ou gzip)
   + manifesto com checksums e metadados (template, versão, tamanho,
   data); destino local ou **S3-compatível via URL pré-assinada emitida
   pelo painel** (o nó nunca guarda credencial de storage); backup com
   servidor ligado só onde o jogo suporta salvamento consistente
   (ex.: `save-all` + pausa), senão exigir parado — e dizer isso na UI.
   Restauração sempre com confirmação e backup de segurança prévio.
9. **Métricas baratas:** leitura de `/proc` (CPU/memória do process group
   ou cgroup), disco por `statfs` + varredura incremental, jogadores via
   query do jogo quando o template declarar (ex.: Server List Ping/RCON)
   — sem agente de métricas pesado; amostragem adaptativa (só transmite
   com alguém assistindo ou em intervalos longos).
10. **Portas/allocations:** pool de portas por nó (conceito Pterodactyl),
    com reserva atômica no painel e verificação de bind no nó; suporte a
    TCP e UDP por template; integração com túnel (ex.: Playit.gg) como
    adaptador opcional, nunca como dependência.
11. **Estado e resiliência:** o painel é a fonte da verdade (conceito
    Wings); o nó guarda cache local mínimo (config das instâncias que
    executa) para sobreviver a reinício do painel sem derrubar jogos, e
    reconcilia ao reconectar (instâncias órfãs, processos mortos, fila de
    comandos com idempotência — comando repetido não inicia duas vezes).
12. **Segurança do agente:** token por nó com rotação, mTLS ou assinatura
    de comandos, rate limit, log de auditoria local, nenhuma shell exposta,
    validação de todo caminho/argumento vindo do painel (o painel também
    pode ser comprometido), atualização do binário com checksum/assinatura
    e rollback.

### Painel NexaHost

1. **Plano de controle separado e leve:** API REST + WebSocket, banco
   PostgreSQL (SQLite só em dev/single-node), fila de jobs para
   instalação/backup/fila de start. Evitar stack pesada tipo
   Laravel+Filament se o destino é hospedagem gratuita — o custo de
   operação do Pelican/Pterodactyl é o principal anti-exemplo aqui.
2. **Permissões em escopos por ação+servidor** (modelo PufferPanel:
   `server.console.send`, `server.files.edit`, `server.backup.restore`…)
   combinados com **subusers** (Pterodactyl/Pelican) e **papéis de admin
   restritos por máquina** (Pelican). Compartilhar com amigo = conceder
   escopos, nunca compartilhar login.
3. **Fila de inicialização e capacidade** (estilo Aternos, sem tráfego
   artificial): posicionamento por capacidade/compatibilidade/latência,
   overallocation explícita e configurável (conceito Pterodactyl),
   desligamento por inatividade com salvamento prévio, persistência do
   mundo independente da máquina (backup/restore automático entre nós).
4. **Catálogo de templates** com importação por URL/repositório e
   `update_url` (conceito Pelican), revisão/assinatura antes de publicar,
   e estado funcional/experimental/indisponível por software — sem
   prometer jogo que o template não instala de verdade.
5. **Backup hosts** (local/S3) por máquina/região (conceito Pelican),
   retenção configurável, restauração para outra máquina e criação de
   servidor a partir de backup.
6. **Observabilidade honesta:** health de painel/fila/nós, aviso de
   NexaNode desatualizado, logs de erro e de auditoria; métricas sempre
   rotuladas com a fonte (nó, query do jogo, estimativa) — nunca número
   inventado.
7. **Licenças e atribuição:** manter um `NOTICE`/página de créditos desde
   a 0.1.0 listando qualquer código reaproveitado (MIT: Wings/Pterodactyl;
   Apache-2.0: PufferPanel/MCSManager) com copyright e licença; **não**
   copiar código do Panel do Pelican (AGPL-3.0) nem usar marcas/logos de
   nenhum dos projetos; eggs/templates de terceiros só com a licença do
   repositório de origem conferida, e o download de cada jogo respeitando
   os termos do respectivo dono.

### O que evitar (anti-padrões observados)

- Docker como requisito único (exclui boa parte da infra gratuita).
- Nó precisando de FQDN público + TLS válido para o console funcionar.
- Script de instalação arbitrário vindo de template/egg sem revisão.
- Limite de recurso "declarado" sem enforcement (a UI não pode prometer
  RAM/CPU que o nó não consegue impor).
- Backup só local na mesma máquina apresentado como segurança.
- Copiar código AGPL (Pelican Panel) para dentro de produto próprio sem
  decidir conscientemente a licença do NexaHost.

## Fontes

- PufferPanel: https://github.com/PufferPanel/PufferPanel ·
  https://docs.pufferpanel.com/en/3.x/installing.html ·
  https://docs.pufferpanel.com/en/3.x/templates/templates.html ·
  https://docs.pufferpanel.com/en/3.x/_sources/release-notes/3.0.0.rst.txt ·
  https://docs.pufferpanel.com/en/2.x/about/about.html
- Pelican: https://github.com/pelican-dev/panel ·
  https://github.com/pelican/wings · https://pelican.dev/faq ·
  https://pelican.dev/docs/comparison/ ·
  https://github.com/pelican/panel/releases/tag/v1.0.0
- Pterodactyl: https://github.com/pterodactyl/panel ·
  https://github.com/pterodactyl/wings ·
  https://docs.pterodactyl.io/v2/project/how-it-works ·
  https://docs.pterodactyl.io/v2/guides/configuration/add-node
- MCSManager: https://github.com/MCSManager/MCSManager ·
  https://docs.mcsmanager.com/ ·
  https://docs.mcsmanager.com/ops/mcsm_network.html ·
  https://docs.mcsmanager.com/advanced/docker.html ·
  https://docs.mcsmanager.com/ops/config_files.html

> Observação: páginas de terceiros (comparativos/reviews) foram usadas
> apenas para levantar hipóteses; afirmações que só aparecem nelas estão
> marcadas como **não confirmado** acima.
