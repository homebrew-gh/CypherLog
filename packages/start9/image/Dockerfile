# Context is the CypherLog repo root (see startos/manifest dockerBuild.workdir).
FROM node:22-bookworm-slim AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx vite build

FROM nginx:1.27-bookworm
RUN rm -f /etc/nginx/conf.d/default.conf
COPY packages/start9/image/nginx.conf /etc/nginx/conf.d/cypherlog.conf
COPY packages/start9/image/entrypoint.sh /usr/local/bin/cypherlog-web
RUN chmod 755 /usr/local/bin/cypherlog-web
COPY --from=web /src/dist /srv/dist
RUN chmod -R a+rX /srv/dist
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/cypherlog-web"]
