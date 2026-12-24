"""Repeated stratified cross-validation with tuning inside every training part."""

from collections import Counter

import numpy as np
from sklearn.model_selection import StratifiedGroupKFold

from .metrics import mcnemar, percentile_interval, wilson, wins
from .scoring import (
    CAUTION_FROM,
    HIGH_RISK_FROM,
    INITIAL_WEIGHTS,
    MODULES,
    escalate,
    risk_scores,
    tiers,
)
from .tuning import match_threshold, tune_weights

YOUNG = "youngDomain"


def make_folds(data, folds, seed):
    """Messages of one campaign always stay together."""
    groups = {
        name: len(set(data.campaigns[data.labels == name])) for name in set(data.labels)
    }
    # Keeps the share of every scam category, unless one is too small for that.
    strata = data.labels if min(groups.values()) >= folds else data.is_scam
    splitter = StratifiedGroupKFold(n_splits=folds, shuffle=True, random_state=seed)
    return list(splitter.split(data.module_scores, strata, data.campaigns))


def check_size(data, folds):
    for name, chosen in (("scam", data.is_scam), ("genuine", ~data.is_scam)):
        campaigns = len(set(data.campaigns[chosen]))
        if campaigns < folds:
            raise ValueError(
                f"Only {campaigns} independent {name} messages, but {folds} folds need at least {folds}"
            )


class HeldOut:
    """Collects one held-out decision and score per message and repetition."""

    def __init__(self, repeats, n):
        self.shape = (repeats, n)
        self.flags, self.scores = {}, {}

    def add(self, name, where, flags, scores=None):
        self.flags.setdefault(name, np.zeros(self.shape, dtype=bool))[where] = flags
        if scores is not None:
            self.scores.setdefault(name, np.zeros(self.shape))[where] = scores


def cross_validate(data, fpr_cap, repeats, folds):
    held_out = HeldOut(repeats, len(data))
    chosen, cap_failures = [], 0

    for repeat in range(repeats):
        for train, test in make_folds(data, folds, seed=repeat):
            x, y = data.module_scores[train], data.is_scam[train]
            where = (repeat, test)

            def add_weighted(name, weights, scores=data.module_scores):
                risk = risk_scores(scores[test], weights)
                held_out.add(name, where, risk >= CAUTION_FROM, risk)
                return risk

            add_weighted("B4 initial weights", INITIAL_WEIGHTS)
            weights, is_within_cap = tune_weights(x, y, fpr_cap)
            chosen.append(weights)
            cap_failures += not is_within_cap
            risk = add_weighted("B4 tuned", weights)
            held_out.add("B4 tuned, only HIGH_RISK", where, risk >= HIGH_RISK_FROM)
            with_community = escalate(tiers(risk), data.reports[test])
            held_out.add("B4 tuned + M5", where, with_community >= 1)

            # The other methods get the training false-positive rate of B4.
            train_flags = risk_scores(x, weights) >= CAUTION_FROM
            target = train_flags[~y].mean()
            others = (("B1 text-only LLM", data.text_only), ("B3 rules, matched", data.conditions))
            for name, scores in others:
                if scores is None:
                    continue
                threshold = match_threshold(scores[train], y, target)
                held_out.add(name, where, scores[test] >= threshold, scores[test])
            held_out.add("B3 any rule", where, data.conditions[test] >= 1)
            held_out.add(
                "B2 reputation only", where, data.reputation[test] > 0, data.reputation[test]
            )

            for index, module in enumerate(MODULES):
                zeroed = data.module_scores.copy()
                zeroed[:, index] = 0
                add_weighted(f"without {module}, same weights", weights, zeroed)
                retuned, _ = tune_weights(x, y, fpr_cap, without=index)
                add_weighted(f"without {module}, re-tuned", retuned)

    return held_out, np.array(chosen), cap_failures


