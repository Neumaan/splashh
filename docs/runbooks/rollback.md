# Rollback runbook

Rollback is a revert commit (D151): `git revert <sha>` to `dev`, then a release
pull request to `main`. The same workflow redeploys the reverted tree. Do not
re-dispatch an old SHA and do not hand-edit generated migrations.

A contract migration (a dropped column) must have shipped in its own earlier
release after the app stopped using the column; if it did not, restore from
PITR per `restore.md` instead of reverting the migration.
