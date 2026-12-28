# NexaHost — Pesquisa de infraestrutura gratuita

**Data da pesquisa:** 28 de dezembro de 2026
**Escopo:** provedores gratuitos, sem cartão de crédito, sem depender do computador do usuário, sem Oracle Cloud como dependência obrigatória, respeitando os termos de cada provedor. Nada de contornar cota, verificação ou restrição; nada de tráfego artificial para manter serviço gratuito ativo; nada de múltiplas contas para multiplicar cota.

> **Aviso de método:** os limites abaixo foram lidos em páginas oficiais dos provedores e em levantamentos datados de dezembro/2026 que citam essas páginas. Planos gratuitos mudam com frequência (vários mudaram em 2026, como registrado abaixo). Antes de publicar a plataforma, reconfirmar cada número na página oficial. O que não foi possível confirmar está marcado como **não confirmado**. Latências em milissegundos **não foram medidas** nesta pesquisa; onde se fala de latência para o Brasil, é avaliação qualitativa pela localização geográfica da região.

---

## Resumo executivo (a verdade curta)

1. **O painel (frontend + API + banco) consegue rodar grátis e sem cartão**, com folga: Cloudflare Pages/Workers + D1 (ou Neon/Supabase) para a parte web, e/ou Railway Free / Render Free para um backend de processo persistente que dorme quando ocioso.
2. **Não existe, em dez/2026, uma VPS/container genérico gratuito, sem cartão, permanente, com TCP/UDP de entrada e RAM suficiente para um servidor de jogo de verdade (≥2 GB) que o NexaHost possa operar como infraestrutura própria para muitos usuários.** As opções genéricas ou exigem cartão (Google Cloud, Koyeb para novos usuários, Northflank, Fly.io além do crédito de 7 dias), ou são temporárias (AWS Free Plan: até US$ 200 por até 6 meses, depois a conta fecha), ou dormem e têm RAM pequena demais (Railway Free: 0,5 GB; Render Free: 512 MB e só HTTP).
3. **O que existe de legítimo e gratuito para o servidor de jogo em si são os hosts de jogos gratuitos** — FalixNodes (Falix), AxentHost, Aternos, Minehut — que rodam o servidor na infraestrutura deles, com sono quando vazio e/ou créditos coletados manualmente. Desses, **só a Falix publica uma API oficial completa** (criar servidor, power, console, arquivos, backups), o que permite integração real com painel externo usando a conta e a chave de API do próprio usuário, respeitando o limite de 1 servidor gratuito por conta. Aternos **proíbe** automação do site; AxentHost e Minehut **não têm API pública confirmada**.
4. Portanto, a arquitetura honesta é **substituível por desenho**: painel próprio gratuito + NexaNode em máquinas de terceiros/parceiros que o usuário ou a comunidade forneçam + adaptadores para provedores com API oficial (Falix hoje; exaroton como opção paga por créditos; Railway/Fly/AWS para quem tiver conta). Sem máquina parceira e sem conta num host gratuito, não há onde o jogo rode — e a interface deve dizer isso, não simular.

---

## 1. GitHub (Actions, Pages, Releases, Codespaces)

- **Cartão:** não exigido para conta gratuita.
- **Actions:** gratuito para runners padrão em repositórios públicos; conta pessoal gratuita inclui cota mensal de compute para repositórios privados (a documentação atual fala em US$ 12/mês de uso incluído; tabelas mais antigas falam em 2.000 minutos/mês). Job em runner hospedado pelo GitHub tem limite de **6 horas** de execução. Fonte: https://docs.github.com/en/enterprise-server@3.20/actions/reference/limits e https://docs.github.com/api/article?pathname=/en/get-started/learning-about-github/githubs-plans
- **Uso como hospedagem: proibido.** Os termos dizem que Actions não deve ser usado para atividade sem relação com produção, teste, implantação ou publicação do projeto do repositório, nem como CDN/serviço serverless, nem para oferecer serviço comercial sobre o Actions. Ou seja: **rodar servidor de jogo em GitHub Actions viola os termos**, mesmo que tecnicamente um job dure até 6 h. Fonte: https://docs.github.com/api/article?pathname=/en/site-policy/github-terms/github-terms-for-additional-products-and-features
- **Codespaces:** conta pessoal gratuita inclui 120 core-hours/mês e 15 GB de storage/mês; timeout de inatividade padrão de 30 min (configurável até 4 h) e vida máxima de 12 h por codespace. É ambiente de desenvolvimento, não hospedagem; usá-lo como servidor de jogo para terceiros cai nas mesmas restrições de uso. Fontes: https://docs.github.com/api/article?pathname=/en/get-started/learning-about-github/githubs-plans e https://docs.github.com/en/enterprise-cloud@latest/codespaces/setting-your-user-preferences/setting-your-timeout-period-for-github-codespaces
- **Pages:** hospedagem estática gratuita; limites brandos de ~100 GB/mês de banda e site de ~1 GB; os termos vedam usar Pages como hospedagem de negócio online/e-commerce/SaaS comercial. Serve para frontend estático não comercial ou documentação, mas o Cloudflare Pages é mais generoso (ver §3). Fonte dos limites: https://t-trends.net/en/free-static-site-hosting-compared/
- **Releases:** distribuição de binários (NexaNode, templates) — uso legítimo e recomendado. Limites exatos de tamanho por arquivo: **não confirmado** nesta pesquisa.
- **API oficial:** sim (REST/GraphQL), para repositório, releases, Actions — não para criar servidor de jogo.
- **Veredito:** CI/CD, releases e (com ressalva comercial) frontend estático. **Não é infraestrutura de jogo.**

