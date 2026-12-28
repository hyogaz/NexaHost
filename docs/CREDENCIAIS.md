# Credenciais necessárias (e onde colar)

Nenhuma é obrigatória para rodar localmente. Segredos nunca pelo chat:
cole direto no campo do painel ou do provedor.

| Credencial | Para quê | Onde conseguir | Onde colar |
|---|---|---|---|
| Chave de API da Falix | Criar/gerenciar seu servidor grátis de 3 GB pela API oficial | Conta grátis em falixnodes.net → client.falixnodes.net/tools/api-keys | Painel → Configurações → Conta Falix |
| `PANEL_SECRET` | Cifrar chaves de integração no banco | Gere uma frase longa aleatória (o instalador já gera) | `.env` do painel / variáveis do host |
| `GITHUB_CLIENT_ID/SECRET` | Login com GitHub | github.com/settings/developers → OAuth App, callback `PUBLIC_URL/auth/github/callback` | `.env` do painel |
| `DISCORD_CLIENT_ID/SECRET` | Login com Discord | discord.com/developers → OAuth2, redirect `PUBLIC_URL/auth/discord/callback` | `.env` do painel |
| `CURSEFORGE_API_KEY` | Loja CurseForge | console.curseforge.com | `.env` do painel |
| Token do NexaNode | Máquina parceira conectar no painel | Painel → Administração → Cadastrar máquina (mostrado uma vez) | Variável `NEXANODE_TOKEN` na máquina |
| Token de cluster da Klei | Don't Starve Together | accounts.klei.com | Arquivo de cluster do servidor (aba Arquivos) |

Modrinth e Hangar não exigem chave. Playit.gg é opcional na máquina
parceira atrás de NAT (conta grátis em playit.gg).
