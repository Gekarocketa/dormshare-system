#!/bin/bash
# DormShare — uruchomienie aplikacji (dwuklik w Finderze)
cd "$(dirname "$0")" || exit 1
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"
URL="http://localhost:4000"

fail() { echo; echo "❌ $1"; echo; read -r -p "Naciśnij Enter, aby zamknąć okno..."; exit 1; }

echo "=== DormShare — uruchamianie ==="

if ! command -v docker >/dev/null 2>&1; then
  fail "Nie znaleziono Dockera. Zainstaluj Docker Desktop: https://www.docker.com/products/docker-desktop/"
fi

if ! docker info >/dev/null 2>&1; then
  echo "▶ Uruchamiam Docker Desktop..."
  open -a Docker || fail "Nie udało się otworzyć Docker Desktop."
  for i in $(seq 1 90); do
    docker info >/dev/null 2>&1 && break
    sleep 2
  done
  docker info >/dev/null 2>&1 || fail "Docker Desktop nie wystartował w ciągu 3 minut. Uruchom go ręcznie i spróbuj ponownie."
fi
echo "✔ Docker działa"

echo "▶ Uruchamiam bazę danych i aplikację (pierwszy raz może potrwać kilka minut)..."
docker compose up -d --build || fail "Nie udało się uruchomić kontenerów. Sprawdź komunikaty powyżej."

echo "▶ Czekam, aż serwer będzie gotowy..."
for i in $(seq 1 60); do
  curl -fs "$URL/api/health" >/dev/null 2>&1 && break
  sleep 2
done
curl -fs "$URL/api/health" >/dev/null 2>&1 || {
  echo; echo "Ostatnie logi aplikacji:"; docker compose logs --tail 30 app
  fail "Serwer nie odpowiada pod $URL."
}

open "$URL"
echo
echo "✅ DormShare działa: $URL"
echo
echo "   Konta (hasło: demo123):"
echo "   • student214@dorm.pl   — mieszkaniec, pokój 214"
echo "   • student105@dorm.pl   — mieszkaniec, pokój 105"
echo "   • portier@dorm.pl      — portiernia"
echo
echo "   Strona działa w tle — to okno można zamknąć."
echo "   Zatrzymanie: dwuklik „DormShare - stop.command”."
echo
read -r -p "Naciśnij Enter, aby zamknąć okno..."
