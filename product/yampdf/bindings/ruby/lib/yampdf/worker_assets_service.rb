# frozen_string_literal: true

require 'digest'
require 'etc'
require 'fileutils'
require 'json'
require 'net/http'
require 'openssl'
require 'rbconfig'
require 'tempfile'
require 'timeout'
require 'uri'

module YamPdf
  module WorkerAssetsService
    MANIFEST_LIMIT = 64 * 1024
    WORKER_LIMIT = 64 * 1024 * 1024
    CHUNK_BYTES = 256 * 1024
    RELEASE_BASE = 'https://github.com/CartagoGit/yampdf/releases/download'
    ASSET_HOSTS = %w[release-assets.githubusercontent.com objects.githubusercontent.com].freeze
    REDIRECTS = %w[301 302 303 307 308].freeze
    VERSION_PATTERN = /(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)(?:-(?:alpha|beta)\.(?:0|[1-9][0-9]*))?/
    TARGET_PATTERN = /\A(?:linux-(?:x64|arm64)-(?:glibc|musl)|(?:macos|windows)-(?:x64|arm64))\z/
    SHA_PATTERN = /\A[0-9a-f]{64}\z/
    CPU = { 'x86_64' => 'x64', 'amd64' => 'x64', 'aarch64' => 'arm64', 'arm64' => 'arm64' }.freeze

    module_function

    def provision
      release, asset = packaged_asset(runtime_target)
      filename, digest = asset.values_at('filename', 'sha256')
      path = File.join(cache_root, release, digest, filename)
      return path if verified?(path, asset)
      if %w[1 true yes].include?(ENV.fetch('YAMPDF_OFFLINE', '').strip.downcase)
        unavailable('Verified YamPdf worker is unavailable in the offline cache')
      end

      parent = File.dirname(path)
      FileUtils.mkdir_p(parent, mode: 0o700)
      Tempfile.create(['.worker-', '.partial'], parent, binmode: true) do |temporary|
        download(URI("#{RELEASE_BASE}/#{release}/#{filename}"), temporary, asset)
        temporary.flush
        temporary.fsync
        temporary.chmod(0o700) unless WorkerService::WINDOWS
        temporary.close
        File.rename(temporary.path, path) unless verified?(path, asset)
      end
      return path if verified?(path, asset)

      unavailable('Downloaded worker failed final verification')
    rescue SystemCallError => error
      return path if path && asset && verified?(path, asset)

      raise Error.new('ENGINE_UNAVAILABLE', 'worker', 'Could not access the verified YamPdf worker cache'), cause: error
    end

    def runtime_target
      os = RbConfig::CONFIG.fetch('host_os', '')
      architecture = CPU[RbConfig::CONFIG.fetch('host_cpu', '').downcase]
      unavailable('No verified YamPdf worker for this operating system and CPU') unless architecture && [0].pack('J').bytesize == 8

      case os
      when /linux/
        glibc = defined?(Etc::CS_GNU_LIBC_VERSION) && Etc.confstr(Etc::CS_GNU_LIBC_VERSION)&.start_with?('glibc ')
        libc = if glibc
                 'glibc'
               elsif /(?:^|-)musl(?:-|\z)/.match?(os)
                 'musl'
               else
                 unavailable('Cannot determine Linux libc for the verified YamPdf worker')
               end
        "linux-#{architecture}-#{libc}"
      when /darwin/
        "macos-#{architecture}"
      when /mswin|mingw/
        "windows-#{architecture}"
      else
        unavailable('No verified YamPdf worker for this operating system and CPU')
      end
    end

    def packaged_asset(target)
      raw = File.binread(File.join(__dir__, 'worker-assets.json'), MANIFEST_LIMIT + 1)
      unavailable('Packaged worker manifest exceeds the byte limit') if raw.bytesize > MANIFEST_LIMIT
      manifest = JSON.parse(raw)
      unless manifest.is_a?(Hash) && manifest['schemaVersion'].eql?(1)
        unavailable('Invalid packaged worker manifest schema')
      end
      release, revision, core, assets = manifest.values_at('releaseTag', 'revision', 'coreVersion', 'assets')
      unless token?(release, /\Av#{VERSION_PATTERN}\z/) && token?(revision, /\A[0-9a-f]{40}\z/) &&
             token?(core, /\A#{VERSION_PATTERN}\z/) && assets.is_a?(Array) && assets.length.between?(1, 8)
        unavailable('Invalid packaged worker manifest identity')
      end
      indexed = {}
      assets.each do |asset|
        unavailable('Invalid packaged worker asset') unless asset.is_a?(Hash)
        name, filename, bytes, digest = asset.values_at('target', 'filename', 'bytes', 'sha256')
        unless token?(name, TARGET_PATTERN) && !indexed.key?(name) && token?(digest, SHA_PATTERN) &&
               bytes.is_a?(Integer) && bytes.between?(1, WORKER_LIMIT)
          unavailable('Invalid or duplicate packaged worker asset')
        end
        expected_filename = "yampdf-worker-#{name}#{name.start_with?('windows-') ? '.exe' : ''}"
        unavailable('Invalid packaged worker filename') unless filename == expected_filename
        indexed[name] = asset
      end
      [release, indexed[target] || unavailable('Packaged worker manifest does not support this platform')]
    rescue Errno::ENOENT
      unavailable('This gem has no certified worker manifest. Set YAMPDF_WORKER or install a certified gem')
    rescue JSON::ParserError
      unavailable('Invalid packaged worker manifest JSON')
    end

    def token?(value, pattern)
      value.is_a?(String) && pattern.match?(value)
    end

    def cache_root
      override = ENV['YAMPDF_WORKER_CACHE']
      return File.expand_path(override) if override && !override.empty?
      local = ENV['LOCALAPPDATA']
      return File.join(File.expand_path(local), 'YamPdf', 'worker-cache') if WorkerService::WINDOWS && local && !local.empty?

      File.join(Dir.home, '.cache', 'yampdf', 'workers')
    end

    def verified?(path, asset)
      expected_size, expected_digest = asset.values_at('bytes', 'sha256')
      entry = File.lstat(path)
      return false unless entry.file? && entry.size == expected_size
      return false unless WorkerService::WINDOWS || (entry.mode & 0o111).positive?

      flags = File::RDONLY
      flags |= File::NOFOLLOW if defined?(File::NOFOLLOW)
      flags |= File::NONBLOCK if defined?(File::NONBLOCK)
      File.open(path, flags) do |file|
        file.binmode
        actual = file.stat
        return false unless actual.file? && actual.dev == entry.dev && actual.ino == entry.ino && actual.size == expected_size

        hash = Digest::SHA256.new
        remaining = expected_size
        while remaining.positive?
          chunk = file.read([remaining, CHUNK_BYTES].min)
          return false unless chunk
          hash.update(chunk)
          remaining -= chunk.bytesize
        end
        file.read(1).nil? && hash.hexdigest == expected_digest
      end
    rescue SystemCallError
      false
    end

    def download(initial_url, temporary, asset)
      Timeout.timeout(120) do
        url = initial_url
        6.times do
          http = Net::HTTP.new(url.host, url.port, nil)
          http.use_ssl = true
          http.open_timeout = http.read_timeout = 15
          http.max_retries = 0
          url = catch(:worker_redirect) do
            http.request_get(url.request_uri, 'Accept-Encoding' => 'identity') do |response|
              if REDIRECTS.include?(response.code)
                throw :worker_redirect, safe_redirect(url, response['Location'], initial_url)
              end
              unavailable("Worker release returned HTTP #{response.code}") unless response.code == '200'
              download_body(response, temporary, asset)
              return
            end
          end
        end
        unavailable('Worker release exceeded the redirect limit')
      end
    rescue Timeout::Error, SocketError, IOError, SystemCallError, OpenSSL::SSL::SSLError => error
      raise Error.new('ENGINE_UNAVAILABLE', 'worker', 'Could not download the verified worker from its GitHub release'), cause: error
    end

    def safe_redirect(current, location, original)
      unavailable('Worker release redirect has no location') unless location
      url = URI.join(current, location)
      canonical = url.host == original.host && url.path == original.path
      unless url.is_a?(URI::HTTPS) && url.port == 443 && !url.userinfo && !url.fragment &&
             (canonical || ASSET_HOSTS.include?(url.host))
        unavailable('Worker release redirected outside the allowed GitHub asset hosts')
      end
      url
    rescue URI::InvalidURIError
      unavailable('Worker release returned an invalid redirect')
    end

    def download_body(response, temporary, asset)
      remaining, expected_digest = asset.values_at('bytes', 'sha256')
      if response['Content-Length'] && response['Content-Length'] != remaining.to_s
        unavailable('Worker download did not match the manifest size')
      end
      hash = Digest::SHA256.new
      response.read_body do |chunk|
        remaining -= chunk.bytesize
        unavailable('Worker download exceeded the manifest size') if remaining.negative?
        hash.update(chunk)
        temporary.write(chunk)
      end
      unless remaining.zero? && hash.hexdigest == expected_digest
        unavailable('Worker download did not match the manifest size and SHA-256')
      end
    end

    def unavailable(message)
      raise Error.new('ENGINE_UNAVAILABLE', 'worker', message)
    end
  end
end
