import json
import tempfile
import unittest
from collections import Counter
from pathlib import Path

import numpy as np
from sklearn.metrics import cohen_kappa_score, roc_auc_score

from brand_eval import scoring
from brand_eval.__main__ import main
from brand_eval.check_messages import find_personal_data
from brand_eval.data import to_dataset
from brand_eval.experiment import evaluate, make_folds, missed_by_reputation
from brand_eval.metrics import auc, kappa, mcnemar, wilson
from brand_eval.tuning import CANDIDATES, match_threshold, tune_weights

from .invented import invented_messages

CASES = Path(__file__).resolve().parents[2] / "shared" / "scoring-cases.json"


class Scoring(unittest.TestCase):
    def test_gives_the_same_results_as_the_application(self):
        cases = json.loads(CASES.read_text(encoding="utf-8"))
        self.assertGreater(len(cases), 100)
        for case in cases:
            module_scores = np.array([[case["scores"][m] or 0 for m in scoring.MODULES]])
            weights = [case["weights"][m] for m in scoring.MODULES]
            score = scoring.risk_scores(module_scores, weights)
            tier = scoring.tiers(score)
            final = scoring.escalate(tier, np.array([case["reports"]]))
            actual = (score[0], scoring.TIERS[tier[0]], scoring.TIERS[final[0]])
            self.assertEqual(actual, (case["score"], case["tier"], case["finalTier"]), case)

    def test_has_every_candidate_of_the_proposal(self):
        self.assertEqual(CANDIDATES.shape, (1771, 4))
        self.assertTrue((CANDIDATES.sum(axis=1) == 100).all())
        self.assertTrue((CANDIDATES == scoring.INITIAL_WEIGHTS).all(axis=1).any())


class Metrics(unittest.TestCase):
    def test_wilson_matches_published_values(self):
        low, high = wilson(0.5, 10)
        self.assertAlmostEqual(low, 0.2366, 4)
        self.assertAlmostEqual(high, 0.7634, 4)
        self.assertAlmostEqual(wilson(0, 20)[1], 0.1611, 4)

    def test_auc_and_kappa_match_scikit_learn(self):
        random = np.random.default_rng(3)
        is_scam = random.random(80) < 0.4
        scores = random.integers(0, 12, 80)
        self.assertAlmostEqual(auc(scores, is_scam), roc_auc_score(is_scam, scores))
        pairs = [tuple(pair) for pair in random.choice(["A", "B", "C"], (60, 2)).tolist()]
        self.assertAlmostEqual(kappa(pairs), cohen_kappa_score(*zip(*pairs)))

    def test_mcnemar_counts_only_disagreement(self):
        a = np.array([True] * 9 + [False] + [True] * 20)
        b = np.array([False] * 9 + [True] + [True] * 20)
        result = mcnemar(a, b)
        self.assertEqual((result["only_a_correct"], result["only_b_correct"]), (9, 1))
        self.assertAlmostEqual(result["p"], 0.0215, 4)
        self.assertEqual(mcnemar(a, a)["p"], 1)


class Tuning(unittest.TestCase):
    def setUp(self):
        self.data = to_dataset(invented_messages())

    def test_follows_the_protocol(self):
        x, y = self.data.module_scores, self.data.is_scam
        weights, is_within_cap = tune_weights(x, y, 0.1)

        def key(w):
            scores = scoring.risk_scores(x, w)
            flags = scores >= 34
            return (
                flags[y].mean(),
                round(roc_auc_score(y, scores), 9),
                -np.abs(w - scoring.INITIAL_WEIGHTS).sum(),
            )

        allowed = [w for w in CANDIDATES if (scoring.risk_scores(x, w)[~y] >= 34).mean() <= 0.1]
        self.assertTrue(is_within_cap)
        self.assertEqual(key(weights), max(map(key, allowed)))

    def test_can_leave_a_module_out(self):
        weights, _ = tune_weights(self.data.module_scores, self.data.is_scam, 0.1, without=2)
        self.assertEqual(weights[2], 0)

    def test_says_when_the_cap_is_impossible(self):
        everything = np.full((10, 4), 100)
        _, is_within_cap = tune_weights(everything, np.arange(10) < 5, 0.1)
        self.assertFalse(is_within_cap)

    def test_matches_a_threshold_without_exceeding_the_rate(self):
        scores = np.array([1, 2, 3, 4, 5, 6])
        is_scam = np.array([False, False, True, False, True, True])
        self.assertEqual(match_threshold(scores, is_scam, 1 / 3), 3)
        self.assertEqual(match_threshold(scores, is_scam, 0), 5)
        self.assertEqual(match_threshold(np.ones(6), is_scam, 0), np.inf)


