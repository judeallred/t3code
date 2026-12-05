# Maintaining the judeallred fork

## Reinstalling locally on macOS

After the first terminal installation, the thread header has a refresh icon
labeled **t3**, with the tooltip **Update T3**. Click it to pull the fork's `main`
and build in the background. T3 stays open. When the button changes to
**Restart T3**, click again to install and reopen. The app refuses to restart
while any local environment has running, queued, starting, preparing, or waiting
threads, including subagents. Remote servers keep running.

The checkout must be clean and on `main`. Its default location is `~/code/t3`;
set `T3CODE_FORK_REPO` in the desktop process environment to use another path.
Build failures leave the app running; diagnostics are under
`<checkout>/.t3/fork-update-*/build.log`. The installer waits for the desktop's
graceful shutdown before replacing the app, and reopens the previous app if
installation fails. The button still requires the local build toolchain.

Quit T3 Code and run this from a separate Terminal window:

```sh
cd ~/code/t3
pnpm exec vp run reinstall:desktop
```

This builds the current checkout, copies the new app beside the existing one,
backs up the old app, replaces it, and opens the replacement. It auto-detects a
single T3 app in `/Applications`; use `--app '/Applications/T3 Code (Alpha).app'`
to select a specific installation. It refuses to replace a running app.
The printed backup path can be used to restore the previous app after quitting
T3. Threads and settings in `~/.t3/userdata` are never copied, removed, or reset
by this command. The installed app may run normal database migrations on launch.
Local builds are unsigned and use the upstream build prerequisites described in
[Development](00_development.md#desktop-artifacts).

## Sync and issue tracking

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
