/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { exec, spawn } from 'child_process';
import { app, BrowserWindow, dialog, globalShortcut, ipcMain, screen, shell } from 'electron';
import { createReadStream, createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import * as fs from 'node:fs/promises';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';
import zlib from 'node:zlib';
import os from 'os';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { promisify } from 'util';
const run = promisify(exec);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const appIconPath =
	process.platform === 'linux' ? path.join(__dirname, 'icon.png') : path.join(__dirname, 'dist', 'icon.png');

const getArgValue = (name) => {
	const prefix = `${name}=`;
	const arg = process.argv.find((a) => a.startsWith(prefix));
	if (arg) {
		return arg.slice(prefix.length);
	}
	const index = process.argv.indexOf(name);
	const value = index === -1 ? undefined : process.argv[index + 1];
	if (!value || value.startsWith('-')) {
		return null;
	}
	return value;
};
const isGameTestProcess = process.argv.includes('--rpm-game-test');
const projectLocation = getArgValue('--rpm-game-project');
const gameTestBattleTest = getArgValue('--rpm-game-battle') === 'true';
let initialEditorProjectPath = null;

if (!isGameTestProcess) {
	const projectArgument =
		projectLocation ??
		process.argv.find((arg) => !arg.startsWith('--') && path.extname(arg).toLowerCase() === '.rpmg');

	if (projectArgument) {
		initialEditorProjectPath = path.resolve(projectArgument);
	}
}

const isMac = process.platform === 'darwin';

const createSplash = (title) => {
	const splashPath = path.join(__dirname, 'updater', 'splash.html');
	const splashURL = `${pathToFileURL(splashPath).href}${title ? `?title=${encodeURIComponent(title)}` : ''}`;
	splash = new BrowserWindow({
		width: 650,
		height: 440,
		frame: false,
		alwaysOnTop: true,
		transparent: true,
		center: true,
		hasShadow: false,
		icon: path.join(__dirname, 'updater', 'icon.png'),
	});
	splash.loadURL(splashURL);
	return new Promise((resolve) => splash.webContents.once('did-finish-load', resolve));
};

const setSplashProgress = (text) => {
	if (splash && !splash.isDestroyed()) {
		splash.webContents.executeJavaScript(
			`document.getElementById('progress').textContent = ${JSON.stringify(text)};`,
		);
	}
};

const runRPMEngine = async () => {
	updater?.close();
	updater = null;
	await createSplash();
	setTimeout(() => {
		if (splash && !splash.isDestroyed()) {
			splash.hide();
			setImmediate(() => {
				if (splash && !splash.isDestroyed()) {
					splash.close();
					splash = null;
				}
			});
		}
	}, 2000);
	window = new BrowserWindow({
		width: screen.getPrimaryDisplay().size.width - 100,
		height: screen.getPrimaryDisplay().size.height - 100,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			webSecurity: false,
			preload: path.join(__dirname, 'preload.js'),
			additionalArguments: [`--appPath=${app.getAppPath()}`],
		},
		icon: appIconPath,
		frame: isMac,
		hasShadow: !isMac,
	});
	const editorWindow = window;
	editorWindow.on('closed', () => {
		if (window === editorWindow) {
			window = null;
		}
	});
	window.removeMenu();
	if (!isMac) {
		window.maximize();
	}
	window.loadFile(path.join(__dirname, 'dist', 'index.html'));
	window.on('maximize', () => {
		window.webContents.send('is-maximized');
	});
	window.on('unmaximize', () => {
		window.webContents.send('is-unmaximized');
	});
	isReadyToClose = false;
	window.on('close', (e) => {
		if (!isReadyToClose) {
			e.preventDefault();
			window.webContents.send('before-close');
		}
	});
};

const createGameWindow = (location, battleTest = false) => {
	const gameWindow = new BrowserWindow({
		title: '',
		width: 640,
		height: 480,
		resizable: false,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			webSecurity: false,
			preload: path.join(__dirname, 'preload.js'),
			additionalArguments: [`--appPath=${app.getAppPath()}`],
		},
		icon: appIconPath,
	});
	gameWindow.loadFile(path.join(__dirname, 'dist', 'index.html'), {
		query: { project: location, battleTest },
	});
	gameWindow.removeMenu();
	gameWindow.webContents.on('did-finish-load', () => {
		if (!gameWindow.isDestroyed()) {
			gameWindow.focus();
			gameWindow.webContents.focus();
		}
	});
	return gameWindow;
};

const runRPMGame = async (location, battleTest = false) => {
	if (!location) {
		app.quit();
		return;
	}
	game = createGameWindow(location, battleTest);
	game.on('close', () => {
		game = null;
		app.quit();
	});
};

const openGameInProcess = (location, battleTest = false) => {
	if (game && !game.isDestroyed()) {
		game.close();
	}
	const gameWindow = createGameWindow(location, !!battleTest);
	game = gameWindow;
	gameWindow.on('closed', () => {
		if (game === gameWindow) {
			game = null;
			if (window && !window.isDestroyed()) {
				window.webContents.send('game-test-exited');
			}
		}
	});
};

const spawnGameProcess = (args) =>
	new Promise((resolve, reject) => {
		let child;
		try {
			child = spawn(process.execPath, args, {
				stdio: 'ignore',
				cwd: __dirname,
			});
		} catch (error) {
			reject(error);
			return;
		}
		const onSpawn = () => {
			child.removeListener('error', onError);
			resolve(child);
		};
		const onError = (error) => {
			child.removeListener('spawn', onSpawn);
			reject(error);
		};
		child.once('spawn', onSpawn);
		child.once('error', onError);
	});

async function extractTarGz(tarPath, destDir) {
	await fs.mkdir(destDir, { recursive: true });
	await run(`tar -xzf "${tarPath}" -C "${destDir}"`);
	if (process.platform === 'darwin') {
		// Strip quarantine so Gatekeeper doesn't block the extracted app
		await run(`xattr -r -d com.apple.quarantine "${destDir}"`).catch(() => {});
	}
}

