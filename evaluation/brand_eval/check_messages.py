"""Looks for personal data that was left in messages.jsonl.

python -m brand_eval.check_messages

Finds only obvious cases, so every message must still be read by a person.
"""

import json
import re
import sys
from pathlib import Path

FILE = Path(__file__).resolve().parent.parent / "data" / "messages.jsonl"
CHECKS = {
    # Replace the part before @ with sender1, person2 and so on.
    "email address": re.compile(r"(?<![\w.+-])(?!(?:sender|person)\d+@)[\w.+-]+@[\w-]+\.\w+", re.I),
    "phone number": re.compile(r"(?<![\w/])\+?\d(?:[\s().-]?\d){8,13}(?!\w)"),
    "social media handle": re.compile(r"(?<![\w.+-])@(?!(?:sender|person)\d+\b)[A-Za-z_][\w.]{2,}"),
}


def find_personal_data(message):
    text = f"{message.get('senderEmail', '')}\n{message['text']}"
    return [name for name, pattern in CHECKS.items() if pattern.search(text)]


def main(path=FILE):
    found = 0
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        message = json.loads(line)
        for problem in find_personal_data(message):
            found += 1
            print(f"{message['id']}: possible {problem}")
    print("Nothing obvious found. Read every message yourself as well." if not found else "")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
