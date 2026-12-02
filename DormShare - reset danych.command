#!/bin/bash
# DormShare — przywrócenie danych startowych (np. przed prezentacją)
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"

echo "=== DormShare — reset danych ==="
echo "Wszystkie rezerwacje i wypożyczenia zostaną usunięte i zastąpione danymi startowymi."
read -r -p "Kontynuować? [t/N] " answer
case "$answer" in
  t|T|y|Y|tak|TAK) ;;
  *) echo "Anulowano."; read -r -p "Naciśnij Enter, aby zamknąć okno..."; exit 0 ;;
esac

if ! docker compose ps --status running app 2>/dev/null | grep -q dormshare-app; then
  echo
  echo "❌ Aplikacja nie jest uruchomiona. Najpierw dwuklik „DormShare - start.command”."
else
  docker compose exec -T app node prisma/seed.js --reset && echo && echo "✅ Dane startowe przywrócone. Odśwież stronę w przeglądarce."
fi
echo
read -r -p "Naciśnij Enter, aby zamknąć okno..."
