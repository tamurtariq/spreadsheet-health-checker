---
title: "How do you find and fix Excel formula errors?"
description: "Trace #DIV/0!, #REF!, #VALUE! and lookup errors to their inputs. Test a repair with zero, blank and valid values before copying it down a column."
pubDate: 2026-09-20
updatedDate: 2026-12-30
tags: ["excel", "formula-errors", "spreadsheet-validation", "data-quality"]
---

# How do you find and fix Excel formula errors?


Start with the first formula in the dependency chain that produces an error. Inspect its formula and the cells it reads, repair the source, then recalculate and check a dependent result. For a division error, try a valid divisor, zero and a blank before deciding what the spreadsheet should display.

## Where should you start when several cells show errors?

Make a working copy. In desktop Excel, look under **Formulas → Formula Auditing → Error Checking** for flagged cells. If the workbook uses manual calculation, press `F9` to recalculate. If several formulas share an input, inspect that input first. A single broken reference can explain an entire column of errors. [Microsoft's error-checking guide](https://support.microsoft.com/en-us/excel/detect-formula-errors-in-excel) describes the rules and how to enable background checking.

Try this on a blank sheet. Enter `120` in A2 for total minutes worked, `6` in B2 for completed tasks and `=A2/B2` in C2 for minutes per task. Put `=C2*2` in D2 to estimate the time for two more tasks.

| B2 input | C2 result | D2 result |
| --- | --- | --- |
| 6 tasks | 20 | 40 |
| 0 tasks | `#DIV/0!` | `#DIV/0!` |
| Empty cell | `#DIV/0!` | `#DIV/0!` |
| 4 tasks | 30 | 60 |

When B2 is zero, both formulas fail. Editing D2 would leave the underlying problem in C2. Entering a confirmed count of 4 in B2 restores both calculations without changing either formula.

## What does each Excel error tell you to check?

Use the error as a starting point. The next check should help distinguish plausible causes.

| Error | First check | Next action |
| --- | --- | --- |
| `#DIV/0!` | Is the divisor zero or missing? | Confirm the count or leave the rate unavailable. |
| `#REF!` | Does the formula contain an invalid reference? | Compare the affected reference with a known good version. |
| `#VALUE!` | Does an operation expect a number but receive incompatible text? | Inspect the source cell and its data type before converting anything. |
| `#NAME?` | Does Excel recognize the function or named range? | Verify the spelling and check whether the name exists. |
| `#N/A` | Can you find the exact lookup key in the source? | Check spaces, leading zeros and mismatched data types before treating the record as missing. |

For a deleted reference, use [Microsoft's guide to repairing #REF!](https://support.microsoft.com/en-us/excel/how-to-correct-a-ref-error) and [compare the workbook versions](https://tools.foviq.com/blog/comparing-spreadsheet-versions). For a lookup problem, [inspect the imported fields](https://tools.foviq.com/blog/data-quality-checks) first. Converting a product code to a number can remove a leading zero that the lookup needs.

## How should you handle missing and zero input values?

An empty task count can mean the team has yet to submit its figures. A confirmed zero means no tasks were completed. Neither case gives you a meaningful number of minutes per task. Showing a zero-minute rate would make both situations look unusually efficient.

If the report needs a readable status, add a separate status column. For this example, enter the following in E2.

```text
=IF(ISBLANK(B2),"Awaiting count",IF(B2=0,"No completed tasks","Count entered"))
```

This check assumes B2 is a valid numeric task count or a truly empty input cell. A formula returning an empty string needs its own rule. Keep the original calculation visible while investigating. [Microsoft explains why a broad IFERROR wrapper](https://support.microsoft.com/en-us/excel/how-to-correct-a-div-0-error) can also hide unrelated errors.

Finish by restoring the confirmed count, recalculating and checking C2 and D2 against the table. In a larger workbook, inspect at least one other affected row before copying a repair across the column. A workbook can show no warnings and still use the wrong formula.
