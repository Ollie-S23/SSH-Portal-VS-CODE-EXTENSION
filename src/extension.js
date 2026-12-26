/**
 * @file extension.js: the extension's entry point. Opens SSH Portal in an editor tab.
 *
 * The app itself is the unchanged copy in app/. This file and src/host stand in for Electron so that copy
 * runs inside VS Code.
 * Used by: VS Code (package.json "main").
 * Depends on: src/host/portal.js.
 */

const vscode = require('vscode');
const path = require('path');
const fs = require('fs');
const { Portal } = require('./host/portal');

/** @type {Portal|null} The open SSH Portal tab, if any. */
let portal = null;

/**
 * The folder holding saved connections, themes, cookies and an optional config.yaml.
 * Used by: activate.
 * @param {vscode.ExtensionContext} context
 * @returns {string} the "sshPortal.dataFolder" setting, or the extension's own storage folder
 */
function dataFolder(context) {
	const chosen = String(vscode.workspace.getConfiguration('sshPortal').get('dataFolder') || '').trim();
	return chosen || context.globalStorageUri.fsPath;
}

/**
 * Registers the commands, the status bar button and the sidebar icon.
 * Used by: VS Code.
 * @param {vscode.ExtensionContext} context
 * @returns {void}
 */
function activate(context) {
	/** Opens the tab, or brings it forward. */
	const open = async () => {
		if (portal) { portal.reveal(); return; }
		try {
			const opened = new Portal(vscode, context.extensionPath, dataFolder(context), () => { portal = null; });
			portal = opened;
			await opened.start();
		} catch (err) {
			portal?.dispose();
			vscode.window.showErrorMessage(`SSH Portal couldn't start: ${err.message}`);
		}
	};
	const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
	status.text = '$(remote) SSH Portal';
	status.command = 'sshPortal.open';
	status.tooltip = 'Open SSH Portal';
	status.show();
	// The sidebar icon. Its view has no rows, so VS Code shows the buttons from package.json (viewsWelcome).
	const launcher = vscode.window.createTreeView('sshPortal.launcher', {
		treeDataProvider: { getChildren: () => [], getTreeItem: (item) => item },
	});
	context.subscriptions.push(
		status,
		launcher,
		launcher.onDidChangeVisibility(({ visible }) => { if (visible) { open(); } }),
		vscode.commands.registerCommand('sshPortal.open', open),
		vscode.commands.registerCommand('sshPortal.openConfig', async () => {
			const file = path.join(dataFolder(context), 'config.yaml');
			fs.mkdirSync(path.dirname(file), { recursive: true });
			if (!fs.existsSync(file)) { fs.copyFileSync(path.join(context.extensionPath, 'app', 'config.yaml'), file); }
			await vscode.window.showTextDocument(vscode.Uri.file(file));
			vscode.window.showInformationMessage('Close and reopen SSH Portal after saving config.yaml.');
		}),
		vscode.commands.registerCommand('sshPortal.openDataFolder', async () => {
			fs.mkdirSync(dataFolder(context), { recursive: true });
			await vscode.env.openExternal(vscode.Uri.file(dataFolder(context)));
		}),
	);
}

/**
 * Closes the connection when VS Code shuts down or the extension is turned off.
 * Used by: VS Code.
 * @returns {void}
 */
function deactivate() { portal?.dispose(); }

module.exports = { activate, deactivate };

// References:
// https://code.visualstudio.com/api/extension-guides/webview
