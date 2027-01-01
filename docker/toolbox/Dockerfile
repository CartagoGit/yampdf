# YamPdf toolbox — ONE cumulative image for every tool missing from the host.
# Policy: docs/delendai/PROJECT-POLICY.md §3. Add new tools HERE, never spawn
# a second image and never install invasively on the host.
#
# Base: Debian bookworm slim (glibc, matches the Linux x64 spike target).
# Dependabot proposes updates to the pinned base image digest.
FROM debian:bookworm-slim@sha256:8fc23199a66929a35c183c2592c022cd5a99f07fd512fc0e1b9cee4b7329fe2c AS toolbox-base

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

# Registry rehearsals run without credentials. Keep packaging tools in the
# same toolbox; native platform certification still runs on its own matrix.
RUN apt-get update && apt-get install -y --no-install-recommends \
      git=1:2.39.5-0+deb12u3 python3-build=0.9.0-1 python3-venv=3.11.2-1+b1 twine=4.0.2-1 \
    && rm -rf /var/lib/apt/lists/*

# Upgrade the packaging client independently of Node's bundled npm.
ARG NPM_VERSION=12.2.3
ARG NPM_SHA512=a2f98d4517bbe89bdca7513a88e78f43a1fd66be1730eaea81f69e18d86d46f3f75d29762e8fdaf42d4de7f8d194b2ebb2a09e9bfa268067591e96796baca7d5
RUN curl -fsSL --retry 4 --connect-timeout 15 --max-time 90 \
      "https://registry.npmjs.org/npm/-/npm-${NPM_VERSION}.tgz" -o /tmp/npm.tgz \
    && printf '%s  /tmp/npm.tgz\n' "${NPM_SHA512}" | sha512sum --check - \
    && mkdir -p /opt/npm \
    && tar -xzf /tmp/npm.tgz --strip-components=1 -C /opt/npm \
    && ln -sfn /opt/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -sfn /opt/npm/bin/npx-cli.js /usr/local/bin/npx \
    && rm /tmp/npm.tgz

ARG COMPOSER_VERSION=2.11.4
ARG COMPOSER_SHA256=564e8ef1c09f08d3e3244b652e61379ee5153a8ea014debce0490ac9f81ec8de
RUN curl -fsSL --retry 4 --connect-timeout 15 --max-time 90 \
      "https://getcomposer.org/download/${COMPOSER_VERSION}/composer.phar" -o /tmp/composer.phar \
    && printf '%s  /tmp/composer.phar\n' "${COMPOSER_SHA256}" | sha256sum --check - \
    && install -m 0755 /tmp/composer.phar /usr/local/bin/composer \
    && rm /tmp/composer.phar

ARG MAVEN_VERSION=3.9.16
ARG MAVEN_SHA512=831a8591fe20c8243b1dbe7d71e3244f31d1665b0804b2e825e38cbbe5ce0cafb8338851f90780735568773e0a6cd07bbec107cda0b896b008b861075358b6f6
# Prefer Central. Apache archives pinned versions after CDN retirement.
RUN set -eu; \
    for mirror in \
      "https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/${MAVEN_VERSION}" \
      "https://downloads.apache.org/maven/maven-3/${MAVEN_VERSION}/binaries" \
      "https://archive.apache.org/dist/maven/maven-3/${MAVEN_VERSION}/binaries"; do \
      if curl -fsSL --retry 1 --connect-timeout 8 --max-time 40 --proto '=https' --proto-redir '=https' \
        "$mirror/apache-maven-${MAVEN_VERSION}-bin.tar.gz" -o /tmp/maven.tar.gz; then break; fi; \
      rm -f /tmp/maven.tar.gz; \
    done; \
    printf '%s  /tmp/maven.tar.gz\n' "${MAVEN_SHA512}" | sha512sum --check - \
    && tar -xzf /tmp/maven.tar.gz -C /opt \
    && ln -s "/opt/apache-maven-${MAVEN_VERSION}/bin/mvn" /usr/local/bin/mvn \
    && rm /tmp/maven.tar.gz

# Bun matches the product CI pin. It runs the existing packaging entrypoints.
COPY .bun-version /tmp/yampdf-bun-version
ARG BUN_SHA256=a88270d43012c3dd0bf41f1977af753851c383b179c889ae1dba822c43533b8e
RUN BUN_VERSION="$(cat /tmp/yampdf-bun-version)" \
    && curl -fsSL --retry 4 --connect-timeout 15 --max-time 90 \
      "https://github.com/oven-sh/bun/releases/download/bun-v${BUN_VERSION}/bun-linux-x64.zip" -o /tmp/bun.zip \
    && printf '%s  /tmp/bun.zip\n' "${BUN_SHA256}" | sha256sum --check - \
    && unzip -q /tmp/bun.zip -d /tmp \
    && install -m 0755 /tmp/bun-linux-x64/bun /usr/local/bin/bun \
    && test "$(bun --version)" = "$BUN_VERSION" \
    && rm -rf /tmp/bun.zip /tmp/bun-linux-x64 /tmp/yampdf-bun-version

# Minimal native toolchain for Cargo packaging and clean-consumer checks.
ARG RUST_VERSION=1.99.0
ARG RUSTC_SHA256=77171ba2a0345fdf2abc4fedda55d6de078dae7a68527c28be8c77dcc9604bd5
ARG RUST_STD_SHA256=3e58dff2d0b72196b5ea4e90536e174d400de88564a52694686b81e091169933
ARG CARGO_SHA256=d7674918d28093097614cd9728b6ca60db9ea3038f640f0bd1e9a4188c7568ce
RUN set -eu; \
    install_rust_component() { \
      archive="$1-${RUST_VERSION}-x86_64-unknown-linux-gnu"; \
      curl -fsSL --retry 4 --connect-timeout 15 --max-time 180 \
        "https://static.rust-lang.org/dist/${archive}.tar.xz" -o "/tmp/${archive}.tar.xz"; \
      printf '%s  /tmp/%s.tar.xz\n' "$2" "$archive" | sha256sum --check -; \
      tar -xJf "/tmp/${archive}.tar.xz" -C /tmp; \
      "/tmp/${archive}/install.sh" --prefix=/usr/local --disable-ldconfig; \
      rm -rf "/tmp/${archive}" "/tmp/${archive}.tar.xz"; \
    }; \
    install_rust_component rustc "${RUSTC_SHA256}"; \
    install_rust_component rust-std "${RUST_STD_SHA256}"; \
    install_rust_component cargo "${CARGO_SHA256}"

# Use the pinned SDK build backend and retain setuptools for older certified tags.
RUN set -eu; \
    wheel_dir=$(mktemp -d); \
    cd "$wheel_dir"; \
    curl -fsSLO --retry 4 --connect-timeout 15 --max-time 90 \
      'https://files.pythonhosted.org/packages/95/9c/c510029fc6ef33a6275cd2c5d3cecd6613dfd6aa401d57c54f1c18852ccf/setuptools-84.0.0-py3-none-any.whl'; \
    curl -fsSLO --retry 4 --connect-timeout 15 --max-time 90 \
      'https://files.pythonhosted.org/packages/fa/3d/f4f2ba829efb54b6cd2d91349c7463316a9cc55a43fc980447416c88540f/pkginfo-1.12.1.2-py3-none-any.whl'; \
    curl -fsSLO --retry 4 --connect-timeout 15 --max-time 90 \
      'https://files.pythonhosted.org/packages/d9/f0/e546c28b937f094b354ca29b9060c5f1dd5043a332b2905049a51420b7a2/flit_core-4.2.0-py3-none-any.whl'; \
    printf '%s\n' \
      '51a52592b3b99e102b609654876bd65f19f999935166d1352678931132b0c670  setuptools-84.0.0-py3-none-any.whl' \
      'c783ac885519cab2c34927ccfa6bf64b5a704d7c69afaea583dd9b7afe969343  pkginfo-1.12.1.2-py3-none-any.whl' \
      '2bee22dc8ba89c2e35b4e1ad575e596aac945c85672dd8f3cad21b629036e044  flit_core-4.2.0-py3-none-any.whl' \
      | sha256sum --check -; \
    python3 -m pip --disable-pip-version-check install --break-system-packages \
      --no-index --no-deps --no-cache-dir ./*.whl; \
    cd /work; \
    rm -rf "$wheel_dir"

# Maven Central signature rehearsal uses a temporary local OpenPGP identity.
RUN apt-get update && apt-get install -y --no-install-recommends \
      gpg=2.2.40-1.1+deb12u2 gpg-agent=2.2.40-1.1+deb12u2 \
      gpgconf=2.2.40-1.1+deb12u2 gpgv=2.2.40-1.1+deb12u2 \
    && rm -rf /var/lib/apt/lists/*

# Additional SDKs exercise the same staged Go and NuGet artifacts in clean consumers.
ARG GO_LEGACY_VERSION=1.21.13
ARG GO_LEGACY_SHA256=502fc16d5910562461e6a6631fb6377de2322aad7304bf2bcd23500ba9dab4a7
RUN set -eu; \
    install_dir=/opt/yampdf/toolchains/go-legacy; \
    mkdir -p "$install_dir"; \
    curl -fsSL --retry 4 --connect-timeout 15 --max-time 180 \
      "https://go.dev/dl/go${GO_LEGACY_VERSION}.linux-amd64.tar.gz" -o /tmp/go-legacy.tar.gz; \
    printf '%s  /tmp/go-legacy.tar.gz\n' "$GO_LEGACY_SHA256" | sha256sum --check -; \
    tar -xzf /tmp/go-legacy.tar.gz -C "$install_dir" --strip-components=1; \
    rm /tmp/go-legacy.tar.gz

ARG DOTNET_LEGACY_VERSION=8.0.428
ARG DOTNET_LEGACY_SHA512=33212bb99a2bf003973d41106c7e8fe94208a12958ff601d4a476be379403c85a7dc9183a6ec64dfb44ded7102965be09f35add1758e68e9251bae7891d7b7bf
ARG DOTNET_CURRENT_VERSION=11.0.101
ARG DOTNET_CURRENT_SHA512=295c0ef8402bc44557afca3ec502aae5cff0fd3b0311e3aa617b15b04d5346bec039012c109fc27f116ab4db2b96f3af0846d72b38dfc5fd7d1aa2c0fc2d6c06
RUN set -eu; \
    install_dotnet_sdk() { \
      install_dir="/opt/yampdf/toolchains/dotnet-$1"; \
      mkdir -p "$install_dir"; \
      curl -fsSL --retry 4 --connect-timeout 15 --max-time 240 \
        "https://builds.dotnet.microsoft.com/dotnet/Sdk/$2/dotnet-sdk-$2-linux-x64.tar.gz" -o /tmp/dotnet-extra.tar.gz; \
      printf '%s  /tmp/dotnet-extra.tar.gz\n' "$3" | sha512sum --check -; \
      tar -xzf /tmp/dotnet-extra.tar.gz -C "$install_dir"; \
      rm /tmp/dotnet-extra.tar.gz; \
    }; \
    install_dotnet_sdk legacy "$DOTNET_LEGACY_VERSION" "$DOTNET_LEGACY_SHA512"; \
    install_dotnet_sdk current "$DOTNET_CURRENT_VERSION" "$DOTNET_CURRENT_SHA512"; \
    for pack in Microsoft.NETCore.App.Ref Microsoft.AspNetCore.App.Ref Microsoft.NETCore.App.Host.linux-x64; do \
      ln -s "/opt/yampdf/toolchains/dotnet-legacy/packs/$pack"/8.0.* "/opt/dotnet/packs/$pack/"; \
    done

# WeasyPrint 70 wheel installs require the pinned Pango FT2 and HarfBuzz
# subset runtimes; Poppler supplies independent text, geometry and raster QA.
RUN apt-get update && apt-get install -y --no-install-recommends \
      libpangoft2-1.0-0=1.50.12+ds-1 \
      libharfbuzz-subset0=6.0.0+dfsg-3 \
      poppler-utils=22.12.0-2+deb12u3 \
    && rm -rf /var/lib/apt/lists/*

# Trusted publishing uses its own pinned tool venv in the ONE cumulative image.
# Keep the existing SDK build/runtime Python environment unchanged; no publisher
# credentials are available while this layer is built.
COPY publisher-requirements.txt /tmp/yampdf-publisher-requirements.txt
RUN python3 -m venv /opt/yampdf-publisher \
    && /opt/yampdf-publisher/bin/python -m pip --isolated --disable-pip-version-check \
      --no-cache-dir install --index-url https://pypi.org/simple --only-binary=:all: \
      --require-hashes -r /tmp/yampdf-publisher-requirements.txt \
    && /opt/yampdf-publisher/bin/python -m twine --version \
    && rm -f /tmp/yampdf-publisher-requirements.txt

# Build independent C/C++ consumers and package-proof ZIP fixtures.
RUN apt-get update && apt-get install -y --no-install-recommends \
      cmake=3.25.1-1 g++=4:12.2.0-3 zip=3.0-13+deb12u1 \
    && rm -rf /var/lib/apt/lists/*

# Pin the signing headers and runtime to the same Bookworm candidate.
# A cached runtime layer can predate the current security revision.
RUN apt-get update \
    && ssl_version="$(apt-cache policy libssl3 | awk '/Candidate:/ { print $2 }')" \
    && test -n "$ssl_version" \
    && apt-get install -y --no-install-recommends \
      libssl3="$ssl_version" libssl-dev="$ssl_version" \
    && pkg-config --exists 'openssl >= 3' 'openssl < 4' \
    && test -r /usr/include/openssl/ssl.h \
    && rm -rf /var/lib/apt/lists/*

# Offline Docs runs the Ruby examples with the distribution interpreter.
RUN apt-get update && apt-get install -y --no-install-recommends \
      ruby3.1=3.1.7+really3.1.2-0+deb12u1 ruby-rubygems=3.3.15-2+deb12u1 ruby-bundler=2.3.15-2+deb12u1 \
    && rm -rf /var/lib/apt/lists/*

# The separate qualification target additionally checks the latest pinned MRI.
FROM toolbox-base AS ruby-qualification
COPY --from=docker.io/library/ruby:4.1.0-slim-bookworm@sha256:0f7dc6122f54b98a6e68ffb464742dcad665f1e4009a82635e4c6aa867d55cae /usr/local/ /usr/local/
RUN ldconfig \
    && /usr/bin/ruby --version \
    && /usr/local/bin/ruby -rjson -rnet/http -ropenssl -e 'puts RUBY_VERSION'

FROM toolbox-base AS toolbox

# Secondary channel rehearsals are Linux x86_64 only. Keep tool updates after
# the SDK layers and outside the separate Ruby qualification target.
ARG DENO_VERSION=2.9.10
ARG DENO_SHA256=8ce63c0f2940d01c56d01c24669876398f2308ace98791f0648e882e09cb2b63
ARG DENO_LICENSE_SHA256=f62497fffecc0852960c8d3e6934b9db86d16396e9b604072e923892cae3a588
ARG MICROMAMBA_VERSION=2.10.0
ARG MICROMAMBA_BUILD=1
ARG MICROMAMBA_SHA256=ac4e93e4e20c41525042e7c789efc6a3a615a954dfed52afebe83ddafe4199ad
ARG RATTLER_BUILD_VERSION=0.82.0
ARG RATTLER_BUILD_SHA256=900b33d1e8a1616f818c7246842b96c6803f6866e655dbb8213ee9ca7bff00ff

# Deno (MIT), micromamba (BSD-3-Clause, MIT and OpenSSL notices in the
# distribution), rattler-build (BSD-3-Clause). Keep upstream notices intact.
RUN <<'CHANNELS'
set -eu
test "$(dpkg --print-architecture)" = amd64
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
cd "$scratch"
fetch() {
    curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --connect-timeout 15 --max-time 180 -o "$1" "$3"
    printf '%s  %s\n' "$2" "$1" | sha256sum --check -
}
docs=/usr/local/share/doc
fetch deno.zip "$DENO_SHA256" "https://github.com/denoland/deno/releases/download/v${DENO_VERSION}/deno-x86_64-unknown-linux-gnu.zip"
fetch LICENSE.md "$DENO_LICENSE_SHA256" "https://raw.githubusercontent.com/denoland/deno/v${DENO_VERSION}/LICENSE.md"
unzip -q deno.zip deno
install -m 755 deno /usr/local/bin/
install -Dm 644 LICENSE.md "$docs/deno/LICENSE.md"

fetch micromamba.tar.bz2 "$MICROMAMBA_SHA256" "https://github.com/mamba-org/micromamba-releases/releases/download/${MICROMAMBA_VERSION}-${MICROMAMBA_BUILD}/micromamba-linux-64.tar.bz2"
python3 -m tarfile -e micromamba.tar.bz2 mamba
install -m 755 mamba/bin/micromamba /usr/local/bin/
cp -R mamba/info/licenses "$docs/micromamba"

fetch rattler.tar.gz "$RATTLER_BUILD_SHA256" "https://github.com/prefix-dev/rattler-build/releases/download/v${RATTLER_BUILD_VERSION}/rattler-build-x86_64-unknown-linux-musl.tar.gz"
tar -xzf rattler.tar.gz --strip-components=1
install -m 755 rattler-build /usr/local/bin/
install -Dm 644 LICENSE "$docs/rattler-build/LICENSE"
CHANNELS
