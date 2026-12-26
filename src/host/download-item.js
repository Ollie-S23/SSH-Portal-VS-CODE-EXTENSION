/**
 * @file download-item.js: stands in for Electron's DownloadItem, writing one response to a file.
 *
 * Used by: src/host/sessions.js, proxy.js; its methods are called by app/functions/main-process/main-downloads.js.
 */

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { Readable } = require('stream');

/**
 * The file name a response suggests.
 * Used by: DownloadItem.
 * @param {string} url
 * @param {Record<string, any>} headers
 * @returns {string}
 */
function suggestedName(url, headers) {
	const header = String(headers['content-disposition'] || '');
	const extended = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(header);
	const plain = /filename="?([^";]+)"?/i.exec(header);
	const raw = extended?.[1] || plain?.[1] || new URL(url).pathname.split('/').pop() || 'download';
	try { return path.basename(decodeURIComponent(raw.trim())); } catch { return path.basename(raw.trim()); }
}

/** One download. Used by: src/host/sessions.js. */
class DownloadItem extends EventEmitter {
	/**
	 * @param {import('./portal').Portal} portal
	 * @param {string} url
	 * @param {import('stream').Readable & {headers?: object}} source - the response body
	 */
	constructor(portal, url, source) {
		super();
		this.portal = portal;
		this.url = url;
		this.source = source;
		this.name = suggestedName(url, source.headers ?? {});
		this.total = Number(source.headers?.['content-length']) || 0;
		this.received = 0;
		this.savePath = '';
		this.options = null;
		this.status = 'progressing';
	}

	/**
	 * A download whose whole content is already known.
	 * @param {import('./portal').Portal} portal
	 * @param {string} name
	 * @param {Buffer} body
	 * @returns {DownloadItem}
	 */
	static fromBuffer(portal, name, body) {
		const source = Object.assign(Readable.from([body]), { headers: { 'content-length': body.length } });
		const item = new DownloadItem(portal, 'blob:download', source);
		item.name = path.basename(name) || 'download';
		return item;
	}

	getFilename() { return this.name; }
	getURL() { return this.url; }
	getURLChain() { return [this.url]; }
	getSavePath() { return this.savePath; }
	setSavePath(file) { this.savePath = file; }
	setSaveDialogOptions(options) { this.options = options; }
	getReceivedBytes() { return this.received; }
	getTotalBytes() { return this.total; }
	getState() { return this.status; }
	isPaused() { return false; }

	/** Stops the download and removes the part file. */
	cancel() {
		if (this.status !== 'progressing') { return; }
		this.status = 'cancelled';
		this.source.destroy();
		this.output?.destroy();
		if (this.savePath) { fs.rm(this.savePath, { force: true }, () => {}); }
		this.emit('done', {}, this.status);
	}

	/**
	 * Asks where to save if the app wanted that, then writes the file.
	 * Used by: sessions.js (receive).
	 * @returns {Promise<void>}
	 */
	async start() {
		if (!this.savePath) {
			const o = this.options ?? { defaultPath: this.name };
			const picked = await this.portal.vscode.window.showSaveDialog({ title: o.title, defaultUri: this.portal.vscode.Uri.file(o.defaultPath) });
			if (!picked) { this.cancel(); return; }
			this.savePath = picked.fsPath;
		}
		if (this.status !== 'progressing') { return; }
		fs.mkdirSync(path.dirname(this.savePath), { recursive: true });
		this.output = fs.createWriteStream(this.savePath);
		let last = 0;
		this.source.on('data', (chunk) => {
			this.received += chunk.length;
			if (Date.now() - last > 200) { last = Date.now(); this.emit('updated', {}, this.status); }
		});
		/** Ends the download once, with the given state. */
		const finish = (status) => {
			if (this.status !== 'progressing') { return; }
			this.status = status;
			this.emit('done', {}, status);
		};
		this.source.once('error', () => { this.output.destroy(); finish('interrupted'); });
		this.source.once('aborted', () => { this.output.destroy(); finish('interrupted'); });
		this.output.once('error', () => finish('interrupted'));
		this.output.once('finish', () => finish(this.total && this.received < this.total ? 'interrupted' : 'completed'));
		this.emit('updated', {}, this.status);
		this.source.pipe(this.output);
	}
}

module.exports = { DownloadItem, suggestedName };

// References:
// https://www.electronjs.org/docs/latest/api/download-item
