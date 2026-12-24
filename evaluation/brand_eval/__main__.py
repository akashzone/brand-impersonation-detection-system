"""python -m brand_eval --fpr-cap 0.10"""

import argparse
import hashlib
import json
from importlib.metadata import version
from pathlib import Path

from .data import to_dataset
from .experiment import evaluate
from .figures import draw_ablation, draw_duration, draw_roc
from .metrics import kappa
from .report import write_report

HERE = Path(__file__).resolve().parent.parent
TARGET_SIZE = 100


def to_binary(label):
    return label if label in ("GENUINE", "EXCLUDED") else "SCAM"


def main(arguments=None):
    parser = argparse.ArgumentParser(prog="brand_eval", description="Evaluates the risk score.")
    parser.add_argument("--input", type=Path, default=HERE / "data" / "scores.json")
    parser.add_argument("--output", type=Path, default=HERE / "results")
    parser.add_argument(
        "--fpr-cap",
        type=float,
        required=True,
        help="highest false-positive rate for tuning, agreed before the data was collected",
    )
    parser.add_argument("--repeats", type=int, default=20)
    parser.add_argument("--folds", type=int, default=5)
    options = parser.parse_args(arguments)
    if not 0 <= options.fpr_cap < 1:
        parser.error("--fpr-cap must be at least 0 and below 1")

    content = options.input.read_bytes()
    export = json.loads(content)
    messages = export["messages"]
    real = [m for m in messages if m["origin"] == "REAL"]
    note = "INVENTED DATA" if export.get("isInvented") else None

    warnings = []
    if note:
        warnings.append("Invented data: these numbers say nothing about the system.")
    if len(real) < TARGET_SIZE:
        warnings.append(f"Only {len(real)} real messages. The target is 100 to 150.")
    if any(m["textOnlyScore"] is None for m in messages):
        warnings.append("B1 is missing, because it was not measured for every message.")

    options.output.mkdir(parents=True, exist_ok=True)
    results = {}
    sets = {"real": real} | ({"all": messages} if len(real) < len(messages) else {})
    for name, chosen in sets.items():
        data = to_dataset(chosen)
        result, held_out = evaluate(data, options.fpr_cap, options.repeats, options.folds)
        results[name] = result
        draw_roc(data, held_out, options.output / f"{name}-roc.png", note)
        draw_ablation(result["methods"], options.output / f"{name}-ablation.png", note)
        milliseconds = result["costs"]["milliseconds"]
        draw_duration(milliseconds, options.output / f"{name}-duration.png", note)

    pairs = [tuple(pair) for pair in export["labelPairs"]]
    everything = {
        "warnings": warnings,
        "settings": {
            "fpr_cap": options.fpr_cap,
            "repeats": options.repeats,
            "folds": options.folds,
            "input_sha256": hashlib.sha256(content).hexdigest(),
            "versions": {p: version(p) for p in ("numpy", "scipy", "scikit-learn")},
        },
        "excluded": export["excluded"],
        "agreement": pairs
        and {
            "messages": len(pairs),
            "kappa": kappa(pairs),
            "kappa_scam_or_genuine": kappa([(to_binary(a), to_binary(b)) for a, b in pairs]),
        },
        "results": results,
    }
    text = json.dumps(everything, indent=2) + "\n"
    (options.output / "results.json").write_text(text, encoding="utf-8")
    (options.output / "report.md").write_text(write_report(everything), encoding="utf-8")
    print(f"Wrote {options.output / 'report.md'}")


if __name__ == "__main__":
    main()
