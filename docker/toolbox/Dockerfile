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

# Dart Sass — verify the release asset before extracting it.
ARG SASS_VERSION
ARG SASS_ARCHIVE_SHA256
RUN curl -fsSL --retry 4 --retry-max-time 90 --connect-timeout 15 --max-time 45 \
      "https://github.com/sass/dart-sass/releases/download/${SASS_VERSION}/dart-sass-${SASS_VERSION}-linux-x64.tar.gz" \
      -o /tmp/sass.tar.gz \
    && printf '%s  /tmp/sass.tar.gz\n' "${SASS_ARCHIVE_SHA256}" | sha256sum --check - \
    && tar -xzf /tmp/sass.tar.gz -C /opt \
    && ln -s /opt/dart-sass/sass /usr/local/bin/sass \
    && rm /tmp/sass.tar.gz

# Node 22 LTS (prototype runner inside the toolbox; host bun/node also exist).
ARG NODE_VERSION=22.13.0
RUN curl -fsSL --retry 4 --retry-max-time 90 --connect-timeout 15 --max-time 45 \
      "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
      -o /tmp/node.tar.xz \
    && echo '3ff0d57063c33313d73d0bdcebc4c778ad6be948234584694a042c6fe57164f6  /tmp/node.tar.xz' | sha256sum --check - \
    && tar -xJf /tmp/node.tar.xz -C /opt \
    && ln -s /opt/node-v${NODE_VERSION}-linux-x64/bin/node /usr/local/bin/node \
    && ln -s /opt/node-v${NODE_VERSION}-linux-x64/bin/npm /usr/local/bin/npm \
    && rm /tmp/node.tar.xz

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

# Staging toolchains for the Go and .NET worker SDK offline consumers.
# Runtime versions and checksums are from the upstream Linux x64 distributions.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libicu72 libssl3 libgssapi-krb5-2 zlib1g \
    && rm -rf /var/lib/apt/lists/*
ARG GO_VERSION=1.27.5
ARG GO_SHA256=174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91
RUN curl -fsSL --retry 4 --connect-timeout 15 --max-time 180 \
      "https://go.dev/dl/go${GO_VERSION}.linux-amd64.tar.gz" -o /tmp/go-sdk.tar.gz \
    && printf '%s  /tmp/go-sdk.tar.gz\n' "${GO_SHA256}" | sha256sum --check - \
    && tar -xzf /tmp/go-sdk.tar.gz -C /opt \
    && ln -s /opt/go/bin/go /usr/local/bin/go \
    && rm /tmp/go-sdk.tar.gz
ARG DOTNET_SDK_VERSION=10.0.405
ARG DOTNET_SDK_SHA512=04194d97c08e371b9a91fa0617ad23dc6b228d3f7c776201c01af1433d569f95f3f30c88c6617c3bbc70f54eb8b4c4333a8b02bdb3ec80fb684dce54e2a37da5
RUN curl -fsSL --retry 4 --connect-timeout 15 --max-time 240 \
      "https://builds.dotnet.microsoft.com/dotnet/Sdk/${DOTNET_SDK_VERSION}/dotnet-sdk-${DOTNET_SDK_VERSION}-linux-x64.tar.gz" \
      -o /tmp/dotnet-sdk.tar.gz \
    && printf '%s  /tmp/dotnet-sdk.tar.gz\n' "${DOTNET_SDK_SHA512}" | sha512sum --check - \
    && mkdir -p /opt/dotnet \
    && tar -xzf /tmp/dotnet-sdk.tar.gz -C /opt/dotnet \
    && ln -s /opt/dotnet/dotnet /usr/local/bin/dotnet \
    && rm /tmp/dotnet-sdk.tar.gz

WORKDIR /work
CMD ["bash"]
