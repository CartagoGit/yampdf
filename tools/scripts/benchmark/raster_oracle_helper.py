# Necessity: this oracle uses the locked Pillow wheel inside the one toolbox to
# compare Poppler-rendered PDF pages without another host runtime.
"""Verify locked oracle tools, confirm page counts, and compare bounded rasters."""

import argparse
import importlib.metadata
import json
import re
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat


def run(command):
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=20, check=False)
        return {
            'command': command,
            'exitCode': result.returncode,
            'stdout': result.stdout,
            'stderr': result.stderr,
        }
    except (OSError, subprocess.TimeoutExpired) as error:
        return {'command': command, 'exitCode': None, 'error': f'{type(error).__name__}: {error}'}


def failed(status, identity=None, **fields):
    print(json.dumps({**(identity or {}), 'status': status, **fields}, sort_keys=True))
    raise SystemExit(2)


def page_count_receipt(path):
    receipt = run(['pdfinfo', path])
    if receipt['exitCode'] != 0:
        return receipt, None
    match = re.search(r'^Pages:\s+(\d+)\s*$', receipt['stdout'], re.MULTILINE)
    return receipt, int(match.group(1)) if match else None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--yampdf-pdf', required=True)
    parser.add_argument('--comparator-pdf', required=True)
    parser.add_argument('--output-dir', required=True)
    parser.add_argument('--pair', required=True, type=int)
    parser.add_argument('--expected-page-count', required=True, type=int)
    parser.add_argument('--yampdf-qpdf-page-count', required=True, type=int)
    parser.add_argument('--comparator-qpdf-page-count', required=True, type=int)
    parser.add_argument('--pillow-version', required=True)
    parser.add_argument('--pillow-sha256', required=True)
    parser.add_argument('--poppler-version', required=True)
    parser.add_argument('--toolbox-id', required=True)
    parser.add_argument('--dpi', required=True, type=int)
    parser.add_argument('--max-mean-luma-difference', required=True, type=float)
    parser.add_argument('--max-pixels-over-16-ratio', required=True, type=float)
    args = parser.parse_args()

    try:
        observed_pillow_version = importlib.metadata.version('Pillow')
    except importlib.metadata.PackageNotFoundError as error:
        failed('failed', identity={'toolboxId': args.toolbox_id, 'pillow': {'expectedVersion': args.pillow_version, 'expectedWheelSha256': args.pillow_sha256, 'observedVersion': None}, 'poppler': {'expectedVersion': args.poppler_version, 'observedVersion': 'not-probed'}}, error=f'{type(error).__name__}: Pillow package metadata is unavailable')
    runtime_identity = {
        'toolboxId': args.toolbox_id,
        'pillow': {'expectedVersion': args.pillow_version, 'expectedWheelSha256': args.pillow_sha256, 'observedVersion': observed_pillow_version},
        'poppler': {'expectedVersion': args.poppler_version, 'observedVersion': 'not-probed'},
    }
    if observed_pillow_version != args.pillow_version or not re.fullmatch(r'[a-f0-9]{64}', args.pillow_sha256):
        failed('failed', identity=runtime_identity)

    poppler_version = run(['pdftoppm', '-v'])
    observed_poppler_version = (poppler_version['stderr'] or poppler_version['stdout']).splitlines()[0] if poppler_version.get('exitCode') == 0 else None
    if observed_poppler_version != args.poppler_version:
        runtime_identity['poppler'] = {'expectedVersion': args.poppler_version, 'observedVersion': observed_poppler_version, 'probe': poppler_version}
        failed('failed', identity=runtime_identity)
    runtime_identity['poppler'] = {'expectedVersion': args.poppler_version, 'observedVersion': observed_poppler_version, 'versionProbe': poppler_version}

    pdf_paths = (args.yampdf_pdf, args.comparator_pdf)
    qpdf_counts = (args.yampdf_qpdf_page_count, args.comparator_qpdf_page_count)
    expected_handoff = {
        'expectedPageCount': args.expected_page_count,
        'qpdfPageCounts': {'yampdf': qpdf_counts[0], 'comparator': qpdf_counts[1]},
    }
    # The runner has already required qpdf's geometry/text oracle to pass for
    # each PDF. Refuse to rasterize unless both that evidence and this helper's
    # independent pdfinfo check establish the declared full page count.
    if any(count != args.expected_page_count for count in qpdf_counts):
        failed('invalid-output', identity=runtime_identity, **expected_handoff, reason='qpdf page count does not match the declared render workload')
    page_receipts = []
    observed_counts = []
    for path in pdf_paths:
        receipt, count = page_count_receipt(path)
        page_receipts.append(receipt)
        observed_counts.append(count)
    if any(count != args.expected_page_count for count in observed_counts):
        failed('invalid-output', identity=runtime_identity, **expected_handoff, pdfinfoPageCounts={'yampdf': observed_counts[0], 'comparator': observed_counts[1]},
               pdfinfo=page_receipts, reason='PDF page count does not match the declared workload; rasterization was skipped')

    Path(args.output_dir).mkdir(parents=True, exist_ok=True)
    image_paths = [Path(args.output_dir) / f'render-{args.pair}-{participant}.png' for participant in ('yampdf', 'weasyprint')]
    poppler_receipts = []
    for pdf_path, image_path in zip(pdf_paths, image_paths, strict=True):
        command = ['pdftoppm', '-f', '1', '-l', '1', '-r', str(args.dpi), '-singlefile', '-png', pdf_path, str(image_path.with_suffix(''))]
        receipt = run(command)
        poppler_receipts.append(receipt)
        if receipt['exitCode'] != 0:
            failed('failed', identity=runtime_identity, expectedPageCount=args.expected_page_count, qpdfPageCounts=expected_handoff['qpdfPageCounts'],
                   pdfinfo=page_receipts, poppler=poppler_receipts,
                   error='Poppler failed to rasterize a participant PDF')

    runtime_identity['poppler']['rasterCommands'] = poppler_receipts
    yampdf = Image.open(image_paths[0]).convert('RGB')
    comparator = Image.open(image_paths[1]).convert('RGB')
    same_size = yampdf.size == comparator.size
    result = {
        'oracle': 'Poppler raster + Pillow pixel diff',
        **runtime_identity,
        'dpi': args.dpi,
        'expectedPageCount': args.expected_page_count,
        'qpdfPageCounts': expected_handoff['qpdfPageCounts'],
        'pdfinfoPageCounts': {'yampdf': observed_counts[0], 'comparator': observed_counts[1]},
        'pdfinfo': page_receipts,
        'yampdfSize': list(yampdf.size),
        'comparatorSize': list(comparator.size),
        'tolerance': {
            'maxMeanLumaDifference': args.max_mean_luma_difference,
            'maxPixelsOver16Ratio': args.max_pixels_over_16_ratio,
        },
    }
    if same_size:
        difference = ImageChops.difference(yampdf, comparator).convert('L')
        histogram = difference.histogram()
        mean = ImageStat.Stat(difference).mean[0]
        changed_ratio = sum(histogram[17:]) / (yampdf.width * yampdf.height)
        result.update({
            'meanLumaDifference': mean,
            'pixelsOver16Ratio': changed_ratio,
            'status': 'validated' if mean <= args.max_mean_luma_difference and changed_ratio <= args.max_pixels_over_16_ratio else 'invalid-output',
        })
    else:
        result.update({
            'meanLumaDifference': None,
            'pixelsOver16Ratio': None,
            'status': 'invalid-output',
            'reason': 'Poppler raster page dimensions differ.',
        })
    print(json.dumps(result, sort_keys=True))


if __name__ == '__main__':
    try:
        main()
    except Exception as error:  # retain details in the calling runner receipt
        print(json.dumps({'status': 'failed', 'error': f'{type(error).__name__}: {error}'}), file=sys.stderr)
        raise SystemExit(2)
