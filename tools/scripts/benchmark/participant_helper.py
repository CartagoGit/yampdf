# Necessity: this adapter invokes the exact Python package entrypoints inside
# the pinned toolbox; a TypeScript wrapper would add another runtime boundary.
"""One cold child invocation for benchmark participants using public Python APIs."""

import json
import os
import platform
import sys
import time
from pathlib import Path


def cgroup_cpu_usec():
    try:
        for line in Path('/sys/fs/cgroup/cpu.stat').read_text(encoding='ascii').splitlines():
            name, value = line.split()
            if name == 'usage_usec':
                return int(value)
    except (OSError, ValueError):
        pass
    return None


def cgroup_memory_peak_bytes():
    for path in ('/sys/fs/cgroup/memory.peak', '/sys/fs/cgroup/memory/memory.max_usage_in_bytes'):
        try:
            value = Path(path).read_text(encoding='ascii').strip()
            return int(value)
        except (OSError, ValueError):
            continue
    return None


def main():
    if len(sys.argv) not in (4, 8):
        raise SystemExit('usage: participant_helper.py <yampdf|pypdf|weasyprint> <input-manifest.json> <output.pdf> | <output-dir> --warm-session <measured-operations> <warmup-operations> <prefix>')
    participant, manifest_path, output_target = sys.argv[1:4]
    warm_session = len(sys.argv) == 8
    started_ns = time.perf_counter_ns()
    cpu_start = cgroup_cpu_usec()
    version = None
    if participant == 'yampdf':
        import importlib.metadata
        import yampdf
        version = importlib.metadata.version('yampdf')
    elif participant == 'pypdf':
        import importlib.metadata
        from pypdf import PdfWriter
        version = importlib.metadata.version('pypdf')
    elif participant == 'weasyprint':
        import importlib.metadata
        from weasyprint import CSS, HTML
        from weasyprint.text.fonts import FontConfiguration
        version = importlib.metadata.version('weasyprint')
    else:
        raise SystemExit(f'unsupported participant: {participant}')

    manifest = json.loads(Path(manifest_path).read_text(encoding='utf-8'))
    render_input = manifest.get('renderInput')
    if warm_session:
        if sys.argv[4] != '--warm-session':
            raise SystemExit('warm-session mode requires --warm-session')
        measured_count = int(sys.argv[5])
        warmup_count = int(sys.argv[6])
        prefix = sys.argv[7]
        if not 1 <= measured_count <= 20 or not 1 <= warmup_count <= 3 or not prefix.isascii() or not prefix.replace('-', '').isalnum():
            raise SystemExit('warm-session counts or output prefix are outside the declared bounds')
        if participant not in ('yampdf', 'pypdf') or render_input is not None or manifest.get('inputMode') != 'memory':
            raise SystemExit('warm-session currently supports installed yampdf/pypdf memory merge only')

        import base64
        from io import BytesIO

        input_bytes = [base64.b64decode(value, validate=True) for value in manifest['sourcesBase64']]
        output_dir = Path(output_target)
        output_dir.mkdir(parents=True, exist_ok=True)

        def merge_to(path):
            if participant == 'yampdf':
                path.write_bytes(yampdf.merge_bytes(input_bytes, timeout=65.0))
            else:
                writer = PdfWriter()
                for source in input_bytes:
                    writer.append(BytesIO(source))
                output = BytesIO()
                writer.write(output)
                writer.close()
                path.write_bytes(output.getvalue())

        initialized_ns = time.perf_counter_ns()
        warmups = []
        observations = []
        for index in range(warmup_count):
            path = output_dir / f'{prefix}-warmup-{index + 1:02d}.pdf'
            before_cpu = cgroup_cpu_usec()
            operation_started = time.perf_counter_ns()
            merge_to(path)
            operation_ended = time.perf_counter_ns()
            after_cpu = cgroup_cpu_usec()
            warmups.append({
                'outputPath': path.name,
                'apiWallMs': (operation_ended - operation_started) / 1_000_000,
                'processTreeCpuMs': (after_cpu - before_cpu) / 1000 if before_cpu is not None and after_cpu is not None else None,
                'outputBytes': path.stat().st_size,
            })
        for index in range(measured_count):
            path = output_dir / f'{prefix}-sample-{index + 1:02d}.pdf'
            before_cpu = cgroup_cpu_usec()
            operation_started = time.perf_counter_ns()
            merge_to(path)
            operation_ended = time.perf_counter_ns()
            after_cpu = cgroup_cpu_usec()
            observations.append({
                'index': index + 1,
                'outputPath': path.name,
                'apiWallMs': (operation_ended - operation_started) / 1_000_000,
                'processTreeCpuMs': (after_cpu - before_cpu) / 1000 if before_cpu is not None and after_cpu is not None else None,
                'outputBytes': path.stat().st_size,
            })
        print(json.dumps({
            'schemaVersion': 1,
            'participant': participant,
            'version': version,
            'runtime': sys.version.split()[0],
            'platform': sys.platform,
            'architecture': platform.machine(),
            'boundary': 'one Python process with imported SDK reused across operations',
            'startupMs': (initialized_ns - started_ns) / 1_000_000,
            'workerBoundary': 'YamPdf starts a fresh native worker for each merge_bytes call' if participant == 'yampdf' else 'pypdf operates in the reused Python process',
            'warmups': warmups,
            'observations': observations,
            'sessionPeakProcessTreeBytes': cgroup_memory_peak_bytes(),
        }, sort_keys=True))
        return

    output_path = output_target
    if render_input is not None:
        if participant == 'yampdf':
            job = {
                'contractVersion': 0,
                'operation': 'render',
                'html': render_input['html'],
                'styles': [{'type': 'css', 'content': render_input['css']}],
                'size': 'css',
                'network': False,
            }
            Path(output_path).write_bytes(yampdf.render_job(
                job, engine_path=os.environ['YAMPDF_CHROME'], timeout=90.0))
            operation = 'yampdf.render_job'
        elif participant == 'weasyprint':
            # The stylesheet registers @font-face in this document's font map.
            fonts = FontConfiguration()
            sheet = CSS(string=render_input['css'], font_config=fonts)
            HTML(string=render_input['html']).write_pdf(
                output_path, stylesheets=[sheet], font_config=fonts)
            operation = 'weasyprint.HTML.write_pdf+CSS'
        else:
            raise SystemExit(f'{participant} does not implement the render workload')
    elif manifest['inputMode'] == 'memory':
        import base64
        from io import BytesIO
        input_bytes = [base64.b64decode(value, validate=True) for value in manifest['sourcesBase64']]
        if participant == 'yampdf':
            Path(output_path).write_bytes(yampdf.merge_bytes(input_bytes, timeout=65.0))
        else:
            writer = PdfWriter()
            for source in input_bytes:
                writer.append(BytesIO(source))
            output = BytesIO()
            writer.write(output)
            writer.close()
            Path(output_path).write_bytes(output.getvalue())
        operation = 'merge_bytes' if participant == 'yampdf' else 'PdfWriter.append+write(BytesIO)'
    elif manifest['inputMode'] == 'file':
        inputs = manifest['sourcePaths']
        if participant == 'yampdf':
            yampdf.merge_files(inputs, output_path, overwrite=True, deadline_ms=60_000, timeout=65.0)
        else:
            writer = PdfWriter()
            for source in inputs:
                writer.append(source)
            with open(output_path, 'wb') as output:
                writer.write(output)
            writer.close()
        operation = 'merge_files' if participant == 'yampdf' else 'PdfWriter.append+write(paths)'
    else:
        raise SystemExit('unsupported input mode')

    ended_ns = time.perf_counter_ns()
    cpu_end = cgroup_cpu_usec()
    output = Path(output_path)
    print(json.dumps({
        'schemaVersion': 1,
        'participant': participant,
        'version': version,
        'runtime': sys.version.split()[0],
        'platform': sys.platform,
        'architecture': platform.machine(),
        'apiWallMs': (ended_ns - started_ns) / 1_000_000,
        'processTreeCpuMs': (cpu_end - cpu_start) / 1000 if cpu_start is not None and cpu_end is not None else None,
        'peakProcessTreeBytes': cgroup_memory_peak_bytes(),
        'outputBytes': output.stat().st_size,
        'operation': operation,
    }, sort_keys=True))


if __name__ == '__main__':
    main()
