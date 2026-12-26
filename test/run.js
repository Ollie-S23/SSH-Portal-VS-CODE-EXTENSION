/**
 * @file run.js: tests the extension end to end in plain Node: the unchanged app signs in to a throwaway SSH
 * server on this computer, and its web page is fetched through the extension's proxy.
 *
 * Used by: `npm test`.
 * Depends on: src/host/portal.js, test/fake-vscode.js, ssh2.
 */

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { Server } = require('ssh2');
const { Portal } = require('../src/host/portal');
const { relax, addAgent } = require('../src/host/proxy');
const { suggestedName } = require('../src/host/download-item');
const { fakeVscode } = require('./fake-vscode');

/** Listens on a free port of this computer. */
const listen = (server) => new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));

/**
 * A web app that behaves awkwardly, as real server apps do: refuses frames, needs a cookie, redirects.
 * @returns {http.Server}
 */
function webApp() {
	return http.createServer((req, res) => {
		if (req.url === '/login') {
			res.writeHead(302, { location: `http://${req.headers.host}/home`, 'set-cookie': ['session=abc; HttpOnly; SameSite=Lax; Max-Age=600', 'csrf=xyz; Path=/'] }).end();
			return;
		}
		if (req.url === '/file') {
			res.writeHead(200, { 'content-disposition': 'attachment; filename="report.txt"', 'content-length': 5 }).end('hello');
			return;
		}
		res.writeHead(200, { 'content-type': 'text/html', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'" });
		res.end(`<!doctype html><html><head><title>Test</title></head><body>cookie:${req.headers.cookie || ''} origin:${req.headers.origin || ''}</body></html>`);
	});
}

/**
 * An SSH server that accepts one password and allows tunnels to this computer.
 * @returns {Server}
 */
function sshServer() {
	const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs1', format: 'pem' }, publicKeyEncoding: { type: 'pkcs1', format: 'pem' } });
	return new Server({ hostKeys: [privateKey] }, (client) => {
		client.on('error', () => {});
		client.on('authentication', (ctx) => (ctx.method === 'password' && ctx.password === 'test-only' ? ctx.accept() : ctx.reject(['password'])));
		client.on('ready', () => {
			client.on('tcpip', (accept, reject, info) => {
				const socket = net.connect(info.destPort, '127.0.0.1', () => { const channel = accept(); socket.pipe(channel).pipe(socket); });
				socket.on('error', () => reject());
			});
			client.on('session', (accept) => {
				const session = accept();
				session.on('pty', (ok) => ok?.());
				session.on('shell', (ok) => { const stream = ok(); stream.write('ready$ '); stream.on('data', (d) => stream.write(d)); });
			});
		});
	});
}

/** A GET request through the proxy, as a frame would make it. */
function get(url, headers = {}) {
	const u = new URL(url);
	return new Promise((resolve, reject) => {
		http.get({ host: '127.0.0.1', port: u.port, path: u.pathname + u.search, headers: { host: u.host, 'sec-fetch-dest': 'iframe', ...headers } }, (res) => {
			let body = '';
			res.on('data', (c) => { body += c; });
			res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
		}).on('error', reject);
	});
}

/** Waits until a condition holds. */
async function until(check) {
	for (let i = 0; i < 200; i++) {
		if (check()) { return; }
		await new Promise((r) => setTimeout(r, 25));
	}
	throw new Error('Timed out.');
}

/** Runs every check. */
async function main() {
	assert.strictEqual(relax("default-src 'none'; frame-ancestors 'self'"), "default-src 'self'");
	assert.ok(addAgent('<html><head><title>x</title></head></html>', 'n1').includes('<head><script src="/__sshportal/agent.js" nonce="n1">'));
	assert.strictEqual(suggestedName('http://a/b', { 'content-disposition': 'attachment; filename="../x.txt"' }), 'x.txt');

	const web = webApp();
	const ssh = sshServer();
	const webPort = await listen(web);
	const sshPort = await listen(ssh);
	const data = fs.mkdtempSync(path.join(os.tmpdir(), 'sshportal-'));
	const vscode = fakeVscode();
	const root = path.join(__dirname, '..');
	const portal = new Portal(vscode, root, data);
	try {
		await portal.start();
		const call = (channel, ...args) => portal.electron.invoke(channel, args);

		// The screen is the app's own page, pointed at webview addresses.
		const html = portal.panel.webview.html;
		assert.ok(html.includes('id="connect-screen"') && html.includes('contextBridge.exposeInMainWorld') && html.includes('frame-src http://*.localhost:*'));
		assert.ok(!/(src|href)="(functions|style|node_modules)\//.test(html), 'a file address was not rewritten');

		assert.strictEqual((await call('get-config')).features.updates.update_button, false);
		assert.deepStrictEqual((await call('get-state')).connections, []);

		const details = { host: '127.0.0.1', port: sshPort, username: 'tester', authType: 'password', password: 'wrong', pages: [{ name: 'App', port: webPort, path: '/', scheme: 'http', tunnel: true }], save: true };
		assert.strictEqual((await call('connect', details)).ok, false);
		const connected = await call('connect', { ...details, password: 'test-only' });
		assert.strictEqual(connected.ok, true, connected.error);
		assert.ok(!fs.readFileSync(path.join(data, 'connections.json'), 'utf8').includes('test-only'), 'the password was saved');

		// Selecting the tab creates a frame that loads through the proxy.
		assert.strictEqual(await call('select-tab', connected.pages[0].id), true);
		await until(() => vscode.sent.some((m) => m.type === 'frame-load'));
		const { src } = vscode.sent.find((m) => m.type === 'frame-load');
		assert.match(src, /^http:\/\/p[0-9a-f]{32}\.localhost:\d+\/$/);
		const page = await get(src);
		assert.strictEqual(page.status, 200);
		assert.ok(!page.headers['x-frame-options'] && !page.headers['content-security-policy'].includes('frame-ancestors'));
		assert.ok(page.body.includes('/__sshportal/agent.js'));

		// Without the secret address nothing is served.
		assert.strictEqual((await get(src.replace(/p[0-9a-f]{32}\./, ''))).status, 403);

		// Sign-in cookies stay in the extension; only script-readable ones reach the frame; redirects stay proxied.
		const login = await get(`${src}login`);
		assert.strictEqual(login.status, 302);
		assert.strictEqual(login.headers.location, `${src}home`);
		assert.deepStrictEqual(login.headers['set-cookie'].map((c) => c.split('=')[0]), ['csrf']);
		const home = await get(`${src}home`, { origin: new URL(src).origin });
		assert.ok(home.body.includes('session=abc') && home.body.includes('csrf=xyz'));
		assert.match(home.body, /origin:http:\/\/127\.0\.0\.1:\d+/);

		// A download goes through the app's own download list.
		assert.strictEqual((await get(`${src}file`)).status, 204);
		await until(() => vscode.sent.some((m) => m.type === 'push' && m.channel === 'download' && m.args[0].state === 'completed'));
		const done = vscode.sent.filter((m) => m.type === 'push' && m.channel === 'download').pop().args[0];
		assert.strictEqual(fs.readFileSync(done.path, 'utf8'), 'hello');
		fs.rmSync(done.path);

		// Right-click reaches the app's own menu; a chosen item runs.
		portal.electron.fromPage(vscode.sent.find((m) => m.type === 'frame-add').view, { kind: 'context', link: `${src}home`, x: 1, y: 2 });
		const menu = vscode.sent.filter((m) => m.type === 'menu').pop().items.map((i) => i.label);
		assert.deepStrictEqual(menu.slice(0, 4), ['Open link', 'Open link in your browser', 'Save link as…', 'Copy link address']);
		portal.electron.menuPicked(3);
		await new Promise((r) => setTimeout(r, 20));
		assert.strictEqual(await vscode.env.clipboard.readText(), `http://127.0.0.1:${new URL(await realTarget(portal, src)).port}/home`);

		// The server terminal.
		assert.strictEqual((await call('term-open', { id: 't1', kind: 'ssh', cols: 80, rows: 24 })).ok, true);
		await until(() => vscode.sent.some((m) => m.channel === 'term-data' && m.args[1].includes('ready$')));

		// Local files, including a delete that goes to the bin.
		assert.strictEqual((await call('local-mkfile', data, 'a.txt')).ok, true);
		assert.ok((await call('local-list', data)).entries.some((e) => e.name === 'a.txt'));
		await call('local-delete', [path.join(data, 'a.txt')]);
		assert.deepStrictEqual(vscode.log.find((l) => l[0] === 'delete').slice(2), [{ recursive: true, useTrash: true }]);

		await call('disconnect');
		assert.ok(vscode.sent.some((m) => m.type === 'frame-remove'));
		console.log('ALL TESTS PASSED');
	} finally {
		portal.dispose();
		web.close();
		ssh.close();
		fs.rmSync(data, { recursive: true, force: true });
	}
}

/** The real address behind a proxy address. */
const realTarget = async (portal, src) => portal.proxy.realUrl(src); // the tunnel's address

main().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });

// Reference: https://github.com/mscdex/ssh2#server-examples
