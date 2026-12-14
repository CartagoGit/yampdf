# Necessity: this oracle uses the pinned Python Pillow wheel inside the one
# toolbox to compare Poppler-rendered PDF pages without another host runtime.
"""Compare two bounded Poppler PNGs using predeclared luminance tolerances."""

import argparse
import json
import sys
import subprocess
from pathlib import Path

from PIL import Image, ImageChops, ImageStat


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--yampdf-pdf', required=True)
    parser.add_argument('--comparator-pdf', required=True)
    parser.add_argument('--output-dir', required=True)
    parser.add_argument('--pair', required=True, type=int)
    parser.add_argument('--dpi', required=True, type=int)
    parser.add_argument('--max-mean-luma-difference', required=True, type=float)
    parser.add_argument('--max-pixels-over-16-ratio', required=True, type=float)
    args = parser.parse_args()

    Path(args.output_dir).mkdir(parents=True, exist_ok=True)
    image_paths = [Path(args.output_dir) / f'render-{args.pair}-{participant}.png' for participant in ('yampdf', 'weasyprint')]
    poppler_receipts = []
    for pdf_path, image_path in zip((args.yampdf_pdf, args.comparator_pdf), image_paths, strict=True):
        command = ['pdftoppm', '-f', '1', '-l', '1', '-r', str(args.dpi), '-singlefile', '-png', pdf_path, str(image_path.with_suffix(''))]
        try:
            process = subprocess.run(command, capture_output=True, text=True, timeout=20, check=False)
            poppler_receipts.append({'command': command, 'exitCode': process.returncode, 'stdout': process.stdout, 'stderr': process.stderr})
        except (OSError, subprocess.TimeoutExpired) as error:
            print(json.dumps({'status': 'failed', 'poppler': poppler_receipts, 'error': f'{type(error).__name__}: {error}'}), file=sys.stderr)
            raise SystemExit(2)
        if process.returncode != 0:
            print(json.dumps({'status': 'failed', 'poppler': poppler_receipts, 'error': 'Poppler failed to rasterize a participant PDF'}), file=sys.stderr)
            raise SystemExit(2)
    yampdf = Image.open(image_paths[0]).convert('RGB')
    comparator = Image.open(image_paths[1]).convert('RGB')
    same_size = yampdf.size == comparator.size
    result = {
        'oracle': 'Poppler raster + Pillow pixel diff',
        'dpi': args.dpi,
        'yampdfSize': list(yampdf.size),
        'comparatorSize': list(comparator.size),
        'poppler': poppler_receipts,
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
