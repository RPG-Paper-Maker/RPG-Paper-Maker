/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { JSONType, Paths } from '../../common';
import { checkFileExists, getFiles, getFolders, readJSON, writeJSON } from '../../common/Platform';
import { Project } from '../../core/Project';

const FOLDER_MAPS = 'Maps';
const FOLDER_TEMP = 'temp';
const PORTION_FILE_REGEX = /^-?\d+_-?\d+_-?\d+\.json$/;

type LandEntry = { k: number[] | number[][]; v: unknown };

class ProjectUpdater_3_2_37 {
	static groupLands(lands: LandEntry[]): LandEntry[] {
		const groups = new Map<string, { k: number[][]; v: unknown }>();
		for (const entry of lands) {
			if (!entry || !entry.k) continue;
			const keys = Array.isArray(entry.k[0]) ? (entry.k as number[][]) : [entry.k as number[]];
			const key = JSON.stringify(entry.v);
			const group = groups.get(key);
			if (group) {
				group.k.push(...keys);
			} else {
				groups.set(key, { k: [...keys], v: entry.v });
			}
		}
		return Array.from(groups.values(), (group) =>
			group.k.length === 1 ? { k: group.k[0], v: group.v } : group,
		);
	}

	static async updateFolder(folderPath: string) {
		if (!(await checkFileExists(folderPath))) {
			return;
		}
		for (const file of await getFiles(folderPath)) {
			if (!PORTION_FILE_REGEX.test(file)) {
				continue;
			}
			const path = Paths.join(folderPath, file);
			const json = (await readJSON(path)) as JSONType | null;
			if (!json || !Array.isArray(json.lands)) {
				continue;
			}
			const lands = json.lands as LandEntry[];
			const grouped = this.groupLands(lands);
			if (grouped.length < lands.length) {
				json.lands = grouped;
				await writeJSON(path, json);
			}
		}
	}

	static async update(callback: (percent: number) => void) {
		const mapsPath = Paths.join(Project.current!.getPath(), FOLDER_MAPS);
		if (!(await checkFileExists(mapsPath))) {
			return;
		}
		const folders = await getFolders(mapsPath);
		for (const [index, name] of folders.entries()) {
			await this.updateFolder(Paths.join(mapsPath, name));
			await this.updateFolder(Paths.join(mapsPath, name, FOLDER_TEMP));
			callback(Math.round(((index + 1) / folders.length) * 100));
		}
	}
}

export { ProjectUpdater_3_2_37 };
