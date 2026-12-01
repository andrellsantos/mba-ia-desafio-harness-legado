#!/usr/bin/env bash
# Derruba o ambiente desta cópia: os grupos de processo gravados pelo up.sh e o
# projeto compose da cópia (sem -v: o banco e os anexos ficam). Nunca olha porta,
# então não encosta em nada de outra cópia nem de outro sistema na máquina.
# Pode ser rodado quantas vezes quiser, com ou sem nada no ar.
# Requisitos: bash 3.2+, Git e Docker (compose v2).
set -eu

ROOT=$(git rev-parse --show-toplevel) || { echo "down.sh: rode dentro de um repositório git" >&2; exit 1; }
cd "$ROOT"
STATE="$ROOT/.balcao"

for f in "$STATE"/pids/*; do
  [ -f "$f" ] || continue
  pgid=$(cat "$f")
  # sem PGID válido não há grupo a derrubar: "-0" sinalizaria o grupo de quem chamou e
  # "-1" todos os processos do usuário; zeros à esquerda (00, 01) também são rejeitados
  case $pgid in
    ''|*[!0-9]*|0|1|0[0-9]*) echo "PID inválido em ${f##*/}; arquivo removido"; rm -f "$f"; continue ;;
  esac
  if kill -0 -- "-$pgid" 2>/dev/null; then
    echo "Encerrando ${f##*/} (grupo $pgid)"
    kill -TERM -- "-$pgid" 2>/dev/null || true
    i=0
    while kill -0 -- "-$pgid" 2>/dev/null && [ "$i" -lt 10 ]; do
      sleep 1
      i=$((i + 1))
    done
    if kill -0 -- "-$pgid" 2>/dev/null; then
      echo "${f##*/} não encerrou em 10 s; forçando"
      kill -KILL -- "-$pgid" 2>/dev/null || true
    fi
  fi
  # apaga sempre: um PGID velho, reaproveitado pelo sistema, não pode ser morto depois
  rm -f "$f"
done

if [ -f "$STATE/copia.env" ]; then
  . "$STATE/copia.env"
  : "${PROJ:?copia.env sem PROJ}"
  echo "Derrubando o banco ($PROJ)"
  docker compose -p "$PROJ" down
else
  echo "Nada a derrubar: esta cópia nunca subiu"
fi
