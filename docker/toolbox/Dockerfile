# YamPdf toolbox — ONE cumulative image for every tool missing from the host.
# Policy: docs/delendai/PROJECT-POLICY.md §3. Add new tools HERE, never spawn
# a second image and never install invasively on the host.
#
# Base: Debian bookworm slim (glibc, matches the Linux x64 spike target).
# Dependabot proposes updates to the pinned base image digest.
FROM debian:bookworm-slim@sha256:e67eeead736ff7bbe258ef088bff683635c561b1fcfefad0806c1df4ab49ce0e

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
ARG NODE_VERSION=22.24.0
RUN curl -fsSL --retry 4 --retry-max-time 90 --connect-timeout 15 --max-time 45 \
      "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
      -o /tmp/node.tar.xz \
    && echo 'd97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2  /tmp/node.tar.xz' | sha256sum --check - \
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
ARG PYPDF_VERSION=7.3.1
ARG PYPDF_WHEEL_URL=https://files.pythonhosted.org/packages/0c/27/855f823c6d03844599493065fe6128070150f623bd009eb1cb6c5aa9f7b3/pypdf-7.3.1-py3-none-any.whl
ARG PYPDF_WHEEL_SHA256=2068a8b29c28e498eb1c1fe531c53ef8f9be323252cb42fb9b3d1d3190ea91c3
RUN curl -fsSL --retry 4 --retry-max-time 90 --connect-timeout 15 --max-time 45 \
      "${PYPDF_WHEEL_URL}" -o /tmp/pypdf-${PYPDF_VERSION}-py3-none-any.whl \
    && printf '%s  %s\n' "${PYPDF_WHEEL_SHA256}" "/tmp/pypdf-${PYPDF_VERSION}-py3-none-any.whl" | sha256sum --check - \
    && pip3 install --no-cache-dir --break-system-packages /tmp/pypdf-${PYPDF_VERSION}-py3-none-any.whl \
    && python3 -c "import importlib.metadata; assert importlib.metadata.version('pypdf') == '${PYPDF_VERSION}'" \
    && rm /tmp/pypdf-${PYPDF_VERSION}-py3-none-any.whl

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

# JDK 21 (LTS): compile Java adapters for Java 17 and execute offline smokes.
# Eclipse Temurin's release archive is pinned by its official SHA-256 sidecar.
ARG JAVA_RELEASE=21.0.13.1
ARG JAVA_BUILD=2
ARG JAVA_ARCHIVE_SHA256=bb8a93f9ae6e7a693b2b721e85dbeff26ae1a77447985a8d7afcdd9c7cf6222e
RUN curl -fsSL --retry 4 --connect-timeout 15 --max-time 300 \
      "https://github.com/adoptium/temurin21-binaries/releases/download/jdk-${JAVA_RELEASE}%2B${JAVA_BUILD}/OpenJDK21U-jdk_x64_linux_hotspot_${JAVA_RELEASE}_${JAVA_BUILD}.tar.gz" \
      -o /tmp/java-sdk.tar.gz \
    && printf '%s  /tmp/java-sdk.tar.gz\n' "${JAVA_ARCHIVE_SHA256}" | sha256sum --check - \
    && mkdir -p /opt/java \
    && tar -xzf /tmp/java-sdk.tar.gz -C /opt/java --strip-components=1 \
    && ln -s /opt/java/bin/java /usr/local/bin/java \
    && ln -s /opt/java/bin/javac /usr/local/bin/javac \
    && ln -s /opt/java/bin/jar /usr/local/bin/jar \
    && rm /tmp/java-sdk.tar.gz
ENV JAVA_HOME=/opt/java

# Jackson Core supplies bounded streaming JSON without databind or transitive
# runtime dependencies. The source SDK and offline smoke use this exact JAR.
# Use the published Maven Central mirror for hosted CI shared egress.
# The pinned SHA-256 remains the artifact identity check.
ARG JACKSON_CORE_VERSION
ARG JACKSON_CORE_SHA256
RUN mkdir -p /opt/yampdf/java \
    && curl -fsSL --retry 4 --connect-timeout 15 --max-time 60 \
      "https://maven-central.storage-download.googleapis.com/maven2/tools/jackson/core/jackson-core/${JACKSON_CORE_VERSION}/jackson-core-${JACKSON_CORE_VERSION}.jar" \
      -o /opt/yampdf/java/jackson-core.jar \
    && printf '%s  /opt/yampdf/java/jackson-core.jar\n' "${JACKSON_CORE_SHA256}" | sha256sum --check - \
    && mkdir -p /opt/yampdf/java/licenses/jackson-core \
    && unzip -j /opt/yampdf/java/jackson-core.jar 'META-INF/LICENSE*' 'META-INF/NOTICE' -d /opt/yampdf/java/licenses/jackson-core

# Compile the checksum-pinned PHP CLI compatibility runtimes on the same
# glibc baseline as the worker, without using the runner's system compiler.
RUN apt-get update && apt-get install -y --no-install-recommends \
      gcc libc6-dev make pkg-config \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /work
CMD ["bash"]
