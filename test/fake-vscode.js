/**
 * @file fake-vscode.js: just enough of the VS Code API to run the extension in plain Node.
 *
 * Used by: test/run.js.
 */

/**
 * Builds a fake API that records what the extension asks VS Code to do.
 * Used by: test/run.js.
 * @returns {any} the fake `vscode`, with `log` (calls made), `sent` (webview messages) and `answers` (dialog replies)
 */
function fakeVscode() {
	const log = [];
	const sent = [];
	const answers = {};
	let clip = '';
	/** A file address. */
	const uri = (fsPath) => ({ fsPath, toString: () => `file://${fsPath}` });
	const vscode = {
		log, sent, answers,
		ViewColumn: { Active: -1 },
		Uri: { file: uri, parse: (s) => ({ toString: () => s }) },
		env: {
			appRoot: __dirname,
			clipboard: { readText: async () => clip, writeText: async (t) => { clip = t; } },
			openExternal: async (u) => { log.push(['openExternal', String(u)]); return true; },
		},
		commands: { executeCommand: async (...args) => { log.push(['command', ...args]); } },
		workspace: { fs: { delete: async (u, o) => { log.push(['delete', u.fsPath, o]); } } },
		window: {
			showOpenDialog: async () => answers.open,
			showSaveDialog: async () => answers.save,
			showWarningMessage: async (message, _o, ...choices) => { log.push(['confirm', message, choices]); return answers.confirm; },
			showErrorMessage: (message) => { log.push(['error', message]); },
			createWebviewPanel: () => ({
				webview: {
					cspSource: 'vscode-resource:', html: '',
					asWebviewUri: (u) => `vscode-resource:${u.fsPath}`,
					onDidReceiveMessage() {},
					postMessage: (m) => { sent.push(m); },
				},
				onDidDispose() {}, reveal() {}, dispose() {},
			}),
		},
	};
	return vscode;
}

module.exports = { fakeVscode };

// Reference: https://code.visualstudio.com/api/references/vscode-api
