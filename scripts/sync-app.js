/**
 * @file sync-app.js: copies the SSH Portal web app into app/, unchanged. Run after the web app changes:
 * `npm run sync -- "path to SSH-Portal"`, then `npm test`.
 *
 * Used by: package.json ("sync").
 * Writes: app/. The web app's folder is only read.
 */

const fs = require('fs');
const path = require('path');

/** What the extension runs. Everything else in the web app is for building the desktop program. */
const PARTS = ['functions', 'style', 'index.html', 'config.yaml', 'LICENSE'];

/** Images belong to the desktop window and installer, and build-info.json is made by the desktop build. */
const LEFT_OUT = /\.(png|ico|icns|jpe?g)$|build-info\.json$/i;

/**
 * Replaces app/ with the web app's files.
 * @param {string} from - the web app's folder
 * @param {string} to - the extension's app folder
 * @returns {void}
 * @throws {Error} when `from` is not the SSH Portal folder
 */
function sync(from, to) {
	const missing = PARTS.filter((part) => !fs.existsSync(path.join(from, part)));
	if (missing.length) { throw new Error(`Not the SSH Portal folder (no ${missing.join(', ')}): ${from}`); }
	fs.rmSync(to, { recursive: true, force: true });
	for (const part of PARTS) {
		fs.cpSync(path.join(from, part), path.join(to, part), { recursive: true, filter: (file) => !LEFT_OUT.test(file) });
	}
}

const from = process.argv[2] || path.join(__dirname, '..', '..', 'ssh portal', 'SSH-Portal');
try {
	sync(path.resolve(from), path.join(__dirname, '..', 'app'));
	console.log(`app/ now matches ${path.resolve(from)}. Run "npm test".`);
} catch (err) {
	console.error(err.message);
	process.exit(1);
}

// Reference: https://nodejs.org/api/fs.html#fscpsyncsrc-dest-options
