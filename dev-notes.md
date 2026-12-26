<!-- Why the extension is built this way and how its parts fit. Use is covered in README.md. -->
# Developer notes: SSH Portal for VS Code
- Original author: Oliver Scott
- Created: 2026-12-26
- Last modified: 2026-12-26

## The idea

The web app is copied into `app/` without any change and run as it is. It expects Electron, so `src/` gives it
stand-ins for the parts of Electron it uses. A rewrite would have meant two copies of every feature to maintain.

| The app asks Electron for | The extension gives it | File |
| --- | --- | --- |
| `require('electron')` | An object with the same names | `src/host/load-app.js`, `electron.js` |
| A window | An editor tab (webview) showing the app's `index.html` | `src/host/portal.js`, `html.js` |
| `preload.js` | The same file, run in the webview | `src/webview/bridge.js` |
| IPC | Webview messages | `portal.js`, `bridge.js` |
| `WebContentsView` (web page tabs) | A frame per tab, loaded through a local proxy | `web-contents.js`, `proxy.js` |
| Events from a page | A small script added to each page | `src/webview/page-agent.js` |
| Sessions, cookies, downloads | A cookie file and a download stand-in | `sessions.js`, `download-item.js` |
| `node-pty` | The copy built into VS Code | `load-app.js` |

## Decisions

- **A proxy for web pages.** Server web apps often refuse to be framed, their sign-in cookies don't survive in a
  frame of another site, and self-signed certificates can't be accepted from a frame. The proxy listens only on
  `127.0.0.1`, serves only secret per-site host names, keeps cookies on the extension's side, and applies the
  app's own certificate rule before sending anything.
  - VS Code's Simple Browser was rejected: it does none of the above and can't report to the app.
- **VS Code's `node-pty`.** A second native build would have to match each system and VS Code version. The
  drawback is that it relies on VS Code's internal layout; if that moves, only "This computer" terminals break.
- **`extensionKind: ["ui"]`.** The extension runs on your computer even in a Remote window, as the desktop app
  does. It therefore doesn't load in VS Code in a browser.
- **Script-set cookies** get `SameSite=None; Secure` added, or the frame would refuse them.
- **The update button is switched off** in code, leaving `config.yaml` unchanged.

- **The sidebar icon opens an editor tab.** The app is built for a wide window, so the sidebar holds only buttons.

## Layout

- `app/`: the web app's files (don't edit; see `scripts/sync-app.js`).
- `src/extension.js`: commands and status bar.
- `src/host/`: runs in VS Code's Node process.
- `src/webview/`: runs in the tab and in web pages.
- `test/run.js`: the app signs in to a throwaway SSH server and a page is fetched through the proxy.

## Tested

- `npm test` in Node.
- By hand-written browser scripts (not kept in the project) against OpenSSH on Linux, in code-server with VS Code
  1.151: sign-in, a tunnelled page with sign-in, right-click menu, files, both terminals, closing and reopening.
  For that run `extensionKind` was removed, because code-server is VS Code in a browser.
- **Not tested:** desktop VS Code, Windows, macOS.

## References

- https://code.visualstudio.com/api/extension-guides/webview
- https://www.electronjs.org/docs/latest/api/web-contents-view
- https://github.com/mscdex/ssh2
- https://github.com/microsoft/node-pty

<!-- References are listed in the section above. -->
