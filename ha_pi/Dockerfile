ARG BUILD_ARCH=amd64
FROM ghcr.io/home-assistant/base-debian:trixie
ARG BUILD_ARCH
ARG BUILD_VERSION
ARG TTYD_VERSION=1.7.7
ARG PI_VERSION=1.10.0

ENV NODE_ENV=production \
    npm_config_update_notifier=false \
    npm_config_fund=false \
    EDITOR=/usr/bin/nano \
    VISUAL=/usr/bin/nano

# Pi requires Node.js >= 22.19; Debian trixie's nodejs is too old.
RUN apt-get update && apt-get install -y --no-install-recommends \
    bash ca-certificates curl dtach git nano openssh-server procps python3 python3-yaml ripgrep xz-utils \
 && rm -rf /var/lib/apt/lists/*
ARG NODE_VERSION=24.14.0
RUN case "$BUILD_ARCH" in aarch64) ARCH=arm64 ;; amd64) ARCH=x64 ;; *) exit 1 ;; esac \
 && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-${ARCH}.tar.xz" \
    | tar -xJ --strip-components=1 -C /usr/local
RUN case "$BUILD_ARCH" in aarch64) ARCH=aarch64 ;; amd64) ARCH=x86_64 ;; *) exit 1 ;; esac \
 && curl -fsSL "https://github.com/tsl0922/ttyd/releases/download/${TTYD_VERSION}/ttyd.${ARCH}" -o /usr/bin/ttyd \
 && chmod +x /usr/bin/ttyd
RUN npm install -g --ignore-scripts "@earendil-works/pi-coding-agent@${PI_VERSION}" \
 && npm cache clean --force
COPY rootfs /
RUN chmod +x /usr/local/bin/pi-session /usr/local/bin/pi-settings.js /usr/local/bin/pi-mcp.js \
    /etc/s6-overlay/s6-rc.d/init-pi/run /etc/s6-overlay/s6-rc.d/ha-pi/run \
    /etc/s6-overlay/s6-rc.d/pi-ssh/run \
 && rm -f /etc/ssh/ssh_host_*_key /etc/ssh/ssh_host_*_key.pub
WORKDIR /homeassistant
HEALTHCHECK --interval=30s --timeout=10s --start-period=10s --retries=3 \
  CMD pgrep ttyd >/dev/null || exit 1
LABEL io.hass.name="Pi Coding Agent" \
      io.hass.description="Pi coding agent for Home Assistant" \
      io.hass.type="app" \
      io.hass.arch="aarch64|amd64" \
      io.hass.version="${BUILD_VERSION}"
