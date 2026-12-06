# Working on Openow

## Branches and pull requests

- `main` is for releases only; `develop` is where work comes together.
- One branch per Jira task, from the latest `develop`:
  `feature/…`, `fix/…`, `chore/…` or `test/…`.
- The **first commit holds the tests only** (failing, or updated for the
  change). CI checks this.
- Open a pull request into `develop`; merge when CI is green. Branches are
  kept after merging.
- **Never force-push** `develop` or `main`, and never rewrite their history
  (no rebase, reset or amend of pushed commits). Fix mistakes with a new
  commit or a revert.

## If `git pull` on develop says the branches have diverged

That happens when `develop` on GitHub was rewritten (it happened once
after PR #87: the same files with new commit ids). First check that your
local `develop` has nothing of its own:

```sh
git fetch origin
git log --oneline origin/develop..develop      # your commits not on GitHub
git diff --stat develop origin/develop         # file differences
```

If both are empty, or the commits listed are only the old copies of ones
already on GitHub (same messages), point your branch at GitHub's:

```sh
git switch --detach origin/develop
git branch -f develop origin/develop
git switch develop
```

Your old commits stay reachable through `git reflog` for a while. If you
do have work of your own there, move it onto a new branch from
`origin/develop` (`git cherry-pick`) before resetting.

## Confirming actions (G2)

Use `useConfirm()` / `useUndo()` from `web/src/components/ui/confirm.tsx`:

- **Confirm** what moves money, affects another person, or can't be undone
  (show the amounts). Add `reasons` when the action affects someone else;
  the API must require and audit that reason too.
- **Type to confirm** (`typeToConfirm`) for what can never be undone.
- **Undo toast** for frequent, reversible actions (sold out, remove from cart).
- **Nothing** for safe actions. Too many dialogs teach people to tap "Yes"
  without reading.

## Windows

- Shell scripts must stay LF (`.gitattributes`). If a clone made before
  that rule has CRLF copies, refresh just those files:
  `git ls-files '*.sh' | xargs -I{} sh -c 'git show HEAD:{} > {}'`.
- If something on your machine already uses port 5432 (a local
  PostgreSQL), start the stack with another database port; see the README.

## Protecting develop and main (repository owner)

Only an admin of the repository can do this:

1. On GitHub: **Settings → Branches → Add branch ruleset** (or *Add rule*),
   target `develop` and `main`.
2. Turn **off** *Allow force pushes* and *Allow deletions*.
3. Optional: *Require a pull request before merging* and *Require status
   checks to pass* (the CI jobs), once the whole team works through pull
   requests.