const getBackendCachePath = () => {
	let dir;
	try {
		dir = app.getPath('userData');
	} catch {
		dir = os.tmpdir();
	}
	return path.join(dir, 'gpu-backend');
};

const LINUX_ANGLE_BACKENDS = ['gl', 'vulkan', 'swiftshader'];
const PENDING_BACKEND_PREFIX = 'try-';

const readBackendCache = () => {
	try {
		const value = readFileSync(getBackendCachePath(), 'utf8').trim();
		const backend = value.startsWith(PENDING_BACKEND_PREFIX) ? value.slice(PENDING_BACKEND_PREFIX.length) : value;
		if (LINUX_ANGLE_BACKENDS.includes(backend)) {
			return { backend, pending: backend !== value };
		}
	} catch {}
	return null;
};

const getLinuxAngleBackend = () => readBackendCache()?.backend ?? 'gl';

const probeGL = async () => {
	const probe = new BrowserWindow({
		width: 1,
		height: 1,
		show: false,
		webPreferences: { nodeIntegration: false, contextIsolation: true },
	});
	let timeout;
	try {
		await probe.loadURL('about:blank');
		const result = await Promise.race([
			probe.webContents.executeJavaScript(`(() => {
				try {
					const canvas = document.createElement('canvas');
					const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
					if (!gl) return { renderer: '', shaders: false };
					const ext = gl.getExtension('WEBGL_debug_renderer_info');
					const renderer = String(
						(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) ?? '',
					);
					const compile = (type, source) => {
						const shader = gl.createShader(type);
						if (!shader) return null;
						gl.shaderSource(shader, source);
						gl.compileShader(shader);
						return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
					};
					const vert = compile(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }');
					const frag = compile(gl.FRAGMENT_SHADER, 'precision mediump float; void main() { gl_FragColor = vec4(1.0); }');
					let shaders = false;
					if (vert && frag) {
						const program = gl.createProgram();
						gl.attachShader(program, vert);
						gl.attachShader(program, frag);
						gl.linkProgram(program);
						shaders = !!gl.getProgramParameter(program, gl.LINK_STATUS);
					}
					return { renderer, shaders };
				} catch {
					return { renderer: '', shaders: false };
				}
			})();`),
			new Promise((resolve) => {
				timeout = setTimeout(() => resolve({ renderer: '', shaders: false }), 10000);
			}),
		]);
		return { renderer: String(result?.renderer ?? '').trim(), shaders: !!result?.shaders };
	} catch {
		return { renderer: '', shaders: false };
	} finally {
		clearTimeout(timeout);
		if (!probe.isDestroyed()) {
			probe.destroy();
		}
	}
};

const ensureLinuxAngleBackend = async () => {
	if (process.platform !== 'linux' || isGameTestProcess) {
		return false;
	}
	const cache = readBackendCache();
	if (cache !== null && !cache.pending) {
		return false;
	}
	const backend = cache?.backend ?? 'gl';
	let result = await probeGL();
	if (result.renderer.length === 0 || !result.shaders) {
		result = await probeGL();
	}
	console.log(`[gpu-backend] ${backend}: glRenderer = "${result.renderer}", shaders = ${result.shaders}`);
	const broken = result.renderer.length === 0 || !result.shaders;
	const software = backend === 'gl' && /llvmpipe|softpipe|swrast|software/i.test(result.renderer);
	const next = LINUX_ANGLE_BACKENDS[LINUX_ANGLE_BACKENDS.indexOf(backend) + 1];
	if ((broken || software) && next) {
		console.log(`[gpu-backend] ${backend} unusable, switching to ${next} and relaunching`);
		writeFileSync(getBackendCachePath(), `${PENDING_BACKEND_PREFIX}${next}`);
		app.relaunch();
		app.exit(0);
		return true;
	}
	writeFileSync(getBackendCachePath(), backend);
	return false;
};

app.commandLine.appendSwitch('high-dpi-support', 'true');
if (isMac) {
	app.commandLine.appendSwitch('force-device-scale-factor', '1');
} else {
	app.commandLine.appendSwitch('ignore-gpu-blocklist');
}
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');
if (process.platform === 'linux') {
	app.commandLine.appendSwitch('disable-gpu-sandbox');
	app.commandLine.appendSwitch('no-sandbox');
	app.commandLine.appendSwitch('use-gl', 'angle');
	app.commandLine.appendSwitch('use-angle', getLinuxAngleBackend());
	if (getLinuxAngleBackend() === 'swiftshader') {
		app.commandLine.appendSwitch('enable-unsafe-swiftshader');
	}
	if (isGameTestProcess) {
		app.commandLine.appendSwitch('force-device-scale-factor', '1');
	}
}

const MIME_TYPES = {
	// Images
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	gif: 'image/gif',
	webp: 'image/webp',
	svg: 'image/svg+xml',

	// Audio
	mp3: 'audio/mpeg',
	wav: 'audio/wav',
	ogg: 'audio/ogg',

	// Video
	mp4: 'video/mp4',
	webm: 'video/webm',
	ogv: 'video/ogg',

	// Fonts
	ttf: 'font/ttf',
	otf: 'font/otf',
	woff: 'font/woff',
	woff2: 'font/woff2',

	// Documents
	pdf: 'application/pdf',

	// Archives
	zip: 'application/zip',
	rar: 'application/vnd.rar',
	'7z': 'application/x-7z-compressed',

	// OBJ
	obj: 'model/obj',
	mtl: 'text/plain',

	// GLTF
	gltf: 'model/gltf+json',
	glb: 'model/gltf-binary',
};

const getMimeType = (filePath) => {
	const ext = path.extname(filePath).toLowerCase().replace('.', '');
	return MIME_TYPES[ext] || 'application/octet-stream';
};

let window;
let game;
let gameProcess;
let gameLaunchPromise = Promise.resolve();
let updater;
let splash;

