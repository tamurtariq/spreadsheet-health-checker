---
title: "How do you test a change to coding agent instructions?"
description: "Compare old and new coding agent instructions on the same tasks. Use PatchTrial to spot regressions, missing controls and fixes that only work on familiar cases."
pubDate: 2026-12-30
tags: ["coding agents", "testing", "PatchTrial"]
author: "Tamur Tariq"
---

Run the old and new instructions on the same tasks and score both versions with the same checks. Include a task the agent already handles well and a failure the person writing the instructions hasn’t seen. Before adopting the edit, check what improved, what broke and which results are missing.

## What would you need to reproduce the failure?

Suppose a coding agent leaves this summary on a pull request.

> `test_parse_count` failed because the input was blank.

Was the input an empty string (`""`) or a single space (`" "`)? If the parser treats them differently, the person fixing the bug has to reopen the log to find out.

Try adding one sentence to the agent’s instructions.

> When summarizing a failed test, include the test name and quote the exact input, preserving whitespace.

This time the agent reports that `test_parse_count` failed on `" "`. You can see exactly what to pass to the parser. Would you keep that instruction for every test summary?

Give a teammate the summary without the log. Can they name the test and reconstruct the input exactly? Use that as the pass condition for three reports.

| Report | Why include it? |
| --- | --- |
| The single-space failure | Check whether the edit solves the original problem. |
| A report the agent already summarizes correctly | Keep this as a control. Both versions should pass. |
| An unseen report with the input in a different part of the log | Ask a teammate to reserve this one as a holdout before you edit the instructions. |

Settle on the cases and scoring rule before you run either version. Keep the model version, tools, environment and budget the same. If the answers vary between runs, repeat both versions and keep the results, including the misses.

## Why does the PatchTrial demo exit with code 1?

The demo fixes a known failure and still returns `hold`. Both cases were familiar to the person who designed the fix. Neither tells you how the change fares on an unseen case.

Tamur Tariq, the author of this guide, maintains [PatchTrial](https://github.com/tamurtariq/patchtrial). The demo uses a scripted example to explain the decision rules. It runs offline and gives no independent measure of a coding agent’s performance.

To try it, open PowerShell in the root of a trusted [v0.1.0a1 checkout](https://github.com/tamurtariq/patchtrial/tree/v0.1.0a1) with Python 3.11 or later.

```powershell
python -B -m patchtrial demo
Write-Output "exit=$LASTEXITCODE"
```

The [demo command](https://github.com/tamurtariq/patchtrial/blob/v0.1.0a1/patchtrial/__main__.py) reads a saved report from a [two-server experiment](https://github.com/tamurtariq/patchtrial/blob/v0.1.0a1/docs/experiment.md). Both servers answered with HTTP 200. The original check always reached the blue build, even when it was supposed to reach green. Using each checkout’s own port fixed that.

| Build requested | Original check reached | Revised check reached |
| --- | --- | --- |
| Blue | Blue | Blue |
| Green | Blue | Green |

That’s why `green` appears in `wins` and `regressions` is empty. The clue to the exit code is in `missing`, which lists `held-out win`.

In a CI job, read the decision before assigning the next step. Both `demo` and `judge` exit with code 1 for `hold` and `reject`. Here, the next step is to collect more evidence. If blue had stopped working, you’d have a regression to investigate.

## What would move the change to review?

Suppose the old instruction misses the exact input on the unseen report and the new one preserves it. That’s the holdout win. If the control passes both times, every result is complete and the new instruction causes no regressions or unsafe outcomes, PatchTrial returns `review`.

Run the [decision tests](https://github.com/tamurtariq/patchtrial/blob/v0.1.0a1/test_patchtrial.py) from the same checkout.

```powershell
python -B -m unittest -v test_patchtrial.GateTests
Write-Output "exit=$LASTEXITCODE"
```

All ten tests passed with exit code 0 on Python 3.14.4, matching the earlier run on Python 3.12.16. Two tests are worth reading side by side. One keeps the holdout win but breaks the control. The expected decision is `reject`. The other adds a blocked observation to an otherwise successful comparison. That puts the change on `hold`.

Have someone check each summary against the original log. If a run never finished, record that observation as `blocked`. Compare the final report with your original case list, too. The [judge](https://github.com/tamurtariq/patchtrial/blob/v0.1.0a1/patchtrial/__init__.py) can flag a blocked result, but it can’t tell you that a whole row disappeared.

A `review` decision leaves the choice with the maintainer. If you use the unseen report to refine the wording, put it with the familiar examples and ask your teammate for a fresh one.
