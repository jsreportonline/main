FROM ubuntu:26.04

RUN apt-get update && apt-get install -y curl sudo git gnupg bzip2 libatomic1 && \
    apt-get install -y --no-install-recommends docker.io && \
    # cleanup
    rm -rf /var/lib/apt/lists/* /var/cache/apt/* /tmp/*

RUN mkdir -p /usr/src/app

ENV NVM_DIR=/root/.nvm
ENV NODE_MAJOR=26

# node, the latest release of the major version, linked to a fixed path because the exact version isn't known here
RUN curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash && \
    /bin/bash -c "source $NVM_DIR/nvm.sh && nvm install $NODE_MAJOR && nvm use --delete-prefix $NODE_MAJOR && ln -s \$(nvm_version_path \$(nvm version $NODE_MAJOR)) $NVM_DIR/current"

ENV NODE_PATH=$NVM_DIR/current/lib/node_modules
ENV PATH=$NVM_DIR/current/bin:$PATH

WORKDIR /usr/src/app

COPY package.json package-lock.json /usr/src/app/

RUN npm ci --omit=dev && \
    npm cache clean -f && \
    rm -rf /tmp/*

RUN mkdir /tmp/jsreport

COPY . /usr/src/app
COPY patch /usr/src/app

EXPOSE 5488

HEALTHCHECK CMD curl --fail http://localhost:5488 || exit 1

CMD ["node", "index.js"]
