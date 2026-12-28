# frozen_string_literal: true

require_relative 'lib/yampdf/version_constant'

Gem::Specification.new do |spec|
  spec.name = 'yampdf'
  spec.version = YamPdf::VERSION
  spec.summary = 'Local PDF generation and composition for Ruby'
  spec.description = 'Render resolved HTML and CSS and work with PDFs through the shared native YamPdf worker.'
  spec.authors = ['Cartago']
  spec.license = 'BSD-3-Clause'
  spec.required_ruby_version = '>= 3.1'
  spec.homepage = 'https://cartagogit.github.io/yampdf/'
  spec.metadata = {
    'documentation_uri' => 'https://cartagogit.github.io/yampdf/downloads/ruby/',
    'source_code_uri' => 'https://github.com/CartagoGit/yampdf/tree/main/product/yampdf/bindings/ruby',
    'changelog_uri' => 'https://github.com/CartagoGit/yampdf/blob/main/product/yampdf/bindings/ruby/CHANGELOG.md',
    'rubygems_mfa_required' => 'true'
  }
  spec.files = %w[
    LICENSE README.md CHANGELOG.md lib/yampdf.rb
    lib/yampdf/client_service.rb lib/yampdf/version_constant.rb
    lib/yampdf/worker_service.rb lib/yampdf/worker_assets_service.rb
    lib/yampdf/worker_environment_constant.rb lib/yampdf/worker-assets.json
  ]
  spec.require_paths = ['lib']
end