const isEditorSender = (event) => !!window && !window.isDestroyed() && event.sender === window.webContents;
let isReadyToClose = false;

const openUpdater = (manual = false, isEngineDownloaded = true) => {
	updater = new BrowserWindow({
		width: 600,
		height: manual || !isEngineDownloaded ? 310 : 150,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			preload: path.join(__dirname, 'preload.js'),
			additionalArguments: [`--appPath=${app.getAppPath()}`],
		},
		icon: appIconPath,
		frame: true,
	});
	updater.removeMenu();
	updater.loadFile(path.join(__dirname, 'updater', 'index.html'), { query: { manual: String(manual) } });
	updater.on('closed', () => {
		updater = null;
	});
};

const closeGameProcess = async () => {
	const child = gameProcess;
	if (!child) {
		return;
	}
	await new Promise((resolve) => {
		const finish = () => {
			child.removeListener('exit', finish);
			child.removeListener('error', finish);
			resolve();
		};
		child.once('exit', finish);
		child.once('error', finish);
		if (!child.kill()) {
			finish();
		}
	});
};

const hasInternet = async () => {
	const urls = ['https://www.google.com', 'https://www.baidu.com', 'https://www.bing.com', 'https://one.one.one.one'];
	const check = async (url) => {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), 3000);
		try {
			const res = await fetch(url, { method: 'HEAD', signal: controller.signal });
			return res.ok;
		} finally {
			clearTimeout(timer);
		}
	};
	try {
		return await Promise.any(urls.map(check));
	} catch {
		return false;
	}
};

const httpsDownload = (url, onChunk) =>
	new Promise((resolve, reject) => {
		const follow = (currentUrl, hops = 0) => {
			if (hops > 10) {
				reject(new Error('Too many redirects'));
				return;
			}
			https
				.get(currentUrl, { headers: { 'User-Agent': 'RPG-Paper-Maker-Editor' } }, (res) => {
					if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
						res.resume();
						follow(res.headers.location, hops + 1);
						return;
					}
					const total = parseInt(res.headers['content-length'], 10) || null;
					const chunks = [];
					res.on('data', (chunk) => {
						chunks.push(chunk);
						onChunk(chunk, total);
					});
					res.on('end', () => resolve(Buffer.concat(chunks)));
					res.on('error', reject);
				})
				.on('error', reject);
		};
		follow(url);
	});

const fetchFrom = async (path) => {
	const response = await fetch(path, { cache: 'no-store' });
	if (!response.ok) {
		throw new Error(`Unable to fetch ${path}: ${response.status} ${response.statusText}`);
	}
	return response;
};

const getUpdateChangelogs = async (versions, currentVersion, latestVersion) => {
	const current = currentVersion.trim();
	const latestIndex = versions.indexOf(latestVersion);
	if (latestIndex === -1) {
		return '';
	}
	const pendingVersions = versions
		.slice(0, latestIndex + 1)
		.filter((version) => version.localeCompare(current, undefined, { numeric: true }) > 0)
		.reverse();
	const changelogs = new Array(pendingVersions.length);
	const signal = AbortSignal.timeout(8000);
	let nextIndex = 0;
	await Promise.all(
		Array.from({ length: Math.min(8, pendingVersions.length) }, async () => {
			while (nextIndex < pendingVersions.length) {
				const index = nextIndex++;
				const version = pendingVersions[index];
				try {
					const url = `https://raw.githubusercontent.com/RPG-Paper-Maker/RPG-Paper-Maker/refs/heads/develop/changelogs/${version}.md`;
					const response = await fetch(url, { signal });
					changelogs[index] = response.ok
						? (await response.text()).trim()
						: `## ${version}\nChangelog unavailable.`;
				} catch {
					changelogs[index] = `## ${version}\nChangelog unavailable.`;
				}
			}
		}),
	);
	return changelogs.join('\n\n');
};

const showEngineUpdateDialog = (currentVersion, latestVersion, changelogs) =>
	new Promise((resolve) => {
		const parent = BrowserWindow.getFocusedWindow();
		const updateDialog = new BrowserWindow({
			width: 720,
			height: 600,
			minWidth: 500,
			minHeight: 400,
			parent: parent ?? undefined,
			modal: !!parent,
			show: false,
			autoHideMenuBar: true,
			icon: appIconPath,
			webPreferences: {
				nodeIntegration: false,
				contextIsolation: true,
				sandbox: false,
				preload: path.join(__dirname, 'preload.js'),
			},
		});
		let settled = false;
		const finish = (accepted) => {
			if (settled) return;
			settled = true;
			ipcMain.removeListener('engine-update-response', onResponse);
			ipcMain.removeHandler('engine-update-details');
			resolve(accepted);
			if (!updateDialog.isDestroyed()) updateDialog.close();
		};
		const onResponse = (event, accepted) => {
			if (event.sender === updateDialog.webContents) finish(accepted === true);
		};
		ipcMain.on('engine-update-response', onResponse);
		ipcMain.handle('engine-update-details', (event) => {
			if (event.sender !== updateDialog.webContents) return null;
			return { currentVersion: currentVersion.trim(), latestVersion, changelogs };
		});
		updateDialog.on('closed', () => finish(false));
		updateDialog.once('ready-to-show', () => updateDialog.show());
		updateDialog.loadFile(path.join(__dirname, 'updater', 'update-confirmation.html')).catch(() => finish(false));
	});

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const emptyFolder = async (folderPath) => {
	if (!(await exists(folderPath))) return;

	const entries = await fs.readdir(folderPath);
	for (const entry of entries) {
		const entryPath = path.join(folderPath, entry);
		let attempts = 0;
		let success = false;

		while (attempts < 3 && !success) {
			try {
				await fs.rm(entryPath, { recursive: true, force: true });
				success = true;
			} catch (err) {
				attempts++;
				console.warn(`Failed to delete ${entryPath} (attempt ${attempts}/3):`, err);

				if (attempts < 3) {
					await delay(500 * attempts);
				} else {
					displayErrorUpdater();
				}
			}
		}
	}
};

