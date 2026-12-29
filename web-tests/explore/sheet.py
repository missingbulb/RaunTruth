"""Pictures a persona's session hands a model (session.mjs), drawn from what the browser gave. Reads one JSON job on stdin:
    {"halved": {"image": PNG, "out": PNG}}
        a screenshot of two device pixels to a CSS pixel, at one;
    {"near": {"image": PNG, "out": PNG, "x": .., "y": .., "w": .., "h": ..}}
        the part of a screenshot round one thing on it, the box in the screenshot's own pixels;
    {"numbered": {"image": PNG, "out": PNG, "marks": [{"n": 3, "x": .., "y": .., "w": .., "h": ..}]}}
        the screenshot with each control's number on it, the marks in the screenshot's own pixels;
    {"sheet": {"frames": [{"file": JPG, "ms": 120}], "out": PNG}}
        the frames of one action side by side, each under how long after the action it was drawn.
"""
import json
import sys

from PIL import Image, ImageDraw, ImageFont

# on dark and on light pages alike: a number a model reads off the picture has to stand out from both
BADGE, INK = (255, 221, 0), (0, 0, 0)
COLUMNS, GAP, LABEL = 4, 12, 26
# the widest a sheet is: a model is shown no more of a picture, and pays for what it is shown
WIDEST = 2000
# the least shown round a thing looked at closely, and the most of it, in the screenshot's pixels
LEAST, MOST = (800, 600), (1400, 900)


def font(size):
    try:
        return ImageFont.truetype('DejaVuSans-Bold.ttf', size)
    except OSError:
        return ImageFont.load_default(size)


def halved(job):
    im = Image.open(job['image']).convert('RGB')
    im.resize((im.width // 2, im.height // 2), Image.LANCZOS).save(job['out'])


def near(job):
    im = Image.open(job['image'])
    w, h = (min(max(job[k] * 1.5, least), most, full) for k, least, most, full in zip('wh', LEAST, MOST, im.size))
    x, y = (min(max(job[k] + job[s] / 2 - size / 2, 0), full - size) for k, s, size, full in zip('xy', 'wh', (w, h), im.size))
    im.crop([round(v) for v in (x, y, x + w, y + h)]).save(job['out'])


def numbered(job):
    im = Image.open(job['image']).convert('RGB')
    draw, f = ImageDraw.Draw(im), font(13)
    for m in job['marks']:
        draw.rectangle([m['x'], m['y'], m['x'] + m['w'], m['y'] + m['h']], outline=BADGE, width=1)
        text = str(m['n'])
        left, top, right, bottom = draw.textbbox((0, 0), text, font=f)
        w, h = right - left + 6, bottom - top + 5
        x = min(max(m['x'] - 2, 0), im.width - w)
        y = min(max(m['y'] - h // 2, 0), im.height - h)
        draw.rectangle([x, y, x + w, y + h], fill=BADGE, outline=INK)
        draw.text((x + 3 - left, y + 2 - top), text, fill=INK, font=f)
    im.save(job['out'])


def sheet(job):
    frames = [(Image.open(f['file']).convert('RGB'), f['ms']) for f in job['frames']]
    rows = -(-len(frames) // COLUMNS)
    cols = min(len(frames), COLUMNS)
    w, h = frames[0][0].size
    fits = min(1, ((WIDEST - GAP) // cols - GAP) / w)
    w, h = int(w * fits), int(h * fits)
    out = Image.new('RGB', (GAP + cols * (w + GAP), GAP + rows * (h + LABEL + GAP)), (40, 40, 40))
    draw, f = ImageDraw.Draw(out), font(18)
    for k, (im, ms) in enumerate(frames):
        x, y = GAP + (k % COLUMNS) * (w + GAP), GAP + (k // COLUMNS) * (h + LABEL + GAP)
        draw.text((x, y), f'{k + 1}:  +{ms} ms', fill=(255, 255, 255), font=f)
        out.paste(im.resize((w, h), Image.LANCZOS), (x, y + LABEL))
    out.save(job['out'])


if __name__ == '__main__':
    job = json.load(sys.stdin)
    for name, draw in (('halved', halved), ('near', near), ('numbered', numbered), ('sheet', sheet)):
        if name in job:
            draw(job[name])
