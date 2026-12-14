FROM node:24-bookworm

WORKDIR /src/app

RUN chown node:node /src/app

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci

COPY --chown=node:node . .

EXPOSE 2567

CMD ["npm", "start"]