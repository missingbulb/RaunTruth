"""The figures of waits.py groups and blocks (req/checks/test-waits): a histogram of each group's test durations beside
the split of its time by kind, and each kind's time by its heaviest blocks."""
import statistics

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt

TXT, TXT2, GRID, BLUE = '#191919', '#666666', '#e6e6e6', '#257de0'
# the kinds folded to five, so a group's split reads at a glance
FOLD = {'start': 'load & start', 'load': 'load & start', 'actions': 'page actions & calls', 'page calls': 'page actions & calls',
        'page work': 'page work & waits', 'debounce': 'page work & waits', 'sleep': 'page work & waits', 'poll': 'page work & waits',
        'unavoidable': 'page work & waits', 'frames': 'page work & waits', 'page waits': 'page work & waits',
        'driver steps': 'driver steps', 'python': 'python (pytest, no browser)'}
PARTS = ['load & start', 'page actions & calls', 'page work & waits', 'driver steps', 'python (pytest, no browser)']
COLOURS = dict(zip(PARTS, ['#257de0', '#f47230', '#00b894', '#f2a600', '#b4b4b4']))
EDGES = [0.005 * 2 ** i for i in range(16)] + [400]


def _bare(ax):
    for side in ('top', 'right'):
        ax.spines[side].set_visible(False)
    ax.spines['left'].set_color(GRID)
    ax.spines['bottom'].set_color(GRID)
    ax.tick_params(colors=TXT2, labelsize=8.5)
    ax.set_axisbelow(True)


def groups_figure(g, title, out):
    names = sorted(g, key=lambda k: -g[k]['seconds'])
    total = sum(v['seconds'] for v in g.values())
    fig, axes = plt.subplots(len(names), 2, figsize=(13, 2.15 * len(names)), dpi=110,
                             gridspec_kw={'width_ratios': [3.2, 1.25], 'hspace': 0.95, 'wspace': 0.08})
    for (ax, bx), name in zip(axes, names):
        v = g[name]
        ax.hist(v['durations'], bins=EDGES, color=BLUE, edgecolor='white', linewidth=1.5)
        ax.set_xscale('log')
        ax.set_xlim(0.005, 400)
        ax.set_xticks([0.01, 0.1, 1, 10, 60, 300])
        ax.set_xticklabels(['10 ms', '100 ms', '1 s', '10 s', '1 min', '5 min'])
        ax.yaxis.grid(True, color=GRID)
        _bare(ax)
        ax.set_ylabel('tests', color=TXT2)
        if v['median'] >= 0.005:
            ax.axvline(v['median'], color=TXT, linewidth=1, linestyle=(0, (3, 2)))
        ax.set_title(name, loc='left', color=TXT, fontsize=11.5, weight='bold', pad=18)
        med = f"{v['median']:.1f} s (dashed)" if v['median'] >= 0.005 else 'under 5 ms'
        quick = f" ({v['quick']} under 5 ms, not drawn)" if v['quick'] else ''
        ax.text(0, 1.04, f"{v['tests']} tests{quick} · {v['seconds']:,.0f} s summed ({v['seconds'] / total:.0%} of all) · "
                f"median {med} · slowest {v['slowest']:.0f} s", transform=ax.transAxes, color=TXT2, fontsize=9)
        parts = {p: 0.0 for p in PARTS}
        for k, s in v['kinds'].items():
            parts[FOLD[k]] += s
        whole, left = sum(parts.values()) or 1, 0
        for p in PARTS:
            w = parts[p] / whole
            if w > 0:
                bx.barh(0, w, left=left, color=COLOURS[p], edgecolor='white', linewidth=2, height=0.5)
                if w >= 0.09:
                    bx.text(left + w / 2, 0, f'{w:.0%}', ha='center', va='center', fontsize=9, color=TXT)
                left += w
        bx.set_xlim(0, 1)
        bx.set_ylim(-0.6, 0.6)
        bx.axis('off')
        bx.set_title('where its time goes', loc='left', color=TXT2, fontsize=9, pad=2)
    fig.legend([plt.Rectangle((0, 0), 1, 1, color=COLOURS[p]) for p in PARTS], PARTS, loc='upper right', frameon=False,
               bbox_to_anchor=(0.99, 1.0), fontsize=9)
    fig.suptitle(title, x=0.01, y=1.0, ha='left', fontsize=13.5, weight='bold', color=TXT)
    fig.text(0.01, -0.01, 'Bins double in width. pytest gives no duration under 5 ms: those tests are counted, not drawn. '
             'A parametrized case is a test of its own.', color=TXT2, fontsize=8.5)
    fig.savefig(out, bbox_inches='tight', facecolor='white')


def blocks_figure(b, title, out, top=8):
    kinds = sorted(b, key=lambda k: -sum(s for _, s, _ in b[k]))
    panels = []
    for k in kinds:
        rows = b[k][:top]
        rest = b[k][top:]
        if rest:
            rows = rows + [(f'{len(rest)} other sites', sum(s for _, s, _ in rest), max(n for *_, n in rest))]
        panels.append((f'{k} — {sum(s for _, s, _ in b[k]):,.0f} s', rows))
    biggest = max(s for _, rows in panels for _, s, _ in rows)
    fig, axes = plt.subplots(len(panels), 1, figsize=(12, sum(len(r) for _, r in panels) * 0.33 + len(panels) * 0.9), dpi=110,
                             gridspec_kw={'height_ratios': [len(r) for _, r in panels], 'hspace': 0.8})
    for ax, (name, rows) in zip(axes if len(panels) > 1 else [axes], panels):
        y = list(range(len(rows)))
        ax.barh(y, [s for _, s, _ in rows], color=BLUE, height=0.62)
        ax.set_yticks(y)
        ax.set_yticklabels([r[0][:90] for r in rows], fontsize=8.5)
        ax.invert_yaxis()
        for i, (_, s, n) in enumerate(rows):
            ax.text(s + biggest * 0.008, i, f'{s:,.0f} s · {n} tests', va='center', fontsize=8, color=TXT2)
        ax.set_xlim(0, biggest * 1.2)
        ax.xaxis.grid(True, color=GRID)
        _bare(ax)
        ax.set_title(name, loc='left', fontsize=11, weight='bold', color=TXT)
    fig.subplots_adjust(top=0.97)
    fig.text(0.0, 0.99, title, ha='left', fontsize=13, weight='bold', color=TXT)
    fig.text(0.0, 0.003, "Seconds summed over the tests' drivers. Waits nest calls and a busy machine stretches every block; "
             'two blocks can overlap in time (a call made alongside a load).', fontsize=8.5, color=TXT2)
    fig.savefig(out, bbox_inches='tight', facecolor='white')
