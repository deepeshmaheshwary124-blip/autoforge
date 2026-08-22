FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package.json package-lock.json ./
RUN npm ci --production=false

# Copy source
COPY . .

# Generate Prisma client
RUN npx prisma generate

# Build TypeScript
RUN npx tsc

EXPOSE 3000

# Default command (overridden by docker-compose for migrations)
CMD ["node", "dist/server.js"]
