FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY packages/mcp-server/package.json ./packages/mcp-server/
COPY turbo.json ./

# Install dependencies
RUN npm install

# Copy source
COPY packages/shared ./packages/shared
COPY packages/mcp-server ./packages/mcp-server
COPY data ./data

# Build
RUN npm run build

EXPOSE 3456

CMD ["node", "packages/mcp-server/dist/index.js"]
