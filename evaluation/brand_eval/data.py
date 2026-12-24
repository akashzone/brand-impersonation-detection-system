"""Reads scores.json, which `npm run evaluation:export` writes."""

from dataclasses import dataclass

import numpy as np

from .scoring import MODULES


@dataclass
class Dataset:
    messages: list
    labels: np.ndarray
    campaigns: np.ndarray
    is_scam: np.ndarray
    module_scores: np.ndarray
    reports: np.ndarray
    reputation: np.ndarray
    conditions: np.ndarray
    text_only: np.ndarray | None

    def __len__(self):
        return len(self.messages)


def to_dataset(messages):
    labels = np.array([m["label"] for m in messages])
    text_only = [m["textOnlyScore"] for m in messages]
    return Dataset(
        messages=messages,
        labels=labels,
        campaigns=np.array([m["campaign"] for m in messages]),
        is_scam=labels != "GENUINE",
        # A module without a score adds nothing, as in the application.
        module_scores=np.array([[m["scores"][k] or 0 for k in MODULES] for m in messages]),
        reports=np.array([m["communityReports"] for m in messages]),
        reputation=np.array([m["reputationScore"] for m in messages]),
        conditions=np.array([sum(m["conditions"].values()) for m in messages]),
        # Methods are compared on the same messages, so it is all or nothing.
        text_only=None if None in text_only else np.array(text_only, dtype=float),
    )
