# Kairoops

**At 09:00, sending 65 units was consistent with the records. At 10:30, the same decision looked wrong.**

by [XoniAdemi](https://github.com/XoniAdemi) · MIT

A stock count arrived late. So did a backdated reserve change. The morning dispatcher had seen neither. A report run after lunch quietly used both.

Open **index.html** in a modern browser. Inspect SO-251 and SO-252. They share the same corrections. The reason they change is different.

## The morning shift

At dispatch the system showed 100 units and a reserve of 20. Sending 65 leaves 35. Later the business records a corrected stock level of 90 and a reserve of 30, both effective before dispatch.

- With just the new count, 25 remain against a reserve of 20. Send.
- With just the new rule, 35 remain against a reserve of 30. Send.
- With both, 25 remain against a reserve of 30. Hold.

SO-252 is larger. Either correction on its own changes its result. For SO-253 the recorded action already differed from the rule at dispatch. Check for an override or missing context.

## Bring an order history

Use one file per inventory pool, SKU and decision rule. Start with [the example](examples/demo.json). Use **Open JSON**, or edit the data directly in the page.

- `stock` and `reserve` contain absolute levels. Each entry has an `effective` timestamp when the value began to apply, a `recorded` timestamp when it became visible to dispatch and a nonnegative integer `value`. Preserve older versions. Duplicate timestamp pairs within a stream are rejected.
- `orders` each have a unique `id`, a decision time `at`, a positive integer `units` and an `actual` action of `send` or `hold`. All quantities are at most one billion. Use absolute stock net of earlier commitments. The replay does not deduct orders from other snapshots.
- `asOf` is the review cutoff, at or after all orders. Use UTC to whole seconds in the form `2026-12-20T09:00:00Z`. Both time comparisons include equality. Avoid tied timestamps if you cannot establish the order of events.
- Up to 50,000 versions per stream and 20,000 orders, subject to the file limit.

The rule sends when stock minus requested units is at least the reserve. For each decision the replay considers only entries effective by the order time. Their recorded times must also be at or before the knowledge cutoff, first dispatch, then review. The latest effective time wins, with the latest visible recording breaking ties. A later correction to an older effective time cannot supersede a newer effective time.

## Reading the evidence

Each JSON result includes the four outcomes and exact source versions. `stockOnly` and `reserveOnly` replace just one input. `both_required` and `either_sufficient` describe the two cases above. `stock` and `reserve` identify a single sufficient change. `offsetting` flags a stable final outcome hiding an intermediate flip. `stable` means all outcomes agree. Missing historical evidence yields `incomplete` and an unknown result wherever required.

Summary counts can overlap. `changed` compares the two complete rule outputs. `mismatch` compares the action with the rule at dispatch. `hindsightOnly` counts actions matching the old rule that would differ after correction. Incomplete cases are excluded from those three counts.

A sweep over effective time and a Fenwick tree indexed by recording time answer historical queries in logarithmic time after sorting. Tests compare the chosen versions for 10,000 synthetic decisions with independent scans of each history.

## Limits

Use a trustworthy visibility timestamp. Ingestion time alone might precede publication to an operator's screen. A missing event cannot be reconstructed from a current snapshot. This is a replay of one explicit rule, not evidence of what someone personally saw, why they acted or whether their judgement was correct.

The name borrows [Kairos](https://www.theoi.com/Daimon/Kairos.html), the Greek figure of opportunity. The “oops” belongs to the retrospective report.

## Run locally

The browser version is self-contained. Open the extracted `index.html` in a browser that allows local scripts. No server or installation is required. For batch use, run these commands from this project's directory with Node.js 22 or newer.

```sh
node cli.js examples/demo.json
node cli.js - < examples/demo.json
node --test
node build.js
```

The CLI writes a JSON report to stdout. Exit 0 means the analysis completed, including cases with operational problems. Inspect the report before taking action. Exit 2 indicates an input or execution error. Treat any other nonzero status as failure.

Use UTF-8 JSON up to 4 MB with unique property names. The native JSON parser keeps the last repeated property. Reject duplicate keys upstream if your source can emit them. IDs are case-sensitive, 1–64 characters, starting with an ASCII letter or digit. Internal spaces, dots, underscores, colons, slashes and hyphens are allowed. Avoid trailing spaces.

The tools run locally and make no network requests. Reports may include input identifiers and operational details. Keep real files in a protected location outside the repository. The page holds edits in memory. Save your input before resetting or closing.

`engine.js` contains the calculation used by both interfaces. Edit `view.js`, `app.js` or `shell.html` for interface changes. Run `node build.js` to regenerate the standalone page. The workflow checks that it matches the source. Tests use a simulated document for script behaviour. The browser checklist is in [CHECKS.md](CHECKS.md).
