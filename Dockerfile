FROM registry.access.redhat.com/ubi9/nodejs-24@sha256:1a665a02f713a5e29916111b566dad9c8da512ad06e601d80eb9265f9c8717a5 AS builder

# Run as root in builder stage (final image uses non-root USER 1001)
USER 0
WORKDIR /opt/app-root/src

# Copy bundled Yarn Berry (no corepack needed - avoids ESM compatibility issues)
COPY .yarn/releases .yarn/releases
COPY .yarnrc.yml .yarnrc.yml
COPY package.json package.json
COPY yarn.lock yarn.lock

# Resolve the bundled Yarn Berry release at invocation time (not a hardcoded yarn-<version>.cjs).
# KONFLUX_YARN_RELEASES_DIR is not YARN_* so Yarn Berry does not treat it as a yarnrc setting.
COPY --chmod=755 scripts/container-yarn /usr/local/bin/yarn
ENV KONFLUX_YARN_RELEASES_DIR=/opt/app-root/src/.yarn/releases

# Copy source files
COPY @types @types
COPY public public
COPY src src
COPY tsconfig.json tsconfig.json
COPY webpack.config.js webpack.config.js
COPY webpack.prod.config.js webpack.prod.config.js
COPY .swcrc .swcrc
COPY aliases.config.js aliases.config.js

# Use yarn directly (wrapper delegates to bundled .cjs file)
RUN yarn install --immutable
RUN yarn build

FROM registry.access.redhat.com/ubi9/nginx-120@sha256:79b92d55b3a84f94873c52ec19ed2aea14aeda0920143318892181f09a993fb2

COPY --from=builder /opt/app-root/src/dist/* /opt/app-root/src/

USER 0
# Disable IPv6 since it's not enabled on all systems
RUN sed -i '/\s*listen\s*\[::\]:8080 default_server;/d' /etc/nginx/nginx.conf
USER 1001

CMD ["nginx", "-g", "daemon off;"]
