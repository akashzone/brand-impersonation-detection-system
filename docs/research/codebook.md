# Codebook for labelling

**Draft.** Agree on it with the guide before labelling starts, and don't change it afterwards without labelling everything again.

## Rules

1. Decide only from evidence that doesn't come from this system: the brand confirmed or denied the offer through an official channel, a fee was demanded, a file or page was confirmed as malicious, or the creator reported how it ended.
2. Label before any module runs on the message. Never look at a risk report first.
3. "It looks like a scam" is not evidence. Without evidence, use `EXCLUDED`.
4. Write down the evidence for each label in a separate private list, not in the message file.

## Labels

| Label | Use it when | Example of evidence |
|---|---|---|
| `GENUINE` | The offer really came from the brand or agency | The brand confirmed it, or the collaboration took place |
| `ADVANCE_FEE` | The creator should pay first: a deposit, registration, shipping or tax | The demand for money is in the conversation, and the brand denies it |
| `CREDENTIAL_PHISHING` | The aim is a password, one-time code or account access | The page asked for a login and doesn't belong to the service |
| `MALWARE` | The aim is that the creator opens or installs a harmful file | A confirmed malicious file |
| `IMPERSONATION` | The sender pretends to be a brand or agency, and none of the three above fits | The brand confirmed that the sender isn't theirs |
| `EXCLUDED` | The truth can't be established | – |

If several fit, use the first that fits in this order: `MALWARE`, `CREDENTIAL_PHISHING`, `ADVANCE_FEE`, `IMPERSONATION`.

An unfair, badly paid or unprofessional offer is still `GENUINE` if the brand really made it.

## Second person

A second person labels a random part, for example 30 messages, with this codebook and the same evidence, without seeing the first labels. Their choice goes into `secondLabel`. Discuss differences only afterwards, and don't change `secondLabel`: Cohen's kappa must show the first, independent judgement.
