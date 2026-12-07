# ---------- 1) build ----------
FROM node:22-slim AS build
WORKDIR /app

# deps first: this layer is cached until package*.json change
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- 2) runtime ----------
FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production

# Scanner versions: match the ones you tested with (nuclei -version / katana -version)
ARG NUCLEI_VERSION=3.11.1
ARG KATANA_VERSION=1.9.0

ARG TARGETARCH
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl unzip ca-certificates \
 && curl -fsSL -o /tmp/nuclei.zip \
      "https://github.com/projectdiscovery/nuclei/releases/download/v${NUCLEI_VERSION}/nuclei_${NUCLEI_VERSION}_linux_${TARGETARCH}.zip" \
 && curl -fsSL -o /tmp/katana.zip \
      "https://github.com/projectdiscovery/katana/releases/download/v${KATANA_VERSION}/katana_${KATANA_VERSION}_linux_${TARGETARCH}.zip" \
 && unzip /tmp/nuclei.zip nuclei -d /usr/local/bin \
 && unzip /tmp/katana.zip katana -d /usr/local/bin \
 && chmod +x /usr/local/bin/nuclei /usr/local/bin/katana \
 && rm /tmp/nuclei.zip /tmp/katana.zip \
 && apt-get purge -y curl unzip && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*
ENV NUCLEI_PATH=/usr/local/bin/nuclei
ENV KATANA_PATH=/usr/local/bin/katana

# production deps only (no typescript, no tsx, no @types)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=build /app/dist ./dist

# The node image ships a non-root user called "node" (HOME=/home/node).
# Switch BEFORE downloading templates so they land in /home/node/nuclei-templates.
USER node
RUN nuclei -version && katana -version
RUN nuclei -update-templates -silent

EXPOSE 4000

# No curl in the final image, so use Node's own fetch for the health check.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.js"]