const displayErrorUpdater = (err) => {
	dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow(), {
		type: 'error',
		title: 'Error',
		message: 'An error occurred while trying to update updater. Please reinstall RPG Paper Maker.',
		detail: err ? err.stack || err.message : undefined,
	});
	app.quit();
};

const init = async () => {
	// Check if dist was fully downloaded (sentinel file created at end of download)
	const distPath = path.join(__dirname, 'dist');
	const sentinelPath = path.join(__dirname, 'dist', '.complete');

	let isEngineDownloaded = await exists(sentinelPath);
	if (!isEngineDownloaded && (await exists(distPath))) {
		await fs.rm(distPath, { recursive: true, force: true }).catch(() => {});
	}

	// Check if root folder name is RPG Paper Maker temp, meaning updater was updated
	const basePath = `${__dirname}/${process.platform === 'darwin' ? '../../../..' : '../..'}`;
	if (path.basename(path.resolve(`${basePath}/..`)) === 'RPG Paper Maker temp') {
		const execPath = (() => {
			switch (process.platform) {
				case 'win32':
					return 'RPG Paper Maker.exe';
				case 'linux':
					return 'RPG Paper Maker';
				case 'darwin':
					return 'RPG Paper Maker.app/Contents/MacOS/RPG Paper Maker';
			}
		})();
		await createSplash('');
		const appRelativePath =
			process.platform === 'darwin'
				? path.join('RPG Paper Maker.app', 'Contents', 'Resources', 'app')
				: path.join('resources', 'app');
		const installedDLCs = path.join(basePath, '..', '..', 'RPG Paper Maker', appRelativePath, 'DLCs');
		if (await exists(installedDLCs)) {
			await copyDir(installedDLCs, path.join(basePath, appRelativePath, 'DLCs'));
		}
		try {
			await emptyFolder(`${basePath}/../../RPG Paper Maker`);
		} catch (e) {
			displayErrorUpdater(e);
		}
		await copyDir(basePath, `${basePath}/../../RPG Paper Maker`);
		const electronPath = `${basePath}/../../RPG Paper Maker/${execPath}`;
		const args = ['./main.js'];
		if (initialEditorProjectPath) {
			args.push(`--rpm-game-project=${initialEditorProjectPath}`);
		}
		const child = spawn(electronPath, args, {
			detached: true,
			stdio: 'ignore',
			cwd: os.tmpdir(),
		});
		child.unref();
		app.quit();
		setTimeout(() => {
			process.exit(0);
		}, 500);
		return;
	}
	if (await exists(`${basePath}/../RPG Paper Maker temp`)) {
		try {
			await fs.rm(`${basePath}/../RPG Paper Maker temp`, { recursive: true });
		} catch {}
	}
	// Read settings early so update mode is known before any update checks
	let updateType = 1;
	let getUnstable = false;
	if (isEngineDownloaded) {
		const settingsData = await fs
			.readFile(path.join(__dirname, 'dist', 'engineSettings.json'), 'utf8')
			.catch(() => null);
		const settingsJson = settingsData ? JSON.parse(settingsData) : null;
		updateType = settingsJson?.ut ?? 1;
		getUnstable = settingsJson?.guv ?? false;
	}

	if (!(await hasInternet())) {
		if (isEngineDownloaded) {
			await runRPMEngine();
			return;
		} else {
			dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow(), {
				type: 'warning',
				title: 'No Internet',
				message: 'You are currently offline.',
				detail: 'It is needed to download RPG Paper Maker completely. Please check your network connection and try again.',
			});
			app.quit();
		}
	}
	const currentUpdaterVersion = await fs.readFile(path.join(__dirname, 'updater', 'version'), 'utf8');
	let latestUpdaterVersion;
	try {
		const response = await fetchFrom(
			'https://raw.githubusercontent.com/RPG-Paper-Maker/RPG-Paper-Maker/refs/heads/master/updater/version',
		);
		latestUpdaterVersion = await response.text();
	} catch (err) {
		if (isEngineDownloaded) {
			await runRPMEngine();
			return;
		}
		throw err;
	}
	if (currentUpdaterVersion !== latestUpdaterVersion) {
		let proceedWithUpdate = true;
		if (updateType === 1) {
			const result = await dialog.showMessageBox(BrowserWindow.getFocusedWindow(), {
				type: 'question',
				buttons: ['Yes', 'No'],
				defaultId: 0,
				cancelId: 1,
				title: `Update ${currentUpdaterVersion.trim()} -> ${latestUpdaterVersion.trim()}`,
				message:
					'A new version of the RPG Paper Maker updater is available! Would you like to update the application now?',
			});
			if (result.response === 1) {
				if (isEngineDownloaded) {
					await runRPMEngine();
					return;
				}
				proceedWithUpdate = false;
			}
		}
		if (proceedWithUpdate) {
			// Update updater
			await createSplash('Updating...');
			const updaterArchiveName = (() => {
				switch (process.platform) {
					case 'win32':
						return 'RPG.Paper.Maker.Windows.tar.gz';
					case 'darwin':
						return 'RPG.Paper.Maker.Mac.tar.gz';
					case 'linux':
						return 'RPG.Paper.Maker.Linux.tar.gz';
					default:
						throw new Error(`Unsupported platform: ${process.platform}`);
				}
			})();
			const res = await fetchFrom(
				`https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/releases/download/${latestUpdaterVersion}/${updaterArchiveName}`,
			);
			const contentLength = res.headers.get('content-length');
			const total = contentLength ? parseInt(contentLength, 10) : null;
			const reader = res.body.getReader();
			const chunks = [];
			let received = 0;
			while (true) {
				const { done, value } = await reader.read();
				if (done) break;
				chunks.push(value);
				received += value.length;
				if (total) {
					setSplashProgress(`Downloading... ${Math.round((received / total) * 100)}%`);
				} else {
					setSplashProgress(`Downloading... ${(received / 1024 / 1024).toFixed(1)} MB`);
				}
			}
			const blob = Buffer.concat(chunks);
			await fs.writeFile(`${basePath}/../${updaterArchiveName}`, blob);
			setSplashProgress('Extracting...');
			await extractTarGz(`${basePath}/../${updaterArchiveName}`, `${basePath}/../RPG Paper Maker temp`);
			await fs.unlink(`${basePath}/../${updaterArchiveName}`);
			setSplashProgress('Copying files...');
			if (await exists(distPath)) {
				await copyFolder(
					distPath,
					`${basePath}/../RPG Paper Maker temp/RPG Paper Maker/${process.platform === 'darwin' ? 'RPG Paper Maker.app/Contents/Resources/app/' : 'resources/app'}/dist`,
				);
			}
			if (process.platform === 'win32') {
				if (await exists(`${basePath}/unins000.exe`)) {
					await fs.copyFile(
						`${basePath}/unins000.exe`,
						`${basePath}/../RPG Paper Maker temp/RPG Paper Maker/unins000.exe`,
					);
				}
				if (await exists(`${basePath}/unins000.dat`)) {
					await fs.copyFile(
						`${basePath}/unins000.dat`,
						`${basePath}/../RPG Paper Maker temp/RPG Paper Maker/unins000.dat`,
					);
				}
			}
			const electronPath = `${basePath}/../RPG Paper Maker temp/RPG Paper Maker/${(() => {
				switch (process.platform) {
					case 'win32':
						return 'RPG Paper Maker.exe';
					case 'linux':
						return 'RPG Paper Maker';
					case 'darwin':
						return 'RPG Paper Maker.app/Contents/MacOS/RPG Paper Maker';
				}
			})()}`;
			const args = ['./main.js'];
			if (initialEditorProjectPath) {
				args.push(`--rpm-game-project=${initialEditorProjectPath}`);
			}
			const child = spawn(electronPath, args, {
				detached: true,
				stdio: 'ignore',
				cwd: os.tmpdir(),
			});
			child.unref();
			app.quit();
			setTimeout(() => {
				process.exit(0);
			}, 500);
			return;
		}
	}
	if (isEngineDownloaded) {
		if (updateType === 2) {
			await runRPMEngine();
			return;
		}
		let versions;
		try {
			const response = await fetchFrom(
				'https://raw.githubusercontent.com/RPG-Paper-Maker/RPG-Paper-Maker/refs/heads/master/versions/versions.json',
			);
			versions = JSON.parse(await response.text());
		} catch {
			await runRPMEngine();
			return;
		}
		const isLastVersionUnstable = versions.unstable;
		const currentEngineVersion = await fs.readFile(path.join(__dirname, 'dist', 'version'), 'utf8');
		const latestEngineVersion =
			versions.versions[versions.versions.length - 1 - (getUnstable || !isLastVersionUnstable ? 0 : 1)];
		if (currentEngineVersion !== latestEngineVersion) {
			if (updateType === 1) {
				const changelogs = await getUpdateChangelogs(
					versions.versions,
					currentEngineVersion,
					latestEngineVersion,
				);
				const accepted = await showEngineUpdateDialog(currentEngineVersion, latestEngineVersion, changelogs);
				if (!accepted) {
					await runRPMEngine();
					return;
				}
			}
		} else {
			await runRPMEngine();
			return;
		}
	}
	openUpdater(false, isEngineDownloaded);
};

