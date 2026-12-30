/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import i18next from 'i18next';
import { ReactNode } from 'react';
import {
	BINDING,
	Constants,
	IO,
	JSONType,
	notifySuccess,
	Paths,
	PLUGIN_CATEGORY_KIND,
	PLUGIN_TYPE_KIND,
	PluginsManifestType,
	Utils,
} from '../common';
import {
	createFile,
	copyFolder,
	createFolder,
	getFolders,
	readFile,
	readJSON,
	readOnlineFile,
	readOnlineFileArrayBuffer,
	removeFolder,
	writeJSON,
} from '../common/Platform';
import DialogPlugin from '../components/dialogs/models/DialogPlugin';
import { LocalFile } from '../core/LocalFile';
import { PluginLayoutNode, readPluginLayout } from '../core/PluginLayout';
import { Project } from '../core/Project';
import { BindingType } from '../core/Serializable';
import { DIALOG_OPTIONS } from './Base';
import { Checkable } from './Checkable';
import { PluginCommand } from './PluginCommand';
import { PluginDefaultParameter } from './PluginDefaultParameter';
import { PluginParameter } from './PluginParameter';

class Plugin extends Checkable {
	public static type = 'Plugin';
	public static readonly BASE_GIT_URL =
		'https://raw.githubusercontent.com/RPG-Paper-Maker/RPG-Paper-Maker/refs/heads/develop/plugins';
	public type!: PLUGIN_TYPE_KIND;
	public category!: PLUGIN_CATEGORY_KIND;
	public author!: string;
	public website!: string;
	public description!: string;
	public version!: string;
	public tutorial!: string;
	public defaultParameters: PluginDefaultParameter[] = [];
	public parameters: PluginParameter[] = [];
	public commands: PluginCommand[] = [];
	public dlc = '';
	public autoUpdate = true;
	public code!: string;
	public pictureBase64!: string;
	public showInToolbar!: boolean;
	public toolbarIconBase64?: string;
	public layout: PluginLayoutNode[] | null = null;
	public saved = true;

