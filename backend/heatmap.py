"""Heat map: which parts of the picture push the answer towards "AI".

A piece of the picture is blurred and the detector is asked again. If the AI score
drops, that piece mattered. This works the same way for every detector and does not
claim more than it measures: a warm area influenced the model, it is not proof of editing.
"""

import torch
from PIL import Image, ImageFilter

from detectors import _LOCK, load_all

CELLS = 8          # cells along the longer side
WORK_SIDE = 640    # the picture is reduced to this before the pieces are blurred
BATCH = 16
MIN_EFFECT = 0.15  # below this change of the score (in logits) no area stands out


def _score(spec, model, pixels):
    """AI score in logits: unlike the probability it still moves near 0 and 100 %."""
    with torch.no_grad():
        logits = model(pixel_values=pixels).logits
    if spec.ai_labels is None:
        return logits.reshape(len(pixels), -1)[:, 0]
    ai = [int(i) for i, name in model.config.id2label.items() if name in spec.ai_labels]
    rest = [i for i in range(logits.shape[-1]) if i not in ai]
    return torch.logsumexp(logits[:, ai], -1) - torch.logsumexp(logits[:, rest], -1)


def _pick(per_model, prediction):
    """The first (fastest) detector that voted the same way as the final answer."""
    votes = {m["key"]: m["ai_probability"] >= 0.5 for m in per_model}
    wanted = prediction != "real"
    for spec, processor, model in load_all():
        if votes.get(spec.key) == wanted:
            return spec, processor, model
    return load_all()[0]


def build_heatmap(image: Image.Image, per_model, prediction):
    spec, processor, model = _pick(per_model, prediction)
    work = image.copy()
    work.thumbnail((WORK_SIDE, WORK_SIDE))
    width, height = work.size
    cell = max(width, height) / CELLS
    cols, rows = max(2, round(width / cell)), max(2, round(height / cell))
    blurred = work.filter(ImageFilter.GaussianBlur(cell / 2))

    # Windows of 2 x 2 cells that overlap, so the map is smooth.
    windows = [(r, c) for r in range(-1, rows) for c in range(-1, cols)]
    pictures = [work]
    for r, c in windows:
        box = (round(max(c, 0) * width / cols), round(max(r, 0) * height / rows),
               round(min(c + 2, cols) * width / cols), round(min(r + 2, rows) * height / rows))
        piece = work.copy()
        piece.paste(blurred.crop(box), box[:2])
        pictures.append(piece)

    scores = []
    with _LOCK:
        for start in range(0, len(pictures), BATCH):
            pixels = processor(images=pictures[start:start + BATCH], return_tensors="pt")["pixel_values"]
            scores.append(_score(spec, model, pixels))
    scores = torch.cat(scores)
    drops = (scores[0] - scores[1:]).tolist()

    total = [[0.0] * cols for _ in range(rows)]
    count = [[0] * cols for _ in range(rows)]
    for (r, c), drop in zip(windows, drops):
        for y in range(max(r, 0), min(r + 2, rows)):
            for x in range(max(c, 0), min(c + 2, cols)):
                total[y][x] += drop
                count[y][x] += 1
    grid = [[max(0.0, total[y][x] / count[y][x]) for x in range(cols)] for y in range(rows)]
    peak = max(max(row) for row in grid)

    return {
        "model": spec.key,
        "rows": rows,
        "cols": cols,
        "clear": peak >= MIN_EFFECT,
        "grid": [[round(value / peak, 3) if peak >= MIN_EFFECT else 0.0 for value in row] for row in grid],
    }