app.whenReady().then(async () => {
	if (await ensureLinuxAngleBackend()) {
		return;
	}
	if (isGameTestProcess) {
		globalShortcut.register('CommandOrControl+Shift+I', () => {
			if (game && !game.isDestroyed()) {
				game.webContents.openDevTools({ mode: 'undocked' });
			}
		});
		runRPMGame(projectLocation, gameTestBattleTest).catch(console.error);
	} else if (app.isPackaged) {
		globalShortcut.register('CommandOrControl+Alt+Shift+I', () => {
			if (updater && !updater.isDestroyed()) {
				updater.webContents.openDevTools({ mode: 'undocked' });
			}
			if (window && !window.isDestroyed()) {
				window.webContents.openDevTools({ mode: 'undocked' });
			}
		});
		init().catch(displayErrorUpdater);
	} else {
		globalShortcut.register('CommandOrControl+Alt+Shift+I', () => {
			if (window && !window.isDestroyed()) {
				window.webContents.openDevTools({ mode: 'undocked' });
			}
		});
		runRPMEngine().catch(console.error);
	}
});

ipcMain.handle('get-system-information', () => {
	let documentsFolder;
	try {
		documentsFolder = app.getPath('documents');
	} catch {
		documentsFolder = path.join(os.homedir(), 'Documents');
	}
	return {
		documentsFolder,
		gamesFolder: path.join(documentsFolder, 'RPG Paper Maker Games'),
		userLocale: app.getLocale(),
	};
});

ipcMain.handle('get-startup-project', async (event) => {
	if (!isEditorSender(event) || !initialEditorProjectPath) {
		return null;
	}
	const projectPath = initialEditorProjectPath;
	initialEditorProjectPath = null;
	try {
		const stats = await fs.stat(projectPath);
		let folderPath = projectPath;
		if (!stats.isDirectory()) {
			if (!stats.isFile() || path.extname(projectPath).toLowerCase() !== '.rpmg') {
				throw new Error('Expected a project folder or .rpmg file.');
			}
			folderPath = path.dirname(projectPath);
		}
		if (!(await fs.stat(path.join(folderPath, 'system.json'))).isFile()) {
			throw new Error('The project folder does not contain system.json.');
		}
		return folderPath;
	} catch (error) {
		if (!isEditorSender(event)) {
			return null;
		}
		await dialog.showMessageBox(window, {
			type: 'error',
			title: 'Unable to open project',
			message: `Unable to open project: ${projectPath}`,
			detail: error.message,
		});
		return null;
	}
});

