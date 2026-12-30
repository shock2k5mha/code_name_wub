---
name: ready-to-go
description: >-
  Prepare the Project Infinity workspace: fetch the latest GitHub changes,
  open the Unity project, and start the local web server on localhost:3000.
  Use when the user asks to set up, boot, start, or get the programs ready.
---

# Ready to go

Get the machine ready for Unity and web work. Do the checks in order. Leave anything already running alone.

## 1. Latest GitHub changes

From the repository root:

1. Run `git status -sb` and `git fetch origin`.
2. If tracked files have local edits, do not reset, stash, or discard them. Report the edits and continue with the rest of the setup.
3. Fast-forward the current branch from its upstream with `git pull --ff-only` when that upstream exists and the pull can fast-forward.
4. The repository default branch is `cursor/universus-card-hub`. If that branch is checked out in another worktree, do not check it out here. Bring its commits in with a fast-forward or merge only when the current branch can take them without overwriting local edits.
5. Report the branch and the latest commit. Do not commit, push, or change branches unless the user asked.

## 2. Local web server

The web app lives in `web/`.

1. Check `http://127.0.0.1:3000`. If it already returns a response, leave that server running.
2. Otherwise, from `web/`, start `npm run dev` in the background.
3. If the first start stops on the Next.js security upgrade notice, run `npm run dev` once more. Do not run the upgrade unless the user asked.
4. If `web/node_modules` is missing, run `npm install` in `web/` before starting the server.
5. Confirm `http://127.0.0.1:3000` responds. The decks page is `http://localhost:3000/decks`.

## 3. Unity project

The Unity project is `My project/`. The editor for this machine is:

`C:\Program Files\Unity\Hub\Editor\6000.4.11f1\Editor\Unity.exe`

1. If a Unity editor is already open on this project, leave it open.
2. Otherwise start the editor with `-projectPath` pointing at the `My project` folder.
3. If startup fails because `My project/Temp/UnityLockfile` is stale and no Unity editor owns this project, remove that lock file and start the editor again.
4. Wait until the editor window title shows the project. `SampleScene` is the scene to leave open.
5. Do not rebuild the table, change the scene, or enter Play mode as part of setup.

## 4. Report

Tell the user:

- the branch and whether GitHub had newer commits
- whether `http://localhost:3000` is up
- whether the Unity project is open

Keep `login.local.txt` local. Do not print secrets.
