// @ts-check
/**
 * @file bridge.js: the webview's half of the stand-in. Gives the app's preload.js the "electron" objects it
 * asks for, holds the web page frames, and draws the right-click menu.
 *
 * Used by: src/host/html.js (loads it before the app's scripts).
 * Depends on: src/host/portal.js (messages), src/webview/overrides.css.
 */
(() => {
	// @ts-ignore acquireVsCodeApi is provided by VS Code.
	const vscode = acquireVsCodeApi();
	/** @type {Map<number, {resolve: (v: any) => void, reject: (e: Error) => void}>} Calls waiting for a reply. */
	const waiting = new Map();
	/** @type {Map<string, Function[]>} Listeners added with ipcRenderer.on. */
	const listeners = new Map();
	/** @type {Map<number, HTMLIFrameElement>} View number to frame. */
	const frames = new Map();
	let calls = 0;
	/** @type {HTMLElement|null} */
	let menu = null;
	let pointer = { view: 0, x: 0, y: 0 };

	/** Stand-ins for the three Electron objects preload.js uses. */
	const electron = {
		contextBridge: { exposeInMainWorld: (/** @type {string} */ name, /** @type {object} */ api) => { /** @type {any} */ (window)[name] = api; } },
		ipcRenderer: {
			invoke: (/** @type {string} */ channel, /** @type {any[]} */ ...args) => new Promise((resolve, reject) => {
				// Messages are JSON, where a missing last argument would arrive as null instead of undefined.
				while (args.length && args[args.length - 1] === undefined) args.pop();
				waiting.set(++calls, { resolve, reject });
				vscode.postMessage({ type: 'invoke', id: calls, channel, args });
			}),
			on: (/** @type {string} */ channel, /** @type {Function} */ fn) => { listeners.set(channel, [...(listeners.get(channel) ?? []), fn]); },
		},
		// VS Code webviews don't say where a file dropped from another program is kept.
		webUtils: { getPathForFile: () => '' },
	};
	/** @type {any} */ (window).sshPortalRequire = () => electron;

	/** Removes the right-click menu. */
	const closeMenu = () => { menu?.remove(); menu = null; };

	/** @param {{label: string, separator: boolean, enabled: boolean}[]} items */
	const showMenu = (items) => {
		closeMenu();
		menu = document.createElement('div');
		menu.className = 'sp-menu';
		items.forEach((item, index) => {
			if (item.separator) { menu?.append(document.createElement('hr')); return; }
			const button = Object.assign(document.createElement('button'), { type: 'button', textContent: item.label, disabled: !item.enabled });
			button.addEventListener('click', () => { closeMenu(); vscode.postMessage({ type: 'menu', index }); });
			menu?.append(button);
		});
		document.body.append(menu);
		const frame = frames.get(pointer.view)?.getBoundingClientRect();
		menu.style.left = `${Math.max(0, Math.min((frame?.left ?? 0) + pointer.x, innerWidth - menu.offsetWidth - 4))}px`;
		menu.style.top = `${Math.max(0, Math.min((frame?.top ?? 0) + pointer.y, innerHeight - menu.offsetHeight - 4))}px`;
	};

	/** @param {any} m A message from the extension. */
	const fromExtension = (m) => {
		const frame = frames.get(m.view);
		switch (m.type) {
			case 'reply': {
				const call = waiting.get(m.id);
				waiting.delete(m.id);
				if (m.error) call?.reject(new Error(m.error)); else call?.resolve(m.result);
				break;
			}
			case 'push': for (const fn of listeners.get(m.channel) ?? []) fn({}, ...m.args); break;
			case 'frame-add': {
				const added = Object.assign(document.createElement('iframe'), { className: 'sp-frame', title: 'Web page' });
				added.setAttribute('allow', 'clipboard-read; clipboard-write');
				frames.set(m.view, added);
				document.body.append(added);
				break;
			}
			case 'frame-remove': frame?.remove(); frames.delete(m.view); closeMenu(); break;
			case 'frame-load': if (frame) frame.src = m.src; break;
			case 'frame-visible': if (frame) frame.hidden = !m.visible; closeMenu(); break;
			case 'frame-bounds':
				if (frame) Object.assign(frame.style, { left: `${m.bounds.x}px`, top: `${m.bounds.y}px`, width: `${m.bounds.width}px`, height: `${m.bounds.height}px` });
				break;
			case 'frame-command': frame?.contentWindow?.postMessage({ sshPortalCommand: m.name, text: m.text }, '*'); break;
			case 'menu': showMenu(m.items); break;
			default: break;
		}
	};

	window.addEventListener('message', (event) => {
		const data = event.data;
		if (!data) return;
		// Messages from a web page are only passed on if they come from one of our frames.
		if (data.sshPortal) {
			for (const [view, frame] of frames) {
				if (event.source !== frame.contentWindow) continue;
				if (data.sshPortal.kind === 'context') pointer = { view, x: Number(data.sshPortal.x) || 0, y: Number(data.sshPortal.y) || 0 };
				if (data.sshPortal.kind === 'click') closeMenu();
				else vscode.postMessage({ type: 'agent', view, data: data.sshPortal });
			}
			return;
		}
		// Extension messages never come from a frame.
		if (![...frames.values()].some((f) => f.contentWindow === event.source)) fromExtension(data);
	});

	/** Tells the extension the size of the tab. */
	const report = () => vscode.postMessage({ type: 'size', width: window.innerWidth, height: window.innerHeight });
	window.addEventListener('resize', report);
	window.addEventListener('DOMContentLoaded', report);
	document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(/** @type {Node} */ (e.target))) closeMenu(); });
	document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
})();

// References:
// https://code.visualstudio.com/api/extension-guides/webview#passing-messages-from-a-webview-to-an-extension
