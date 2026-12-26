/**
 * @file portal.js: one running copy of SSH Portal. Loads the unchanged app in app/ against the Electron
 * stand-ins, shows its screen in a webview and passes messages both ways.
 *
 * Used by: src/extension.js, test/run.js.
 * Depends on: src/host/electron.js, load-app.js, proxy.js, sessions.js, html.js.
 */

const path = require('path');
const { createElectron } = require('./electron');
const { loadApp, unloadApp } = require('./load-app');
const { Proxy } = require('./proxy');
const { Sessions } = require('./sessions');
const { pageHtml } = require('./html');

/** Used by: src/extension.js (activate). */
class Portal {
	/**
	 * @param {typeof import('vscode')} vscode - the VS Code API
	 * @param {string} root - the extension's folder
	 * @param {string} dataDir - folder for connections, themes and cookies
	 * @param {() => void} [onClosed] - called once when the tab closes
	 */
	constructor(vscode, root, dataDir, onClosed) {
		this.vscode = vscode;
		this.root = root;
		this.dataDir = dataDir;
		this.onClosed = onClosed;
		this.size = { width: 1280, height: 800 };
		this.disposed = false;
		this.panel = null;
		this.electron = null;
		this.sessions = new Sessions(dataDir);
		this.proxy = new Proxy(this.sessions, dataDir);
	}

	/**
	 * Starts the local page proxy, then the app (which opens the tab).
	 * Used by: src/extension.js (activate).
	 * @returns {Promise<void>}
	 */
	async start() {
		await this.proxy.start();
		if (this.disposed) { return; }
		this.electron = createElectron(this);
		this.sessions.attach(this);
		const state = loadApp(path.join(this.root, 'app'), this.electron.module, this.vscode);
		// VS Code updates extensions itself, so the desktop app's "Check for updates" button is switched off.
		state.F.updates.update_button = false;
		this.state = state.state;
		await this.electron.ready();
	}

	/**
	 * Opens the webview tab and loads the app's index.html into it.
	 * Used by: src/host/electron.js (BrowserWindow.loadFile).
	 * @param {string} file - path of index.html
	 * @returns {void}
	 */
	show(file) {
		const { vscode } = this;
		const roots = [vscode.Uri.file(path.join(this.root, 'app')), vscode.Uri.file(path.join(this.root, 'node_modules')), vscode.Uri.file(path.join(this.root, 'src', 'webview'))];
		this.panel = vscode.window.createWebviewPanel('sshPortal', 'SSH Portal', vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: roots });
		this.panel.iconPath = vscode.Uri.file(path.join(this.root, 'media', 'icon.png'));
		this.panel.webview.onDidReceiveMessage((m) => this.receive(m));
		this.panel.onDidDispose(() => this.dispose());
		this.panel.webview.html = pageHtml(this, file);
	}

	/**
	 * Brings the tab to the front.
	 * Used by: src/extension.js (activate).
	 * @returns {void}
	 */
	reveal() { this.panel?.reveal(); }

	/**
	 * Sends a message to the webview.
	 * Used by: src/host/electron.js.
	 * @param {object} message
	 * @returns {void}
	 */
	post(message) {
		if (!this.disposed) { this.panel?.webview.postMessage(message); }
	}

	/**
	 * Handles a message from the webview.
	 * Used by: Portal.show.
	 * @param {any} m - {type, ...}; see src/webview/bridge.js
	 * @returns {Promise<void>}
	 */
	async receive(m) {
		if (this.disposed || !m) { return; }
		if (m.type === 'invoke') {
			try {
				this.post({ type: 'reply', id: m.id, result: await this.electron.invoke(m.channel, m.args) });
			} catch (err) {
				this.post({ type: 'reply', id: m.id, error: err.message });
			}
		} else if (m.type === 'size') {
			this.size = { width: Number(m.width) || 0, height: Number(m.height) || 0 };
			this.electron.resized();
		} else if (m.type === 'menu') {
			this.electron.menuPicked(m.index);
		} else if (m.type === 'agent') {
			this.electron.fromPage(m.view, m.data);
		}
	}

	/**
	 * Disconnects and releases everything.
	 * Used by: src/extension.js (deactivate), Portal.show.
	 * @returns {void}
	 */
	dispose() {
		if (this.disposed) { return; }
		// Ending the SSH connection makes the app's own 'close' handler close tunnels, terminals and views.
		try { this.state?.session?.conn.end(); } catch { /* already closed */ }
		this.disposed = true;
		this.sessions.save();
		this.proxy.stop();
		unloadApp(path.join(this.root, 'app'));
		this.panel?.dispose();
		this.onClosed?.();
	}
}

module.exports = { Portal };

// References:
// https://code.visualstudio.com/api/references/vscode-api#WebviewPanel
