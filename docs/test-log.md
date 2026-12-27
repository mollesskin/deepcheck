# Test log before the pre-defence

Test cases: `tests/test-cases.md`. Write what really happened, including failures.

| Date | Who | What | Device and browser | Result | Fixed in |
|---|---|---|---|---|---|
| 2026-12-27 | Moldir | TC-01, valid JPG | Mac, Chrome | Pass: accepted | - |
| 2026-12-27 | Moldir | TC-03, unsupported file | Mac, Chrome | Pass: rejected | - |
| 2026-12-27 | Moldir | TC-06, real photo | Mac, Chrome | Pass: called real | - |
| 2026-12-27 | Moldir | TC-07, AI picture | Mac, Chrome | Pass: called AI | - |
| 2026-12-27 | Moldir | Website link | Mac, Chrome | First failed: could not open the page. Then pass | Python certificates installed on the Mac |
| 2026-12-27 | Moldir | Video, 10 to 30 seconds | Mac, Chrome | Pass: got a verdict | - |
| - | - | Page on a phone | - | Not tested yet | - |

## Known limits

- The page was not tested on a phone yet.
