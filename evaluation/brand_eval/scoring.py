"""The scoring formula, exactly as in server/src/scoring.

Works in hundredths of a point, which are whole numbers. Python's round() must
not be used here: it turns 66.5 into 66, which changes the tier.
shared/scoring-cases.json proves that both versions give the same results.
"""

from itertools import product

import numpy as np

MODULES = ("M1", "M2", "M3", "M4")
INITIAL_WEIGHTS = np.array([15, 35, 30, 20])
CAUTION_FROM = 34
HIGH_RISK_FROM = 67
HIGH_RISK_REPORTS = 3
TIERS = ("UNVERIFIED", "CAUTION", "HIGH_RISK")


def risk_scores(module_scores, weights):
    """Scores for messages (rows) and one or many weight vectors (columns)."""
    return (module_scores @ np.asarray(weights).T + 50) // 100


def tiers(scores):
    """0, 1 or 2, as positions in TIERS."""
    return (scores >= CAUTION_FROM).astype(int) + (scores >= HIGH_RISK_FROM)


def escalate(tier, reports):
    """The effect of M5: one level up from one report, HIGH_RISK from three."""
    raised = np.minimum(tier + (reports >= 1), 2)
    return np.where(reports >= HIGH_RISK_REPORTS, 2, raised)


def candidate_weights():
    """All 1,771 weight vectors in steps of 5 that add up to 100."""
    steps = range(0, 101, 5)
    return np.array([w for w in product(steps, repeat=4) if sum(w) == 100])
