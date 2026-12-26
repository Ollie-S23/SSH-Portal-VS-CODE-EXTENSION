/**
 * @file electron.js: a stand-in for the parts of Electron that SSH Portal uses, built on VS Code.
 *
 * The app's main-process files call these as if they were Electron. Web page views become frames in the
 * webview, loaded through the local proxy.
 * Used by: src/host/portal.js.
 * Depends on: src/host/web-contents.js; the Portal passed in (post, size, show, sessions, proxy).
 */

const os = require('os');
const path = require('path');
const { createViewClass } = require('./web-contents');

/**
 * Builds the stand-in for one Portal.
 * Used by: src/host/portal.js (Portal.start).
 * @param {import('./portal').Portal} portal
 * @returns {{module: object, ready: () => Promise<void>, invoke: (channel: string, args: any[]) => Promise<any>,
 *   resized: () => void, menuPicked: (index: number) => void, fromPage: (view: number, data: any) => void}}
 */
function createElectron(portal) {
	const { vscode } = portal;
	const handlers = new Map(); // ipcMain channel -> function
	const appEvents = new Map(); // app event -> functions
	const winEvents = new Map(); // window event -> functions
	const views = new Map(); // view number -> WebContentsView
	let menu = []; // items of the right-click menu on screen
	let started = Promise.resolve();

	/**
	 * Runs every listener added for an event.
	 * @param {Map<string, Function[]>} map
	 * @param {string} name
	 * @param {...any} args
	 */
	const emit = (map, name, ...args) => { for (const fn of map.get(name) ?? []) { fn(...args); } };
	/** Adds a listener. */
	const listen = (map, name, fn) => { map.set(name, [...(map.get(name) ?? []), fn]); };

	const app = {
		isPackaged: true, // so config.yaml in the data folder is read before the bundled one
		on: (name, fn) => listen(appEvents, name, fn),
		whenReady: () => ({ then: (fn) => { started = Promise.resolve().then(fn); return started; } }),
		getPath: (name) => (name === 'userData' ? portal.dataDir : path.join(os.homedir(), name === 'downloads' ? 'Downloads' : 'Documents')),
		quit: () => {},
		/** Asks the app's certificate rule whether a certificate problem may be ignored for an address. */
		allowsCertificate: (url) => {
			let allowed = false;
			emit(appEvents, 'certificate-error', { preventDefault() {} }, null, url, '', null, (ok) => { allowed = ok; });
			return allowed;
		},
	};
	portal.proxy.allowsCertificate = app.allowsCertificate;
	// A page that can't be reached gets the app's own "Couldn't open" page.
	portal.proxy.onFail = (site, url, message) => {
		for (const view of views.values()) {
			const wc = view.webContents;
			if (wc.partition === site.partition && wc.current.startsWith(`${site.origin}/`)) { wc.emit('did-fail-load', {}, -2, message, url, true); }
		}
	};

	/** The app's one window: here, the webview tab. */
	class BrowserWindow {
		constructor() {
			this.contentView = {
				addChildView: (view) => { views.set(view.number, view); portal.post({ type: 'frame-add', view: view.number }); },
				removeChildView: (view) => { views.delete(view.number); portal.post({ type: 'frame-remove', view: view.number }); },
			};
			this.webContents = { send: (channel, ...args) => portal.post({ type: 'push', channel, args }) };
		}
		loadFile(file) { portal.show(file); }
		on(name, fn) { listen(winEvents, name, fn); }
		getContentBounds() { return { x: 0, y: 0, ...portal.size }; }
		// Full screen is VS Code's Zen Mode, which this command switches on and off.
		setFullScreen() { vscode.commands.executeCommand('workbench.action.toggleZenMode'); }
		setMenuBarVisibility() {}
		setBackgroundColor() {}
		setProgressBar() {}
	}

	/** Turns Electron file filters into VS Code's shape. */
	const filters = (list = []) => Object.fromEntries(list.map((f) => [f.name, f.extensions]));
	const dialog = {
		async showOpenDialog(_win, o) {
			const picked = await vscode.window.showOpenDialog({
				title: o.title, filters: filters(o.filters), canSelectFiles: true, canSelectMany: o.properties?.includes('multiSelections') ?? false,
				defaultUri: o.defaultPath ? vscode.Uri.file(o.defaultPath) : undefined,
			});
			return { canceled: !picked?.length, filePaths: (picked ?? []).map((u) => u.fsPath) };
		},
		async showSaveDialog(_win, o) {
			const picked = await vscode.window.showSaveDialog({ title: o.title, filters: filters(o.filters), defaultUri: o.defaultPath ? vscode.Uri.file(o.defaultPath) : undefined });
			return { canceled: !picked, filePath: picked?.fsPath };
		},
		async showMessageBox(_win, o) {
			const choices = o.buttons.filter((_b, i) => i !== o.cancelId); // VS Code adds its own Cancel
			const answer = await vscode.window.showWarningMessage(o.message, { modal: true, detail: o.detail }, ...choices);
			return { response: answer ? o.buttons.indexOf(answer) : o.cancelId };
		},
	};

	const shell = {
		openExternal: async (url) => { await vscode.env.openExternal(vscode.Uri.parse(url)); },
		openPath: async (file) => ((await vscode.env.openExternal(vscode.Uri.file(file))) ? '' : 'Could not open it.'),
		showItemInFolder: (file) => { vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(file)); },
		trashItem: async (file) => { await vscode.workspace.fs.delete(vscode.Uri.file(file), { recursive: true, useTrash: true }); },
	};

	const clipboard = { readText: () => vscode.env.clipboard.readText(), writeText: (text) => vscode.env.clipboard.writeText(text) };

	const Menu = {
		buildFromTemplate: (items) => ({
			popup: () => {
				menu = items.filter((i) => i.visible !== false);
				portal.post({ type: 'menu', items: menu.map((i) => ({ label: i.label, separator: i.type === 'separator', enabled: i.enabled !== false })) });
			},
		}),
	};

	const session = { get defaultSession() { return portal.sessions.from('default'); }, fromPartition: (name) => portal.sessions.from(name) };
	const WebContentsView = createViewClass(portal, clipboard);
	const ipcMain = { handle: (channel, fn) => handlers.set(channel, fn) };

	return {
		module: { app, BrowserWindow, WebContentsView, ipcMain, dialog, shell, clipboard, Menu, session },
		ready: () => started,
		invoke: async (channel, args = []) => {
			const fn = handlers.get(channel);
			if (!fn) { throw new Error(`Unknown action: ${channel}`); }
			return fn({}, ...args);
		},
		resized: () => emit(winEvents, 'resize'),
		menuPicked: (index) => { const item = menu[index]; menu = []; if (item && item.enabled !== false) { item.click?.(); } },
		fromPage: (number, data) => views.get(number)?.webContents.fromPage(data),
	};
}

module.exports = { createElectron };

// References:
// https://www.electronjs.org/docs/latest/api/app
// https://code.visualstudio.com/api/references/vscode-api
