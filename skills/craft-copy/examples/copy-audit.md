# Example: `craft-copy` Audit Report

```markdown
Verdict: FAIL

## Summary
Found 3 High issues (double-negative cancellation dialog, destructive verb mismatch `Delete`/`Remove`, missing billing disclosure) and 4 Medium issues (weak scent tab label, dead-end error, bare empty state, prose helper wall).

## Project Verb Glossary (Extracted)
| Canonical Verb | Exact Meaning | Conflicting Variants Found |
| --- | --- | --- |
| `Delete` | Permanently destroy a workspace or API key | `Remove` (`ApiKeysPage.tsx:74`) |
| `Remove` | Unlink a member from a team (account survives) | `Delete` (`TeamMembers.tsx:88`) |
| `Clear` | Empty active search/filter criteria | None |
| `Discard` | Drop unsaved draft edits | None |

## Findings & Rewrites
| ID | Sev | Rule | Location | Current Copy | Problem | Suggested Rewrite / Layout Fix |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | High | `VF` | `BillingModal.tsx:41` | `Cancel` / `OK` | Prompt asks "Cancel Pro plan?" — users cannot tell which button cancels the plan vs closes the modal | `Keep Pro plan` / `Cancel Pro plan` |
| P2 | High | `OV` | `TeamMembers.tsx:88`, `ApiKeysPage.tsx:74` | `Delete member` / `Remove API key` | Inverted destructive verbs: removing a team member does not delete their account, while removing an API key permanently destroys it | `Remove member` (`TeamMembers.tsx:88`) / `Delete API key` (`ApiKeysPage.tsx:74`) |
| P3 | High | `MC` | `BillingModal.tsx:36` | `*(missing)*` (below `Cancel Pro plan` CTA) | No disclosure of when access ends or whether another charge applies | Add microcopy: `Access stays active until May 31. You will not be billed again.` |
| P4 | Medium | `MC` | `ApiKeysPage.tsx:112` | `Operation failed` | Secondary settings flow dead-end error gives no cause or recovery step (verified not concatenated with `err` at caller) | `Could not create API key: key name already exists. Choose another name and try again.` |
| P5 | Medium | `FL` | `Sidebar.tsx:64` | `Other` | Zero information scent; hides billing, audit logs, and webhooks | Rename or split: `Billing & Webhooks` |
| P6 | Medium | `MC` | `ProjectsList.tsx:29` | `No data` | Bare primary empty state misses onboarding value and CTA | `No projects yet. Create a project to track deployments.` + CTA `Create project` |
| P7 | Medium | `LE` | `SettingsTheme.tsx:52-61` | `Compact mode reduces vertical row padding from 16px to 8px so power users can view more tasks...` (42 words) | 4-line paragraph explains visual density in prose | Replace with two miniature row-preview cards (`Compact` / `Comfortable`) |

## Coverage & Verification
- **Inspected:** `src/pages/ApiKeysPage.tsx`, `src/pages/TeamMembers.tsx`, `src/pages/ProjectsList.tsx`, `src/components/BillingModal.tsx`, `src/components/Sidebar.tsx`, `src/pages/SettingsTheme.tsx`.
- **Copy Languages:** `en-US`.
- **Excluded:** Internal logger strings, unit test fixtures, LLM prompt templates, third-party Stripe error payloads.
```
