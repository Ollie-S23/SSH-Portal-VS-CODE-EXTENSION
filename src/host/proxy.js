/**
 * @file proxy.js: a small web proxy on this computer, so the server's pages can be shown in frames.
 *
 * The desktop app shows each page in its own Chromium view. VS Code only offers frames, and many server
 * apps refuse to be framed, sign-in cookies don't survive in a cross-site frame, and self-signed
 * certificates are rejected. The proxy deals with all three.
 *
 * Each site gets its own address, http://<secret>.localhost:<port>. The secret can't be guessed, so other
 * programs and web pages on this computer can't use your sign-ins through the proxy.
 * Used by: src/host/portal.js, web-contents.js, sessions.js.
 * Depends on: src/host/sessions.js, download-item.js, src/webview/page-agent.js (added to pages).
 */

const http = require('http');
const net = require('net');
const tls = require('tls');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DownloadItem } = require('./download-item');

const AGENT_PATH = '/__sshportal/agent.js';
const LOCAL_PATH = '/__sshportal/page/';
const AGENT = fs.readFileSync(path.join(__dirname, '..', 'webview', 'page-agent.js'), 'utf8');

/** Used by: src/host/portal.js. */
class Proxy {
	/**
	 * @param {import('./sessions').Sessions} sessions
	 * @param {string} dataDir - remembers the secret and port, so pages keep their saved storage
	 */
	constructor(sessions, dataDir) {
		this.sessions = sessions;
		this.file = path.join(dataDir, 'proxy.json');
		this.sites = new Map(); // secret host label -> {partition, origin}
		this.pages = new Map(); // id -> html made by the app (its error page)
		this.sockets = new Set();
		this.allowsCertificate = () => false; // replaced by the app's own rule (electron.js)
		this.onFail = null;
		try { this.saved = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.saved = {}; }
		this.secret = this.saved.secret || crypto.randomBytes(32).toString('hex');
	}

	/**
	 * Listens on this computer only, on the same port as last time when it is free.
	 * @returns {Promise<void>}
	 */
	async start() {
		this.server = http.createServer((req, res) => this.handle(req, res));
		this.server.on('upgrade', (req, socket, head) => this.upgrade(req, socket, head));
		this.server.on('connection', (s) => { this.sockets.add(s); s.on('close', () => this.sockets.delete(s)); });
		/** Listens on one port; 0 lets the system choose. */
		const listen = (port) => new Promise((resolve, reject) => {
			this.server.once('error', reject);
			this.server.listen(port, '127.0.0.1', () => { this.server.removeListener('error', reject); resolve(); });
		});
		await listen(this.saved.port || 0).catch(() => listen(0));
		this.port = this.server.address().port;
		try {
			fs.mkdirSync(path.dirname(this.file), { recursive: true });
			fs.writeFileSync(this.file, JSON.stringify({ secret: this.secret, port: this.port }), { mode: 0o600 });
		} catch { /* pages just won't keep their storage */ }
	}

	/** Closes the server and its open sockets. */
	stop() {
		for (const s of this.sockets) { s.destroy(); }
		this.server?.close();
	}

	/** The proxy's address for one site and cookie store. */
	base(partition, origin) {
		const label = `p${crypto.createHmac('sha256', this.secret).update(`${partition}|${origin}`).digest('hex').slice(0, 32)}`;
		this.sites.set(label, { partition, origin });
		return `http://${label}.localhost:${this.port}`;
	}

	/**
	 * The address a frame should load to show a real address.
	 * Used by: web-contents.js (loadURL).
	 * @param {string} partition
	 * @param {string} url
	 * @returns {string}
	 */
	urlFor(partition, url) {
		const u = new URL(url);
		return this.base(partition, u.origin) + u.pathname + u.search + u.hash;
	}

	/**
	 * Serves a page the app wrote itself.
	 * Used by: web-contents.js (loadURL, for the error page).
	 * @param {string} partition
	 * @param {string} html
	 * @returns {string} the address to load
	 */
	serve(partition, html) {
		const id = crypto.randomBytes(8).toString('hex');
		this.pages.set(id, html);
		if (this.pages.size > 50) { this.pages.delete(this.pages.keys().next().value); }
		return this.base(partition, 'local:') + LOCAL_PATH + id;
	}

	/**
	 * The real address behind a proxy address. Other addresses come back unchanged.
	 * Used by: web-contents.js (fromPage).
	 * @param {string} url
	 * @returns {string}
	 */
	realUrl(url) {
		try {
			const u = new URL(url);
			const site = u.port === String(this.port) && u.hostname.endsWith('.localhost') ? this.sites.get(u.hostname.slice(0, -10)) : null;
			if (!site) { return url; }
			return site.origin === 'local:' ? url : site.origin + u.pathname + u.search + u.hash;
		} catch {
			return url;
		}
	}

