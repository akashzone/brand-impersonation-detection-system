# Evaluation

Compares the weighted score (B4) with three simpler methods on labelled messages, as described in the research proposal (§4.3.1, §4.3.3 and §4.3.6 onwards) and in [ADR-021](../docs/decisions/021-evaluation-design.md).

> **There are no results yet.** They need real messages, collected with consent. Never publish numbers that come from invented data.

## Before you collect anything

1. Get ethics approval, and agree on the retention periods and the **false-positive cap** with your guide. Write the cap down before you see any data.
2. Read the [codebook](../docs/research/codebook.md), the [consent form](../docs/research/consent-form.md) and the [anonymisation checklist](../docs/research/anonymisation-checklist.md).
3. Put real keys into `server/.env`. Without them, B1 and most of B2 can't be measured, and it can't be repeated later: reputation and domain age change every day.

## 1. Messages

Create `evaluation/data/messages.jsonl` with one message per line. Git ignores this folder. Keep it on an encrypted disk.

```json
{"id": "m001", "text": "…", "senderEmail": "sender1@example.com", "label": "ADVANCE_FEE", "secondLabel": "ADVANCE_FEE", "origin": "REAL", "campaign": "c01"}
```

| Field | Values |
|---|---|
| `label` | `GENUINE`, `ADVANCE_FEE`, `CREDENTIAL_PHISHING`, `MALWARE`, `IMPERSONATION`, or `EXCLUDED` if the truth can't be established |
| `secondLabel` | Optional: what the second person chose, without seeing the first label |
| `origin` | `REAL` or `SYNTHETIC` |
| `campaign` | Optional: the same value for messages of the same scammer. They are then never split between training and testing |

Look for personal data that was left in:

```
cd evaluation
python -m brand_eval.check_messages
```

## 2. Snapshots

Start the services and the sandbox (see the main README), then run from the project root:

```
npm run evaluation:snapshot
```

This runs every message through the real modules once and saves what they saw. It opens the links in the sandbox and sends text to Gemini. It continues where it stopped, also on the next day when VirusTotal's daily limit is reached. After this, texts and labels must not change, and the program refuses to continue if they do.

## 3. Scores

```
npm run evaluation:export
```

Calculates the module scores from the snapshots, without any request. Run it again after changing a rule. A rule must never be changed because of the held-out results.

## 4. Results

Needs Python 3.12 or later:

```
cd evaluation
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python -m brand_eval --fpr-cap 0.10
```

Replace `0.10` with the cap that you agreed on. The results are in `evaluation/results/report.md`, with figures. The same input always gives the same results.

## How to read them

- Every number comes from held-out messages. Weights and thresholds are chosen on the training part only, again in each part.
- "B3 any rule" flags a message as soon as one condition holds. "B3 rules, matched" and B1 use the threshold that gives them the training false-positive rate of B4.
- The intervals are wide with 100 to 150 messages. If they overlap a lot, don't claim that one method is better.
- Intervals treat messages as independent. If many messages belong to a few campaigns, the real uncertainty is larger.

## Tests

```
cd evaluation
python -m unittest
```

They use invented scores. `shared/scoring-cases.json` holds cases that both this code and the application must answer in the same way.
