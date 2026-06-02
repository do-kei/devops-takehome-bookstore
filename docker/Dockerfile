FROM node:24

RUN groupadd -r nodeuser && useradd -r -g nodeuser -m nodeuser

WORKDIR /app

COPY app/package*.json ./
RUN npm ci

COPY app/ ./

RUN chown -R nodeuser:nodeuser /app

USER nodeuser

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://localhost:3000/api/health').then(r=>r.json()).then(b=>{if(!b.ok)process.exit(1)})"

CMD ["npm", "run", "dev"]
