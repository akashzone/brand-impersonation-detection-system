"""Writes the results as a readable report."""

MAIN = (
    "B1 text-only LLM",
    "B2 reputation only",
    "B3 any rule",
    "B3 rules, matched",
    "B4 initial weights",
    "B4 tuned",
    "B4 tuned + M5",
    "B4 tuned, only HIGH_RISK",
)


def share(value, interval=None):
    if value is None:
        return "–"
    text = f"{value:.3f}"
    return f"{text} ({interval[0]:.3f} to {interval[1]:.3f})" if interval else text


def p_value(p):
    return "< 0.001" if p < 0.001 else f"{p:.3f}"


def in_percent(weights):
    return ", ".join(f"{module} {weight:g}%" for module, weight in weights.items())


def table(head, rows):
    lines = [head, ["---"] * len(head), *rows]
    return "\n".join("| " + " | ".join(map(str, line)) + " |" for line in lines)


def section(name, title, result):
    methods, weights = result["methods"], result["tuned_weights"]
    missed, known = result["missed_by_reputation"], result["repeat_offenders"]
    parts = [f"## {title}", ""]
    parts.append(table(["Label", "Messages"], result["messages"].items()))

    parts += ["", "### Methods on held-out messages", ""]
    parts.append(
        table(
            ["Method", "Recall (95% CI)", "False-positive rate (95% CI)", "Precision", "F1", "AUC (95% CI)"],
            [
                [
                    key,
                    share(m["recall"], m["recall_ci"]),
                    share(m["fpr"], m["fpr_ci"]),
                    share(m["precision"]),
                    share(m["f1"]),
                    share(m.get("auc"), m.get("auc_ci")),
                ]
                for key in MAIN
                if (m := methods.get(key))
            ],
        )
    )
    parts += [
        "",
        "B1 and B3 use the threshold that matches the training false-positive rate of B4. "
        "A message counts as flagged from CAUTION upwards, except in the last row.",
        "",
        f"Share of scams that end up as UNVERIFIED (B4 tuned): {share(methods['B4 tuned']['fnr'])}.",
        "",
        "Mean confusion matrix of B4 tuned: "
        + ", ".join(f"{k.upper()} {v:.1f}" for k, v in methods["B4 tuned"]["confusion"].items())
        + ".",
        "",
        "### B4 tuned compared with the other methods",
        "",
        table(
            ["Compared with", "Recall difference (95% CI)", "FPR difference (95% CI)", "McNemar p"],
            [
                [
                    key,
                    share(c["recall"]["difference"], c["recall"]["ci"]),
                    share(c["fpr"]["difference"], c["fpr"]["ci"]),
                    p_value(c['mcnemar']['p']),
                ]
                for key in MAIN[:-1]
                if (c := result["comparisons"].get(key))
            ],
        ),
        "",
        "The p-values are descriptive, because several comparisons are made.",
        "",
        "### Weights",
        "",
        f"Chosen most often: {in_percent(weights['most_common'])} (in {weights['chosen_in']} of "
        f"{weights['folds']} training parts). Median: {in_percent(weights['median'])}.",
    ]
    if weights["folds_above_cap"]:
        parts += [
            "",
            f"**In {weights['folds_above_cap']} training parts no weights kept the "
            "false-positive cap.** The lowest possible rate was used there.",
        ]

    parts += [
        "",
        "### Ablation",
        "",
        table(
            ["Removed", "Recall", "False-positive rate", "AUC"],
            [
                [key.removeprefix("without "), share(m["recall"]), share(m["fpr"]), share(m["auc"])]
                for key, m in methods.items()
                if key.startswith("without")
            ],
        ),
        "",
        f"![ROC curves]({name}-roc.png)",
        "",
        f"![Ablation]({name}-ablation.png)",
        "",
        "### Scams that the reputation services missed (RQ3)",
        "",
        f"{missed['scams_with_link']} scams contain a link. {missed['not_fully_checked']} of them "
        f"are left out, because a service did not answer. The services missed {missed['missed']}.",
    ]
    if missed["missed"]:
        parts += [
            "",
            table(
                ["Found by", "Scams", "Share (95% CI)"],
                [
                    [label, x["caught"], share(x["caught"] / missed["missed"], x["ci"])]
                    for label, x in (
                        ("Domain younger than 90 days", missed["young_domain"]),
                        ("Sandbox", missed["sandbox"]),
                        ("Either", missed["either"]),
                    )
                ],
            ),
        ]
    parts += ["", "### Known offenders (RQ4)", ""]
    if known["messages"]:
        parts.append(
            f"{known['messages']} scams involve someone with a published report. Recall on these: "
            f"{share(known['recall'])} without and {share(known['recall_with_m5'])} with M5."
        )
    else:
        parts.append("No scam involves someone with a published report.")

    costs = result["costs"]
    parts += [
        "",
        "### Duration and requests",
        "",
        table(
            ["Step", "Median (s)", "95th percentile (s)"],
            [
                [step, f"{t['median'] / 1000:.2f}", f"{t['p95'] / 1000:.2f}"]
                for step, t in costs["milliseconds"].items()
            ],
        ),
        "",
        f"![Duration]({name}-duration.png)",
    ]
    if costs["requests"]:
        parts += [
            "",
            table(
                ["Service", "Mean requests per message", "Highest"],
                [[s, f"{r['mean']:.1f}", r["max"]] for s, r in costs["requests"].items()],
            ),
        ]
    parts += [
        "",
        "### Status of the modules",
        "",
        table(
            ["Module", "Statuses"],
            [
                [module, ", ".join(f"{k} {v}" for k, v in counts.items())]
                for module, counts in result["statuses"].items()
            ],
        ),
        "",
    ]
    return "\n".join(parts)


def write_report(results):
    settings = results["settings"]
    agreement = results["agreement"]
    lines = ["# Evaluation results", ""]
    lines += [f"> **{warning}**\n" for warning in results["warnings"]]
    lines += [
        f"Cross-validation with {settings['folds']} folds, repeated {settings['repeats']} times. "
        f"False-positive cap for tuning: {settings['fpr_cap']}. "
        f"Input: `{settings['input_sha256'][:16]}`.",
        "",
        f"Messages excluded because their truth is unknown: {results['excluded']}.",
        "",
    ]
    if agreement:
        lines += [
            f"Agreement of the two people who labelled ({agreement['messages']} messages): "
            f"kappa {agreement['kappa']:.2f} for the categories and "
            f"{agreement['kappa_scam_or_genuine']:.2f} for scam or genuine.",
            "",
        ]
    titles = {"real": "Real messages only", "all": "Real and synthetic messages"}
    for name, result in results["results"].items():
        lines.append(section(name, titles[name], result))
    return "\n".join(lines)
