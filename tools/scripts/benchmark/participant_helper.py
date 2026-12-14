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
    if len(sys.argv) != 4:
        raise SystemExit('usage: participant_helper.py <yampdf|pypdf|weasyprint> <input-manifest.json> <output.pdf>')
    participant, manifest_path, output_path = sys.argv[1:]
    started_ns = time.monotonic_ns()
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
        version = importlib.metadata.version('weasyprint')
    else:
        raise SystemExit(f'unsupported participant: {participant}')

    manifest = json.loads(Path(manifest_path).read_text(encoding='utf-8'))
    render_input = manifest.get('renderInput')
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
            HTML(string=render_input['html']).write_pdf(
                output_path, stylesheets=[CSS(string=render_input['css'])])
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

    ended_ns = time.monotonic_ns()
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
