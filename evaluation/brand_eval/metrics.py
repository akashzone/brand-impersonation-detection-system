"""Measures and their uncertainty."""

import numpy as np
from scipy.stats import binomtest, norm

Z = norm.ppf(0.975)


def wilson(share, n):
    """95% Wilson interval of a proportion."""
    if n == 0:
        return (float("nan"), float("nan"))
    centre = share + Z**2 / (2 * n)
    spread = Z * np.sqrt(share * (1 - share) / n + Z**2 / (4 * n**2))
    size = 1 + Z**2 / n
    return (float((centre - spread) / size), float((centre + spread) / size))


def wins(scores, is_scam):
    """For each pair of a scam and a genuine message: 1 if the scam scored
    higher, 0.5 if equal, else 0. The mean of this table is the AUC."""
    scam, genuine = scores[is_scam][:, None], scores[~is_scam][None, :]
    return (scam > genuine) + 0.5 * (scam == genuine)


def auc(scores, is_scam):
    return float(wins(scores, is_scam).mean())


def percentile_interval(values):
    low, high = np.percentile(values, [2.5, 97.5])
    return (float(low), float(high))


def mcnemar(correct_a, correct_b):
    """Exact McNemar test for two methods on the same messages."""
    only_a = int((correct_a & ~correct_b).sum())
    only_b = int((~correct_a & correct_b).sum())
    n = only_a + only_b
    p = binomtest(only_a, n).pvalue if n else 1.0
    return {"only_a_correct": only_a, "only_b_correct": only_b, "p": float(p)}


def kappa(pairs):
    """Cohen's kappa for pairs of labels."""
    first, second = zip(*pairs)
    n = len(pairs)
    agreed = sum(a == b for a, b in pairs) / n
    chance = sum(first.count(x) * second.count(x) for x in set(first)) / n**2
    return 1.0 if chance == 1 else (agreed - chance) / (1 - chance)
