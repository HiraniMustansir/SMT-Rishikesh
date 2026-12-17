FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --legacy-peer-deps
COPY server.ts migrate.ts migration.sql supabase.sql ./
COPY src/domain.ts src/view.ts src/backend.ts ./src/
ENV NODE_ENV=production
USER node
EXPOSE 4173
CMD ["npm","start"]
