# The only way from the sandbox to the internet.
FROM node:22-alpine

WORKDIR /app
COPY sandbox/src/egress ./sandbox/src/egress
COPY shared/public-address.js ./shared/public-address.js

USER node
CMD ["node", "sandbox/src/egress/main.js"]
