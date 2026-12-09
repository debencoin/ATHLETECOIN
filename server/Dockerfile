# Build from the repo root:  docker build -f server/Dockerfile -t athx-server .
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json tsconfig.base.json ./
# every workspace manifest is needed for npm ci to accept the lockfile
COPY packages/core/package.json packages/core/
COPY packages/mobile-kit/package.json packages/mobile-kit/
COPY apps/athletecoin/package.json apps/athletecoin/
COPY apps/iso-connect/package.json apps/iso-connect/
COPY apps/wearable/package.json apps/wearable/
COPY server/package.json server/
RUN npm ci --workspace @athx/server --workspace @athx/core --omit=dev
COPY packages/core packages/core
COPY server server
ENV DATA_DIR=/data PORT=8080
VOLUME /data
EXPOSE 8080
CMD ["npm", "run", "start", "-w", "@athx/server"]
