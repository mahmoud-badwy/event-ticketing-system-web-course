FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
COPY backend/package.json backend/
COPY attendee-app/package.json attendee-app/
COPY organizer-app/package.json organizer-app/
RUN npm ci
COPY . .
RUN VITE_API_URL=/api VITE_BASE_PATH=/organizer/ npm run build -w organizer-app \
 && VITE_API_URL=/api VITE_BASE_PATH=/ npm run build -w attendee-app
RUN npm prune --omit=dev
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production SERVE_PORTALS=1 PORT=5000
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/backend ./backend
COPY --from=build /app/docs/openapi.json ./docs/openapi.json
COPY --from=build /app/attendee-app/dist ./attendee-app/dist
COPY --from=build /app/organizer-app/dist ./organizer-app/dist
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node","backend/src/server.js"]
