FROM node:20-alpine

# Oracle Instant Client — necessario para oracledb
RUN apk add --no-cache libaio libnsl libc6-compat curl

# Instalar Oracle Instant Client Basic Light
# Baixe o RPM em: https://www.oracle.com/database/technologies/instant-client.html
# e coloque na pasta backend/ antes de fazer o build Docker.
# Ou instale via URL se a rede interna tiver acesso.
# Exemplo com arquivo local (descomente se tiver o .zip):
# COPY oracle-instantclient-basiclite.zip /tmp/
# RUN unzip /tmp/oracle-instantclient-basiclite.zip -d /opt/oracle && \
#     sh -c "echo /opt/oracle/instantclient_21_* > /etc/ld.so.conf.d/oracle.conf" && \
#     ldconfig

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY server.js ./

EXPOSE 3001
CMD ["node", "server.js"]
