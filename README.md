<!-- What this extension is and how to use it. Developer detail is in dev-notes.md. Shown on GitHub and in VS Code's
     extension page. Depends on: media/icon.png. Layout follows othneildrew/Best-README-Template. -->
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
    <a href="https://github.com/Ollie-S23/SSH-Portal"><strong>See the desktop app »</strong></a>
    <br />
    <br />
    <a href="https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues">Report a bug</a>
    &middot;
    <a href="https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues">Request a feature</a>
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
      </ul>
    </li>
    <li><a href="#usage">Usage</a></li>
    <li><a href="#differences-from-the-desktop-app">Differences from the desktop app</a></li>
    <li><a href="#roadmap">Roadmap</a></li>
    <li><a href="#contributing">Contributing</a></li>
    <li><a href="#license">License</a></li>
    <li><a href="#contact">Contact</a></li>
    <li><a href="#acknowledgments">Acknowledgments</a></li>
  </ol>
</details>

## About the project

The [SSH Portal](https://github.com/Ollie-S23/SSH-Portal) desktop app inside a VS Code tab. It runs the app's own code,
so it looks and behaves like the app, and you don't have to leave your editor.

- Sign in to an SSH server and open its web pages in tabs.
- Browse, upload and download files.
- Use a terminal on the server or on your own computer.
- Switch features on and off in `config.yaml`, and pick or import themes.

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
- [Node.js](https://nodejs.org/), which includes npm.
- An SSH server you can sign in to.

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

## Usage

- Click the **SSH Portal** icon in the left sidebar. It opens the portal in an editor tab; the sidebar has buttons to
  reopen it, edit `config.yaml` and open the data folder.
- Or click **SSH Portal** in the status bar, or run **SSH Portal: Open** from the Command Palette.
- The screen works as in the desktop app.
- **SSH Portal: Edit config.yaml** switches features on and off. Close and reopen the tab to apply it.
- **SSH Portal: Open Data Folder** shows where saved connections, themes and cookies are kept.
- To share saved connections with the desktop app, set `sshPortal.dataFolder` to the desktop app's data folder
  (on Windows, usually `%APPDATA%\ssh-portal`). Don't run both at once on that folder.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Differences from the desktop app

| In VS Code | Why |
| --- | --- |
| Pop-up boxes made by a web page (`alert`, `confirm`) are blocked, so an "Are you sure?" acts as Cancel. | VS Code doesn't let a webview show them. |
| Files dragged in from Explorer or Finder can't be copied. Use the Files tab's Upload button. | A webview isn't told where a dropped file is. |
| Full screen switches VS Code's Zen Mode. | An extension can't make the window full screen. |
| No update button. | VS Code updates extensions. |
| A few web pages may not work, for example ones that refuse to run in a frame by script. | Pages are shown in frames. |
| Needs VS Code installed on your computer, not VS Code in a web browser. | The connection is made from your computer. |

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Roadmap

- [x] The desktop app running in a VS Code tab (0.1.0)
- [x] Sidebar icon (0.2.0)
- [ ] Test on macOS

See the [changelog](CHANGELOG.md) for what changed in each version, and the
[open issues](https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION/issues) for what is planned or broken.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Contributing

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

Oliver Scott: [GitHub](https://github.com/Ollie-S23) &middot; [LinkedIn](https://www.linkedin.com/in/oliverscottmelbourne)

Project link: <https://github.com/Ollie-S23/SSH-Portal-VS-CODE-EXTENSION>

<p align="right">(<a href="#readme-top">back to top</a>)</p>

## Acknowledgments

- [Best-README-Template](https://github.com/othneildrew/Best-README-Template)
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
