# Evaluation of the detectors

Only measured numbers go here. Script: `ml/evaluate_ensemble.py`.

## Test set

| Class | Source | Images |
|---|---|---|
| Real | 53 IMG, 30 ayaulym, 109 others (origin not recorded) | 192 |
| AI | 100 benchmark (judging by names), 19 others (labels not checked) | 119 |

Date: 2026-12-27. The images are not in the repository.

## Results

| Detector | Accuracy | Real photos called AI | AI called real | Unclear | AUC |
|---|---|---|---|---|---|
| CommunityForensics | 74.6% | 0.0% | 55.5% | 4.2% | 0.906 |
| SigLIP | 56.6% | 46.4% | 37.0% | 0.6% | 0.657 |
| SwinV2 | 89.7% | 10.4% | 9.2% | 0.3% | 0.948 |
| Majority of three | 83.3% | 7.3% | 28.6% | 1.3% | 0.887 |

An unclear answer counts as a mistake in the accuracy.
On this set SwinV2 alone is more accurate than the majority of three.

## Thresholds

AI from 0.65, real up to 0.35. We keep them after the measurement.
The script suggested 0.97 and 0.00, but then 28.6% of the answers become unclear.

## Typical mistakes

1. IMG_0072, 0073, 0074: real, called AI. SigLIP and SwinV2 outvoted CommunityForensics.
2. ai-detector-benchmar_000185: AI, called real. SwinV2 was right but was outvoted.
3. geralt-winter-10588553: labelled AI, called real by all three. Label not checked.