ipcMain.handle('open-file-dialog', async (event, options) => {
	const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
		filters: options.extensions.map((extension) => {
			let name;
			switch (extension) {
				case 'rpmg':
					name = 'RPG Paper Maker game file';
					break;
				case 'rpm':
					name = 'RPG Paper Maker 2.0 game file';
					break;
				default:
					name = 'Files';
					break;
			}
			return { name, extensions: name === 'Files' ? extension : [extension] };
		}),
		properties: ['openFile'],
	});
	if (!result.canceled) {
		return result.filePaths;
	}
});

ipcMain.handle('open-folder-dialog', async (event, defaultPath) => {
	const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender), {
		defaultPath,
		properties: ['openDirectory'],
	});
	if (!result.canceled) {
		const selectedFolder = result.filePaths[0];
		return selectedFolder;
	}
});

const exists = async (path) => {
	try {
		await fs.access(path);
		return true;
	} catch {
		return false;
	}
};

ipcMain.handle('check-file-exists', async (event, path) => await exists(path));

ipcMain.handle('get-file-size', async (event, path) => {
	try {
		return (await fs.stat(path)).size;
	} catch {
		return -1;
	}
});

ipcMain.handle('get-folders-files', async (event, path) => {
	let all;
	try {
		all = await fs.readdir(path, { withFileTypes: true });
	} catch {
		return [[], []];
	}
	const folders = [];
	const files = [];
	for (const file of all) {
		(file.isDirectory() ? folders : files).push(file.name);
	}
	return [folders, files];
});

ipcMain.handle('get-folders', async (event, path) => {
	let files;
	try {
		files = await fs.readdir(path, { withFileTypes: true });
	} catch {
		return [];
	}
	return files.filter((file) => file.isDirectory()).map((folder) => folder.name);
});

ipcMain.handle('get-files', async (event, path) => {
	let files;
	try {
		files = await fs.readdir(path, { withFileTypes: true });
	} catch {
		return [];
	}
	return files.filter((file) => !file.isDirectory()).map((folder) => folder.name);
});

ipcMain.handle('read-file', async (event, p, isInPublic = false, asBase64 = false) => {
	try {
		if (isInPublic) {
			return await fs.readFile(path.join(app.getAppPath(), 'dist', p), 'utf8');
		}
		const data = await fs.readFile(p, asBase64 ? null : 'utf8');
		if (asBase64) {
			const mimeType = getMimeType(p);
			return `data:${mimeType};base64,${data.toString('base64')}`;
		} else {
			return data;
		}
	} catch {
		return null;
	}
});

const createFolder = async (path) => {
	await fs.mkdir(path, { recursive: true });
};

const clearReadOnly = async (targetPath) => {
	if (!targetPath) return;
	try {
		await fs.chmod(targetPath, 0o666);
	} catch {
		void 0;
	}
};

const retryOnPermError = async (fn, extraCodes = [], maxAttempts = 5, chmodPath = null, onRetry = null) => {
	let lastError;
	for (let attempt = 0; attempt < maxAttempts; attempt++) {
		try {
			await fn();
			return;
		} catch (err) {
			lastError = err;
			const isPerm = err.code === 'EPERM' || err.code === 'EACCES';
			if (!isPerm && err.code !== 'EBUSY' && !extraCodes.includes(err.code)) throw err;
			if (isPerm) {
				await clearReadOnly(chmodPath);
			}
			onRetry?.(attempt + 1, err);
			await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
		}
	}
	throw lastError;
};

const notifyDelayedFileOperation = (event, attempt) => {
	if (attempt === 10) {
		event.sender.send('file-operation-delayed');
	}
};

ipcMain.handle('create-folder', async (event, folderPath) => {
	await retryOnPermError(
		() => createFolder(folderPath),
		['ENOENT'],
		40,
		folderPath,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	);
});

ipcMain.handle('remove-folder', async (event, path) => {
	if (await exists(path)) {
		await retryOnPermError(
			() => fs.rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }),
			[],
			40,
			path,
			(attempt) => notifyDelayedFileOperation(event, attempt),
		);
	}
});

const copyFolder = async (src, dst, exclude = [], onRetry = null) => {
	if (!(await exists(dst))) {
		await retryOnPermError(() => createFolder(dst), ['ENOENT'], 40, dst, onRetry);
	}
	const files = await fs.readdir(src);
	for (const file of files) {
		if (exclude.includes(file) || file.match(/\.\w+\.tmp$/)) {
			continue;
		}
		const sourcePath = path.join(src, file);
		const destinationPath = path.join(dst, file);
		let stats;
		try {
			stats = await fs.stat(sourcePath);
		} catch (err) {
			if (err.code === 'ENOENT') continue;
			throw err;
		}
		if (stats.isDirectory()) {
			await copyFolder(sourcePath, destinationPath, exclude, onRetry);
		} else {
			await retryOnPermError(() => fs.copyFile(sourcePath, destinationPath), [], 40, destinationPath, onRetry);
		}
	}
};

ipcMain.handle('copy-folder', async (event, src, dst, exclude) => {
	await copyFolder(src, dst, exclude ?? [], (attempt) => notifyDelayedFileOperation(event, attempt));
});

ipcMain.handle('create-file', async (event, filePath, content) => {
	await retryOnPermError(
		async () => {
			await fs.mkdir(path.dirname(filePath), { recursive: true });
			const handle = await fs.open(filePath, 'w');
			try {
				await handle.writeFile(content);
				await handle.sync();
			} finally {
				await handle.close();
			}
		},
		['ENOENT'],
		40,
		filePath,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	);
});