## 2. GitLab (CI/CD)

- **Cartão:** para usar os minutos gratuitos em runners compartilhados do GitLab.com, é exigida verificação com cartão (autorização de US$ 1, sem cobrança), segundo levantamentos de dez/2026 sobre a página oficial de preços. Fonte: https://www.toolpick.dev/tools/gitlab-ci
- **Cota:** plano Free com **400 minutos de compute/mês** por grupo de topo, 10 GiB de repositório/LFS por projeto, 5 usuários por grupo privado. Runners próprios (self-hosted) não consomem minutos — mas aí a máquina é sua/de terceiro, ou seja, é o modelo NexaNode, não hospedagem gratuita do GitLab.
- **Portas/Docker/persistência:** runners de CI são efêmeros, sem porta de entrada pública para jogo. **Não serve como host de jogo**; serve para CI/CD alternativo ao GitHub Actions.
- **Veredito:** apenas CI/CD. E, pelo cartão de verificação, nem isso é "sem cartão" garantido.

## 3. Cloudflare (Pages, Workers, Containers, D1, R2, KV)

- **Cartão:** não exigido para o plano gratuito de Pages/Workers/D1/KV. Para R2, a exigência de método de pagamento na ativação é **não confirmado** nesta pesquisa — não assumir R2 como "sem cartão" sem testar o cadastro; o projeto anterior do usuário já esbarrou em exigência de cartão/PayPal no R2.
- **Pages (frontend estático):** requisições a arquivos estáticos gratuitas e sem teto publicado; 500 builds/mês, 1 build por vez, timeout de 20 min, 20.000 arquivos por site, 25 MiB por arquivo. Excelente para o frontend do painel, com CDN global (inclui pontos de presença no Brasil — latência de painel baixa; ms não medido).
- **Workers (API serverless):** plano Free com **100.000 requisições/dia** por conta e **10 ms de CPU por requisição** — suficiente para API leve do painel (CRUD, autenticação, orquestração), insuficiente para processo persistente, WebSocket de longa duração pesado ou qualquer coisa parecida com servidor de jogo. Sem filesystem, sem porta TCP/UDP de entrada arbitrária.
- **D1 (SQLite gerenciado):** Free com 5 GB no total (até 10 bancos de 500 MB), 5 milhões de linhas lidas/dia e 100 mil escritas/dia. Bom para dados do painel se a API for Workers.
- **R2 (objetos):** 10 GB-mês gratuitos/mês, 1 milhão de operações de escrita e 10 milhões de leitura/mês, egress gratuito — ideal para backups de mundo e capas, **se** a ativação sem cartão se confirmar; caso contrário, usar storage do Supabase ou do próprio host do jogo.
- **KV:** 1 GB, 100 mil leituras/dia, 1 mil escritas/dia — cache/config.
- **Containers:** **não há plano gratuito.** Exige Workers Paid (US$ 5/mês), com franquia pequena (25 GiB-horas de memória, 375 vCPU-minutos, 200 GB-horas de disco/mês) e cobrança por uso além disso. Fonte oficial: https://developers.cloudflare.com/containers/platform/pricing/?ref=explainx
- Fontes dos limites Free: https://aidevhub.net/blog/cloudflare-free-tier-complete-guide e https://www.qaupot.com/posts/2b234af97b2c4fa39fc26e2697f353ec (levantamentos de dez/2026 sobre a documentação oficial).
- **API oficial:** sim, ampla (deploy, DNS, D1, R2). Não cria servidor de jogo.
- **Veredito:** **melhor casa gratuita do frontend do painel** e uma opção real para API leve + banco (Workers + D1). Não hospeda jogo.

## 4. Railway

