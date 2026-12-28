FROM node:24-bookworm-slim AS widgets
WORKDIR /widgets
COPY widgets/package.json widgets/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY widgets/build.mjs widgets/tsconfig.json ./
COPY widgets/src ./src
COPY widgets/static ./static
RUN npm run build

FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates clang curl git libc6-dev && rm -rf /var/lib/apt/lists/*
COPY scripts/install-blood.sh /tmp/
RUN sh /tmp/install-blood.sh /opt/blood
ENV PATH="/opt/blood:${PATH}" BLOOD_CPU=generic
WORKDIR /build
COPY package.blood workspace.blood package.lock ./
COPY pkg/events ./pkg/events
RUN blood pkg fetch
COPY src ./src
RUN blood --frozen build -o /server

FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /server ./server
COPY skills ./skills
COPY --from=widgets /widgets/dist ./widgets/dist
ENV HOST=0.0.0.0 PORT=3000
USER 10001:10001
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -fsS "http://127.0.0.1:$PORT/health" || exit 1
ENTRYPOINT ["/app/server"]