	/** Which site a request's Host header names, or null for anything that didn't use a secret address. */
	siteOf(req) {
		const host = String(req.headers.host || '');
		const suffix = `.localhost:${this.port}`;
		return host.endsWith(suffix) ? this.sites.get(host.slice(0, -suffix.length)) ?? null : null;
	}

	/** Opens a connection to the real server, applying the app's certificate rule to https. */
	connect(url, callback) {
		const secure = url.protocol === 'https:';
		const host = url.hostname.replace(/^\[|\]$/g, '');
		const port = Number(url.port || (secure ? 443 : 80));
		let done = false;
		/** Reports once. */
		const finish = (err, socket) => { if (!done) { done = true; callback(err, socket); } };
		const socket = secure
			? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, rejectUnauthorized: false, ALPNProtocols: ['http/1.1'] })
			: net.connect({ host, port });
		socket.once('error', (err) => finish(err));
		socket.once(secure ? 'secureConnect' : 'connect', () => {
			// Nothing is sent until the certificate has passed.
			if (secure && !socket.authorized && !this.allowsCertificate(url.href)) {
				socket.destroy();
				finish(new Error(`ERR_CERT_AUTHORITY_INVALID (${socket.authorizationError})`));
				return;
			}
			finish(null, socket);
		});
	}

	/** Sends a request to the real server. */
	send(url, method, headers, callback) {
		let answered = false;
		/** Reports once. */
		const finish = (err, response) => { if (!answered) { answered = true; callback(err, response); } };
		const request = http.request({
			method, headers, path: url.pathname + url.search, host: url.hostname, port: url.port || (url.protocol === 'https:' ? 443 : 80),
			createConnection: (_options, done) => { this.connect(url, done); },
		}, (response) => finish(null, response));
		request.on('error', (err) => finish(err));
		return request;
	}

	/**
	 * Gets an address with a session's cookies, following redirects.
	 * Used by: sessions.js (download).
	 * @param {import('./sessions').Session} session
	 * @param {URL} url
	 * @param {(err: Error|null, response?: import('http').IncomingMessage) => void} callback
	 * @param {number} [hops]
	 */
	fetch(session, url, callback, hops = 0) {
		const cookie = session.for(url).map((c) => `${c.name}=${c.value}`).join('; ');
		this.send(url, 'GET', { host: url.host, ...(cookie ? { cookie } : {}) }, (err, response) => {
			if (!err && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location && hops < 10) {
				response.resume();
				this.fetch(session, new URL(response.headers.location, url), callback, hops + 1);
				return;
			}
			callback(err, response);
		}).end();
	}

	/** The request headers to pass on, rewritten to look as if the frame asked the real server. */
	outgoing(req, site, url) {
		const mine = `http://${req.headers.host}`;
		const headers = { ...req.headers, host: url.host };
		for (const name of ['origin', 'referer']) {
			if (headers[name]?.startsWith(mine)) { headers[name] = site.origin + headers[name].slice(mine.length); }
		}
		// Stored cookies, then any the page's own scripts made.
		const jar = this.sessions.from(site.partition).for(url);
		const fromPage = new Map(String(req.headers.cookie || '').split(';').map((p) => p.trim()).filter((p) => p.includes('=')).map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
		const sent = jar.map((c) => `${c.name}=${!c.httpOnly && fromPage.has(c.name) ? fromPage.get(c.name) : c.value}`);
		for (const [name, value] of fromPage) { if (!jar.some((c) => c.name === name)) { sent.push(`${name}=${value}`); } }
		if (sent.length) { headers.cookie = sent.join('; '); } else { delete headers.cookie; }
		delete headers['accept-encoding']; // pages must arrive uncompressed so the script can be added
		return headers;
	}

	/** Handles one request from a frame. */
	handle(req, res) {
		const site = this.siteOf(req);
		if (!site) { res.writeHead(403).end('Not allowed.'); return; }
		if (req.url === AGENT_PATH) { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end(AGENT); return; }
		if (site.origin === 'local:') {
			const html = this.pages.get(req.url.slice(LOCAL_PATH.length));
			res.writeHead(html ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }).end(addAgent(html ?? 'Gone.', ''));
			return;
		}
		const url = new URL(site.origin + req.url);
		const framed = ['iframe', 'document', 'frame'].includes(req.headers['sec-fetch-dest']);
		const session = this.sessions.from(site.partition);
		const upstream = this.send(url, req.method, this.outgoing(req, site, url), (err, response) => {
			if (err) {
				if (framed && this.onFail) { this.onFail(site, url.href, err.message); }
				if (!res.headersSent) { res.writeHead(502, { 'content-type': 'text/html; charset=utf-8' }); }
				res.end(addAgent(`<body><h3>Couldn't load this page</h3><p>${escape(err.message)}</p></body>`, ''));
				return;
			}
			this.reply(req, res, { site, url, session, response, framed });
		});
		req.on('aborted', () => upstream.destroy());
		req.pipe(upstream);
	}

	/** Passes the server's answer back to the frame. */
	reply(req, res, { site, url, session, response, framed }) {
		const headers = { ...response.headers };
		const stored = session.store(url, [headers['set-cookie'] ?? []].flat());
		// Only cookies the page's scripts may read are given to the frame; the rest stay here.
		const visible = stored.filter((c) => !c.httpOnly).map((c) => `${c.name}=${c.value}; Path=${c.path}; SameSite=None; Secure${c.expirationDate ? `; Expires=${new Date(c.expirationDate * 1000).toUTCString()}` : ''}`);
		if (visible.length) { headers['set-cookie'] = visible; } else { delete headers['set-cookie']; }
		if (headers.location) {
			const to = new URL(headers.location, url);
			if (/^https?:$/.test(to.protocol)) { headers.location = this.urlFor(site.partition, to.href); }
		}
		if (framed && /^\s*attachment/i.test(headers['content-disposition'] || '') && response.statusCode === 200) {
			res.writeHead(204).end(); // the page stays where it is, as in a browser
			this.sessions.receive(session, new DownloadItem(this.sessions.portal, url.href, response));
			return;
		}
		delete headers['x-frame-options'];
		delete headers['strict-transport-security'];
		headers['referrer-policy'] = 'same-origin'; // keeps the secret address away from other sites
		const policy = headers['content-security-policy'];
		const nonce = /'nonce-([^']+)'/.exec(String(policy || ''))?.[1] ?? '';
		if (policy) { headers['content-security-policy'] = relax(String(policy)); }
		delete headers['content-security-policy-report-only'];
		const html = /^text\/html/i.test(headers['content-type'] || '') && !headers['content-encoding'] && req.method !== 'HEAD';
		if (!html || !framed) {
			res.writeHead(response.statusCode, headers);
			response.pipe(res);
			return;
		}
		const chunks = [];
		let size = 0;
		response.on('data', (c) => { size += c.length; chunks.push(c); });
		response.on('end', () => {
			let body = Buffer.concat(chunks).toString('latin1'); // byte for byte, whatever the page's encoding
			body = addAgent(body, nonce);
			if (session.forgotten.delete(url.host)) { body = body.replace(AGENT_PATH, `${AGENT_PATH}?forget=1`); }
			const out = Buffer.from(body, 'latin1');
			delete headers['transfer-encoding'];
			delete headers.etag;
			headers['content-length'] = out.length;
			headers['cache-control'] = 'no-store';
			res.writeHead(response.statusCode, headers);
			res.end(out);
		});
		response.on('error', () => res.destroy());
	}

	/** Passes a WebSocket (used by Cockpit, Portainer and others) straight through. */
	upgrade(req, socket, head) {
		const site = this.siteOf(req);
		if (!site || site.origin === 'local:') { socket.destroy(); return; }
		const url = new URL(site.origin + req.url);
		const headers = this.outgoing(req, site, url);
		socket.on('error', () => {});
		this.connect(url, (err, upstream) => {
			if (err) { socket.destroy(); return; }
			const lines = Object.entries(headers).flatMap(([name, value]) => [value].flat().map((v) => `${name}: ${v}`));
			upstream.write(`${req.method} ${req.url} HTTP/1.1\r\n${lines.join('\r\n')}\r\n\r\n`);
			if (head.length) { upstream.write(head); }
			upstream.on('error', () => socket.destroy());
			socket.on('close', () => upstream.destroy());
			upstream.on('close', () => socket.destroy());
			upstream.pipe(socket);
			socket.pipe(upstream);
		});
	}
}

