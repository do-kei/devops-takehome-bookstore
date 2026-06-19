FROM node:20-alpine
RUN apk update && apk upgrade --no-cache
WORKDIR /app

RUN addgroup -S appgroup && adduser -S appuser -G appgroup \
    && chown appuser:appgroup /app

COPY --chown=appuser:appgroup app/package*.json ./
RUN npm install
COPY --chown=appuser:appgroup app/ ./
RUN npm run build \
    && chown -R appuser:appgroup /app
USER appuser

EXPOSE 3000

CMD ["npm", "run", "start"]
