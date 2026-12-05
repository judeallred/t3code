# Fork issue tracking

Use Beads (`bd`) for work in this fork. Run `bd prime` for current workflow
instructions and `bd ready` to find available work. Update the relevant issue
while working and close it after verification.

This fork uses Dolt storage. Commit configuration with Git; synchronize issue
data separately with `bd dolt pull` before work and `bd dolt push` after work.
The configured remote is this fork's GitHub repository, not upstream.
On a new clone, run `bd init --non-interactive --skip-agents --prefix t3`.
