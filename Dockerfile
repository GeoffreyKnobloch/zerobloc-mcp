FROM node:24-slim

WORKDIR /app
COPY package.json LICENSE README.md SECURITY.md ./
COPY bin ./bin
COPY src ./src
COPY scripts ./scripts
COPY skills ./skills

ENV NODE_ENV=production
ENTRYPOINT ["node", "/app/bin/zerobloc-mcp.mjs", "serve"]

