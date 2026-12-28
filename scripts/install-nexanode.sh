#!/usr/bin/env bash
# Compila o NexaNode nesta máquina (requer Go 1.22+) ou usa o binário de release.
set -euo pipefail
cd "$(dirname "$0")/.."
if command -v go >/dev/null; then
  (cd nexanode && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o ../nexanode-bin .)
  echo "Binário em ./nexanode-bin"
else
  echo "Go não encontrado. Baixe o binário pronto das releases do GitHub ou instale Go 1.22+." >&2; exit 1
fi
echo "Uso: NEXAHOST_PANEL=https://seu-painel NEXANODE_TOKEN=<token do painel> ./nexanode-bin"