ipcMain.handle('create-files', async (event, folderPath, fileNames, content) => {
	const onRetry = (attempt) => notifyDelayedFileOperation(event, attempt);
	await retryOnPermError(() => fs.mkdir(folderPath, { recursive: true }), ['ENOENT'], 40, folderPath, onRetry);
	let index = 0;
	const worker = async () => {
		while (index < fileNames.length) {
			const filePath = path.join(folderPath, fileNames[index++]);
			await retryOnPermError(() => fs.writeFile(filePath, content), ['ENOENT'], 40, filePath, onRetry);
		}
	};
	await Promise.all(Array.from({ length: Math.min(32, fileNames.length) }, worker));
});

ipcMain.handle('remove-file', async (event, path, content) => {
	await retryOnPermError(
		() => fs.unlink(path, content),
		[],
		40,
		path,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	).catch((e) => {
		if (e.code !== 'ENOENT') throw e;
	});
});

ipcMain.handle('copy-file', async (event, src, dst) => {
	await retryOnPermError(
		() => fs.mkdir(path.dirname(dst), { recursive: true }),
		['ENOENT'],
		40,
		dst,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	);
	await retryOnPermError(
		() => fs.copyFile(src, dst),
		['ENOENT'],
		40,
		dst,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	);
});

ipcMain.handle('rename-file', async (event, oldFilePath, newFilePath) => {
	await retryOnPermError(
		async () => {
			try {
				await fs.rename(oldFilePath, newFilePath);
			} catch (err) {
				if (
					(err.code === 'EEXIST' || err.code === 'EPERM' || err.code === 'EACCES') &&
					(await exists(newFilePath))
				) {
					await fs.rm(newFilePath, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
					await fs.rename(oldFilePath, newFilePath);
					return;
				}
				throw err;
			}
		},
		['EEXIST'],
		40,
		newFilePath,
		(attempt) => notifyDelayedFileOperation(event, attempt),
	);
	try {
		const dir = await fs.open(path.dirname(newFilePath), 'r');
		try {
			await dir.sync();
		} finally {
			await dir.close();
		}
	} catch {
		void 0;
	}
});

ipcMain.handle('open-game', async (event, location, battleTest) => {
	gameLaunchPromise = gameLaunchPromise
		.catch(() => {})
		.then(async () => {
			await closeGameProcess();
			const args = process.defaultApp ? [__filename] : [];
			if (process.platform === 'linux') {
				args.push(
					'--no-sandbox',
					'--force-device-scale-factor=1',
					'--ozone-platform=x11',
					'--disable-accelerated-video-decode',
				);
			}
			args.push(
				'--rpm-game-test',
				`--rpm-game-project=${location}`,
				`--rpm-game-battle=${battleTest ? 'true' : 'false'}`,
			);
			let child;
			try {
				child = await spawnGameProcess(args);
			} catch (error) {
				console.error('Failed to spawn game process, opening game in editor process instead:', error);
				openGameInProcess(location, battleTest);
				return;
			}
			if (game && !game.isDestroyed()) {
				game.close();
			}
			gameProcess = child;
			child.on('exit', () => {
				if (gameProcess === child) {
					gameProcess = null;
					if (window && !window.isDestroyed()) {
						window.webContents.send('game-test-exited');
					}
				}
			});
			child.unref();
		});
	await gameLaunchPromise;
});

ipcMain.handle('change-window-title', function (event, title) {
	BrowserWindow.fromWebContents(event.sender)?.setTitle(title);
});

ipcMain.handle('change-window-size', function (event, w, h, f) {
	const win = BrowserWindow.fromWebContents(event.sender);
	if (!win) return;
	if (f) {
		win.setResizable(true);
		win.setFullScreen(true);
	} else {
		win.setContentSize(w, h);
		win.center();
		win.setFullScreen(false);
	}
});

ipcMain.handle('close-game', async () => {
	if (game && !game.isDestroyed()) {
		game.close();
	}
	await gameLaunchPromise;
	await closeGameProcess();
	game = null;
});

ipcMain.handle('minimize', () => {
	if (window && !window.isDestroyed()) {
		window.minimize();
	}
});

ipcMain.handle('maximize', () => {
	if (window && !window.isDestroyed()) {
		window.maximize();
	}
});

ipcMain.handle('unmaximize', () => {
	if (window && !window.isDestroyed()) {
		window.unmaximize();
	}
});

ipcMain.handle('close', () => {
	if (window && !window.isDestroyed()) {
		window.close();
	}
});

ipcMain.handle('open-version-updater', async (event) => {
	if (!isEditorSender(event) || updater) return;
	const result = await dialog.showMessageBox(window, {
		type: 'question',
		buttons: ['Close editor and choose version', 'Cancel'],
		defaultId: 1,
		cancelId: 1,
		title: 'Choose RPG Paper Maker version',
		message: 'Close RPG Paper Maker to choose and download another version?',
	});
	if (result.response !== 0) return;
	window.once('closed', () => {
		window = null;
		openUpdater(true);
	});
	window.close();
});

ipcMain.handle('ready-to-close', async () => {
	if (game && !game.isDestroyed()) {
		await new Promise((resolve) => {
			game.once('closed', resolve);
			game.close();
		});
		game = null;
	}
	isReadyToClose = true;
	if (window && !window.isDestroyed()) {
		window.close();
	}
});

ipcMain.handle('open-website', (event, url) => {
	shell.openExternal(url);
});

ipcMain.handle('open-folder', (event, path) => {
	shell.openPath(path);
});

ipcMain.handle('get-os', async () => {
	return process.platform;
});

ipcMain.handle('get-updater-version', async () => {
	try {
		return (await fs.readFile(path.join(__dirname, 'updater', 'version'), 'utf8')).trim();
	} catch {
		return 'unknown';
	}
});

ipcMain.handle('get-graphics-information', async () => {
	try {
		return {
			features: app.getGPUFeatureStatus(),
			info: await app.getGPUInfo('complete'),
		};
	} catch (error) {
		return { error: error instanceof Error ? error.message : String(error) };
	}
});

ipcMain.handle('get-engine-folder', async () => {
	const p = path.dirname(process.execPath);
	return os.platform() === 'darwin' ? path.join(p, '..', '..', '..') : p;
});

async function copyDir(srcDir, destDir, excludePath) {
	await fs.mkdir(destDir, { recursive: true });
	const entries = await fs.readdir(srcDir, { withFileTypes: true });

	for (const entry of entries) {
		const srcPath = path.join(srcDir, entry.name);
		const destPath = path.join(destDir, entry.name);

		if (srcPath.replaceAll('\\', '/').startsWith(excludePath)) {
			continue;
		}

		const stat = entry;

		if (stat.isSocket() || stat.isFIFO() || stat.isBlockDevice() || stat.isCharacterDevice()) {
			console.warn(`Skipping unsupported file type: ${srcPath}`);
			continue;
		}

		if (stat.isSymbolicLink()) {
			const target = await fs.readlink(srcPath);
			await fs.symlink(target, destPath);
			continue;
		}

		if (stat.isDirectory()) {
			await copyDir(srcPath, destPath, excludePath);
			continue;
		}

		if (stat.isFile()) {
			await fs.copyFile(srcPath, destPath);
			continue;
		}
		console.warn(`Skipping unknown file type: ${srcPath}`);
	}
}

ipcMain.handle('copy-and-exclude', async (event, src, dst, excludePath) => {
	await copyDir(src, dst, excludePath);
});

ipcMain.handle('download-deploy-engine', async (event, targetOS) => {
	const archiveNames = {
		win32: 'RPG.Paper.Maker.Windows.tar.gz',
		linux: 'RPG.Paper.Maker.Linux.tar.gz',
		darwin: 'RPG.Paper.Maker.Mac.tar.gz',
	};
	const archiveName = archiveNames[targetOS];
	const url = `https://github.com/RPG-Paper-Maker/RPG-Paper-Maker/releases/latest/download/${archiveName}`;
	let received = 0;
	const buffer = await httpsDownload(url, (chunk, total) => {
		received += chunk.length;
		const percent = total ? Math.round((received / total) * 100) : null;
		event.sender.send('download-deploy-engine-progress', null, percent, received);
	});
	const tempDir = path.join(os.tmpdir(), `rpm-deploy-${Date.now()}`);
	await fs.mkdir(tempDir, { recursive: true });
	const archivePath = path.join(tempDir, archiveName);
	await fs.writeFile(archivePath, buffer);
	await extractTarGz(archivePath, tempDir);
	await fs.unlink(archivePath);
	return { enginePath: path.join(tempDir, 'RPG Paper Maker'), tempDir };
});

ipcMain.handle('chmod-file', async (event, filePath, mode) => {
	await fs.chmod(filePath, mode);
});

const TAR_BLOCK_SIZE = 512;

const writeTarChecksum = (header) => {
	for (let i = 148; i < 156; i++) header[i] = 0x20;
	let sum = 0;
	for (let i = 0; i < TAR_BLOCK_SIZE; i++) sum += header[i];
	header.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148, 'ascii');
};