/**
 * Adds the page script as the first thing in a page.
 * Used by: Proxy.handle, Proxy.reply.
 * @param {string} html
 * @param {string} nonce - the page's script nonce, if it uses one
 * @returns {string}
 */
function addAgent(html, nonce) {
	const tag = `<script src="${AGENT_PATH}"${nonce ? ` nonce="${nonce}"` : ''}></script>`;
	const head = /<head(\s[^>]*)?>/i.exec(html) ?? /<html(\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
	return head ? html.slice(0, head.index + head[0].length) + tag + html.slice(head.index + head[0].length) : tag + html;
}

/**
 * Loosens a page's security policy just enough to be framed and to run the page script.
 * Used by: Proxy.reply.
 * @param {string} policy - Content-Security-Policy value
 * @returns {string}
 */
function relax(policy) {
	return policy.split(';').map((d) => d.trim()).filter((d) => d && !/^(frame-ancestors|upgrade-insecure-requests)\b/i.test(d))
		.map((d) => (/^(script-src|script-src-elem|default-src)\b/i.test(d) && !/'self'/.test(d) ? `${d.replace(/\s'none'/, '')} 'self'` : d)).join('; ');
}

/**
 * Makes text safe to put in a page.
 * @param {string} s
 * @returns {string}
 */
const escape = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

module.exports = { Proxy, addAgent, relax };

// References:
// https://nodejs.org/api/http.html
// https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Content-Security-Policy/frame-ancestors
