/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { OS_KIND } from './Enum';
import { Paths } from './Paths';
import { JSONType } from './Types';

class IO {
	static MIME_TYPES: Record<string, string> = {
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
	};

	static getMimeType(fileNameOrPath: string) {
		const ext = fileNameOrPath.split('.').pop()?.toLowerCase();
		return IO.MIME_TYPES[ext || ''];
	}

	static getBase64URI(fileNameOrPath: string, base64: string): string | null {
		const mimeType = this.getMimeType(fileNameOrPath);
		if (mimeType) {
			return `data:${mimeType};base64,${base64}`;
		} else {
			return null;
		}
	}

	static async parseFileJSON(url: string): Promise<JSONType> {
		const content = (await IO.readFile(url)) as string | null;
		try {
			return content === null ? {} : JSON.parse(content);
		} catch {
			return {};
		}
	}

	static on(channel: string, callback: (...args: unknown[]) => void) {
		window.ipcRenderer.on(channel, (event, ...attributes) => {
			callback(...attributes);
		});
	}

	static async invoke(channel: string, ...args: unknown[]): Promise<unknown> {
		return await window.ipcRenderer.invoke(channel, ...args);
	}

	static onMaximized(callback: (...args: unknown[]) => void) {
		this.on('is-maximized', callback);
	}

	static onUnmaximized(callback: (...args: unknown[]) => void) {
		this.on('is-unmaximized', callback);
	}

	static async openFolderDialog(defaultPath?: string): Promise<string | undefined> {
		return (await this.invoke('open-folder-dialog', defaultPath)) as string | undefined;
	}

	static async openFileDialog(options: {
		defaultPath?: string;
		multiple?: string;
		extensions?: string[] | string[][];
	}): Promise<string[] | undefined> {
		return (await this.invoke('open-file-dialog', options)) as string[] | undefined;
	}

	static async getSystemInformation() {
		return (await this.invoke('get-system-information')) as Promise<{
			documentsFolder: string;
			gamesFolder: string;
			userLocale: string;
		}>;
	}

	static async checkFileExists(path: string): Promise<boolean> {
		return (await this.invoke('check-file-exists', path)) as boolean;
	}

	static async getFileSize(path: string): Promise<number> {
		return (await this.invoke('get-file-size', path)) as number;
	}

	static async getFoldersFiles(path: string): Promise<[string[], string[]]> {
		return (await this.invoke('get-folders-files', path)) as [string[], string[]];
	}

	static async getFolders(path: string): Promise<string[]> {
		return (await this.invoke('get-folders', path)) as string[];
	}

	static async getFiles(path: string): Promise<string[]> {
		return (await this.invoke('get-files', path)) as string[];
	}

	static async readFile(path: string, isInPublic = false, asBase64 = false): Promise<string | null> {
		return (await this.invoke('read-file', path, isInPublic, asBase64)) as string | null;
	}

	static async createFolder(path: string) {
		await this.invoke('create-folder', path);
	}

	static async removeFolder(path: string) {
		await this.invoke('remove-folder', path);
	}

	static async copyFolder(src: string, dst: string, exclude?: string[]) {
		await this.invoke('copy-folder', src, dst, exclude);
	}

	static async moveFolder(src: string, dst: string) {
		await this.invoke('rename-file', src, dst);
	}

	static async createFile(path: string, content: string | Uint8Array | Blob) {
		await this.invoke('create-file', path, content);
	}

	static async createFiles(folderPath: string, fileNames: string[], content: string) {
		await this.invoke('create-files', folderPath, fileNames, content);
	}

	static async removeFile(path: string) {
		await this.invoke('remove-file', path);
	}

	static async copyFile(src: string, dst: string) {
		await this.invoke('copy-file', src, dst);
	}

	static async moveFile(src: string, dst: string) {
		await this.invoke('rename-file', src, dst);
	}

	static async renameFile(path: string, fileNameBefore: string, fileNameAfter: string) {
		await this.invoke('rename-file', Paths.join(path, fileNameBefore), Paths.join(path, fileNameAfter));
	}

	static async chmodFile(path: string, mode: number) {
		await this.invoke('chmod-file', path, mode);
	}

	static async readPublicFile(path: string): Promise<string> {
		return (await IO.readFile(path, true)) as string;
	}

	static async copyPublicFolder(path: string, dst: string, exclude: string[] = []): Promise<void> {
		await IO.copyFolder(Paths.join(Paths.DIST, path), dst, exclude);
	}

	static async openGame(projectName: string, isBattleTest?: boolean) {
		await this.invoke('open-game', projectName, isBattleTest);
	}

	static async closeGame() {
		await this.invoke('close-game');
	}

	static async minimize(): Promise<void> {
		await this.invoke('minimize');
	}

	static async maximize(): Promise<void> {
		await this.invoke('maximize');
	}

	static async unmaximize(): Promise<void> {
		await this.invoke('unmaximize');
	}

	static async close(): Promise<void> {
		await this.invoke('close');
	}

	static async openWebsite(url: string): Promise<void> {
		await this.invoke('open-website', url);
	}

	static async openFolder(path: string): Promise<void> {
		await this.invoke('open-folder', path);
	}

	static async getOS(): Promise<OS_KIND> {
		return (await this.invoke('get-os')) as OS_KIND;
	}

	static async getUpdaterVersion(): Promise<string> {
		return (await this.invoke('get-updater-version')) as string;
	}

	static async getEngineFolder(): Promise<string> {
		return (await this.invoke('get-engine-folder')) as string;
	}

	static async getGraphicsInformation(): Promise<unknown> {
		return await this.invoke('get-graphics-information');
	}

	static async copyAndExclude(src: string, dst: string, exclude: string): Promise<void> {
		(await this.invoke('copy-and-exclude', src, dst, exclude)) as string;
	}

	static async downloadDeployEngine(targetOS: OS_KIND): Promise<{ enginePath: string; tempDir: string }> {
		return (await this.invoke('download-deploy-engine', targetOS)) as { enginePath: string; tempDir: string };
	}

	static async createTarGz(folderPath: string, executables: string[] = []): Promise<string> {
		return (await this.invoke('create-tar-gz', folderPath, executables)) as string;
	}

	static onDownloadDeployEngineProgress(callback: (percent: number | null, received: number) => void) {
		this.on('download-deploy-engine-progress', (percent, received) => {
			callback(percent as number | null, received as number);
		});
	}

	static removeListeners(channel: string) {
		window.ipcRenderer.removeAllListeners(channel);
	}
}

export { IO };
