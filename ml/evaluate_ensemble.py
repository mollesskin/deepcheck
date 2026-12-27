"""Evaluate each detector and the ensemble on your own labelled images.

Usage (from the repository root, with the backend virtual environment active):

    python ml/evaluate_ensemble.py --real data/real --fake data/fake

Put real photos in one folder and AI-generated images in another. Use images that
were NOT used for training. 100-200 per class is a reasonable minimum.

What it does:
  1. Runs every detector on every image (cached in a CSV, so re-runs are instant).
  2. Prints accuracy, false-positive rate and AUC for each model and for the ensemble.
  3. Compares ways of combining the models (median, mean, each model alone).
  4. Suggests AI_THRESHOLD and REAL_THRESHOLD for backend/main.py.
The backend uses the MEDIAN of the model probabilities: two models against one always win.

Numbers from a small or unrepresentative set are only indicative. Report the
final numbers in the project documentation only after running on a proper test set.
"""

import argparse
import csv
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

from detectors import DETECTORS, analyze  # noqa: E402

EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
MIN_PER_CLASS = 20


def list_images(folder):
    return sorted(p for p in Path(folder).rglob("*") if p.suffix.lower() in EXTENSIONS)


def load_cache(path):
    cache = {}

    if path.exists():
        with open(path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                cache[row["path"]] = row

    return cache


def collect(real_dir, fake_dir, cache_path):
    """Return (labels, scores) where labels: 1 = AI, 0 = real; scores: [n, models]."""
    keys = [d.key for d in DETECTORS]
    cache = load_cache(cache_path)
    labels, rows = [], []

    items = [(p, 0) for p in list_images(real_dir)] + [(p, 1) for p in list_images(fake_dir)]
    print(f"Images: {sum(1 for _, l in items if l == 0)} real, "
          f"{sum(1 for _, l in items if l == 1)} AI")

    for index, (path, label) in enumerate(items, 1):
        key = str(path.resolve())
        row = cache.get(key)

        if row is None or int(row["label"]) != label:
            try:
                with Image.open(path) as source:
                    image = source.convert("RGB")
                _, per_model = analyze(image)
            except Exception as error:  # broken or unsupported file
                print(f"  skipped {path.name}: {error}")
                continue

            row = {"path": key, "label": label}
            row.update({m["key"]: m["ai_probability"] for m in per_model})
            cache[key] = row

        if index % 20 == 0:
            print(f"  {index}/{len(items)}")

        labels.append(label)
        rows.append([float(row[k]) for k in keys])

    with open(cache_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=["path", "label", *keys])
        writer.writeheader()
        writer.writerows(cache.values())

    return np.array(labels), np.array(rows)


def auc(labels, scores):
    """Probability that a random AI image scores higher than a random real one."""
    pos, neg = scores[labels == 1], scores[labels == 0]

    if len(pos) == 0 or len(neg) == 0:
        return float("nan")

    greater = (pos[:, None] > neg[None, :]).sum()
    ties = (pos[:, None] == neg[None, :]).sum()
    return float((greater + 0.5 * ties) / (len(pos) * len(neg)))


def summary(name, labels, scores, ai_t=0.65, real_t=0.35):
    real, fake = scores[labels == 0], scores[labels == 1]
    wrong_ai = float((real >= ai_t).mean()) if len(real) else float("nan")      # real called AI
    wrong_real = float((fake <= real_t).mean()) if len(fake) else float("nan")  # AI called real
    unsure = float(((scores > real_t) & (scores < ai_t)).mean())
    print(f"{name:<12} AUC {auc(labels, scores):.3f}   "
          f"real called AI {wrong_ai:6.1%}   AI called real {wrong_real:6.1%}   "
          f"unclear {unsure:6.1%}")


RULES = {
    "median": lambda x: np.median(x, axis=1),   # what the backend uses
    "mean": lambda x: x.mean(axis=1),
    "min": lambda x: x.min(axis=1),             # AI only if every model agrees
    "max": lambda x: x.max(axis=1),             # AI if any model says AI
}


def suggest_thresholds(labels, ensemble, max_real_as_ai, max_ai_as_real):
    real, fake = ensemble[labels == 0], ensemble[labels == 1]

    # AI_THRESHOLD: smallest value where at most `max_real_as_ai` of real images reach it.
    ai_t = float(np.quantile(real, 1 - max_real_as_ai)) if len(real) else 0.65
    # REAL_THRESHOLD: largest value where at most `max_ai_as_real` of AI images fall below it.
    real_t = float(np.quantile(fake, max_ai_as_real)) if len(fake) else 0.35

    return min(real_t, ai_t), ai_t


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--real", required=True, help="folder with real photos")
    parser.add_argument("--fake", required=True, help="folder with AI-generated images")
    parser.add_argument("--cache", default="ml/eval_cache.csv", help="CSV cache of model outputs")
    parser.add_argument("--max-real-as-ai", type=float, default=0.05,
                        help="allowed share of real images called AI (default 0.05)")
    parser.add_argument("--max-ai-as-real", type=float, default=0.10,
                        help="allowed share of AI images called real (default 0.10)")
    args = parser.parse_args()

    labels, scores = collect(args.real, args.fake, Path(args.cache))

    if len(set(labels.tolist())) < 2:
        sys.exit("Need at least one image of each class.")

    keys = [d.key for d in DETECTORS]

    print("\n--- Each model alone (thresholds 0.35 / 0.65) ---")
    for i, key in enumerate(keys):
        summary(key, labels, scores[:, i])

    print("\n--- Ways to combine the models (thresholds 0.35 / 0.65) ---")
    for name, rule in RULES.items():
        summary(name, labels, rule(scores))

    smallest_class = int(min((labels == 0).sum(), (labels == 1).sum()))

    if smallest_class < MIN_PER_CLASS:
        print(f"\nOnly {smallest_class} images in the smaller class. Need at least "
              f"{MIN_PER_CLASS} per class before thresholds mean anything, "
              "so none are suggested. The tables above are for information only.")
        return

    ensemble = RULES["median"](scores)
    real_t, ai_t = suggest_thresholds(labels, ensemble, args.max_real_as_ai, args.max_ai_as_real)

    print("\n--- Suggested thresholds for the median rule ---")
    print(f"  REAL_THRESHOLD = {real_t:.2f}")
    print(f"  AI_THRESHOLD   = {ai_t:.2f}")
    summary("median*", labels, ensemble, ai_t=ai_t, real_t=real_t)
    print("\nCopy the thresholds into backend/main.py (AI_THRESHOLD and REAL_THRESHOLD).")


if __name__ == "__main__":
    main()
