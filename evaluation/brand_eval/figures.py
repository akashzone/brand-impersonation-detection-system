"""The planned figures: ROC curves, ablation and duration."""

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from .scoring import MODULES

INK, SOFT, GRID = "#191919", "#666666", "#e7e7e7"
BLUE, ORANGE, AQUA, YELLOW = "#257de0", "#f47230", "#00b894", "#f2a600"
ROC_LINES = {
    "B4 tuned": ("B4 weighted", BLUE, "-"),
    "B1 text-only LLM": ("B1 text-only LLM", ORANGE, "--"),
    "B2 reputation only": ("B2 reputation only", AQUA, "-."),
    "B3 rules, matched": ("B3 rules", YELLOW, ":"),
}
NAMES = dict(M1="Text", M2="Reputation", M3="Domain", M4="Sandbox", M5="Community", Total="Total")

plt.rcParams.update(
    {
        "font.size": 10,
        "text.color": INK,
        "axes.labelcolor": SOFT,
        "axes.edgecolor": "#c2c2c2",
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.axisbelow": True,
        "axes.titlesize": 11,
        "axes.titlelocation": "left",
        "grid.color": GRID,
        "xtick.color": SOFT,
        "ytick.color": SOFT,
        "legend.frameon": False,
        "savefig.dpi": 200,
        "savefig.bbox": "tight",
    }
)


def save(figure, path, note):
    if note:
        figure.text(0.99, 0.99, note, ha="right", va="top", color="#dc3c3d", fontsize=9)
    figure.savefig(path)
    plt.close(figure)


def mean_curve(scores, is_scam, grid):
    """The ROC curve of each repetition, averaged."""
    curves = []
    for row in scores:
        limits = np.concatenate(([np.inf], np.unique(row)[::-1]))
        tpr = [(row[is_scam] >= limit).mean() for limit in limits]
        fpr = [(row[~is_scam] >= limit).mean() for limit in limits]
        curves.append(np.interp(grid, fpr, tpr))
    return np.mean(curves, axis=0)


def draw_roc(data, held_out, path, note):
    figure, axes = plt.subplots(figsize=(5.6, 5))
    grid = np.linspace(0, 1, 201)
    axes.plot([0, 1], [0, 1], color="#c2c2c2", linewidth=1)
    for name, (label, color, style) in ROC_LINES.items():
        if name in held_out.scores:
            curve = mean_curve(held_out.scores[name], data.is_scam, grid)
            axes.plot(grid, curve, color=color, linestyle=style, linewidth=2, label=label)
    axes.set(xlabel="False-positive rate", ylabel="Recall", xlim=(0, 1), ylim=(0, 1.02))
    axes.set_title("ROC on held-out messages")
    axes.grid(linewidth=0.8)
    axes.legend(loc="lower right")
    save(figure, path, note)


def draw_ablation(methods, path, note):
    figure, panels = plt.subplots(1, 3, figsize=(9, 3), sharey=True)
    rows = np.arange(len(MODULES))
    full = methods["B4 tuned"]
    kinds = (("same weights", BLUE, -0.19), ("re-tuned", ORANGE, 0.19))
    titles = (("recall", "Recall"), ("fpr", "False-positive rate"), ("auc", "AUC"))
    for axes, (key, title) in zip(panels, titles):
        for kind, color, shift in kinds:
            change = [methods[f"without {m}, {kind}"][key] - full[key] for m in MODULES]
            axes.barh(rows + shift, change, height=0.34, color=color, label=kind)
        axes.axvline(0, color="#c2c2c2", linewidth=1)
        axes.set_title(title)
        axes.grid(axis="x", linewidth=0.8)
        axes.locator_params(axis="x", nbins=4)
        axes.margins(x=0.1)
    panels[0].set_yticks(rows, [f"without {NAMES[m]}" for m in MODULES])
    panels[0].invert_yaxis()
    figure.supxlabel("Change compared with all modules", color=SOFT, fontsize=10)
    figure.tight_layout()
    figure.legend(*panels[0].get_legend_handles_labels(), loc="lower center", ncols=2,
                  bbox_to_anchor=(0.5, -0.1))
    save(figure, path, note)


def draw_duration(milliseconds, path, note):
    figure, axes = plt.subplots(figsize=(6.5, 3.4))
    names = list(milliseconds)
    rows = np.arange(len(names))
    for key, color, shift, label in (
        ("median", BLUE, -0.19, "Median"),
        ("p95", ORANGE, 0.19, "95th percentile"),
    ):
        seconds = [milliseconds[name][key] / 1000 for name in names]
        bars = axes.barh(rows + shift, seconds, height=0.34, color=color, label=label)
        axes.bar_label(bars, fmt="%.1f", padding=3, color=SOFT, fontsize=8)
    axes.set_yticks(rows, [NAMES[name] for name in names])
    axes.invert_yaxis()
    axes.set(xlabel="Seconds")
    axes.set_title("Duration of one analysis")
    axes.grid(axis="x", linewidth=0.8)
    axes.margins(x=0.1)
    axes.legend(loc="center left", bbox_to_anchor=(1, 0.5))
    save(figure, path, note)
