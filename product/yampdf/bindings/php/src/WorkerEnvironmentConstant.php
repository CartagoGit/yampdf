<?php
declare(strict_types=1);

namespace YamPdf;

/** Necessity: standalone SDK worker controls. Generated from the core worker environment policy by worker-environment.script.ts. */
final class WorkerEnvironmentConstant
{
    public const WORKER_KEYS = [
        'PATH',
        'HOME',
        'USERPROFILE',
        'LOCALAPPDATA',
        'SystemRoot',
        'TMPDIR',
        'TMP',
        'TEMP',
        'LANG',
        'LC_ALL',
        'LC_CTYPE',
        'TZ',
        'XDG_CACHE_HOME',
        'YAMPDF_HOME',
        'YAMPDF_ENGINE',
        'YAMPDF_CHROME',
        'YAMPDF_NO_SANDBOX',
        'YAMPDF_CHROMIUM_SYSTEM_SANDBOX',
        'YAMPDF_SASS_COMPILER',
        'YAMPDF_SASS_TIMEOUT_MS',
        'YAMPDF_ENGINE_URL',
        'YAMPDF_ENGINE_SHA256',
        'YAMPDF_ENGINE_DOWNLOAD_TIMEOUT_MS',
        'YAMPDF_ENGINE_VERIFY_TIMEOUT_MS',
        'YAMPDF_ENGINE_DIGEST_TIMEOUT_MS',
        'YAMPDF_OFFLINE',
    ];
    public const DEVELOPMENT_KEYS = [
        'YAMPDF_TEST_ENGINE_SCOPE',
        'YAMPDF_TEST_ENGINE_LIFECYCLE_DIR',
        'YAMPDF_TEST_REVOKE_ENGINE_PIN',
    ];
    public const SIGNING_KEY = 'YAMPDF_SIGNER_CONFIG';
    public const SIGNING_OPERATION = 'signPdf';
}