- **Cartão:** **não exigido** no Trial nem no plano Free (confirmado em levantamentos de dez/2026 sobre a página oficial de preços).
- **Créditos:** contas novas têm Trial de 30 dias com US$ 5 únicos (até 2 vCPU / 1 GB RAM por serviço). Depois, o plano **Free dá US$ 5 de uso por mês, renovando todo mês sem acumular** (valor elevado de US$ 1 para US$ 5 em 4/dez/2026). Limites do Free: 1 projeto, até 3 serviços, **até 1 vCPU e 0,5 GB de RAM por serviço**, 0,5 GB de volume persistente, 1 réplica.
- **Sono:** serviços do Free **dormem após 5–10 minutos sem tráfego de saída** e acordam na próxima requisição. Gerar tráfego artificial para impedir o sono não é caminho legítimo aqui (regra do projeto) e não deve ser implementado.
- **Portas:** tem **TCP Proxy oficial** — expõe uma porta TCP pública (domínio + porta atribuída) para serviços que não são HTTP, e a própria documentação cita "game servers" como caso de uso. **UDP público não é oferecido** (templates oficiais da Railway recorrem ao playit.gg para UDP, ex.: Factorio). Fontes: https://docs.railway.com/networking/tcp-proxy e https://railway.com/deploy/factorio
- **Docker:** sim (deploy por imagem/Dockerfile ou GitHub). **Volume persistente:** sim, mas 0,5 GB no Free.
- **Regiões/latência BR:** regiões nos EUA/Europa/Ásia (lista exata atual: **não confirmado**); sem região no Brasil confirmada — latência para jogador brasileiro será a de um servidor nos EUA, no melhor caso.
- **API oficial:** sim (GraphQL/CLI) para criar/gerenciar serviços da própria conta.
- **Serve para jogo?** Com 0,5 GB de RAM, 0,5 GB de disco e sono por inatividade: **Minecraft Paper não cabe** de forma séria; jogos leves em TCP (ex.: OpenTTD, que tem template oficial) podem rodar como experimento enquanto houver crédito e atividade real de jogadores. Não é base para a plataforma.
- **Serve para o painel?** Sim, como backend de processo persistente (API + WebSocket) dentro dos US$ 5/mês, aceitando cold start após sono. Fonte dos números: https://freevpslab.com/posts/railway-free-plan-5-dollars/ e https://devshot.co/blog/is-railway-free

## 5. Render

- **Cartão:** não exigido para o tier gratuito (o serviço é suspenso ao estourar a cota em vez de cobrar, quando não há método de pagamento — comportamento descrito em levantamentos de dez/2026).
- **Free:** web service com **512 MB de RAM e CPU fracionária (0,1 CPU)**, **dorme após 15 minutos sem tráfego de entrada**, acorda em ~1 minuto; 750 horas de instância/mês por workspace; 5 GB de banda/mês; **sem disco persistente** no free (filesystem se perde a cada restart/sono); Postgres gratuito de 1 GB **expira em 30 dias**.
- **Portas:** web service recebe **só HTTP(S)** numa única porta pública (a documentação oficial: o serviço deve escutar em `0.0.0.0:$PORT` para receber requisições HTTP; portas extras só na rede privada). **Sem TCP cru público, sem UDP.** Fonte: https://render.com/docs/web-services
- **Docker:** sim. **API oficial:** sim.
- **Veredito:** alternativa ao Railway para o **backend do painel** (com sono de 15 min). **Inviável para servidor de jogo** (sem porta de jogo, sem disco, RAM mínima). Fontes: https://tray.ai/blog/render-pricing/ e https://socketjournal.com/render-free-tier-deploy/

## 6. Koyeb

- **Mudança decisiva em 2026:** a Koyeb foi adquirida pela Mistral AI (anúncio em 17/fev/2026) e **novos usuários precisam assinar o plano Pro (US$ 29/mês, com US$ 10 de compute incluído) e cadastrar cartão** para começar. O serviço gratuito clássico (1 web service de 0,1 vCPU / 512 MB / 2 GB SSD em Frankfurt ou Washington, scale-to-zero após 1 h sem tráfego, Postgres gratuito com 5 h de compute/mês) continua existindo para organizações antigas, mas **não está aberto a cadastro novo gratuito**.
- **Cartão:** sim, com pré-autorização de US$ 29 cancelada em seguida (pode ficar 7–21 dias no extrato).
- **Veredito:** **descartado** para o requisito "grátis sem cartão" em contas novas. Fonte: https://fastero.com/blog/koyeb-free-tier (leitura das páginas oficiais em 22/dez/2026).

## 7. Fly.io

- **Histórico:** o free allowance antigo acabou em out/2024; em **23/nov/2026** a Fly lançou um plano Free novo para organizações pessoais.
- **Sem cartão:** apenas **US$ 1 de crédito único, válido por 7 dias**, e cada Machine **para após 5 minutos** de execução contínua. Isso é um teste, não hospedagem.
- **Com cartão:** US$ 5 de uso/mês (renova no dia 1º), até 3 Machines shared-CPU, volumes de até 5 GB. **Armadilha:** passar de US$ 5 migra a organização para pay-as-you-go e **cobra o mês inteiro desde o primeiro centavo**, sem teto rígido. Para quem não tem cartão, é irrelevante; para quem tem, exige controle de gasto rigoroso.
- **Portas/Docker:** Machines são microVMs a partir de imagem Docker, com suporte a serviços TCP e UDP e volumes persistentes — tecnicamente é um dos melhores encaixes para jogo, **mas não é gratuito sem cartão** além dos 7 dias.
- **Região Brasil:** São Paulo (`gru`) existe, mas está **programada para fechar** na consolidação de regiões (migração para San Jose/EUA entre jan–mar/2027), o que destruiria a latência para jogadores brasileiros. Fonte oficial: https://docs.fly.io/reference/regions
- **Veredito:** não atende "grátis sem cartão" de forma permanente. Pode ser um adaptador opcional para usuário que tenha cartão e aceite o risco de cobrança. Fontes: https://fastero.com/blog/fly-io-free-tier e https://temps.sh/blog/fly-io-pricing-2026

