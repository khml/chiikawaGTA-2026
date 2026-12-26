FROM node:24-alpine
WORKDIR /app/duo
COPY duo/package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY src/race/course.ts src/race/drive.ts src/race/feel.ts src/race/race.ts /app/src/race/
COPY duo/*.ts duo/*.mjs duo/index.html duo/style.css ./
ENV HOST=0.0.0.0 PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
