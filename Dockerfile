FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
# Default: MCP stdio server. For a web deployment, serve web/ statically
# behind your own API layer that wraps engine/ + graph/ + agent/.
CMD ["node", "mcp-server/server.js"]
