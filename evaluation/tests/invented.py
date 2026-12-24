"""Invented scores for tests. They say nothing about the real system."""

import numpy as np

SCAMS = ("ADVANCE_FEE", "CREDENTIAL_PHISHING", "MALWARE", "IMPERSONATION")


def invented_messages(n=120, seed=1, is_informative=True):
    random = np.random.default_rng(seed)
    messages = []
    for i in range(n):
        is_scam = i % 2 == 0
        level = 0.75 if is_scam else 0.2
        if not is_informative:
            level = 0.45

        def pick(*values):
            return int(random.choice(values)) if random.random() < level else 0

        reputation = pick(0, 0, 50, 100)
        young = pick(0, 1) == 1
        messages.append(
            {
                "id": f"x{i}",
                "label": SCAMS[i // 2 % 4] if is_scam else "GENUINE",
                "origin": "REAL" if i < n * 0.8 else "SYNTHETIC",
                "campaign": f"c{i}",
                "scores": {
                    "M1": pick(10, 25, 45, 70),
                    "M2": reputation,
                    "M3": 80 if young else pick(25, 60, 85),
                    "M4": pick(10, 40, 70) if i % 5 else None,
                },
                "statuses": dict.fromkeys(("M1", "M2", "M3", "M4"), "APPLIED"),
                "communityReports": pick(0, 0, 0, 1, 3) if is_scam else 0,
                "hasLink": i % 5 != 0,
                "reputationScore": reputation,
                "isReputationComplete": i % 11 != 0,
                "conditions": {
                    "reputationHit": reputation > 0,
                    "youngDomain": young,
                    "credentialForm": pick(0, 0, 1) == 1,
                    "paymentRequest": pick(0, 1) == 1,
                },
                "textOnlyScore": float(np.clip(random.normal(100 * level, 25), 0, 100)),
                "durations": {
                    m: int(random.gamma(3, scale))
                    for m, scale in zip(("M1", "M2", "M3", "M4", "M5"), (400, 300, 250, 4000, 5))
                },
                "totalMs": int(random.gamma(3, 4500)),
                "requests": {"virusTotal": int(random.integers(1, 4)), "gemini": 1},
            }
        )
    return messages
