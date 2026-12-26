<!-- What this extension is and how to use it. Developer detail is in dev-notes.md. -->
# SSH Portal for VS Code

The [SSH Portal](https://github.com/Ollie-S23/SSH-Portal) desktop app inside a VS Code tab: sign in to an SSH
server, then use its web pages, files and terminal. It runs the app's own code, so it looks and behaves like the
app.

## Install

```sh
npm install --omit=optional --ignore-scripts
npm run package
code --install-extension ssh-portal-vscode-0.2.0.vsix --force
```

## Use

- Click the **SSH Portal** icon in the left sidebar. It opens the portal in an editor tab; the sidebar has buttons to
  reopen it, edit `config.yaml` and open the data folder.
- Or click **SSH Portal** in the status bar, or run **SSH Portal: Open** from the Command Palette.
- The screen works as in the desktop app.
- **SSH Portal: Edit config.yaml** switches features on and off. Close and reopen the tab to apply it.
- **SSH Portal: Open Data Folder** shows where saved connections, themes and cookies are kept.
- To share saved connections with the desktop app, set `sshPortal.dataFolder` to the desktop app's data folder
  (on Windows, usually `%APPDATA%\ssh-portal`). Don't run both at once on that folder.

## Differences from the desktop app

| In VS Code | Why |
| --- | --- |
| Pop-up boxes made by a web page (`alert`, `confirm`) are blocked, so an "Are you sure?" acts as Cancel. | VS Code doesn't let a webview show them. |
| Files dragged in from Explorer or Finder can't be copied. Use the Files tab's Upload button. | A webview isn't told where a dropped file is. |
| Full screen switches VS Code's Zen Mode. | An extension can't make the window full screen. |
| No update button. | VS Code updates extensions. |
| A few web pages may not work, for example ones that refuse to run in a frame by script. | Pages are shown in frames. |
| Needs VS Code installed on your computer, not VS Code in a web browser. | The connection is made from your computer. |

## Keeping it in step with the app

```sh
npm run sync -- "C:\path\to\SSH-Portal"
npm test
```

`sync` only reads the app's folder. Don't edit `app/` by hand, because the next sync replaces it.

<!-- References: https://code.visualstudio.com/api/extension-guides/webview -->
