# Necessity: this oracle uses the pinned Python Pillow wheel inside the one
# toolbox to compare Poppler-rendered PDF pages without another host runtime.
"""Compare two bounded Poppler PNGs using predeclared luminance tolerances."""

import argparse
import json
import sys

from PIL import Image, ImageChops, ImageStat


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--yampdf', required=True)
    parser.add_argument('--comparator', required=True)
    parser.add_argument('--dpi', required=True, type=int)
    parser.add_argument('--max-mean-luma-difference', required=True, type=float)
    parser.add_argument('--max-pixels-over-16-ratio', required=True, type=float)
    args = parser.parse_args()

    yampdf = Image.open(args.yampdf).convert('RGB')
    comparator = Image.open(args.comparator).convert('RGB')
    same_size = yampdf.size == comparator.size
    result = {
        'oracle': 'Poppler raster + Pillow pixel diff',
        'dpi': args.dpi,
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