	public static bindings: BindingType[] = [
		['name', 'name', '', BINDING.STRING],
		['category', 'category', PLUGIN_CATEGORY_KIND.BATTLE, BINDING.NUMBER],
		['author', 'author', '', BINDING.STRING],
		['website', 'website', '', BINDING.STRING],
		['description', 'description', '', BINDING.STRING],
		['version', 'version', '1.0.0', BINDING.STRING],
		['tutorial', 'tutorial', '', BINDING.STRING],
		['defaultParameters', 'defaultParameters', [], BINDING.LIST, PluginDefaultParameter],
		['parameters', 'parameters', [], BINDING.LIST, PluginParameter],
		['commands', 'commands', [], BINDING.LIST, PluginCommand],
		['showInToolbar', 'showInToolbar', false, BINDING.BOOLEAN],
	];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...this.bindings, ...additionnalBinding];
	}

	static create(id: number, name: string) {
		const plugin = new Plugin();
		plugin.id = id;
		plugin.name = name;
		return plugin;
	}

	static getPluginCommand(pluginID: number, commandID: number) {
		const plugin = Project.current!.scripts.plugins.find((p) => p.id === pluginID) as Plugin | undefined;
		const command = plugin?.commands.find((c) => c.id === commandID);
		return { plugin, command };
	}

	static getGitURL(path: string) {
		return Paths.join(this.BASE_GIT_URL, path.replaceAll(' ', '%20'));
	}

	static getDLCPluginPath(dlc: string, name = ''): string {
		return Paths.join(window.env.appPath, Paths.DLCS, dlc, Paths.PLUGINS, name);
	}

	static async getDLCPlugins(): Promise<Plugin[]> {
		const plugins: Plugin[] = [];
		if (!Constants.IS_DESKTOP) {
			return plugins;
		}
		const dlcs = await getFolders(Paths.join(window.env.appPath, Paths.DLCS));
		dlcs.sort((a, b) => a.localeCompare(b));
		for (const dlc of dlcs) {
			const names = await getFolders(this.getDLCPluginPath(dlc));
			names.sort((a, b) => a.localeCompare(b));
			for (const name of names) {
				const path = this.getDLCPluginPath(dlc, name);
				const json = await readJSON(Paths.join(path, Paths.FILE_PLUGIN_DETAILS));
				if (!json) {
					continue;
				}
				const plugin = Plugin.create(plugins.length + 1, name);
				plugin.readDetails(json);
				plugin.name = name;
				plugin.type = PLUGIN_TYPE_KIND.DLC;
				plugin.dlc = dlc;
				plugin.parameters.forEach((parameter, index) => {
					parameter.defaultParameter = plugin.defaultParameters[index];
				});
				plugin.pictureBase64 = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_PICTURE), true)) ?? '';
				plugins.push(plugin);
			}
		}
		return plugins;
	}

	static async getManifest(): Promise<JSONType[][] | null> {
		const file = await readOnlineFile(`${this.BASE_GIT_URL}/manifest.json`);
		if (file) {
			try {
				return JSON.parse(file) as JSONType[][];
			} catch {
				return null;
			}
		}
		return null;
	}

	static async copyOnlineFolder(path: string, pluginName: string, folder: PluginsManifestType, temp: boolean) {
		path = Paths.join(path, folder.name);
		const projectPath = Paths.join(Project.current!.getPath(), temp ? Paths.PLUGINS_TEMP : Paths.PLUGINS, path);
		await createFolder(projectPath);
		if (folder.files) {
			for (const file of folder.files) {
				const ext = file.split('.').pop()?.toLowerCase();
				let content = '';
				let binaryData: ArrayBuffer | null = null;
				const mimeType = IO.MIME_TYPES[ext || ''];
				if (mimeType) {
					binaryData = await readOnlineFileArrayBuffer(Plugin.getGitURL(Paths.join(path, file)));
					if (binaryData && !Constants.IS_DESKTOP) {
						content = `data:${mimeType};base64,${Utils.uint8ArrayToBase64(new Uint8Array(binaryData))}`;
					}
				} else {
					content = (await readOnlineFile(Plugin.getGitURL(Paths.join(path, file)))) ?? '';
				}
				await (Constants.IS_DESKTOP && mimeType
					? IO.createFile(Paths.join(projectPath, file), new Uint8Array(binaryData ?? new ArrayBuffer()))
					: createFile(Paths.join(projectPath, file), content));
			}
		}
		if (folder.folders) {
			for (const f of folder.folders) {
				await this.copyOnlineFolder(path, pluginName, f, temp);
			}
		}
	}

	getFolderPath(temp = false): string {
		return Paths.join(Project.current!.getPath(), temp ? Paths.PLUGINS_TEMP : Paths.PLUGINS, this.name);
	}

	getPath(): string {
		return Paths.join(Project.current!.getPath(), Paths.PLUGINS, this.name, Paths.FILE_PLUGIN_DETAILS);
	}

	getPathCode(): string {
		return Paths.join(Project.current!.getPath(), Paths.PLUGINS, this.name, Paths.FILE_PLUGIN_CODE);
	}

	getPathToolbarIcon(temp = false): string {
		return Paths.join(
			Project.current!.getPath(),
			temp ? Paths.PLUGINS_TEMP : Paths.PLUGINS,
			this.name,
			Paths.FILE_PLUGIN_TOOLBAR_ICON,
		);
	}

	async loadToolbarIcon(temp = false) {
		const path = this.getPathToolbarIcon(temp);
		this.toolbarIconBase64 =
			(Constants.IS_DESKTOP ? await IO.readFile(path, false, true) : await LocalFile.readFile(path)) ?? '';
	}

	applyDefault() {
		super.applyDefault(Plugin.bindings);
	}

	async checkUpdate(manifest?: JSONType[][] | null, temp = false): Promise<boolean> {
		if (this.type === PLUGIN_TYPE_KIND.DLC) {
			return await this.checkDLCUpdate(temp);
		}
		const content = await readOnlineFile(Plugin.getGitURL(Paths.join(this.name, Paths.FILE_PLUGIN_DETAILS)));
		if (!content) {
			return false;
		}
		manifest = manifest ?? (await Plugin.getManifest());
		if (!manifest) {
			return false;
		}
		const json = JSON.parse(content) as JSONType;
		const pluginManifest = manifest[(json.category as number) ?? PLUGIN_CATEGORY_KIND.BATTLE]?.find(
			(p) => p.name === this.name,
		);
		if (!pluginManifest) {
			return false;
		}
		return await this.applyUpdate(json, temp, () =>
			Plugin.copyOnlineFolder('', this.name, pluginManifest as PluginsManifestType, temp),
		);
	}

	private async checkDLCUpdate(temp: boolean): Promise<boolean> {
		if (!Constants.IS_DESKTOP || !this.dlc) {
			return false;
		}
		const path = Plugin.getDLCPluginPath(this.dlc, this.name);
		const json = await readJSON(Paths.join(path, Paths.FILE_PLUGIN_DETAILS));
		if (!json) {
			return false;
		}
		return await this.applyUpdate(json, temp, () => copyFolder(path, this.getFolderPath(temp)));
	}

	private async applyUpdate(json: JSONType, temp: boolean, copyFiles: () => Promise<void>): Promise<boolean> {
		const path = this.getFolderPath(temp);
		const pathDetails = Paths.join(path, Paths.FILE_PLUGIN_DETAILS);
		const jsonOld = await readJSON(pathDetails);
		const newVersion = (json.version as string) ?? '1.0.0';
		const oldVersion = (jsonOld?.version as string) ?? '1.0.0';
		if (newVersion === oldVersion) {
			return false;
		}
		// Keep the old parameters + add the new ones
		const newParameters = [] as JSONType[];
		for (const parameter of (json.parameters as JSONType[]) ?? []) {
			const currentParameter = (jsonOld?.parameters as JSONType[])?.find((p) => p.name === parameter.name);
			newParameters.push(currentParameter ?? parameter);
		}
		json.parameters = newParameters;
		json.name = this.name;
		if (jsonOld?.showInToolbar !== undefined) {
			json.showInToolbar = jsonOld.showInToolbar;
		}
		if (jsonOld?.layout !== undefined) {
			json.layout = jsonOld.layout;
		}
		const pathToolbarIcon = this.getPathToolbarIcon(temp);
		const toolbarIcon = await readFile(pathToolbarIcon, true);
		await removeFolder(path);
		await copyFiles();
		if (toolbarIcon) {
			await (Constants.IS_DESKTOP
				? IO.createFile(pathToolbarIcon, Utils.base64ToUint8Array(toolbarIcon.split(',')[1] ?? ''))
				: LocalFile.createFile(pathToolbarIcon, toolbarIcon));
		}
		await writeJSON(pathDetails, json);
		this.readDetails(json);
		this.code = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_CODE))) ?? '';
		this.pictureBase64 = (await readFile(Paths.join(path, Paths.FILE_PLUGIN_PICTURE), true)) ?? '';
		await this.loadToolbarIcon(temp);
		notifySuccess(i18next.t('plugin.successfully.updated', { name: this.name, oldVersion, newVersion }));
		return true;
	}

	getDialog(options: DIALOG_OPTIONS): ReactNode {
		return options.isNew ? <DialogPlugin {...options} /> : null;
	}

	toString(): string | ReactNode {
		return super.toString() + (this.saved ? '' : ' *');
	}

	copy(plugin: Plugin): void {
		super.copy(plugin, Plugin.bindings);
		this.layout = plugin.layout ? structuredClone(plugin.layout) : null;
		this.type = plugin.type;
		this.dlc = plugin.dlc;
		this.autoUpdate = plugin.autoUpdate;
	}

	readSimple(json: JSONType) {
		super.read(json);
		this.type = (json.type as PLUGIN_TYPE_KIND) ?? PLUGIN_TYPE_KIND.EMPTY;
		this.dlc = (json.dlc as string) ?? '';
		this.autoUpdate = (json.au as boolean) ?? true;
	}

	readDetails(json: JSONType) {
		super.readSimple(json, Plugin.bindings);
		this.layout = readPluginLayout(json.layout);
	}

	writeSimple(json: JSONType) {
		super.write(json);
		if (this.type !== PLUGIN_TYPE_KIND.EMPTY) {
			json.type = this.type;
		}
		if (this.dlc) {
			json.dlc = this.dlc;
		}
		if (!this.autoUpdate) {
			json.au = this.autoUpdate;
		}
	}

	writeDetails(json: JSONType) {
		super.writeSimple(json, Plugin.bindings);
		if (this.layout) {
			json.layout = this.layout;
		}
	}
}

export { Plugin };
