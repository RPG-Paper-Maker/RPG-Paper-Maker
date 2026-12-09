/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { Paths } from '../../common';
import { checkFileExists, getFiles, getFolders, readJSON, writeJSON } from '../../common/Platform';
import { Project } from '../../core/Project';

const FOLDER_MAPS = 'Maps';
const FOLDER_TEMP = 'temp';

const VARIABLES = /((?:(?:RPM|Core)\.)?Game\.current\.variables)/.source;
const INDEX = /\[([^[\]]+)\]/.source;
const ASSIGNMENT_REGEX = new RegExp(VARIABLES + INDEX + /\s*([+\-*/%]?)=(?!=)\s*([^;\n]*?)\s*(;|\n|$)/.source, 'g');
const READ_REGEX = new RegExp(VARIABLES + INDEX, 'g');

class ProjectUpdater_3_2_36 {
	static normalizePrefix(prefix: string): string {
		return prefix.replace(/^RPM\./, 'Core.');
	}

	static updateString(value: string): string {
		if (!value.includes('Game.current.variables[')) {
			return value;
		}
		return value
			.replace(
				ASSIGNMENT_REGEX,
				(_match, prefix: string, id: string, operator: string, expr: string, end: string) => {
					const variables = this.normalizePrefix(prefix);
					const key = id.trim();
					const newValue = operator ? `${variables}.get(${key}) ${operator} (${expr})` : expr;
					return `${variables}.set(${key}, ${newValue})${end}`;
				},
			)
			.replace(
				READ_REGEX,
				(_match, prefix: string, id: string) => `${this.normalizePrefix(prefix)}.get(${id.trim()})`,
			);
	}

	static updateValue(value: unknown): [unknown, boolean] {
		if (typeof value === 'string') {
			const updated = this.updateString(value);
			return [updated, updated !== value];
		}
		if (Array.isArray(value)) {
			let changed = false;
			for (let i = 0; i < value.length; i++) {
				const [v, c] = this.updateValue(value[i]);
				if (c) {
					value[i] = v;
					changed = true;
				}
			}
			return [value, changed];
		}
		if (value !== null && typeof value === 'object') {
			let changed = false;
			const obj = value as Record<string, unknown>;
			for (const key of Object.keys(obj)) {
				const [v, c] = this.updateValue(obj[key]);
				if (c) {
					obj[key] = v;
					changed = true;
				}
			}
			return [value, changed];
		}
		return [value, false];
	}

	static async updateFolder(folderPath: string) {
		if (!(await checkFileExists(folderPath))) {
			return;
		}
		for (const file of await getFiles(folderPath)) {
			if (!file.endsWith('.json')) {
				continue;
			}
			const path = Paths.join(folderPath, file);
			const json = await readJSON(path);
			if (json && this.updateValue(json)[1]) {
				await writeJSON(path, json);
			}
		}
	}

	static async update() {
		const projectPath = Project.current!.getPath();
		await this.updateFolder(projectPath);
		const mapsPath = Paths.join(projectPath, FOLDER_MAPS);
		if (!(await checkFileExists(mapsPath))) {
			return;
		}
		for (const name of await getFolders(mapsPath)) {
			await this.updateFolder(Paths.join(mapsPath, name));
			await this.updateFolder(Paths.join(mapsPath, name, FOLDER_TEMP));
		}
	}
}

export { ProjectUpdater_3_2_36 };
