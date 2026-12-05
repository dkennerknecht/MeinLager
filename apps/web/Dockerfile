FROM node:22-alpine

WORKDIR /app

COPY apps/web/package.json package.json
COPY apps/web/tsconfig.json tsconfig.json
COPY apps/web/next.config.ts next.config.ts
COPY apps/web/postcss.config.js postcss.config.js
COPY apps/web/next-env.d.ts next-env.d.ts
COPY apps/web/vitest.config.ts vitest.config.ts
COPY apps/web/src src
COPY apps/web/public public
COPY packages/types packages/types

RUN npm install
ARG NEXT_PUBLIC_API_BASE_URL=same-origin
ARG NEXT_PUBLIC_API_PORT=8000
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start"]
