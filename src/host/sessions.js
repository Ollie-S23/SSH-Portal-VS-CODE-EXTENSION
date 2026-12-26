/**
 * @file sessions.js: stands in for Electron's sessions: a cookie store per partition, and downloads.
 *
 * Used by: src/host/portal.js, electron.js, web-contents.js, proxy.js.
 * Depends on: src/host/download-item.js; cookies are kept in <data folder>/cookies.json.
 */

const fs = require('fs');
const path = require('path');
const { EventEmitter } = require('events');
const { DownloadItem } = require('./download-item');

/** Partitions written to disk; "portal-local-temp" (not remembered) is memory only. */
const KEPT = ['default', 'persist:portal-local'];

/**
 * One cookie store plus the 'will-download' event.
 * Used by: Sessions.from.
 */
class Session extends EventEmitter {
	/**
	 * @param {object[]} [cookies] - cookies read from disk
	 * @param {() => void} [changed] - called after any change
	 */
	constructor(cookies = [], changed = () => {}) {
		super();
		this.jar = cookies;
		this.changed = changed;
		this.forgotten = new Set(); // hosts whose in-page storage must be cleared on the next visit
		this.cookies = {
			get: async () => this.live().map((c) => ({ ...c })),
			set: async (c) => {
				const url = new URL(c.url);
				this.put({ name: c.name, value: c.value, domain: c.domain || url.hostname, hostOnly: !c.domain, path: c.path || '/', secure: Boolean(c.secure), httpOnly: Boolean(c.httpOnly), expirationDate: c.expirationDate, sameSite: c.sameSite });
			},
			remove: async (url, name) => {
				const { hostname } = new URL(url);
				this.jar = this.jar.filter((c) => !(c.name === name && c.domain.replace(/^\./, '') === hostname));
				this.changed();
			},
		};
	}

	/** @returns {object[]} cookies that have not expired */
	live() {
		const now = Date.now() / 1000;
		return this.jar.filter((c) => !c.expirationDate || c.expirationDate > now);
	}

	/** Adds a cookie, replacing one with the same name, domain and path. */
	put(cookie) {
		this.jar = this.jar.filter((c) => !(c.name === cookie.name && c.domain === cookie.domain && c.path === cookie.path));
		this.jar.push(cookie);
		this.changed();
	}

	/**
	 * Forgets a site's in-page storage. Cookies are removed separately by the app.
	 * Used by: app/functions/main-process/main-address-tabs.js (forgetSiteData).
	 * @param {{origin: string}} options
	 * @returns {Promise<void>}
	 */
	async clearStorageData({ origin }) { this.forgotten.add(new URL(origin).host); }

	/**
	 * Stores the cookies a response set.
	 * Used by: src/host/proxy.js.
	 * @param {URL} url - the address that was asked for
	 * @param {string[]} headers - Set-Cookie values
	 * @returns {object[]} the cookies stored
	 */
	store(url, headers) {
		const stored = [];
		for (const header of headers) {
			const [pair, ...rest] = header.split(';');
			const at = pair.indexOf('=');
			if (at < 1) { continue; }
			const attrs = Object.fromEntries(rest.map((part) => { const [k, ...v] = part.trim().split('='); return [k.toLowerCase(), v.join('=')]; }));
			const domain = (attrs.domain || '').replace(/^\./, '').toLowerCase();
			// A server may only set cookies for itself or a parent domain of itself.
			if (domain && url.hostname !== domain && !url.hostname.endsWith(`.${domain}`)) { continue; }
			const maxAge = 'max-age' in attrs ? Number(attrs['max-age']) : NaN;
			const expires = Number.isFinite(maxAge) ? Date.now() / 1000 + maxAge : attrs.expires ? Date.parse(attrs.expires) / 1000 : undefined;
			const cookie = {
				name: pair.slice(0, at).trim(), value: pair.slice(at + 1).trim(), domain: domain ? `.${domain}` : url.hostname, hostOnly: !domain,
				path: attrs.path?.startsWith('/') ? attrs.path : url.pathname.slice(0, url.pathname.lastIndexOf('/')) || '/',
				secure: 'secure' in attrs, httpOnly: 'httponly' in attrs, expirationDate: Number.isFinite(expires) ? expires : undefined,
			};
			this.put(cookie);
			stored.push(cookie);
		}
		return stored;
	}

