FROM node:24.24.0-alpine AS base
ENV SKIP_ENV_VALIDATION="true"
ENV DOCKER_OUTPUT=1
ENV NEXT_TELEMETRY_DISABLED 1
# TheBox fork: set to "true" for self-hosted builds (turns off splitpro.app analytics)
ARG NEXT_PUBLIC_SELF_HOSTED=""
ENV NEXT_PUBLIC_SELF_HOSTED=$NEXT_PUBLIC_SELF_HOSTED

RUN apk add --no-cache libc6-compat openssl
RUN apk update

WORKDIR /app
RUN npm i -g pnpm@8.9.2
RUN ls
COPY package.json pnpm-lock.yaml ./
# postinstall runs `prisma generate`, which needs the schema
COPY prisma ./prisma

RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm generate
RUN pnpm build
# TheBox fork: one-time import from a self-hosted SplitPro database (see src/scripts/import-selfhosted.ts)
RUN node_modules/.pnpm/esbuild@0.19.12/node_modules/esbuild/bin/esbuild src/scripts/import-selfhosted.ts --bundle --platform=node --target=node24 \
    --format=cjs --external:@prisma/client --outfile=scripts/import-selfhosted.cjs

FROM node:24.24.0-alpine AS release
WORKDIR /app
RUN npm i -g pnpm@8.9.2

RUN apk add --no-cache libc6-compat openssl
RUN apk update


COPY --from=base /app/next.config.js .
COPY --from=base /app/package.json .
COPY --from=base /app/pnpm-lock.yaml .

COPY --from=base  /app/.next/standalone ./
COPY --from=base  /app/.next/static ./.next/static
COPY --from=base  /app/public ./public
COPY --from=base  /app/scripts/import-selfhosted.cjs ./scripts/import-selfhosted.cjs

COPY --from=base  /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=base  /app/prisma/migrations ./prisma/migrations
COPY --from=base  /app/node_modules/@prisma ./node_modules/@prisma

# Migrations run with the Prisma CLI from the lockfile. The copied pnpm package can't run on its
# own (its dependencies live elsewhere in the store), and `pnpx prisma` would fetch the latest.
RUN npm i -g prisma@5.22.0

# TheBox fork: fail the build if the import script can't load Prisma from where it sits
RUN cd scripts && node -e "require('@prisma/client').PrismaClient" && ls -la /app/node_modules/@prisma /app/node_modules/.prisma 2>&1 | head -20

# set this so it throws error where starting server
ENV SKIP_ENV_VALIDATION="false"

COPY  ./docker/start.sh ./start.sh

CMD ["sh", "start.sh"]
