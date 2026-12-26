"""Ensemble of Hugging Face image detectors.

Each detector returns the probability that an image is AI-generated (0..1).
The final score is the MEDIAN of the models' probabilities: with three models the
middle opinion decides, so two against one always wins. The score therefore always
agrees with how the models voted. Compare rules on your own labelled set with
ml/evaluate_ensemble.py.
"""

import statistics
import threading
from dataclasses import dataclass
from functools import lru_cache

import torch
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification


@dataclass(frozen=True)
class DetectorSpec:
    key: str
    model_id: str
    # Labels of the class that means "AI-generated". None = a single sigmoid output.
    ai_labels: frozenset | None


DETECTORS = (
    DetectorSpec("community", "buildborderless/CommunityForensics-DeepfakeDet-ViT", None),
    DetectorSpec("siglip", "Ateeqq/ai-vs-human-image-detector", frozenset({"ai"})),
    DetectorSpec("swinv2", "haywoodsloan/ai-image-detector-deploy", frozenset({"artificial"})),
)

_LOCK = threading.Lock()


@lru_cache(maxsize=1)
def load_all():
    loaded = []
    for spec in DETECTORS:
        processor = AutoImageProcessor.from_pretrained(spec.model_id)
        model = AutoModelForImageClassification.from_pretrained(spec.model_id).eval()
        loaded.append((spec, processor, model))
    return loaded


def _ai_probabilities(spec, processor, model, images):
    inputs = processor(images=images, return_tensors="pt")

    with torch.no_grad():
        logits = model(**inputs).logits

    if spec.ai_labels is None:
        return torch.sigmoid(logits.reshape(len(images), -1)[:, 0]).tolist()

    probabilities = torch.softmax(logits, dim=-1)
    ai = [int(index) for index, name in model.config.id2label.items() if name in spec.ai_labels]
    return probabilities[:, ai].sum(-1).tolist()


def analyze_many(images: list[Image.Image]):
    """Check several pictures at once: much faster than one by one."""
    votes = [[] for _ in images]

    with _LOCK:
        for spec, processor, model in load_all():
            for row, value in zip(votes, _ai_probabilities(spec, processor, model, images)):
                row.append({"key": spec.key, "model": spec.model_id, "ai_probability": round(value, 4)})

    return [(float(statistics.median(v["ai_probability"] for v in row)), row) for row in votes]


def analyze(image: Image.Image):
    """Return (ensemble_probability, per_model_list)."""
    return analyze_many([image])[0]
