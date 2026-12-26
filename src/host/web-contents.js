/**
 * @file web-contents.js: stands in for Electron's WebContentsView. Each web page tab is a frame in the
 * webview; its page is fetched through the local proxy, and a small script added to the page reports back.
 *
 * Used by: src/host/electron.js.
 * Depends on: src/host/proxy.js (urlFor, serve, realUrl), sessions.js, src/webview/page-agent.js (messages).
 */

const { EventEmitter } = require('events');

/**
 * Builds the WebContentsView class for one Portal.
 * Used by: src/host/electron.js (createElectron).
 * @param {import('./portal').Portal} portal
 * @param {{readText: () => Promise<string>, writeText: (t: string) => Promise<void>}} clipboard
 * @returns {new (options: object) => object} the class
 */
function createViewClass(portal, clipboard) {
	let count = 0;

	/** A page inside one view: the parts of Electron's webContents the app calls. */
	class WebContents extends EventEmitter {
		/**
		 * @param {number} view - the view's number
		 * @param {string} partition - cookie store name
		 */
		constructor(view, partition) {
			super();
			this.view = view;
			this.session = portal.sessions.from(partition);
			this.partition = partition;
			this.current = '';
			this.history = []; // real addresses visited, for Back and Forward
			this.at = -1;
			this.moving = false; // set while Back or Forward is loading
			this.expectCopy = false; // only accept clipboard text the menu asked for
			this.openHandler = null;
			this.navigationHistory = {
				canGoBack: () => this.at > 0,
				canGoForward: () => this.at < this.history.length - 1,
				goBack: () => this.step(-1),
				goForward: () => this.step(1),
			};
		}

		setWindowOpenHandler(fn) { this.openHandler = fn; }
		getURL() { return this.current; }

		/**
		 * Shows an address in the frame.
		 * @param {string} url - a web address, or the app's data: error page
		 * @returns {Promise<void>}
		 */
		async loadURL(url) {
			this.current = url;
			const src = url.startsWith('data:')
				? portal.proxy.serve(this.partition, decodeURIComponent(url.slice(url.indexOf(',') + 1)))
				: portal.proxy.urlFor(this.partition, url);
			portal.post({ type: 'frame-load', view: this.view, src });
		}

		step(by) {
			const url = this.history[this.at + by];
			if (!url) { return; }
			this.at += by;
			this.moving = true;
			this.loadURL(url);
		}

		reload() { this.loadURL(this.current); }
		reloadIgnoringCache() { this.reload(); }
		close() { this.removeAllListeners(); }
		command(name, text) { portal.post({ type: 'frame-command', view: this.view, name, text }); }
		undo() { this.command('undo'); }
		redo() { this.command('redo'); }
		cut() { this.expectCopy = true; this.command('cut'); }
		copy() { this.expectCopy = true; this.command('copy'); }
		async paste() { this.command('paste', await clipboard.readText()); }
		selectAll() { this.command('selectAll'); }
		copyImageAt(x, y) { this.command('copyImage', `${Number(x)},${Number(y)}`); }
		downloadURL(url) { portal.sessions.download(this.session, url); }

		/**
		 * Treats a link the page wants to open the way Electron would.
		 * @param {string} url
		 * @param {boolean} newWindow - true for target="_blank" and window.open
		 */
		follow(url, newWindow) {
			if (newWindow) { this.openHandler?.({ url }); return; }
			let stopped = false;
			this.emit('will-navigate', { preventDefault: () => { stopped = true; } }, url);
			if (!stopped) { this.loadURL(url); }
		}

		/**
		 * Handles a message from the script inside the page. Pages are not trusted, so every value is checked.
		 * @param {any} data - {kind, ...}
		 */
		fromPage(data) {
			const web = (url) => typeof url === 'string' && /^https?:/i.test(url);
			const address = (url) => (web(url) ? portal.proxy.realUrl(url) : '');
			switch (data?.kind) {
				case 'location': {
					const url = address(data.url);
					if (!url || !web(data.url) || url === data.url) { return; } // only this proxy's pages report where they are
					this.current = url;
					if (this.moving) { this.moving = false; this.history[this.at] = url; }
					else if (this.history[this.at] !== url) { this.history.splice(this.at + 1, Infinity, url); this.at++; }
					this.emit(data.inPage ? 'did-navigate-in-page' : 'did-navigate', {}, url);
					break;
				}
				case 'link': if (web(data.url)) { this.follow(address(data.url), Boolean(data.newWindow)); } break;
				case 'download': if (web(data.url)) { this.downloadURL(address(data.url)); } break;
				case 'file': portal.sessions.saveData(this.session, String(data.name ?? ''), String(data.data ?? '')); break;
				case 'context': this.emit('context-menu', {}, menuParams(data, address)); break;
				case 'escape': this.emit('before-input-event', { preventDefault() {} }, { type: 'keyDown', key: 'Escape' }); break;
				case 'copied':
					if (this.expectCopy && typeof data.text === 'string') { this.expectCopy = false; clipboard.writeText(data.text); }
					break;
				default: break;
			}
		}
	}

	return class WebContentsView {
		constructor({ webPreferences = {} } = {}) {
			this.number = ++count;
			this.webContents = new WebContents(this.number, webPreferences.partition || 'default');
		}
		setBounds(bounds) { portal.post({ type: 'frame-bounds', view: this.number, bounds }); }
		setVisible(visible) { portal.post({ type: 'frame-visible', view: this.number, visible }); }
	};
}

/**
 * Turns the page script's right-click report into the shape Electron gives.
 * Used by: WebContents.fromPage.
 * @param {any} d
 * @param {(url: string) => string} address - maps a proxy address back to the real one
 * @returns {object} ContextMenuParams
 */
function menuParams(d, address) {
	/** An address a page sent, kept only if it is http or https. */
	const link = (url) => (typeof url !== 'string' || !url ? '' : /^https?:/i.test(url) ? address(url) : url);
	const editable = Boolean(d.editable);
	const selected = String(d.selection ?? '');
	return {
		x: Number(d.x) || 0, y: Number(d.y) || 0, linkURL: link(d.link), srcURL: link(d.image), mediaType: d.image ? 'image' : 'none', isEditable: editable, selectionText: selected,
		editFlags: { canUndo: editable, canRedo: editable, canCut: editable && Boolean(selected), canCopy: Boolean(selected), canPaste: editable, canSelectAll: true },
	};
}

module.exports = { createViewClass };

// References:
// https://www.electronjs.org/docs/latest/api/web-contents
