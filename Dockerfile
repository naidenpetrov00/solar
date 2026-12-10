FROM node:22-bookworm-slim AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM dependencies AS migration
COPY drizzle.config.ts tsconfig.json ./
COPY db ./db
COPY lib ./lib
USER node
CMD ["npm", "run", "db:migrate"]

FROM dependencies AS build
COPY . .

ARG PUBLIC_SITE_URL
ARG CATALOG_STORAGE_PUBLIC_BASE_URL
ENV NEXT_TELEMETRY_DISABLED=1

# Next.js imports the server modules at build time. Give them disposable
# settings and endpoints that cannot reach the production database or bucket.
RUN : "${PUBLIC_SITE_URL:?Set the public Solar origin}" \
      "${CATALOG_STORAGE_PUBLIC_BASE_URL:?Set the public catalog base URL}" \
    && build_auth_secret="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")" \
    && SOLAR_STANDALONE_BUILD=1 \
       BETTER_AUTH_URL="$PUBLIC_SITE_URL" \
       BETTER_AUTH_SECRET="$build_auth_secret" \
       DATABASE_URL=postgresql://build:build@127.0.0.1:1/solar \
       CATALOG_STORAGE_S3_ENDPOINT=https://s3.invalid \
       CATALOG_STORAGE_S3_REGION=us-east-1 \
       CATALOG_STORAGE_S3_BUCKET=solar-build \
       CATALOG_STORAGE_S3_ACCESS_KEY_ID=build \
       CATALOG_STORAGE_S3_SECRET_ACCESS_KEY=build \
       npm run build

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public

USER node
EXPOSE 3000
CMD ["node", "server.js"]