def summarise(data, held_out, bootstraps, seed=0):
    """Means over the repetitions. The intervals use the number of messages and
    not messages x repetitions, because repeating adds no new messages."""
    scam, genuine = data.is_scam, ~data.is_scam
    random = np.random.default_rng(seed)
    scam_draws = random.integers(scam.sum(), size=(bootstraps, scam.sum()))
    genuine_draws = random.integers(genuine.sum(), size=(bootstraps, genuine.sum()))

    def draw_shares(flags):
        share = flags.mean(axis=0)
        return share[scam][scam_draws].mean(axis=1), share[genuine][genuine_draws].mean(axis=1)

    def draw_auc(scores):
        table = np.mean([wins(row, scam) for row in scores], axis=0)
        draws = [table[np.ix_(a, b)].mean() for a, b in zip(scam_draws, genuine_draws)]
        return float(table.mean()), np.array(draws)

    methods, draws = {}, {}
    for name, flags in held_out.flags.items():
        recall, fpr = float(flags[:, scam].mean()), float(flags[:, genuine].mean())
        tp, fp = recall * scam.sum(), fpr * genuine.sum()
        methods[name] = {
            "recall": recall,
            "recall_ci": wilson(recall, int(scam.sum())),
            "fpr": fpr,
            "fpr_ci": wilson(fpr, int(genuine.sum())),
            "fnr": 1 - recall,
            "precision": tp / (tp + fp) if tp + fp else None,
            "f1": 2 * tp / (2 * tp + fp + scam.sum() - tp),
            "confusion": {
                "tp": tp,
                "fn": float(scam.sum() - tp),
                "fp": fp,
                "tn": float(genuine.sum() - fp),
            },
        }
        draws[name] = dict(zip(("recall", "fpr"), draw_shares(flags)))
        if name in held_out.scores:
            area, area_draws = draw_auc(held_out.scores[name])
            methods[name] |= {"auc": area, "auc_ci": percentile_interval(area_draws)}
            draws[name]["auc"] = area_draws

    # One decision per message for McNemar: what most repetitions said.
    majority = {name: flags.mean(axis=0) >= 0.5 for name, flags in held_out.flags.items()}
    comparisons = {}
    for name in methods:
        if name == "B4 tuned":
            continue
        shared = [key for key in ("recall", "fpr", "auc") if key in draws[name]]
        comparisons[name] = {
            key: {
                "difference": methods["B4 tuned"][key] - methods[name][key],
                "ci": percentile_interval(draws["B4 tuned"][key] - draws[name][key]),
            }
            for key in shared
        } | {"mcnemar": mcnemar(majority["B4 tuned"] == scam, majority[name] == scam)}
    return methods, comparisons


def missed_by_reputation(data):
    """RQ3: scams with a link that both reputation services let pass."""
    linked = [m for m, scam in zip(data.messages, data.is_scam) if scam and m["hasLink"]]
    checked = [m for m in linked if m["isReputationComplete"]]
    missed = [m for m in checked if m["reputationScore"] == 0]

    def share(caught):
        n = len(missed)
        return {"caught": caught, "ci": wilson(caught / n, n) if n else None}

    young = [m["conditions"][YOUNG] for m in missed]
    page = [(m["scores"]["M4"] or 0) > 0 for m in missed]
    return {
        "scams_with_link": len(linked),
        "not_fully_checked": len(linked) - len(checked),
        "missed": len(missed),
        "young_domain": share(sum(young)),
        "sandbox": share(sum(page)),
        "either": share(sum(a or b for a, b in zip(young, page))),
    }


def repeat_offenders(data, held_out):
    """RQ4: scams about which a report was already published."""
    known = data.is_scam & (data.reports >= 1)
    if not known.any():
        return {"messages": 0}
    return {
        "messages": int(known.sum()),
        "recall": float(held_out.flags["B4 tuned"][:, known].mean()),
        "recall_with_m5": float(held_out.flags["B4 tuned + M5"][:, known].mean()),
    }


def costs(messages):
    def describe(values):
        return {
            "median": float(np.median(values)),
            "p95": float(np.percentile(values, 95)),
            "n": len(values),
        }

    names = (*MODULES, "M5")
    times = {k: [m["durations"][k] for m in messages if k in m["durations"]] for k in names}
    times["Total"] = [m["totalMs"] for m in messages]
    services = sorted({name for m in messages for name in m["requests"]})
    requests = {name: [m["requests"].get(name, 0) for m in messages] for name in services}
    return {
        "milliseconds": {name: describe(values) for name, values in times.items() if values},
        "requests": {
            name: {"mean": float(np.mean(values)), "max": int(max(values))}
            for name, values in requests.items()
        },
    }


def evaluate(data, fpr_cap, repeats=20, folds=5, bootstraps=2000):
    check_size(data, folds)
    held_out, chosen, cap_failures = cross_validate(data, fpr_cap, repeats, folds)
    methods, comparisons = summarise(data, held_out, bootstraps)
    weights, times = Counter(map(tuple, chosen.tolist())).most_common(1)[0]
    statuses = {
        module: dict(Counter(m["statuses"][module] for m in data.messages)) for module in MODULES
    }
    result = {
        "messages": dict(Counter(data.labels.tolist())),
        "methods": methods,
        "comparisons": comparisons,
        "tuned_weights": {
            "most_common": dict(zip(MODULES, weights)),
            "chosen_in": times,
            "folds": len(chosen),
            "median": dict(zip(MODULES, np.median(chosen, axis=0).tolist())),
            "folds_above_cap": cap_failures,
        },
        "missed_by_reputation": missed_by_reputation(data),
        "repeat_offenders": repeat_offenders(data, held_out),
        "costs": costs(data.messages),
        "statuses": statuses,
    }
    return result, held_out
