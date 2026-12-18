/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { BINDING, Constants, JSONType, LOCAL_FORAGE, Paths } from '../common';
import { BindingType, Serializable } from '../core/Serializable';
import { Keyboard } from '../models/Keyboard';
import { ProjectPreview } from '../models/ProjectPreview';

class EngineSettings extends Serializable {
	public static current: EngineSettings;

	public lastEngineVersion!: string | null;
	public recentProjects!: ProjectPreview[];
	public currentLanguage!: string;
	public showTipsGridHeight!: boolean;
	public keyboardControls!: Keyboard[];
	public backupsActivated!: boolean;
	public backupsInterval!: number;
	public backupsMax!: number;
	public backupsIncludeAssets!: boolean;
	public theme!: number;
	public engineFontSize!: number;
	public livePreview!: boolean;
	public showCommandLineNumbers!: boolean;
	public insertAboveSelection!: boolean;
	public simulationDialogSpacePercent!: number;
	public updaterType!: number;
	public getUnstableVersions!: boolean;

	public static readonly bindings: BindingType[] = [
		['lastEngineVersion', 'lev', null, BINDING.STRING],
		['recentProjects', 'rp', [], BINDING.LIST, ProjectPreview],
		['currentLanguage', 'cl', undefined, BINDING.STRING],
		['showTipsGridHeight', 'stgh', true, BINDING.BOOLEAN],
		['keyboardControls', 'kc', [], BINDING.LIST, Keyboard],
		['backupsActivated', 'ba', true, BINDING.BOOLEAN],
		['backupsInterval', 'bi', 30, BINDING.NUMBER],
		['backupsMax', 'bm', 10, BINDING.NUMBER],
		['backupsIncludeAssets', 'bia', true, BINDING.BOOLEAN],
		['theme', 't', 0, BINDING.NUMBER],
		['engineFontSize', 'efs', 12, BINDING.NUMBER],
		['livePreview', 'lp', true, BINDING.BOOLEAN],
		['showCommandLineNumbers', 'scln', true, BINDING.BOOLEAN],
		['insertAboveSelection', 'ias', true, BINDING.BOOLEAN],
		['simulationDialogSpacePercent', 'sdp', 66.6667, BINDING.NUMBER],
		['updaterType', 'ut', 1, BINDING.NUMBER],
		['getUnstableVersions', 'guv', false, BINDING.BOOLEAN],
	];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...EngineSettings.bindings, ...additionnalBinding];
	}

	applyDefault() {
		this.keyboardControls = [
			Keyboard.createKeyboard(1, 'move.cursor.up', 'CursorUp', [['ArrowUp'], ['w']]),
			Keyboard.createKeyboard(2, 'move.cursor.down', 'CursorDown', [['ArrowDown'], ['s']]),
			Keyboard.createKeyboard(3, 'move.cursor.left', 'CursorLeft', [['ArrowLeft'], ['a']]),
			Keyboard.createKeyboard(4, 'move.cursor.right', 'CursorRight', [['ArrowRight'], ['d']]),
		];
	}

	async applyKeyboardLayout() {
		const [up, down, left, right] = await detectMovementKeys();
		this.keyboardControls[0].shortcuts = [['ArrowUp'], [up]];
		this.keyboardControls[1].shortcuts = [['ArrowDown'], [down]];
		this.keyboardControls[2].shortcuts = [['ArrowLeft'], [left]];
		this.keyboardControls[3].shortcuts = [['ArrowRight'], [right]];
	}

	getPath(): string {
		return Paths.join(Constants.IS_DESKTOP ? Paths.DIST : LOCAL_FORAGE.ENGINE, Paths.FILE_ENGINE_SETTINGS);
	}

	getKeyboardCursorUp(): Keyboard {
		return this.keyboardControls[0];
	}

	getKeyboardCursorDown(): Keyboard {
		return this.keyboardControls[1];
	}

	getKeyboardCursorLeft(): Keyboard {
		return this.keyboardControls[2];
	}

	getKeyboardCursorRight(): Keyboard {
		return this.keyboardControls[3];
	}

	read(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.read(json, EngineSettings.getBindings(additionnalBinding));
		if (this.keyboardControls.length === 0) {
			this.applyDefault();
		}
		for (const keyboard of this.keyboardControls) {
			keyboard.isEngine = true;
		}
	}

	write(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.write(json, EngineSettings.getBindings(additionnalBinding));
	}
}

function getSimulationDialogSpacePercent(): number {
	return EngineSettings.current?.simulationDialogSpacePercent ?? 66.6667;
}

function saveSimulationDialogSpacePercent(percent: number): void {
	const settings = EngineSettings.current;
	if (settings && settings.simulationDialogSpacePercent !== percent) {
		settings.simulationDialogSpacePercent = percent;
		void settings.save();
	}
}

// AZERTY locales: France, Belgium, Luxembourg, Monaco, Belgian Dutch
const AZERTY_LOCALES = ['fr-FR', 'fr-BE', 'fr-LU', 'fr-MC', 'nl-BE'];

export async function detectMovementKeys(): Promise<[string, string, string, string]> {
	const keyboard = (navigator as Navigator & { keyboard?: { getLayoutMap(): Promise<Map<string, string>> } })
		.keyboard;
	if (keyboard) {
		try {
			const map = await keyboard.getLayoutMap();
			return [
				(map.get('KeyW') ?? 'w').toLowerCase(),
				(map.get('KeyS') ?? 's').toLowerCase(),
				(map.get('KeyA') ?? 'a').toLowerCase(),
				(map.get('KeyD') ?? 'd').toLowerCase(),
			];
		} catch {
			// getLayoutMap failed, fall through to locale detection
		}
	}
	if (AZERTY_LOCALES.some((l) => (navigator.language ?? '').startsWith(l))) {
		return ['z', 's', 'q', 'd'];
	}
	return ['w', 's', 'a', 'd'];
}

export { EngineSettings, getSimulationDialogSpacePercent, saveSimulationDialogSpacePercent };
