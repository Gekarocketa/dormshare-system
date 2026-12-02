#!/bin/bash
# DormShare — zatrzymanie aplikacji (dane w bazie zostają zachowane)
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"

echo "=== DormShare — zatrzymywanie ==="
if ! docker info >/dev/null 2>&1; then
  echo "Docker nie działa — aplikacja jest już zatrzymana."
else
  docker compose stop && echo && echo "✅ Aplikacja zatrzymana. Dane w bazie zostały zachowane."
fi
echo
read -r -p "Naciśnij Enter, aby zamknąć okno..."
