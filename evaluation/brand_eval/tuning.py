"""Choices that are made on training messages only."""

import numpy as np

from .metrics import auc
from .scoring import CAUTION_FROM, INITIAL_WEIGHTS, candidate_weights, risk_scores

CANDIDATES = candidate_weights()


def tune_weights(module_scores, is_scam, fpr_cap, without=None):
    """The proposal's protocol: the highest recall with a false-positive rate
    within the cap, then the highest AUC, then the smallest distance from the
    initial weights. Returns the weights and whether the cap could be kept."""
    weights = CANDIDATES if without is None else CANDIDATES[CANDIDATES[:, without] == 0]
    scores = risk_scores(module_scores, weights)
    flagged = scores >= CAUTION_FROM
    recall = flagged[is_scam].sum(axis=0)
    false_alarms = flagged[~is_scam].sum(axis=0)

    allowed = false_alarms <= fpr_cap * (~is_scam).sum() + 1e-9
    is_within_cap = bool(allowed.any())
    if not is_within_cap:
        allowed = false_alarms == false_alarms.min()

    best = np.flatnonzero(allowed & (recall == recall[allowed].max()))
    # Whole numbers instead of decimals, so that equal AUCs are really equal.
    pairs = is_scam.sum() * (~is_scam).sum()
    areas = np.array([round(2 * pairs * auc(scores[:, i], is_scam)) for i in best])
    best = best[areas == areas.max()]
    distance = np.abs(weights[best] - INITIAL_WEIGHTS).sum(axis=1)
    return weights[best[distance.argmin()]], is_within_cap


def match_threshold(scores, is_scam, target_fpr):
    """The lowest threshold whose false-positive rate isn't above the target."""
    genuine = scores[~is_scam]
    for threshold in np.unique(scores):
        if (genuine >= threshold).mean() <= target_fpr + 1e-9:
            return threshold
    return np.inf
