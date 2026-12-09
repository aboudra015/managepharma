# PharmaSahel : serveur PocketBase + application, pour un hébergement en ligne (Render, VPS…).
FROM alpine:3.20
ARG PB_VERSION=0.40.6
RUN apk add --no-cache ca-certificates unzip wget \
 && wget -q https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_amd64.zip -O /tmp/pb.zip \
 && unzip /tmp/pb.zip pocketbase -d /pb && rm /tmp/pb.zip
WORKDIR /pb
COPY serveur/pb_migrations ./pb_migrations
COPY index.html manifest.json icon.svg sw.js ./pb_public/
COPY css ./pb_public/css
COPY js ./pb_public/js
COPY deploiement/demarrer.sh ./demarrer.sh
RUN chmod +x demarrer.sh
# Les données vivent dans /pb/pb_data : y monter un disque persistant.
EXPOSE 8090
CMD ["./demarrer.sh"]
