<!-- What this extension is and how to use it. Developer detail is in dev-notes.md. Shown on GitHub and in VS Code's
     extension page. Depends on: media/icon.png and images/. Layout follows othneildrew/Best-README-Template. -->
<a id="readme-top"></a>

[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![MIT License][license-shield]][license-url]
[![LinkedIn][linkedin-shield]][linkedin-url]

<div align="center">
  <img src="media/icon.png" alt="SSH Portal logo" width="96" height="96">

  <h1>SSH Portal for VS Code</h1>

  <p>
    Sign in over SSH, then use your server's web pages, files and terminal inside VS Code.
    <br />
    <a href="dev-notes.md"><strong>Developer notes »</strong></a>
    <br />
    <br />
    <a href="#usage">See it in use</a>
    &middot;
    <a href="https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues/new?labels=bug">Report a bug</a>
    &middot;
    <a href="https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues/new?labels=enhancement">Request a feature</a>
  </p>
</div>

<details>
  <summary>Table of Contents</summary>
  <ol>
    <li><a href="#about-the-project">About the project</a>
      <ul><li><a href="#built-with">Built with</a></li></ul>
    </li>
    <li><a href="#getting-started">Getting started</a>
      <ul>
        <li><a href="#prerequisites">Prerequisites</a></li>
        <li><a href="#installation">Installation</a></li>
        <li><a href="#updating">Updating</a></li>
      </ul>
    </li>
    <li><a href="#usage">Usage</a>
      <ul>
        <li><a href="#opening-it">Opening it</a></li>
        <li><a href="#using-it">Using it</a></li>
        <li><a href="#turning-features-on-and-off-configyaml">Turning features on and off</a></li>
        <li><a href="#security-notes">Security notes</a></li>
      </ul>
    </li>
    <li><a href="#differences-from-the-desktop-app">Differences from the desktop app</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

## About the project

