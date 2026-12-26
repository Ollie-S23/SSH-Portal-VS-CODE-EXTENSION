// @ts-check
/**
 * @file page-agent.js: a small script the proxy adds to every web page. It tells the extension what
 * Electron would have told the app: where the page is, links that leave it, right-clicks, downloads and Esc.
 *
 * Used by: src/host/proxy.js (serves it); messages are read by src/webview/bridge.js and src/host/web-contents.js.
 */
(() => {
	// Only the outer page of a tab reports; pages framed inside it are left alone.
	if (window.parent === window || /** @type {any} */ (window).sshPortalAgent) return;
	/** @type {any} */ (window).sshPortalAgent = true;
	try { if (window.parent.location.host === location.host) return; } catch { /* a different origin: this is the outer page */ }

	const parent = window.parent;
	const script = /** @type {HTMLScriptElement|null} */ (document.currentScript);
	if (script?.src.endsWith('?forget=1')) {
		// "Remember site data" was unticked: clear what this site kept in the frame.
		try { localStorage.clear(); sessionStorage.clear(); } catch { /* storage blocked */ }
		for (const pair of document.cookie.split(';')) document.cookie = `${pair.split('=')[0].trim()}=; Max-Age=0; Path=/; SameSite=None; Secure`;
	}

	// The tab is a frame of another site, where a cookie without "SameSite=None; Secure" is refused.
	// Pages that keep a security token in a script-set cookie would break, so those words are added.
	const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
	if (cookie?.set) {
		Object.defineProperty(document, 'cookie', {
			configurable: true,
			get: () => cookie.get?.call(document),
			set: (value) => {
				const kept = String(value).split(';').filter((part) => !/^\s*(samesite|secure)\b/i.test(part));
				cookie.set?.call(document, `${kept.join(';')}; SameSite=None; Secure`);
			},
		});
	}

	/** @param {object} message */
	const tell = (message) => parent.postMessage({ sshPortal: message }, '*');
	/** Reports the page's address. */
	const where = (inPage = false) => tell({ kind: 'location', url: location.href, inPage });
	/** @param {string} url Address on another site (or port). */
	const elsewhere = (url) => /^https?:/i.test(url) && new URL(url).origin !== location.origin;
	/** The selected text, inside a text box or in the page. */
	const selection = () => {
		const field = /** @type {any} */ (document.activeElement);
		return typeof field?.selectionStart === 'number' ? field.value.slice(field.selectionStart, field.selectionEnd) : String(getSelection() ?? '');
	};
	/** @param {string} url A blob: or data: address the page made. @param {string} name */
	const sendFile = async (url, name) => {
		try {
			const blob = await (await fetch(url)).blob();
			const reader = new FileReader();
			reader.onload = () => tell({ kind: 'file', name, data: reader.result });
			reader.readAsDataURL(blob);
		} catch { /* the page's policy refused it */ }
	};

	where();
	window.addEventListener('popstate', () => where(true));
	window.addEventListener('hashchange', () => where(true));
	for (const name of /** @type {const} */ (['pushState', 'replaceState'])) {
		const original = history[name].bind(history);
		history[name] = (data, unused, url) => { original(data, unused, url); where(true); };
	}

	window.open = (url) => {
		if (url) tell({ kind: 'link', url: new URL(url, location.href).href, newWindow: true });
		return null;
	};

	document.addEventListener('click', (event) => {
		tell({ kind: 'click' });
		const link = /** @type {HTMLAnchorElement|null} */ (/** @type {Element} */ (event.target)?.closest?.('a[href]'));
		if (!link || event.defaultPrevented) return;
		const href = link.href;
		if (link.hasAttribute('download')) {
			event.preventDefault();
			if (/^(blob|data):/i.test(href)) sendFile(href, link.download || 'download'); else tell({ kind: 'download', url: href });
		} else if (link.target === '_blank' || event.ctrlKey || event.metaKey) {
			event.preventDefault();
			tell({ kind: 'link', url: href, newWindow: true });
		} else if (elsewhere(href)) {
			event.preventDefault();
			tell({ kind: 'link', url: href, newWindow: false });
		}
	});

	document.addEventListener('contextmenu', (event) => {
		if (event.defaultPrevented) return; // the page has its own menu
		event.preventDefault();
		const target = /** @type {Element} */ (event.target);
		const link = /** @type {HTMLAnchorElement|null} */ (target.closest?.('a[href]'));
		const editable = Boolean(target.closest?.('input, textarea, [contenteditable=""], [contenteditable="true"]'));
		tell({ kind: 'context', x: event.clientX, y: event.clientY, link: link?.href ?? '', image: target.tagName === 'IMG' ? /** @type {HTMLImageElement} */ (target).currentSrc : '', editable, selection: selection() });
	});

	window.addEventListener('keydown', (event) => { if (event.key === 'Escape') tell({ kind: 'escape' }); });

	window.addEventListener('message', async (event) => {
		if (event.source !== parent) return;
		const command = event.data?.sshPortalCommand;
		if (command === 'copy' || command === 'cut') {
			tell({ kind: 'copied', text: selection() });
			if (command === 'cut') document.execCommand('delete');
		} else if (command === 'paste') document.execCommand('insertText', false, String(event.data.text ?? ''));
		else if (command === 'undo' || command === 'redo' || command === 'selectAll') document.execCommand(command);
		else if (command === 'copyImage') {
			const [x, y] = String(event.data.text).split(',').map(Number);
			const image = /** @type {HTMLImageElement} */ (document.elementFromPoint(x, y));
			if (image?.tagName !== 'IMG') return;
			const canvas = Object.assign(document.createElement('canvas'), { width: image.naturalWidth, height: image.naturalHeight });
			canvas.getContext('2d')?.drawImage(image, 0, 0);
			canvas.toBlob((blob) => { if (blob) navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {}); });
		}
	});
})();

// References:
// https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage
