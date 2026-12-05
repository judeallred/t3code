# Maintaining the judeallred fork

`origin` is `judeallred/t3code`; `upstream` is `pingdotgg/t3code`.

Fork sync runs every six hours and can also be dispatched from GitHub Actions.
It creates a normal merge, runs `check:changed` against the pre-merge commit,
and pushes only after checks pass. Conflicts or failed checks leave remote
`main` untouched and appear as failed workflow runs. Resolve those locally,
run the checks, and push the resolution. Pushes racing the sync are rejected
normally; the next run retries against the latest main. No force pushes are used.

`FORK_SYNC_SSH_KEY` is a write deploy key scoped to this repository. It allows
syncing upstream workflow changes, which the default Actions token cannot do.
Rotate it by replacing the repository deploy key and matching Actions secret.

Fork CI runs the affected checks on standard GitHub runners. Inherited upstream
workflows are disabled in this fork's Actions settings: many require upstream's
private runners, deployment credentials, or release infrastructure. Those
settings do not change upstream's workflow files, keeping merges simpler.

Beads tracks fork work using Dolt data on this repository's remote. See
[the fork's Beads instructions](../../.beads/AGENTS.md) for initialization and sync.
