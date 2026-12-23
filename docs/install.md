# Install Milo

## Mac app

Unzip Milo, move it to Applications and open it. The app includes Node.js,
GitHub CLI, the Milo engine and the full browser UI. Use macOS 14 or later.
The local build is ad hoc signed and macOS may block it.

Use Git and your chosen coding agent for repository work. If you haven't
signed in to GitHub and only have the bundled CLI, use
`/Applications/Milo.app/Contents/Helpers/gh auth login` once.

Milo uses an existing engine on port 4317 when one is running. Otherwise it
starts its own engine with a separate workspace under
`~/Library/Application Support/Milo/engine`. Choose **Workspace → Open in Browser**
to see the same workspace in your browser. Quitting the app stops its own
engine and can interrupt active tasks. A terminal-started engine stays running.

New installations suggest `~/milo` for checkouts and create it when you finish
setup. To keep an existing installation, choose **Workspace → Use Existing
Milo Setup…** and select your trusted Milo source folder. Reopen the app to
run that checkout with the included Node.js and keep its settings and projects.
Press **⌘⌥L** to view the output of a server started by the app.

## Browser and terminal

Install Node.js 22 or newer, Git, the GitHub CLI and your coding agent.
Sign in to GitHub and your agent. Then run this in a terminal.

```sh
npx --yes github:deepujain/milo
```

The launcher clones Milo to `~/.local/share/milo` on first use and starts
the local server. Open [Milo](http://localhost:4317) and complete setup.
Keep the terminal running. Press Ctrl+C to stop. No npm publication or
global package install is needed.

Run the same command again to reuse that checkout, or start directly
from disk with `cd ~/.local/share/milo && npm start`. Settings and history
live in the checkout's `.milo` folder and survive npm cache cleanup.

To choose another location, set `MILO_INSTALL_DIR` to a new absolute path
each time you run the launcher. If you already use a source checkout, run
`npm start` there to keep using its settings and history.

### Updating a terminal installation

The launcher leaves your local changes alone. To update when idle,
stop the server and run the following in the installation directory.

```sh
git pull --ff-only && npm start
```

If Git reports local changes or divergent history, review those changes
before updating. Back up the entire checkout before removing it, including
the hidden `.milo` folder and any local skills you want to keep.
