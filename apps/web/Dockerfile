FROM node:24.23.0-alpine@sha256:c20202e30389495313c0525dea9595a486ff2b09dda6bdf40bf95706e2498a54 AS workspace

WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chmod=0644 package.json package-lock.json ./
COPY --chmod=0644 apps/web/package.json apps/web/package.json
COPY --chmod=0644 packages/types/package.json packages/types/package.json

FROM workspace AS build
RUN npm ci --no-audit --no-fund
COPY apps/web apps/web
COPY packages/types packages/types

ARG NEXT_PUBLIC_API_BASE_URL=same-origin
ARG NEXT_PUBLIC_API_PORT=8000
RUN npm run build --workspace=meinlager-web

FROM workspace AS runtime
ENV NODE_ENV=production
RUN npm ci --omit=dev --no-audit --no-fund
COPY --from=build /app/packages/types/src packages/types/src
COPY --from=build /app/apps/web/next.config.ts apps/web/next.config.ts
COPY --from=build /app/apps/web/public apps/web/public
COPY --from=build --chown=node:node /app/apps/web/.next apps/web/.next
RUN chmod -R a+rX packages/types/src apps/web/next.config.ts apps/web/public

WORKDIR /app/apps/web
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
