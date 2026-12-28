#!/usr/bin/env bash
# Instalador do painel NexaHost (Linux/macOS). Requer Node.js 22.5+.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null; then
  echo "Node.js não encontrado. Instale a versão 22.5+ em https://nodejs.org e rode de novo." >&2; exit 1
fi
node -e "const [a,b]=process.versions.node.split('.').map(Number); if(a<22||(a===22&&b<5)){console.error('Node '+process.versions.node+' é antigo; precisa 22.5+');process.exit(1)}"
if [ ! -f .env ]; then
  SECRET=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  sed "s/troque-por-uma-frase-longa-e-aleatoria/$SECRET/" .env.example > .env
  echo ".env criado com PANEL_SECRET aleatório."
fi
set -a; . ./.env; set +a
echo "NexaHost em ${PUBLIC_URL:-http://localhost:8080} — a primeira conta vira administradora."
exec node panel/server.mjs