> **This README is for people using the extension.** To read or change the code, see [dev-notes.md](dev-notes.md):
> how the desktop app is made to run inside VS Code and how the files fit together.
>
> **More themes** are in the [SSH Portal Themes](https://github.com/Ollie-S23/SSH-Portal-Themes) library: download a
> theme's `.css` file and add it with **Import…** under Theme on the launch screen.

![SSH Portal showing a server's dashboard in a tab](images/screenshot.png)

SSH Portal is for home servers and homelabs. You sign in once over SSH, and the server's web pages (Cockpit, Portainer,
Jellyfin, Pi-hole, your own dashboards …) open as tabs, even ones that only listen on the server itself, through an SSH
tunnel. This extension puts the [SSH Portal](https://github.com/Ollie-S23/SSH-Portal) desktop app inside a VS Code tab.
It runs the app's own code, so it looks and behaves like the app, and you don't have to leave your editor.

- Opens the server's web pages in tabs, with optional SSH tunnels and auto-detection of the ports that serve web pages.
- A **Files** tab with two panes (this computer and the server, over SFTP) for copying, moving, renaming and deleting.
- A **Terminal** tab with shells on the server and on your own computer.
- "+" tabs for any other website, a download list and a right-click menu like a browser's.
- Saved and recent connections (never passwords), themes you can import and export, and switches in `config.yaml`.

The screenshots here are from the desktop app. The screen is the same inside VS Code, apart from the
[differences below](#differences-from-the-desktop-app).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Built with

[![JavaScript][javascript-shield]][javascript-url]
[![Node.js][node-shield]][node-url]
[![VS Code API][vscode-shield]][vscode-url]
[![xterm.js][xterm-shield]][xterm-url]
[![ssh2][ssh2-shield]][ssh2-url]

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Getting started

### Prerequisites

- VS Code 1.90 or newer, installed on your computer (not VS Code in a web browser).
- [Node.js LTS](https://nodejs.org/), which includes npm. Check with `node --version` and `npm --version`.
- [Git](https://git-scm.com/), to clone the project.
- An SSH server to connect to (any Linux server, Raspberry Pi, NAS …).

### Installation

1. Clone the repository.
   ```sh
   git clone https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION.git
   cd SSH-Portal-VS-CODE-EXTENSION
   ```
2. Install the packages.
   ```sh
   npm install --omit=optional --ignore-scripts
   ```
3. Build the extension file.
   ```sh
   npm run package
   ```
4. Install it, then reload VS Code.
   ```sh
   code --install-extension ssh-portal-vscode-0.2.0.vsix --force
   ```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### Updating

The extension has no update button. To get a newer version, run this in the cloned folder, then reload VS Code:

```sh
git pull
npm install --omit=optional --ignore-scripts
npm run package
code --install-extension ssh-portal-vscode-<version>.vsix --force
```

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Usage

### Opening it

- Click the **SSH Portal** icon in the left sidebar. It opens the portal in an editor tab; the sidebar has buttons to
  reopen it, edit `config.yaml` and open the data folder.
- Or click **SSH Portal** in the status bar, or run **SSH Portal: Open** from the Command Palette.
- Closing the tab disconnects.

### Using it

![The connect screen with a saved connection and one web page](images/connect-screen.png)

*(The **Check for updates** button in this picture is only in the desktop app.)*

- **Address, port, username**: any SSH server. The port defaults to 22.
- **Sign in with**: a password, or a private key file (with an optional passphrase).
- **Web pages**: the pages to open after you sign in. Use the preset drop-down or add your own (name, http/https, port,
  path).
  - Without "SSH tunnel" the page opens directly at `address:port`.
  - With "SSH tunnel" the page is reached through the SSH connection, at the server's own localhost. Use this for
    services that aren't exposed to the network. (Some apps, such as Homepage, only answer to certain hostnames, and
    may refuse a tunnelled page.)
- **Auto-detect web pages**: after sign-in the app asks the server which TCP ports are listening (`ss`, or `netstat`),
  tries each one, and adds a tab for every port that answers HTTP or HTTPS, up to 12. Ports bound only to localhost are
  tunnelled. This needs a normal shell login on the server.
- **Theme**: bottom of the left sidebar. Built in: Futuristic (Blue, Red, Green) and Basic (White, Black).
  - **Import…** adds `Theme_<Name>.css` files. They are checked first, and you're told why any are refused. Importing a
    theme with the same id as one you imported replaces it; built-in themes can't be replaced.
  - **Export…** saves the selected theme. **Template…** saves `Theme_TEMPLATE.css`, which explains every setting and the
    file name format. **Delete** removes an imported theme.
- **Files tab**: this computer on the left, the server on the right. Browse, make folders (F7) and files (Shift+F4),
  rename (F2), delete (Delete key; local files go to the Recycle Bin or Trash), and copy files or whole folders with
  "Upload →", "← Download", F5 or by dragging across. It asks before replacing anything. Needs SFTP on the server.
  - Click a column heading to sort, use the drop-down to show one kind of file, and press Ctrl+F to search the open
    folder, even with small typos.
  - VS Code may also act on some of these keys, such as F5. Use the buttons if it does.
  - You can't drag files in from File Explorer or Finder. The picture's hint about that applies to the desktop app.

  ![The Files tab: this computer on the left, the server on the right](images/files-tab.png)

- **Terminal tab**: up to 12 shells. "+ Server" opens one over the same SSH login; "+ This computer" opens one on your
  own computer (PowerShell on Windows, your login shell on macOS and Linux). Select text and press Ctrl+C or
  Ctrl+Shift+C to copy; paste with Ctrl+V, Ctrl+Shift+V or right-click.

  ![The Terminal tab with a shell on the server](images/terminal-tab.png)

- **Address tabs ("+")**: open any web address from your computer (not through the server). You choose whether the
  site's cookies and sign-ins are remembered or forgotten when the SSH Portal tab closes. The **Remembered / Not
  remembered** button changes the choice, and the settings cog controls when you're asked.
- **Right-click menu** on web pages: save or copy an image; open, save or copy a link; cut, copy and paste; back,
  forward and reload.
- **Downloads** are saved to your Downloads folder and listed under the download button in the tab bar. Click a
  finished file to open it, or "Show in folder".
- **Saved / Recent**: click an entry to fill the form. Tick "Keep in the Saved list", or press **Save**, to keep one.
  **Save changes** updates the entry you loaded and **Save as copy** makes a new one. Recent keeps the last 15.
  Passwords are never saved.
- If SSH fails you get "Failed: <reason>" and no pages open.

### Turning features on and off (config.yaml)

Run **SSH Portal: Edit config.yaml**. Each feature has a comment: change `true` to `false` to turn it off. Save, then
close and reopen the SSH Portal tab. Switched-off features are hidden and also refused by the extension.

| Section | What it controls |
| --- | --- |
| `connection` | Password or key sign-in, auto-detect and its page limit, custom pages, SSH tunnels, self-signed certificates |
| `saved` | Saved list, Recent list and its size |
| `tabs` | Reload, Disconnect, Full screen, the "+" tab, remembering site data, downloads |
| `tools` | Files, Terminal, "This computer" shell |
| `themes` | Theme picker, import, export, template, delete |

The `updates` section does nothing here. The comments in the file about `.exe` builds are written for the desktop app.

Your copy is kept in the extension's data folder (**SSH Portal: Open Data Folder**), with saved connections, imported
themes and cookies. To share them with the desktop app, set `sshPortal.dataFolder` to its data folder:
`%APPDATA%\ssh-portal` on Windows, `~/Library/Application Support/ssh-portal` on macOS or `~/.config/ssh-portal` on
Linux. Don't run both at once on that folder.

The server identity check and "passwords are never stored" can't be turned off.

### Security notes

- Passwords and key passphrases are never saved. Only the address, port, username, key file path and page list are.
- The server's host key fingerprint is remembered on first connection. If it changes, the connection is refused.
  Deleting the entry from the lists clears it.
- Self-signed certificates are accepted only for https pages you listed, for that server.
- Web pages reach the tab through a proxy that listens only on your own computer (`127.0.0.1`). See
  [dev-notes.md](dev-notes.md) for why.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Differences from the desktop app

| In VS Code | Why |
| --- | --- |
| Pop-up boxes made by a web page (`alert`, `confirm`) are blocked, so an "Are you sure?" acts as Cancel. | VS Code doesn't let a webview show them. |
| Files dragged in from Explorer or Finder can't be copied. Use the Files tab's Upload button. | A webview isn't told where a dropped file is. |
| Full screen switches VS Code's Zen Mode. | An extension can't make the window full screen. |
| No update button. | Install a newer version yourself (see [Updating](#updating)). |
| A few web pages may not work, for example ones that refuse to run in a frame by script. | Pages are shown in frames. |
| Needs VS Code installed on your computer, not VS Code in a web browser. | The connection is made from your computer. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Roadmap

- [x] Web page tabs with SSH tunnels and auto-detect
- [x] Files tab (two panes, SFTP, copy queue)
- [x] Terminal tab (server and this computer)
- [x] Themes with import, export and a template
- [x] Download list and right-click menu on web pages
- [x] The desktop app running in a VS Code tab (0.1.0)
- [x] Sidebar icon (0.2.0)
- [ ] Test on macOS

See the [changelog](CHANGELOG.md) for what changed in each version, and the
[open issues](https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues) for what is planned or broken.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

Suggestions and fixes are welcome. Read [dev-notes.md](dev-notes.md) first.

`app/` holds the desktop app's files. Don't edit them by hand, because the next sync replaces them. To bring in changes
from the app (`sync` only reads the app's folder):

```sh
npm run sync -- "C:\path\to\SSH-Portal"
npm test
```

To suggest a change:

1. Fork the project.
2. Create a branch (`git checkout -b feature/my-change`).
3. Run `npm test`, then commit (`git commit -m "Add my change"`).
4. Push the branch (`git push origin feature/my-change`).
5. Open a pull request.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## License

Distributed under the MIT License. See [LICENSE](LICENSE).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contact

Oliver Scott: [GitHub](https://github.com/Ollie-S23) &middot; [LinkedIn](https://www.linkedin.com/in/oliverscottmelbourne) &middot; oliverscott.business@gmail.com

Project link: <https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Acknowledgments

- [SSH Portal](https://github.com/Ollie-S23/SSH-Portal), the desktop app this runs
- [SSH Portal Themes](https://github.com/Ollie-S23/SSH-Portal-Themes), the extra theme library
- [Best-README-Template](https://github.com/othneildrew/Best-README-Template), the layout of this README
- [xterm.js](https://xtermjs.org/)
- [ssh2](https://github.com/mscdex/ssh2)
- [node-pty](https://github.com/microsoft/node-pty)
- [Img Shields](https://shields.io/)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

<!-- Badge links -->
[contributors-shield]: https://img.shields.io/github/contributors/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION.svg?style=for-the-badge
[contributors-url]: https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION.svg?style=for-the-badge
[forks-url]: https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/network/members
[stars-shield]: https://img.shields.io/github/stars/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION.svg?style=for-the-badge
[stars-url]: https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/stargazers
[issues-shield]: https://img.shields.io/github/issues/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION.svg?style=for-the-badge
[issues-url]: https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues
[license-shield]: https://img.shields.io/badge/License-MIT-green.svg?style=for-the-badge
[license-url]: https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/blob/main/LICENSE
[linkedin-shield]: https://img.shields.io/badge/-LinkedIn-black.svg?style=for-the-badge&logo=linkedin&colorB=555
[linkedin-url]: https://www.linkedin.com/in/oliverscottmelbourne
[javascript-shield]: https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black
[javascript-url]: https://developer.mozilla.org/en-US/docs/Web/JavaScript
[node-shield]: https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white
[node-url]: https://nodejs.org/
[vscode-shield]: https://img.shields.io/badge/VS_Code_API-007ACC?style=for-the-badge
[vscode-url]: https://code.visualstudio.com/api
[xterm-shield]: https://img.shields.io/badge/xterm.js-000000?style=for-the-badge
[xterm-url]: https://xtermjs.org/
[ssh2-shield]: https://img.shields.io/badge/ssh2-444444?style=for-the-badge
[ssh2-url]: https://github.com/mscdex/ssh2

<!-- References:
https://github.com/othneildrew/Best-README-Template
https://code.visualstudio.com/api/extension-guides/webview
https://shields.io/ -->
