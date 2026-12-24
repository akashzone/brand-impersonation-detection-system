# Anonymisation checklist

Do this for every message before it goes into `messages.jsonl`. Keep the originals only as long as the consent form allows, encrypted, and never on a shared drive.

| Find | Replace with | Why |
|---|---|---|
| Names of people | `Person1`, `Person2` | |
| Name of the creator | `Creator` | |
| Part of an email address before `@` | `sender1`, `person1` | The domain stays, because M3 checks it |
| Handles of private people | `@person1` | |
| Handle that the scammer uses | `@sender1` | |
| Phone numbers | `PHONE1` | |
| Postal addresses, bank details, UPI IDs, order numbers | `ADDRESS1`, `ACCOUNT1` | |
| Personal codes in links, such as `?email=` or `?token=` | Remove that part | The rest of the link stays |

Keep the wording, spelling mistakes, amounts, brand names, domains and links as they are, because the modules check them.

Then:

- [ ] Run `python -m brand_eval.check_messages`. It finds only obvious cases.
- [ ] Read the whole message once more.
- [ ] Check that a link, once opened, can't show the creator's name. It will be opened in the sandbox.
- [ ] Leave the message out if the creator could still be recognised.

M5 looks up senders by address or handle. If a message belongs to a known offender, the published community record must use the same replacement, or the domain.
