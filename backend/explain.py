"""Plain facts that explain a result, as codes the frontend translates.

The detection models only output probabilities. They cannot point to a specific
detail in the image, so this module explains what can be checked honestly:
how much the models agree and what lowers the reliability of the check.
"""

MIN_SIDE = 384          # the models work on a 384 px central crop
WIDE_ASPECT = 1.35      # wider/taller than this: only the central part is checked
COMPRESSED_QTABLE = 30  # mean JPEG quantisation value; ~ quality below 75


def build_explanation(per_model, width, height, image_format, quant_tables, ai_t, real_t):
    ai_votes = sum(1 for m in per_model if m["ai_probability"] >= ai_t)
    real_votes = sum(1 for m in per_model if m["ai_probability"] <= real_t)
    total = len(per_model)

    if ai_votes == total:
        agreement = "all_ai"
    elif real_votes == total:
        agreement = "all_real"
    elif ai_votes * 2 > total:
        agreement = "majority_ai"
    elif real_votes * 2 > total:
        agreement = "majority_real"
    elif ai_votes and real_votes:
        agreement = "split"
    elif ai_votes:
        agreement = "leaning_ai"
    elif real_votes:
        agreement = "leaning_real"
    else:
        agreement = "unsure"

    factors = []

    if min(width, height) < MIN_SIDE:
        factors.append("small_image")

    if max(width, height) / max(1, min(width, height)) > WIDE_ASPECT:
        factors.append("off_center")

    if image_format == "JPEG" and quant_tables:
        table = quant_tables.get(0) or next(iter(quant_tables.values()))
        if table and sum(table) / len(table) >= COMPRESSED_QTABLE:
            factors.append("compressed")

    return {
        "agreement": agreement,
        "ai_votes": ai_votes,
        "real_votes": real_votes,
        "total": total,
        "factors": factors,
        "width": width,
        "height": height,
    }
