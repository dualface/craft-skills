# Example: `craft-copy` Audit Report

```markdown
Verdict: NEEDS DECISION

## Summary
Found 2 High issues (double-negative cancellation dialog and conflicting destructive verbs `Delete`/`Remove`/`Clear`) and 3 Medium issues (weak scent tab label, dead-end error string, bare empty state).

## Project Verb Glossary (Extracted)
| Canonical Verb | Exact Meaning | Conflicting Variants Found |
| --- | --- | --- |
| `Delete` | Permanently destroy a workspace or API key | `Remove` (`ApiKeysPage.tsx:74`), `Purge` (`DangerZone.tsx:31`) |
| `Remove` | Unlink a member from a team (account remains) | `Delete` (`TeamMembers.tsx:88`) |
| `Clear` | Empty active search/filter criteria | None |
| `Discard` | Drop unsaved draft edits | `Cancel` (`EditorLeaveModal.tsx:22`) |

## Findings & Rewrites
| ID | Sev | Rule | Location | Current Copy | Problem | Suggested Rewrite |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | High | `VF` | `BillingModal.tsx:41` | `Cancel` / `OK` | Prompt asks "Cancel Pro plan?" — users cannot tell which button cancels the plan vs closes the dialog | `Keep Pro plan` / `Cancel Pro plan` |
| P2 | High | `OV` | `TeamMembers.tsx:88` | `Delete member` | Unlinks member from team without deleting their account; `Delete` signals permanent destruction | `Remove member` |
| P3 | High | `MC` | `BillingModal.tsx:36` | *(missing)* | No explanation of when access ends or whether a prorated charge applies | Add microcopy: `Access stays active until May 31. You will not be billed again.` |
| P4 | Medium | `MC` | `ApiKeysPage.tsx:112` | `Operation failed` | Raw dead-end error gives no cause or recovery step | `Could not create API key: key name already exists. Choose a different name and try again.` |
| P5 | Medium | `FL` | `Sidebar.tsx:64` | `Other` | Zero information scent; hides billing, audit logs, and webhooks | Split or rename: `Billing & Webhooks` |
| P6 | Medium | `MC` | `ProjectsList.tsx:29` | `No data` | Bare empty state misses onboarding opportunity | `No projects yet. Create a project to track deployments.` + CTA `Create project` |

## Layout Replacements (`LE`)
- `SettingsTheme.tsx:52-61` — 4-line paragraph explaining how "Compact" vs "Comfortable" density changes row spacing. Replace prose with two miniature row-preview cards (`Compact` / `Comfortable`).

## Coverage & Verification
- **Inspected:** `src/pages/ApiKeysPage.tsx`, `src/pages/TeamMembers.tsx`, `src/pages/ProjectsList.tsx`, `src/components/BillingModal.tsx`, `src/components/Sidebar.tsx`, `src/pages/SettingsTheme.tsx`.
- **Copy Languages:** `en-US`.
- **Excluded:** Internal logger strings, unit test fixtures, third-party Stripe error payloads.
```
