# Install Milo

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

## Updates

The launcher leaves your local changes alone. To update when idle,
stop the server and run the following in the installation directory.

```sh
git pull --ff-only && npm start
```

If Git reports local changes or divergent history, review those changes
before updating. Back up the entire checkout before removing it, including
the hidden `.milo` folder and any local skills you want to keep.