	/**
	 * The cookies to send with a request.
	 * Used by: src/host/proxy.js.
	 * @param {URL} url
	 * @returns {object[]}
	 */
	for(url) {
		return this.live().filter((c) => {
			const domain = c.domain.replace(/^\./, '');
			const host = url.hostname === domain || (!c.hostOnly && url.hostname.endsWith(`.${domain}`));
			const inPath = url.pathname === c.path || url.pathname.startsWith(c.path.endsWith('/') ? c.path : `${c.path}/`);
			return host && inPath && (!c.secure || url.protocol === 'https:' || url.protocol === 'wss:');
		});
	}
}

/** Every session of one Portal. Used by: src/host/portal.js. */
class Sessions {
	/** @param {string} dataDir */
	constructor(dataDir) {
		this.file = path.join(dataDir, 'cookies.json');
		this.all = new Map();
		this.timer = null;
		this.portal = null;
		try { this.saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.saved = {}; }
	}

	attach(portal) { this.portal = portal; }

	/**
	 * The session for a partition, made the first time it is asked for.
	 * @param {string} name
	 * @returns {Session}
	 */
	from(name) {
		if (!this.all.has(name)) {
			const kept = KEPT.includes(name);
			this.all.set(name, new Session(kept && Array.isArray(this.saved[name]) ? this.saved[name] : [], () => { if (kept) { this.later(); } }));
		}
		return this.all.get(name);
	}

	/** Saves shortly, so a burst of changes writes once. */
	later() {
		clearTimeout(this.timer);
		this.timer = setTimeout(() => this.save(), 500);
		this.timer.unref?.();
	}

	/** Writes the cookies that have an expiry date, like a browser's cookie file. */
	save() {
		clearTimeout(this.timer);
		const out = { ...this.saved };
		for (const [name, s] of this.all) { if (KEPT.includes(name)) { out[name] = s.live().filter((c) => c.expirationDate); } }
		try {
			fs.mkdirSync(path.dirname(this.file), { recursive: true });
			fs.writeFileSync(this.file, JSON.stringify(out), { mode: 0o600 });
			this.saved = out;
		} catch { /* not critical */ }
	}

	/**
	 * Downloads an address through the download list.
	 * Used by: web-contents.js (downloadURL).
	 * @param {Session} session
	 * @param {string} url
	 * @returns {void}
	 */
	download(session, url) {
		if (url.startsWith('data:')) {
			const comma = url.indexOf(',');
			const type = url.slice(5, url.indexOf(';') > 0 ? url.indexOf(';') : comma);
			this.saveData(session, `download.${type.split('/')[1]?.split('+')[0] || 'bin'}`, url);
			return;
		}
		if (!/^https?:/i.test(url)) { return; }
		this.portal.proxy.fetch(session, new URL(url), (err, response) => {
			if (err || response.statusCode >= 400) {
				response?.resume();
				this.portal.vscode.window.showErrorMessage(`SSH Portal couldn't download that: ${err ? err.message : response.statusCode}`);
				return;
			}
			this.receive(session, new DownloadItem(this.portal, url, response));
		});
	}

	/**
	 * Saves data a page made itself (a blob: or data: link).
	 * @param {Session} session
	 * @param {string} name - suggested file name
	 * @param {string} dataUrl
	 * @returns {void}
	 */
	saveData(session, name, dataUrl) {
		const match = /^data:[^,]*?(;base64)?,(.*)$/s.exec(dataUrl);
		if (!match || dataUrl.length > 100e6) { return; }
		const body = match[1] ? Buffer.from(match[2], 'base64') : Buffer.from(decodeURIComponent(match[2]));
		this.receive(session, DownloadItem.fromBuffer(this.portal, name, body));
	}

	/**
	 * Offers a download to the app (main-downloads.js picks where it goes), then saves it.
	 * Used by: download, saveData, src/host/proxy.js.
	 * @param {Session} session
	 * @param {DownloadItem} item
	 * @returns {void}
	 */
	receive(session, item) {
		session.emit('will-download', {}, item);
		item.start().catch((err) => this.portal.vscode.window.showErrorMessage(`SSH Portal couldn't save the download: ${err.message}`));
	}
}

module.exports = { Sessions, Session };

// References:
// https://www.electronjs.org/docs/latest/api/cookies
// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Set-Cookie
