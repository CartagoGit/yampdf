# YamPdf toolbox — ONE cumulative image for every tool missing from the host.
# Policy: docs/delendai/PROJECT-POLICY.md §3. Add new tools HERE, never spawn
# a second image and never install invasively on the host.
#
# Base: Debian bookworm slim (glibc, matches the Linux x64 spike target).
# Pinned by digest-worthy tags; bump deliberately and record in S0-RESULTS.
FROM debian:bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    LANG=C.UTF-8

# Core tools for S0: PHP (binding smoke), qpdf (PDF backend candidate),
# fonts (deterministic rendering), certs+curl (pinned downloads), python3.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates curl unzip xz-utils \
      php-cli php-ffi \
      qpdf \
      python3 python3-pip \
      fonts-liberation fonts-dejavu-core \
      procps jq \
    && rm -rf /var/lib/apt/lists/*

# Dart Sass — real SCSS compiler (embedded protocol candidate), pinned.
ARG SASS_VERSION=1.83.4
RUN curl -fsSL "https://github.com/sass/dart-sass/releases/download/${SASS_VERSION}/dart-sass-${SASS_VERSION}-linux-x64.tar.gz" \
      -o /tmp/sass.tar.gz \
    && tar -xzf /tmp/sass.tar.gz -C /opt \
    && ln -s /opt/dart-sass/sass /usr/local/bin/sass \
    && rm /tmp/sass.tar.gz

# Node 22 LTS (prototype runner inside the toolbox; host bun/node also exist).
ARG NODE_VERSION=22.13.0
RUN curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
      -o /tmp/node.tar.xz \
    && tar -xJf /tmp/node.tar.xz -C /opt \
    && ln -s /opt/node-v${NODE_VERSION}-linux-x64/bin/node /usr/local/bin/node \
    && ln -s /opt/node-v${NODE_VERSION}-linux-x64/bin/npm /usr/local/bin/npm \
    && rm /tmp/node.tar.xz

# Rust toolchain — the product core is Rust, so the image carries the compiler.
# The version is pinned by the repository's rust-toolchain.toml: the ARG below
# MUST match that channel, so the host and the image compile with the SAME
# compiler. Installed system-wide (CARGO_HOME/RUSTUP_HOME under /usr/local) so
# the container can run cargo as ANY user, not only as root; the registry cache
# is a writable mount, never this directory.
ENV CARGO_HOME=/usr/local/cargo \
    RUSTUP_HOME=/usr/local/rustup \
    PATH=/usr/local/cargo/bin:$PATH
ARG RUST_VERSION=1.99.0
RUN curl -fsSL https://sh.rustup.rs -o /tmp/rustup.sh \
    && sh /tmp/rustup.sh -y --no-modify-path --profile minimal \
         --default-toolchain "${RUST_VERSION}" \
    && rm /tmp/rustup.sh \
    && rustc --version && cargo --version

# Chromium runtime deps for Chrome-for-Testing / headless-shell (S0 candidate).
# The browser binary itself is downloaded pinned+verified by the spike script,
# not baked unverified into the image.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libnss3 libnspr4 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 \
      libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
      libgbm1 libasound2 libpango-1.0-0 libcairo2 libx11-6 libxcb1 libxext6 \
      libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# pypdf — pure-Python PDF imposition for compose (S4). Pinned; installed into
# the system interpreter (bookworm PEP 668) inside the ONE image, never on host.
ARG PYPDF_VERSION=5.1.0
RUN pip3 install --no-cache-dir --break-system-packages "pypdf==${PYPDF_VERSION}"

WORKDIR /work
CMD ["bash"]