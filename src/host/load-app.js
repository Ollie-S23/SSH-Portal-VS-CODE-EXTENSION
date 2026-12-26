/**
 * @file load-app.js: loads the unchanged app in app/, giving it stand-ins for the two modules VS Code
 * can't provide as they are: "electron" and node-pty.
 *
 * Used by: src/host/portal.js.
 * Depends on: app/functions/main-process/main.js.
 */

const Module = require('module');
const path = require('path');
const fs = require('fs');

/** What the app's require() calls currently get. */
const current = { appDir: '', electron: null, vscode: null };
let hooked = false;

/**
 * Finds the node-pty that VS Code ships for its own terminal, so no native files are bundled.
 * Used by: hook.
 * @param {typeof import('vscode')} vscode
 * @returns {object} the node-pty module
 * @throws {Error} when none can be loaded
 */
function vscodePty(vscode) {
	const appRoot = vscode.env.appRoot;
	for (const parts of [['node_modules.asar', 'node-pty'], ['node_modules', 'node-pty'], ['node_modules.asar', '@vscode', 'node-pty'], ['node_modules', '@vscode', 'node-pty']]) {
		try { return Module.createRequire(path.join(appRoot, 'package.json'))(path.join(appRoot, ...parts)); } catch { /* try the next place */ }
	}
	throw new Error('VS Code\'s terminal component was not found.');
}

/** Installs the require() hook once. It only affects files inside app/. */
function hook() {
	if (hooked) { return; }
	hooked = true;
	const load = Module._load;
	Module._load = function (request, parent, ...rest) {
		if (current.appDir && parent?.filename?.startsWith(current.appDir + path.sep)) {
			if (request === 'electron') { return current.electron; }
			if (request === '@homebridge/node-pty-prebuilt-multiarch') { return vscodePty(current.vscode); }
		}
		return load.call(this, request, parent, ...rest);
	};
}

/**
 * Runs the app's own main.js, exactly as Electron would.
 * Used by: src/host/portal.js (Portal.start).
 * @param {string} appDir - the app/ folder
 * @param {object} electron - the Electron stand-in
 * @param {typeof import('vscode')} vscode
 * @returns {{state: object, F: object}} the app's shared state and feature switches (main-state.js)
 */
function loadApp(appDir, electron, vscode) {
	Object.assign(current, { appDir: fs.realpathSync(appDir), electron, vscode });
	hook();
	unloadApp(appDir);
	require(path.join(current.appDir, 'functions', 'main-process', 'main.js'));
	return require(path.join(current.appDir, 'functions', 'main-process', 'main-state.js'));
}

/**
 * Forgets the app's modules so the next open starts fresh.
 * Used by: loadApp, src/host/portal.js (Portal.dispose).
 * @param {string} appDir - the app/ folder
 * @returns {void}
 */
function unloadApp(appDir) {
	const prefix = fs.realpathSync(appDir) + path.sep;
	for (const key of Object.keys(require.cache)) {
		if (key.startsWith(prefix)) { delete require.cache[key]; }
	}
}

module.exports = { loadApp, unloadApp };

// References:
// https://nodejs.org/api/modules.html
