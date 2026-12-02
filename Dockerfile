# DormShare — monolit: frontend (React/Vite) + backend (Express/Prisma) w jednym obrazie

# --- 1. Budowanie frontendu ---------------------------------------------------
FROM node:20-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- 2. Obraz testowy (docker compose --profile test run --rm tests) ------------
FROM node:20-bookworm-slim AS test
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates tzdata \
  && rm -rf /var/lib/apt/lists/*
ENV TZ=Europe/Warsaw
WORKDIR /app
COPY backend/package.json backend/package-lock.json backend/
RUN cd backend && npm ci
COPY frontend/package.json frontend/package-lock.json frontend/
RUN cd frontend && npm ci
COPY backend/ backend/
COPY frontend/ frontend/
RUN cd backend && npx prisma generate
CMD ["sh", "-c", "echo '=== Testy backendu (Jest + Supertest) ===' && cd /app/backend && npm test && echo && echo '=== Testy frontendu (Vitest + Testing Library) ===' && cd /app/frontend && npm test"]

# --- 3. Backend + zbudowany frontend (obraz produkcyjny) ------------------------
FROM node:20-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates tzdata \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    TZ=Europe/Warsaw \
    PORT=4000 \
    STATIC_DIR=/app/public

WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev
COPY backend/ ./
RUN npx prisma generate
COPY --from=frontend /app/frontend/dist /app/public

EXPOSE 4000

# Przy starcie: synchronizacja schematu bazy → dane startowe (tylko gdy baza pusta) → serwer
CMD ["sh", "-c", "npx prisma db push --skip-generate && node prisma/seed.js && node src/index.js"]