const setTarExecutables = async (tarPath, rootName, executables) => {
	const targets = new Set(executables.map((rel) => `${rootName}/${rel.replaceAll('\\', '/')}`));
	const handle = await fs.open(tarPath, 'r+');
	try {
		const header = Buffer.alloc(TAR_BLOCK_SIZE);
		let offset = 0;
		while (true) {
			const { bytesRead } = await handle.read(header, 0, TAR_BLOCK_SIZE, offset);
			if (bytesRead < TAR_BLOCK_SIZE || header.every((b) => b === 0)) break;
			const name = header.toString('ascii', 0, 100).replace(/\0.*$/, '');
			const prefix = header.toString('ascii', 345, 500).replace(/\0.*$/, '');
			const fullName = prefix ? `${prefix}/${name}` : name;
			const size = parseInt(header.toString('ascii', 124, 136).replace(/[^0-7]/g, '') || '0', 8);
			if (targets.has(fullName)) {
				header.write('0000755\0', 100, 'ascii');
				writeTarChecksum(header);
				await handle.write(header, 0, TAR_BLOCK_SIZE, offset);
			}
			offset += TAR_BLOCK_SIZE + Math.ceil(size / TAR_BLOCK_SIZE) * TAR_BLOCK_SIZE;
		}
	} finally {
		await handle.close();
	}
};

ipcMain.handle('create-tar-gz', async (event, folderPath, executables = []) => {
	const parent = path.dirname(folderPath);
	const name = path.basename(folderPath);
	const tarPath = `${folderPath}.tar.gz`;
	if (process.platform === 'win32') {
		const tarTmpPath = `${folderPath}.tar`;
		await run(`tar -cf "${name}.tar" "${name}"`, { cwd: parent });
		if (executables.length > 0) {
			await setTarExecutables(tarTmpPath, name, executables);
		}
		await pipeline(createReadStream(tarTmpPath), zlib.createGzip(), createWriteStream(tarPath));
		await fs.unlink(tarTmpPath);
	} else {
		for (const rel of executables) {
			try {
				await fs.chmod(path.join(folderPath, rel), 0o755);
			} catch (err) {
				if (err.code !== 'ENOENT') throw err;
			}
		}
		await run(`tar -czf "${tarPath}" -C "${parent}" "${name}"`);
	}
	return tarPath;
});

ipcMain.handle('show-error', async (event, message) => {
	dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow(), {
		type: 'error',
		title: 'Error',
		message: message.replace(/(.{50})/g, '$1\n'),
	});
	app.quit();
});

ipcMain.handle('show-dialog-confirm-run-engine', async (event) => {
	dialog.showMessageBoxSync(BrowserWindow.getFocusedWindow(), {
		type: 'none',
		title: 'All files downloaded successfully.',
		message: 'RPG Paper Maker will restart now.',
	});
	app.relaunch();
	app.exit(0);
});

app.on('window-all-closed', () => {
	app.quit();
});

app.on('activate', () => {
	if (!window && !updater) {
		init();
	}
});
