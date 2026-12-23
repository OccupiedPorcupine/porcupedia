# Caddy and its configuration only. The site is never copied into an image.
FROM caddy:2.11.9-alpine
COPY Caddyfile /etc/caddy/Caddyfile
