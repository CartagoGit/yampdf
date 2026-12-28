# PHP SDK legacy runtime feasibility

Composer declares PHP 7.4 as the minimum for the current SDK. The SDK starts the native worker with a direct argument vector, sends framed jobs over stdin and uses a monotonic deadline for the call. PHP 7.4 added array-form process launch, typed properties and arrow functions. The current SDK uses all three. [PHP 7.4 migration guide](https://www.php.net/manual/en/migration74.new-features.php)

The [7.3 and 7.4 comparison](https://github.com/CartagoGit/yampdf/actions/runs/52245066410) used PHP 7.3.33 and PHP 7.4.33 on Linux and Windows. PHP 7.3 rejected both the argument array and SDK syntax on both operating systems. PHP 7.4 accepted the SDK syntax and preserved the argument and binary stdin payload on both. Both versions exposed the monotonic clock and JSON exception mode.

The extended diagnostic uses the same fixed child process and measures the interpreter, native CLI lint of the SDK entry point, direct launch, binary round trip, monotonic clock and JSON exception mode. It includes PHP 5.6, 7.0, 7.1 and 7.2 on Ubuntu, PHP 7.2 on Windows and the original controls. It does not initialize an engine or install a package.

The [extended hosted comparison](https://github.com/CartagoGit/yampdf/actions/runs/52245659357) passed all nine lanes.

| Runtime | Host | Direct argv and byte round trip | SDK syntax | Monotonic clock and JSON exception mode |
| --- | --- | --- | --- | --- |
| 5.6.40-114+debsuryorg22.04.1+1 | Linux | No | No | No |
| 7.0.33-102+debsuryorg22.04.1+1 | Linux | No | No | No |
| 7.1.33-91+debsuryorg22.04.1+1 | Linux | No | No | No |
| 7.2.34-76+debsuryorg22.04.1+1 | Linux | No | No | No |
| 7.3.33-47+debsuryorg22.04.1+1 | Linux | No | No | Yes |
| 7.4.33 | Linux | Yes | Yes | Yes |
| 7.2.34 | Windows | No | No | No |
| 7.3.33 | Windows | No | No | Yes |
| 7.4.33 | Windows | Yes | Yes | Yes |

PHP 5.6 through 7.2 rejected direct argv and the SDK entry point and lacked
both timeout and JSON capabilities. PHP 7.3 supplied the latter capabilities
but still rejected the existing worker launch and SDK syntax. The Linux
legacy lanes had PCNTL while the Windows legacy lanes did not. The PHP 7.4
controls passed without relying on PCNTL or FFI for the measured path.

Supporting an older runtime would require a compatible process API on each supported operating system, equivalent deadline and cleanup behavior, and SDK syntax and API parity. PCNTL alone cannot supply a Windows transport. FFI first appeared in PHP 7.4. Any proposal to change the package floor must also pass ordinary Composer installation and isolated cold and warm PDF qualification. [PHP process control documentation](https://www.php.net/manual/en/book.pcntl.php) · [PHP runtime matrix](../../../.github/workflows/php-runtime-matrix.yml)
