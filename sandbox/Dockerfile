# The container that opens untrusted pages. The version must match the
# playwright version in package.json.
FROM mcr.microsoft.com/playwright:v1.66.1-noble

WORKDIR /app
ENV NODE_ENV=production PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
RUN npm init -y >/dev/null && npm install --no-audit --no-fund playwright@1.66.1
COPY sandbox/src/sandbox ./src

# An ordinary user that comes with the image.
USER pwuser
CMD ["node", "src/server.js"]
