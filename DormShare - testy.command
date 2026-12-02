#!/bin/bash
# DormShare — uruchomienie wszystkich testów automatycznych (backend + frontend) w Dockerze
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"

fail() { echo; echo "❌ $1"; echo; read -r -p "Naciśnij Enter, aby zamknąć okno..."; exit 1; }

echo "=== DormShare — testy automatyczne ==="
command -v docker >/dev/null 2>&1 || fail "Nie znaleziono Dockera. Zainstaluj Docker Desktop."

if ! docker info >/dev/null 2>&1; then
  echo "▶ Uruchamiam Docker Desktop..."
  open -a Docker || fail "Nie udało się otworzyć Docker Desktop."
  for i in $(seq 1 90); do docker info >/dev/null 2>&1 && break; sleep 2; done
  docker info >/dev/null 2>&1 || fail "Docker Desktop nie wystartował."
fi

mkdir -p test-results
REPORT="test-results/raport-testow-$(date +%Y-%m-%d_%H-%M).txt"

echo "▶ Buduję obraz testowy i uruchamiam testy (pierwszy raz może potrwać kilka minut)..."
echo "  Testy używają osobnej bazy dormshare_test — dane aplikacji nie zostaną zmienione."
echo
{
  echo "DormShare — raport z testów automatycznych"
  echo "Data: $(date '+%Y-%m-%d %H:%M')"
  echo "Commit: $(git rev-parse --short HEAD 2>/dev/null || echo '-')"
  echo
  docker compose --profile test run --rm --build tests 2>&1
} | tee "$REPORT"

echo
if grep -q "failed" "$REPORT"; then
  echo "❌ Część testów nie przeszła. Raport: $REPORT"
else
  echo "✅ Wszystkie testy przeszły. Raport zapisany: $REPORT"
fi
echo
read -r -p "Naciśnij Enter, aby zamknąć okno..."
