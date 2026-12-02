# DormShare — monolit: frontend (React/Vite) + backend (Express/Prisma) w jednym obrazie

# --- 1. Budowanie frontendu ---------------------------------------------------
FROM node:20-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# --- 2. Backend + zbudowany frontend --------------------------------------------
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
