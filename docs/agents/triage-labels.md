# Triage Labels

The skills speak in terms of canonical triage roles. This file maps those roles to the actual label strings used in this repo's issue tracker.

This repo uses a local-markdown tracker, so "label" means a line in the issue file rather than a tracker label. Every triaged issue carries exactly one category role and one state role.

## State roles — `Status:` line

| Role in mattpocock/skills | Label in our tracker | Meaning                                    |
| ------------------------- | -------------------- | ------------------------------------------ |
| `needs-triage`            | `needs-triage`       | Maintainer needs to evaluate this issue    |
| `needs-info`              | `needs-info`         | Waiting on reporter for more information   |
| `ready-for-agent`         | `ready-for-agent`    | Fully specified, ready for an AFK agent    |
| `ready-for-human`         | `ready-for-human`    | Requires human implementation              |
| `wontfix`                 | `wontfix`            | Will not be actioned                       |
| `closed`                  | `closed`             | Work complete; a closure record is written |

## Category roles — `Category:` line

| Role in mattpocock/skills | Label in our tracker | Meaning                    |
| ------------------------- | -------------------- | -------------------------- |
| `bug`                     | `bug`                | Something is broken        |
| `enhancement`             | `enhancement`        | New feature or improvement |

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding string from these tables and write it as `Status: <string>` or `Category: <string>` near the top of the issue file.

Edit the "Label in our tracker" column to match whatever vocabulary you actually use.