class Experiment(unittest.TestCase):
    def test_keeps_campaigns_together(self):
        messages = invented_messages()
        for i, message in enumerate(messages):
            message["campaign"] = f"c{i // 2 % 25}-{message['label'] == 'GENUINE'}"
        data = to_dataset(messages)
        tested = Counter()
        for train, test in make_folds(data, 5, seed=0):
            self.assertFalse(set(data.campaigns[train]) & set(data.campaigns[test]))
            tested.update(test.tolist())
        self.assertEqual(set(tested.values()), {1})
        self.assertEqual(len(tested), len(data))

    def test_finds_nothing_in_random_data(self):
        # Tuning that sees the held-out messages would look better than chance.
        areas = [
            evaluate(
                to_dataset(invented_messages(seed=s, is_informative=False)), 0.2, 2, 5, 50
            )[0]["methods"]["B4 tuned"]["auc"]
            for s in range(8)
        ]
        self.assertAlmostEqual(np.mean(areas), 0.5, delta=0.06)

    def test_community_reports_only_add_flags(self):
        result, held_out = evaluate(to_dataset(invented_messages()), 0.1, 2, 5, 50)
        without, with_m5 = held_out.flags["B4 tuned"], held_out.flags["B4 tuned + M5"]
        self.assertTrue((with_m5 >= without).all())
        self.assertGreater(result["repeat_offenders"]["messages"], 0)

    def test_leaves_unchecked_links_out_of_the_missed_scams(self):
        messages = invented_messages(4)
        for m in messages:
            m |= {"label": "MALWARE", "hasLink": True, "reputationScore": 0}
            m["isReputationComplete"] = m["id"] != "x0"
            m["conditions"]["youngDomain"] = m["id"] == "x1"
            m["scores"]["M4"] = 40 if m["id"] == "x2" else None
        missed = missed_by_reputation(to_dataset(messages))
        self.assertEqual((missed["not_fully_checked"], missed["missed"]), (1, 3))
        self.assertEqual(missed["either"]["caught"], 2)

    def test_refuses_too_little_data(self):
        with self.assertRaisesRegex(ValueError, "independent scam messages"):
            evaluate(to_dataset(invented_messages(8)), 0.1)


class Program(unittest.TestCase):
    def test_writes_both_results_and_is_repeatable(self):
        with tempfile.TemporaryDirectory() as folder:
            source, output = Path(folder) / "scores.json", Path(folder) / "results"
            export = {
                "isInvented": True,
                "excluded": 3,
                "labelPairs": [["GENUINE", "GENUINE"], ["MALWARE", "IMPERSONATION"]],
                "messages": invented_messages(),
            }
            source.write_text(json.dumps(export), encoding="utf-8")
            command = ["--input", str(source), "--output", str(output), "--fpr-cap", "0.1"]
            command += ["--repeats", "2"]
            main(command)
            first = (output / "results.json").read_text(encoding="utf-8")
            main(command)
            self.assertEqual(first, (output / "results.json").read_text(encoding="utf-8"))

            report = (output / "report.md").read_text(encoding="utf-8")
            for text in ("Invented data", "Real messages only", "Real and synthetic", "kappa"):
                self.assertIn(text, report)
            self.assertEqual(len(list(output.glob("*.png"))), 6)


class PersonalData(unittest.TestCase):
    def test_finds_what_was_left(self):
        for text, expected in (
            ("Write to priya.k@gmail.com", ["email address"]),
            ("Call +91 98765 43210", ["phone number"]),
            ("Hi @priya_fit!", ["social media handle"]),
            ("Hi @person1, sender2@nike-deals.com offers 1,499 by 24-12-2026", []),
        ):
            self.assertEqual(find_personal_data({"text": text}), expected, text)


if __name__ == "__main__":
    unittest.main()