## 8. FalixNodes (Falix) — host de jogos gratuito com API oficial

- **Cartão:** **não exigido** no plano gratuito.
- **Plano gratuito (página oficial, lida em dez/2026):** **1 servidor gratuito por conta**; para jogos, **3 GB de RAM compartilhada, 1 núcleo de CPU, 10 GB de NVMe**, slots de jogadores ilimitados; localização gratuita na **Alemanha** (latência alta para o Brasil — avaliação qualitativa; ms não medido). Jogos gratuitos incluem Minecraft, Terraria, Factorio, Subnautica, Trackmania e BeamMP; outros jogos exigem Premium. Fontes oficiais: https://falixnodes.net/free-minecraft-server-hosting e https://guides.falixnodes.net/start/free-vs-premium
- **Sono/fila:** o servidor gratuito **para ~10 minutos depois que o último jogador sai** (salvando o mundo) e pode haver fila breve de início e verificação de atividade no chat no máximo 1× a cada 3 h. Jogadores ociosos são expulsos após 10 min no gratuito. É o modelo Aternos: gratuito porque só roda com gente jogando.
- **Persistência:** mundo fica guardado no disco de 10 GB; backups para o Google Drive do usuário. O acordo de usuário reserva remoção de serviços gratuitos após mais de 30 dias de inatividade da conta (relatado em https://space-node.net/blog/falixnodes-falix-hosting-review-2026) — backup externo é obrigatório no desenho.
- **Portas:** endereço público do servidor de jogo (TCP; UDP conforme o jogo — detalhes por jogo: **não confirmado**), SFTP incluído, até 5 proxies reversos HTTPS e bancos MySQL no gratuito segundo o guia oficial.
- **API oficial: sim, e é o achado mais importante desta pesquisa.** A "Falix Public API" (REST, base `https://client.falixnodes.net/api/v2`, chave Bearer criada no painel, escopos por área, rate limit por chave) documenta endpoints para **criar servidor (`POST /servers`), power (`POST /servers/{id}/power`), console/comandos, arquivos, backups, rede, conteúdo e automação**. Fonte oficial: https://client.falixnodes.net/api/v2/llms.txt e guia de chaves https://guides.falixnodes.net/workflow/api-keys
- **Limites da integração (honestidade):** a API opera **na conta do dono da chave**. O NexaHost pode, com a chave que o próprio usuário colar, criar/gerenciar o servidor gratuito dele — mas **não pode** transformar isso numa frota própria: 1 servidor gratuito por conta, e criar contas em massa ou revender o gratuito violaria os termos/espírito do serviço (cláusula exata sobre uso comercial/agregação em painel de terceiros: **não confirmado** — confirmar nos termos da Falix antes de oferecer a integração publicamente; o desenho seguro é "conecte sua conta Falix", um servidor por usuário, sem prometer além do que a Falix entrega).
- **Veredito:** **única integração gratuita, legítima e automatizável hoje** para Minecraft/Terraria/Factorio de verdade, com as ressalvas de sono, fila, Alemanha e 1 servidor/conta.

## 9. AxentHost — host de jogos gratuito por créditos manuais

- **Cartão:** **não exigido** ("no credit card, ever", segundo o site oficial).
- **Modelo:** não há plano fixo; o servidor consome **5 créditos por GB de RAM por hora** (RAM configurável de 2 a 16 GB, 30+ jogos, slots ilimitados, nós EU ou NA). Créditos gratuitos são **coletados manualmente**: 15/hora no site, até +30/hora por anúncios recompensados nos apps móveis, giro diário. Enquanto houver saldo, o servidor **fica online mesmo vazio** (diferente do Aternos/Falix); sem saldo, hiberna (arquivos permanecem). Servidores podem ser apagados após ~45 dias sem login e 30 dias sem uso de créditos (relatado em https://vgsources.com/tools/axenthost/).
- **API pública:** **não confirmado** — nenhuma documentação pública de API para desenvolvedores foi encontrada; o site fala de API interna própria, sem referência pública. Sem API oficial, **não há integração automatizável legítima**: coletar créditos por script ou automatizar o painel seria contornar o modelo de anúncios/cliques que financia o serviço.
- **Veredito:** ótima opção **manual** para o usuário final (e o painel pode linkar/explicar), mas **não é infraestrutura integrável** ao NexaHost hoje. Fontes oficiais: https://axenthost.com/ e https://axenthost.com/games/minecraft/

## 10. Google Cloud

- **Cartão:** **exigido.** O Free Trial (US$ 300 por 90 dias) exige cartão ou outro método de pagamento válido, com retenção temporária de US$ 0–1; o Free Tier permanente exige conta de faturamento ativa. Fonte oficial: https://cloud.google.com/free/docs/cdn
- **Always Free relevante:** 1 VM `e2-micro` (2 vCPU compartilhadas, 1 GB RAM) **só em regiões dos EUA** (Oregon/Iowa/Carolina do Sul), 30 GB de disco padrão, **1 GB/mês de egress** — egress minúsculo inviabiliza jogo com vários jogadores, além do cartão e da latência EUA→Brasil.
- **Veredito:** **descartado** pelo cartão. (Cloud Run etc. também dependem da conta de faturamento.)

## 11. AWS

- **Mudança de 2025/2026:** contas novas (desde 15/jul/2025) não têm mais 12 meses de EC2 grátis; recebem **US$ 100 de crédito no cadastro + até US$ 100 por atividades**, num **Free Plan de até 6 meses** — quando o crédito acaba ou os 6 meses passam, **a conta fecha sozinha** (sem cobrança, se não converter para pago).
- **Cartão:** o novo fluxo de cadastro diz que **a maioria** dos novos clientes não precisa de método de pagamento, mas alguns são pedidos a verificar com retenção de US$ 1, e o fluxo clássico continua exigindo. Ou seja: **sem cartão não é garantido**. Fontes: https://freevpslab.com/posts/aws-vs-azure-free-tier-2026/ e https://builder.aws.com/content/3KPwgogkiGJlXQ2GSGneWThMvWK
- **Tecnicamente:** EC2 dá TCP/UDP, disco persistente, Docker, API oficial completa e região em São Paulo (existência da região é fato público; preço/latência não verificados aqui). Com até US$ 200 dá para rodar um nó de jogo pequeno por alguns meses.
- **Veredito:** **ponte temporária**, não fundação: serve para um NexaNode de demonstração/temporada com data para acabar e plano de migração, nunca como promessa permanente. E o cadastro pode pedir cartão.

## 12. Outros avaliados

### Hugging Face Spaces
- CPU Basic gratuita tem 2 vCPU/16 GB/50 GB de disco **efêmero** e dorme após 48 h sem visita — mas, na regra atual, **conta gratuita só cria Spaces estáticos e até 2 Gradio com ZeroGPU; Space Docker/Gradio em CPU exige PRO (US$ 9/mês)**. Sem portas TCP/UDP de jogo. **Não serve** nem para backend persistente gratuito, nem para jogo. Fonte: https://fastero.com/blog/hugging-face-spaces

### Northflank
- Sandbox gratuito generoso no papel (2 serviços, 2 jobs, 1 banco, até ~US$ 20/mês de recursos, sempre ligado) — mas desde dez/2026 a página oficial **exige método de pagamento válido mesmo no Sandbox**. **Descartado** pelo cartão. Fonte: https://freetier.wiki/services/northflank/

### Vercel / Netlify (frontend)
- **Vercel Hobby:** gratuito, 100 GB de transferência/mês, funções serverless; **termos limitam a uso pessoal/não comercial** — risco para uma plataforma pública. **Netlify Free:** 300 créditos/mês com teto rígido (deploy de produção = 15 créditos; banda = 20 créditos/GB ⇒ no máximo ~15 GB/mês), sites pausam ao estourar. Ambos são só frontend/funções HTTP, sem processo persistente nem porta de jogo. Cloudflare Pages é superior para este projeto. Fonte: https://www.mrk-devs.com/blog/netlify-vs-vercel-free-plan

### Neon / Supabase / Turso (banco de dados)
- **Neon Free:** sem cartão; Postgres serverless, 1 GB por projeto (até 100 projetos), 100 CU-horas/projeto/mês, escala a zero após 5 min ocioso e acorda na próxima query. Ótimo banco do painel.
- **Supabase Free:** sem cartão; Postgres 500 MB + Auth (50 mil MAU) + Storage 1 GB; **pausa após 1 semana de inatividade** (restaurável) e limita a 2 projetos ativos. Bom se quiser Auth+Storage juntos; a pausa é o preço.
- **Turso Free:** sem cartão; SQLite/libSQL, 5 GB, 100 bancos, cotas mensais de linhas; bancos são arquivados após 10 dias de inatividade no free e bloqueados ao estourar cota.
- Nenhum hospeda jogo; são a camada de dados do painel. Fonte comparativa (dez/2026, sobre páginas oficiais): https://freevpslab.com/posts/supabase-vs-neon-vs-turso-free/

### Aternos / exaroton
- **Aternos:** gratuito, sem cartão, Minecraft (Java/Bedrock) com fila de início e parada quando esvazia. **Não tem API pública e os termos proíbem** acessar o site automaticamente, automatizar ações, usar bots/jogadores falsos e reiniciar repetidamente para contornar a parada. Fontes oficiais: https://aternos.gmbh/en/aternos/terms e https://support.aternos.org/en/1014-24-7-hosting — **integração automatizada é proibida**; no máximo o painel explica e linka.
- **exaroton** (mesma empresa, pago por uso): **tem API oficial** para iniciar/parar/gerenciar servidores, RAM de 2–16 GB, **1 crédito (€0,01) por GB de RAM por hora online**, armazenamento de até 10 GB por até 10 créditos/30 dias, e **5 créditos gratuitos** de teste para conta nova sem método de pagamento. É a integração "paga barata e honesta" de referência: 4 GB por 4 h de jogatina = 16 créditos ≈ €0,16. Fontes oficiais: https://exaroton.com/:en/ e https://support.exaroton.com/en/1153-pricing

### Minehut
- Gratuito sem cartão: até 5 servidores de **1 GB RAM / 10 slots** (1 online por vez), hiberna após 5 min vazio, Java+Bedrock via lobby, sem portas customizadas/SFTP no free. **API pública: não confirmado** (nenhuma referência oficial encontrada). Opção manual para Minecraft pequeno; não integrável de forma confirmada. Fonte oficial: https://support.minehut.com/hc/en-us/articles/27275691633939-Getting-started-on-Minehut

### playit.gg (túnel, não hospedagem)
- **Não hospeda nada**: é um relay que expõe um servidor que já roda em algum lugar (PC, VPS, container) sem abrir porta no roteador. Free: 4 portas e 2 agentes, presets de jogos (Minecraft Java/Bedrock, Terraria, Factorio etc.) e UDP genérico; **TCP genérico e escolha de datacenter são Premium** (US$ 5/mês ou US$ 3/mês no anual, preços de dez/2026). Útil como **complemento** do NexaNode em máquina parceira atrás de NAT/CGNAT e para dar UDP a um container TCP-only (como nos templates da Railway) — sempre com a conta do próprio usuário e dentro dos limites do plano dele. Fonte: https://space-node.net/blog/playit-gg-free-minecraft-server-guide-2026

### Oracle Cloud
- Fora do escopo por decisão do projeto (não será dependência obrigatória). Não avaliado aqui.

---

## Tabela comparativa honesta

| Provedor | Cartão p/ começar grátis? | O que o grátis dá | TCP entrada | UDP entrada | Disco persistente | Dorme? | API oficial p/ criar/iniciar | Serve p/ painel? | Serve p/ jogo? |
|---|---|---|---|---|---|---|---|---|---|
| GitHub Actions | Não | CI; job ≤6 h | Não | Não | Não (efêmero) | n/a | Não (e uso como host viola termos) | Não | **Não (proibido)** |
| GitHub Pages/Releases | Não | Site estático / binários | Não | Não | n/a | Não | n/a | Frontend (ressalva comercial) | Não |
| GitHub Codespaces | Não | 120 core-h/mês, dev | Não p/ público | Não | 15 GB/mês | 30 min ocioso | Não | Não | Não |
| GitLab CI | Verificação c/ cartão | 400 min/mês CI | Não | Não | Não | n/a | Não | Não | Não |
| Cloudflare Pages/Workers/D1 | Não | Estático ilimitado; 100 mil req/dia; D1 5 GB | Não | Não | D1/KV (dados) | Serverless | Não p/ jogo | **Sim (melhor frontend)** | Não |
| Cloudflare Containers | Sim (Workers Paid US$ 5) | — | Beta via Spectrum pago | Não confirmado | Snapshots beta | Scale-to-zero | Sim (pago) | Pago | Pago |
| Railway Free | **Não** | US$ 5/mês; 1 vCPU/0,5 GB; 3 serviços | **Sim (TCP Proxy)** | Não (via playit) | 0,5 GB | 5–10 min sem saída | Sim (conta própria) | **Sim (backend c/ sono)** | Só jogo leve TCP, experimental |
| Render Free | Não | 512 MB/0,1 CPU; 750 h/mês | Não (só HTTP) | Não | Não | 15 min | Sim (conta própria) | Sim (backend c/ sono) | Não |
| Koyeb (conta nova) | **Sim + Pro US$ 29** | — p/ novos | — | — | — | — | Sim (pago) | Não (grátis) | Não |
| Fly.io | Não só p/ US$ 1/7 dias | US$ 5/mês exige cartão | Sim | Sim | Volumes ≤5 GB | Machine para em 5 min sem cartão | Sim | Temporário | Temporário/pago |
| **Falix (grátis)** | **Não** | **1 servidor, 3 GB RAM, 1 núcleo, 10 GB, Alemanha** | Sim (endereço do jogo) | Conforme jogo (não confirmado) | 10 GB | ~10 min vazio + fila | **Sim (criar/power/console/arquivos)** | Não | **Sim, via conta do usuário** |
| AxentHost | Não | Créditos manuais; 2–16 GB enquanto houver saldo; EU/NA | Sim | Sim (conforme jogo) | Sim (5–20 GB) | Sem saldo hiberna | **Não confirmado** | Não | Sim, manual |
| Aternos | Não | Minecraft c/ fila | Sim | Bedrock via endereço | Sim (limites próprios) | Para quando esvazia | **Não; automação proibida** | Não | Sim, manual |
| Minehut | Não | 1 GB/10 slots, 1 online | Via lobby | Bedrock via lobby | 10 GB | 5 min vazio | Não confirmado | Não | Sim, manual, pequeno |
| exaroton | Não p/ teste (5 créditos) | Pago: €0,01/GB·h | Sim | Conforme jogo | 10 GB | AutoStop configurável | **Sim** | Não | Sim, pago por uso |
| Google Cloud | **Sim** | e2-micro EUA + 1 GB egress | Sim | Sim | 30 GB | Não | Sim | Não (cartão) | Não (cartão+egress) |
| AWS Free Plan | Geralmente não, **não garantido** | Até US$ 200 / 6 meses, conta fecha | Sim | Sim | Sim | Não | Sim | Temporário | Temporário (nó c/ prazo) |
| Hugging Face Spaces | Não p/ estático | Docker exige PRO US$ 9 | Não | Não | Efêmero | 48 h | Não p/ jogo | Não | Não |
| Northflank Sandbox | **Sim** | ~US$ 20/mês recursos | Sim | Não confirmado | Sim | Não | Sim | Não (cartão) | Não (cartão) |
| Vercel/Netlify | Não | Frontend/funções | Não | Não | Não | Serverless | Não p/ jogo | Frontend (ressalvas) | Não |
| Neon/Supabase/Turso | Não | Banco gerenciado | n/a | n/a | Banco | Neon escala a zero; Supabase pausa em 1 semana | n/a | **Sim (dados)** | Não |
| playit.gg | Não | Túnel: 4 portas, presets | Presets; TCP genérico é Premium | Sim (presets/UDP) | n/a | n/a | Não confirmado p/ automação | Não | Complemento de rede |

---

## Onde o PAINEL pode rodar grátis, sem cartão

Combinação recomendada (tudo gratuito, sem cartão, sem tráfego artificial):

1. **Frontend:** Cloudflare Pages (estático ilimitado, CDN global) — alternativa: GitHub Pages, observada a ressalva de uso comercial nos termos.
2. **API do painel:** duas rotas legítimas, escolher uma (ou híbrido):
   - **Workers + D1** (Cloudflare): sem sono, 100 mil requisições/dia, mas 10 ms de CPU/requisição exige API enxuta e WebSocket com cuidado (Durable Objects têm franquia própria no free — detalhes: **não confirmado** nesta pesquisa).
   - **Processo persistente na Railway Free** (US$ 5/mês renovável, 0,5 GB RAM) ou **Render Free** (512 MB, só HTTP): backend tradicional (Go/Rust/Node) com WebSocket, aceitando cold start após o sono por inatividade. A Railway é preferível por também oferecer TCP Proxy e volume, ainda que pequeno.
3. **Banco:** Neon Free (Postgres, escala a zero e acorda sozinho) como padrão; Supabase Free se Auth+Storage integrados valerem a pausa semanal; D1 se a API for Workers; Turso se quiser SQLite distribuído.
4. **Arquivos/backups do painel:** storage do Supabase (1 GB) ou R2 (10 GB) **se** a ativação sem cartão se confirmar; senão, backups ficam no host do jogo (ex.: Google Drive do usuário via Falix) e o painel guarda só metadados.
5. **CI/CD e distribuição:** GitHub Actions (build/teste/deploy dentro dos termos) + GitHub Releases para o NexaNode; GitLab CI como espelho opcional.

Limites honestos dessa camada: cold starts, cotas diárias/mensais, e nenhum SLA. Para uma comunidade pequena, é suficiente; a arquitetura deve permitir migrar a API para uma máquina parceira (NexaNode também pode hospedar o backend) sem reescrever o frontend.

## Onde um SERVIDOR DE JOGO pode rodar grátis, sem cartão

**Resposta direta:** como infraestrutura genérica e própria do NexaHost (criar quantos servidores quiser, TCP/UDP, persistente, para muitos usuários), **não existe opção legítima gratuita e sem cartão em dez/2026**. A evidência está na tabela: todo container/VPS genérico ou pede cartão (Google, Koyeb novo, Northflank, Fly além de 7 dias, Cloudflare Containers), ou é temporário com data para fechar (AWS, 6 meses), ou dorme com RAM/disco insuficientes para os jogos-alvo (Railway 0,5 GB, Render 512 MB só HTTP), ou proíbe esse uso (GitHub Actions/Codespaces, GitLab CI).

**O que existe, de verdade, são três caminhos legítimos:**

1. **Hosts de jogos gratuitos na conta do próprio usuário** — Falix (3 GB, Alemanha, sono+fila, **com API oficial**), AxentHost (créditos manuais, EU/NA, sem API confirmada), Aternos/Minehut (manuais; automação do Aternos é proibida). O NexaHost integra o que tem API oficial (Falix) e orienta/link o resto, sem automatizar o que os termos vedam e sem coletar créditos por script.
2. **Máquinas de terceiros/parceiros com NexaNode** — um amigo, a comunidade, um servidor caseiro de alguém (não o PC do Yuri), uma VPS que alguém já pague: o agente registra a máquina, e o painel orquestra. Atrás de NAT/CGNAT, playit.gg (conta do dono da máquina, dentro dos limites do plano) expõe as portas. É o caminho que escala sem depender de cota gratuita de ninguém — e o único com latência brasileira de verdade se a máquina estiver no Brasil.
3. **Créditos temporários ou pago-por-uso barato, com o dono da conta ciente** — AWS Free Plan (até US$ 200/6 meses, conta fecha; cartão pode ser pedido), exaroton (€0,01/GB·h com API oficial, 5 créditos de teste), Fly/Railway pagos para quem tiver cartão. Úteis como nó de temporada ou transbordo, nunca como promessa permanente gratuita.

Qualquer coisa fora disso — Actions como host, contas múltiplas para multiplicar o servidor gratuito da Falix/Axent, bots para segurar Aternos/Falix acordado, tráfego artificial para não dormir na Railway/Render, automação de coleta de créditos — é contorno de termos/cota e está **fora** do projeto por regra.

## Arquitetura recomendada (substituível)

```
[Usuário] ── Cloudflare Pages (frontend pt-BR, leve p/ HD 3000)
                │
                ▼
        API do painel ── Railway Free (processo + WebSocket, dorme ocioso)
                │        ou Workers+D1 (serverless, sem sono)
                ├── Banco: Neon Free (Postgres) [alt.: Supabase/D1/Turso]
                ├── Arquivos: Supabase Storage / R2 (se sem cartão) / metadados só
                │
                ▼  adaptadores de provedor (interface única: criar, iniciar,
                   parar, console, arquivos, backup, status, endereço)
        ┌───────────────┬──────────────────┬─────────────────────┐
        ▼               ▼                  ▼                     ▼
   NexaNode em     Falix API oficial   exaroton API        Railway/Fly/AWS
   máquina         (conta+chave do     (pago por uso,      (conta do usuário,
   parceira        usuário, 1 srv      opcional)           opcional/temporário)
   (principal)     grátis, Alemanha)
        │
        └── playit.gg (conta do dono) se a máquina estiver atrás de NAT
```

Princípios que essa arquitetura impõe à implementação:

- **Adaptador por provedor, capacidades declaradas:** cada backend anuncia o que suporta (jogos, RAM, UDP, sono, fila, região, backup) e a interface mostra "funcional / experimental / indisponível" a partir disso — nunca botão falso.
- **Credencial é do usuário:** chaves de API (Falix, exaroton, Railway) são coladas pelo dono da conta e guardadas cifradas; o NexaHost não cria contas em nome de ninguém nem multiplica cotas.
- **Persistência independente da máquina:** mundo e configurações têm backup fora do host de execução (Drive do usuário, storage do painel ou download), porque host gratuito pode apagar por inatividade (Falix ~30 dias, AxentHost ~45/30 dias) e crédito temporário acaba (AWS).
- **Sono é recurso, não defeito:** fila de início, desligamento por inatividade com salvamento prévio e restauração na próxima sessão são o comportamento normal dos hosts gratuitos — o painel deve exibir estado real (dormindo, na fila, iniciando) em vez de fingir 24/7.
- **Latência declarada:** região de cada servidor visível antes de criar (Alemanha na Falix gratuita, EU/NA na AxentHost, onde estiver a máquina parceira); sem promessa de ping que não foi medido.
- **Troca sem reescrita:** se amanhã surgir um provedor gratuito legítimo novo, ou o projeto ganhar uma máquina própria, entra um adaptador novo e os servidores migram por backup/restauração.

## Não confirmado / a verificar antes de publicar

- Exigência de método de pagamento para ativar o **R2** da Cloudflare numa conta nova sem cartão.
- Cláusulas exatas dos **termos da Falix** sobre uso comercial e sobre oferecer a integração dentro de um painel de terceiros (o desenho "conta e chave do próprio usuário" é o pressuposto seguro).
- Existência de **API pública** da AxentHost e do Minehut (não encontradas; tratar como inexistentes até prova oficial).
- UDP por jogo no plano gratuito da Falix e regiões exatas atuais da Railway Free.
- Limites de tamanho de arquivo do GitHub Releases e franquia de Durable Objects no Workers Free (se a rota Workers for escolhida).
- Se o cadastro AWS do usuário cairá no fluxo sem cartão ou no que pede verificação.
- Latências reais (ms) Brasil→Alemanha/EUA para os hosts citados — medir com servidor de teste antes de qualquer promessa na interface.
