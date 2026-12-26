/**
 * @file html.js: turns the app's index.html into the webview's page without changing the file.
 *
 * Used by: src/host/portal.js.
 * Depends on: app/index.html, app/functions/preload/preload.js, src/webview/bridge.js, overrides.css.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Builds the webview's HTML: the same page, with VS Code addresses, a webview security policy, and the
 * app's own preload script run against the bridge.
 * Used by: src/host/portal.js (Portal.show).
 * @param {{vscode: object, root: string, panel: object}} portal
 * @param {string} file - path of index.html
 * @returns {string}
 */
function pageHtml(portal, file) {
	const { webview } = portal.panel;
	const nonce = crypto.randomBytes(16).toString('hex');
	/** The webview address of a file in the extension. */
	const uri = (...parts) => String(webview.asWebviewUri(portal.vscode.Uri.file(path.join(portal.root, ...parts))));
	const policy = [
		"default-src 'none'", `img-src ${webview.cspSource} data: blob:`, `font-src ${webview.cspSource}`, `style-src ${webview.cspSource} 'unsafe-inline'`,
		`script-src ${webview.cspSource} 'nonce-${nonce}'`, 'frame-src http://*.localhost:*',
	].join('; ');
	const preload = fs.readFileSync(path.join(path.dirname(file), 'functions', 'preload', 'preload.js'), 'utf8');
	const first = [
		`<link rel="stylesheet" href="${uri('src', 'webview', 'overrides.css')}">`,
		`<script nonce="${nonce}" src="${uri('src', 'webview', 'bridge.js')}"></script>`,
		`<script nonce="${nonce}">(function (require) {\n${preload}\n})(window.sshPortalRequire);</script>`,
	].join('\n  ');
	return fs.readFileSync(file, 'utf8')
		.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, () => `<meta http-equiv="Content-Security-Policy" content="${policy}">\n  ${first}`)
		.replace(/(href|src)="(node_modules|style|functions)\/([^"]+)"/g, (_m, attr, top, rest) => `${attr}="${top === 'node_modules' ? uri(top, ...rest.split('/')) : uri('app', top, ...rest.split('/'))}"`)
		.replace(/<script src=/g, `<script nonce="${nonce}" src=`);
}

module.exports = { pageHtml };

// References:
// https://code.visualstudio.com/api/extension-guides/webview#content-security-policy
