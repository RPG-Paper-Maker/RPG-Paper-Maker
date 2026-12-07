/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { BINDING, Constants, DYNAMIC_VALUE_KIND, JSONType, Paths, SONG_KIND, Utils } from '../common';
import {
	copyPublicFile,
	createFile,
	createFiles,
	createFolder,
	readJSON,
	removeFile,
	removeFolder,
	writeJSON,
} from '../common/Platform';
import { DynamicValue } from '../core/DynamicValue';
import { Portion } from '../core/Portion';
import { Position } from '../core/Position';
import { Project } from '../core/Project';
import { BindingType } from '../core/Serializable';
import { Model } from '../Editor';
import { CommonObject } from './CommonObject';
import { Localization } from './Localization';
import { MapObject } from './MapObject';
import { MapObjectLight } from './MapObjectLight';
import { PlaySong } from './PlaySong';
import { RandomBattle } from './RandomBattle';

export enum SELECTION_SKY_TYPE {
	COLOR,
	IMAGE,
	SKYBOX,
}
class Map extends Localization {
	static createSunlightLight(): MapObjectLight {
		const light = new MapObjectLight();
		light.applyDefault();
		light.intensity.updateToDefaultNumber(2, true);
		return light;
	}
	static createAmbientLight(): MapObjectLight {
		const light = new MapObjectLight();
		light.applyDefault();
		light.intensity.updateToDefaultNumber(Math.PI - 14 / 9, true);
		return light;
	}
	public static readonly SCREEN_TONE_COLOR_MIN = -255;
	public static readonly SCREEN_TONE_COLOR_MAX = 255;
	public static readonly SCREEN_TONE_GREY_MIN = 0;
	public static readonly SCREEN_TONE_GREY_MAX = 100;

	public tilesetID = 1;
	public length = 16;
	public width = 16;
	public height = 16;
	public depth = 0;
	public music = PlaySong.createPlaySong(SONG_KIND.MUSIC);
	public backgroundSound = PlaySong.createPlaySong(SONG_KIND.MUSIC);
	public cameraPropertiesID = DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1);
	public isSunlight = true;
	public sunlightLight = Map.createSunlightLight();
	public isAmbientLight = true;
	public ambientLight = Map.createAmbientLight();
	public ambientLightCustomized = false;
	public sunlightX = -10;
	public sunlightY = 17;
	public sunlightYPlus = Project.SQUARE_SIZE / 2;
	public sunlightZ = 10;
	public objectLightsShadows = true;
	public isFog = false;
	public fogColorID = DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1);
	public fogIntensity = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 0.06);
	public screenToneRed = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0);
	public screenToneGreen = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0);
	public screenToneBlue = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0);
	public screenToneGrey = DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0);
	/** @deprecated Screen tone legacy mode (pre-3.2.30 projects), to remove. */
	public screenToneLegacy = false;
	public isSkyColor = false;
	public skyColorID = DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1);
	public isSkyImage = false;
	public skyImageID = -1;
	public skyboxID = DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1);
	public skyIgnoreLights = false;
	public startupObject = new CommonObject();
	public randomBattleMapID!: DynamicValue;
	public randomBattles!: RandomBattle[];
	public randomBattleNumberStep!: DynamicValue;
	public randomBattleVariance!: DynamicValue;
	public objects: MapObject[] = [];

	public static bindings: BindingType[] = [
		['tilesetID', 'tileset', undefined, BINDING.NUMBER],
		['length', 'l', undefined, BINDING.NUMBER],
		['width', 'w', undefined, BINDING.NUMBER],
		['height', 'h', undefined, BINDING.NUMBER],
		['depth', 'd', undefined, BINDING.NUMBER],
		['music', 'music', undefined, BINDING.OBJECT, PlaySong],
		['backgroundSound', 'bgs', undefined, BINDING.OBJECT, PlaySong],
		[
			'cameraPropertiesID',
			'cp',
			DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		['isSunlight', 'isl', true, BINDING.BOOLEAN],
		['sunlightLight', 'sll', undefined, BINDING.OBJECT, MapObjectLight],
		['isAmbientLight', 'ial', true, BINDING.BOOLEAN],
		['ambientLight', 'al', undefined, BINDING.OBJECT, MapObjectLight],
		['sunlightX', 'slx', -10, BINDING.NUMBER],
		['sunlightY', 'sly', 17, BINDING.NUMBER],
		['sunlightYPlus', 'slyp', undefined, BINDING.NUMBER],
		['sunlightZ', 'slz', 10, BINDING.NUMBER],
		['objectLightsShadows', 'ols', true, BINDING.BOOLEAN],
		['isFog', 'isFog', false, BINDING.BOOLEAN],
		[
			'fogColorID',
			'fogColor',
			DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'fogIntensity',
			'fogIntensity',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER_DECIMAL, 0.06),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'screenToneRed',
			'screenToneRed',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'screenToneGreen',
			'screenToneGreen',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'screenToneBlue',
			'screenToneBlue',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'screenToneGrey',
			'screenToneGrey',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 0),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		['screenToneLegacy', 'stl', false, BINDING.BOOLEAN],
		['isSkyColor', 'isky', undefined, BINDING.BOOLEAN],
		['isSkyImage', 'isi', undefined, BINDING.BOOLEAN],
		['skyIgnoreLights', 'sil', false, BINDING.BOOLEAN],
		['startupObject', 'so', undefined, BINDING.OBJECT, CommonObject],
		['startupObject', 'so', undefined, BINDING.OBJECT, CommonObject],
		[
			'randomBattleMapID',
			'randomBattleMapID',
			DynamicValue.create(DYNAMIC_VALUE_KIND.DATABASE, 1),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		['randomBattles', 'randomBattles', [], BINDING.LIST, RandomBattle],
		[
			'randomBattleNumberStep',
			'randomBattleNumberStep',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 300),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		[
			'randomBattleVariance',
			'randomBattleVariance',
			DynamicValue.create(DYNAMIC_VALUE_KIND.NUMBER, 20),
			BINDING.DYNAMIC_VALUE,
			DynamicValue,
		],
		['objects', 'objs', [], BINDING.LIST, MapObject],
	];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...this.bindings, ...additionnalBinding];
	}

	static create(id: number, name: string) {
		const base = new Map();
		base.id = id;
		base.updateMainName(name);
		return base;
	}

	applyDefault() {
		super.applyDefault(Map.getBindings([]));
	}

	getPath(temp = false) {
		return Paths.join(
			Project.current!.getPathMaps(),
			this.getRealName(),
			temp ? Paths.TEMP : undefined,
			Paths.FILE_MAP_INFOS,
		);
	}

	getTileset(): Model.Tileset {
		return Project.current!.tilesets.getTilesetByID(this.tilesetID);
	}

	getSkySelection(): SELECTION_SKY_TYPE {
		if (this.isSkyColor) {
			return SELECTION_SKY_TYPE.COLOR;
		} else if (this.isSkyImage) {
			return SELECTION_SKY_TYPE.IMAGE;
		} else {
			return SELECTION_SKY_TYPE.SKYBOX;
		}
	}

	static createDefaultNewMap(id: number, name: string) {
		const map = new Model.Map();
		map.applyDefault();
		map.id = id;
		map.updateMainName(name);
		map.startupObject = Model.CommonObject.createStartupObject();
		return map;
	}

	static async createDefaultMap(id: number, name: string) {
		const mapModel = Map.createDefaultNewMap(id, name);
		const folderMap = await mapModel.createNewMap();
		if (!folderMap) {
			return;
		}
		const globalPortion = new Portion(0, 0, 0);
		await copyPublicFile(
			Paths.join(Paths.DEFAULT, globalPortion.getFileName()),
			Paths.join(Paths.join(folderMap, globalPortion.getFileName())),
		);
	}

	static generateMapName(id: number): string {
		return 'MAP' + Utils.formatNumberID(id);
	}

	getRealName(): string {
		return Map.generateMapName(this.id);
	}

	getPortionsMax(): [number, number, number, number] {
		return [
			Math.floor((this.length - 1) / Constants.PORTION_SIZE),
			this.depth > 0 ? Math.floor((this.depth - 1) / Constants.PORTION_SIZE) + 1 : 0,
			Math.floor((this.height - 1) / Constants.PORTION_SIZE),
			Math.floor((this.width - 1) / Constants.PORTION_SIZE),
		];
	}

	async createNewMap(): Promise<string | null> {
		if (!Project.current) {
			return null;
		}
		const mapName = this.getRealName();
		const folderMap = Paths.join(Project.current.getPathMaps(), mapName);
		await createFolder(folderMap);

		// Write properties
		await this.save();

		// Portions
		const [lx, ld, lh, lz] = this.getPortionsMax();
		const fileNames: string[] = [];
		for (let i = 0; i <= lx; i++) {
			for (let j = -ld; j <= lh; j++) {
				for (let k = 0; k <= lz; k++) {
					fileNames.push(Portion.getFileName(i, j, k));
				}
			}
		}
		await createFiles(folderMap, fileNames, '{}');

		// Temp empty folders
		await createFolder(Paths.join(folderMap, Paths.TEMP));
		await createFolder(Paths.join(folderMap, Paths.TEMP_UNDO_REDO));
		await createFile(Paths.join(folderMap, Paths.TEMP_UNDO_REDO, Paths.INDEX), '-1');
		return folderMap;
	}

	async deleteMap() {
		await removeFolder(Paths.join(Project.current!.getPathMaps(), this.getRealName()));
	}

	getMapPortionPath(globalPortion: Portion) {
		return Paths.join(
			Project.current!.getPathMaps(),
			Model.Map.generateMapName(this.id),
			globalPortion.getFileName(),
		);
	}

	async writeEmptyMapPortions(fileNames: Iterable<string>) {
		await createFiles(
			Paths.join(Project.current!.getPathMaps(), Model.Map.generateMapName(this.id)),
			[...new Set(fileNames)],
			'{}',
		);
	}

	async deleteCompleteMapPortion(globalPortion: Portion) {
		await removeFile(this.getMapPortionPath(globalPortion));
	}

	async deleteMapElements(globalPortion: Portion) {
		const mapPortion = new Model.MapPortion(globalPortion);
		await mapPortion.load();
		mapPortion.removeAllElementsOut(this);
		await mapPortion.save();
	}

	async resizeMap(previousMap: Map) {
		const [portionMaxX, portionMaxD, portionMaxH, portionMaxZ] = previousMap.getPortionsMax();
		const [newPortionMaxX, newPortionMaxD, newPortionMaxH, newPortionMaxZ] = this.getPortionsMax();

		const emptyPortions: string[] = [];
		for (let i = portionMaxX + 1; i <= newPortionMaxX; i++) {
			for (let j = -newPortionMaxD; j <= newPortionMaxH; j++) {
				for (let k = 0; k <= newPortionMaxZ; k++) {
					emptyPortions.push(Portion.getFileName(i, j, k));
				}
			}
		}
		for (let j = portionMaxD + 1; j <= newPortionMaxD; j++) {
			for (let i = 0; i <= newPortionMaxX; i++) {
				for (let k = 0; k <= newPortionMaxZ; k++) {
					emptyPortions.push(Portion.getFileName(i, -j, k));
				}
			}
		}
		for (let j = portionMaxH + 1; j <= newPortionMaxH; j++) {
			for (let i = 0; i <= newPortionMaxX; i++) {
				for (let k = 0; k <= newPortionMaxZ; k++) {
					emptyPortions.push(Portion.getFileName(i, j, k));
				}
			}
		}
		for (let k = portionMaxZ + 1; k <= newPortionMaxZ; k++) {
			for (let i = 0; i <= newPortionMaxX; i++) {
				for (let j = -newPortionMaxD; j <= newPortionMaxH; j++) {
					emptyPortions.push(Portion.getFileName(i, j, k));
				}
			}
		}
		await this.writeEmptyMapPortions(emptyPortions);

		const difLength = previousMap.length - this.length;
		const difWidth = previousMap.width - this.width;
		const difHeight = previousMap.height - this.height;
		const difDepth = previousMap.depth - this.depth;
		if (difLength > 0 || difWidth > 0 || difHeight > 0 || difDepth > 0) {
			for (let i = newPortionMaxX + 1; i <= portionMaxX; i++) {
				for (let j = -portionMaxD; j <= portionMaxH; j++) {
					for (let k = 0; k <= portionMaxZ; k++) {
						await this.deleteCompleteMapPortion(new Portion(i, j, k));
					}
				}
			}
			for (let j = newPortionMaxD + 1; j <= portionMaxD; j++) {
				for (let i = 0; i <= portionMaxX; i++) {
					for (let k = 0; k <= portionMaxZ; k++) {
						await this.deleteCompleteMapPortion(new Portion(i, -j, k));
					}
				}
			}
			for (let j = newPortionMaxH + 1; j <= portionMaxH; j++) {
				for (let i = 0; i <= portionMaxX; i++) {
					for (let k = 0; k <= portionMaxZ; k++) {
						await this.deleteCompleteMapPortion(new Portion(i, j, k));
					}
				}
			}
			for (let k = newPortionMaxZ + 1; k <= portionMaxZ; k++) {
				for (let i = 0; i <= portionMaxX; i++) {
					for (let j = -portionMaxD; j <= portionMaxH; j++) {
						await this.deleteCompleteMapPortion(new Portion(i, j, k));
					}
				}
			}

			// Remove only cut items
			for (let i = 0; i <= newPortionMaxX; i++) {
				for (let j = -newPortionMaxD; j <= newPortionMaxH; j++) {
					await this.deleteMapElements(new Portion(i, j, newPortionMaxZ));
				}
			}
			for (let i = 0; i <= newPortionMaxX; i++) {
				for (let k = 0; k <= newPortionMaxZ; k++) {
					await this.deleteMapElements(new Portion(i, -newPortionMaxD, k));
					await this.deleteMapElements(new Portion(i, newPortionMaxH, k));
				}
			}
			for (let k = 0; k <= newPortionMaxZ; k++) {
				for (let j = -newPortionMaxD; j <= newPortionMaxH; j++) {
					await this.deleteMapElements(new Portion(newPortionMaxX, j, k));
				}
			}
			this.objects = this.objects.filter((mapObject) => mapObject.position.isInMap(this));
		}
	}

	async shiftMapElements(left: number, top: number) {
		if (left === 0 && top === 0) {
			return;
		}
		const [portionMaxX, portionMaxD, portionMaxH, portionMaxZ] = this.getPortionsMax();
		this.length += left;
		this.width += top;
		const [newPortionMaxX, newPortionMaxD, newPortionMaxH, newPortionMaxZ] = this.getPortionsMax();

		const newPortions = new globalThis.Map<string, Model.MapPortion>();
		const getNewPortion = (position: Position): Model.MapPortion => {
			const portion = position.getGlobalPortion();
			const fileName = portion.getFileName();
			let mapPortion = newPortions.get(fileName);
			if (!mapPortion) {
				mapPortion = new Model.MapPortion(portion);
				newPortions.set(fileName, mapPortion);
			}
			return mapPortion;
		};
		const shiftElements = <T>(
			source: globalThis.Map<string, T>,
			getTarget: (mapPortion: Model.MapPortion) => globalThis.Map<string, T>,
		) => {
			for (const [key, element] of source) {
				const position = Position.fromKey(key);
				position.x += left;
				position.z += top;
				getTarget(getNewPortion(position)).set(position.toKey(), element);
			}
		};

		for (let i = 0; i <= portionMaxX; i++) {
			for (let j = -portionMaxD; j <= portionMaxH; j++) {
				for (let k = 0; k <= portionMaxZ; k++) {
					const portion = new Portion(i, j, k);
					const json = await readJSON(this.getMapPortionPath(portion));
					if (!json) {
						continue;
					}
					const mapPortion = new Model.MapPortion(portion);
					mapPortion.read(json);
					shiftElements(mapPortion.lands, (mp) => mp.lands);
					shiftElements(mapPortion.sprites, (mp) => mp.sprites);
					shiftElements(mapPortion.walls, (mp) => mp.walls);
					shiftElements(mapPortion.mountains, (mp) => mp.mountains);
					shiftElements(mapPortion.objects3D, (mp) => mp.objects3D);
					shiftElements(mapPortion.objects, (mp) => mp.objects);
				}
			}
		}

		const emptyPortions: string[] = [];
		for (let i = 0; i <= newPortionMaxX; i++) {
			for (let j = -newPortionMaxD; j <= newPortionMaxH; j++) {
				for (let k = 0; k <= newPortionMaxZ; k++) {
					const portion = new Portion(i, j, k);
					const mapPortion = newPortions.get(portion.getFileName());
					if (mapPortion) {
						const json: JSONType = {};
						mapPortion.write(json);
						await writeJSON(this.getMapPortionPath(portion), json);
					} else {
						emptyPortions.push(portion.getFileName());
					}
				}
			}
		}
		await this.writeEmptyMapPortions(emptyPortions);

		for (let i = 0; i <= portionMaxX; i++) {
			for (let j = -portionMaxD; j <= portionMaxH; j++) {
				for (let k = 0; k <= portionMaxZ; k++) {
					if (i > newPortionMaxX || k > newPortionMaxZ) {
						await this.deleteCompleteMapPortion(new Portion(i, j, k));
					}
				}
			}
		}

		for (const object of this.objects) {
			object.position.x += left;
			object.position.z += top;
		}
		this.objects = this.objects.filter((mapObject) => mapObject.position.isInMap(this));
		if (Project.current!.systems.heroMapID === this.id) {
			Project.current!.systems.heroMapPosition.x += left;
			Project.current!.systems.heroMapPosition.z += top;
			this.adjustPosition(Project.current!.systems.heroMapPosition);
			await Project.current!.systems.save();
		}
	}

	adjustPosition(position: Position) {
		if (position.x >= this.length) {
			position.x = this.length - 1;
		}
		if (position.z >= this.width) {
			position.z = this.width - 1;
		}
		if (position.y >= this.height) {
			position.y = this.height - 1;
		}
		if (position.y < -this.depth) {
			position.y = -this.depth;
		}
	}

	getObjectAt(position: Position): Model.MapObject | null {
		return this.objects?.find((object) => object.position.equals(position)) ?? null;
	}

	async updateObject(position: Position, object: Model.CommonObject | null) {
		this.objects = this.objects.filter((mapObject) => !position.equals(mapObject.position));
		if (object !== null) {
			this.objects.push(Model.MapObject.create(object.id, object.name, position));
		}
		this.objects.sort((a: Model.MapObject, b: Model.MapObject) => a.id - b.id);
		await this.save(true);
	}

	moveObject(previousPosition: Position, newPosition: Position) {
		const object = this.objects.find((mapObject) => mapObject.position.equals(previousPosition));
		if (object && (previousPosition.equals(newPosition) || this.getObjectAt(newPosition) === null)) {
			object.position = newPosition;
			this.objects.sort((a: Model.MapObject, b: Model.MapObject) => a.id - b.id);
		}
	}

	copy(map: Map): void {
		super.copy(map, Map.getBindings([]));
		this.ambientLightCustomized = map.ambientLightCustomized;
	}

	syncDefaultAmbientLight() {
		if (this.ambientLightCustomized) return;
		this.ambientLight.color.updateToDefaultText('#ffffff');
		this.ambientLight.intensity.updateToDefaultNumber(this.isSunlight ? Math.PI - 14 / 9 : Math.PI, true);
	}

	async load() {
		await super.load(true); // Try to read temp files by default
	}

	read(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.read(json, Map.getBindings(additionnalBinding));
		const sunlightJSON = json.sll as JSONType | undefined;
		if (sunlightJSON?.c === undefined) {
			this.sunlightLight.color.updateToDefaultText('#ffffff');
		}
		if (sunlightJSON?.i === undefined) {
			this.sunlightLight.intensity.updateToDefaultNumber(2, true);
		} else if (this.sunlightLight.intensity.kind === DYNAMIC_VALUE_KIND.NUMBER) {
			this.sunlightLight.intensity.updateToDefaultNumber(this.sunlightLight.intensity.value as number, true);
		}
		this.ambientLightCustomized = json.al !== undefined;
		if (!this.ambientLightCustomized) {
			this.syncDefaultAmbientLight();
		} else {
			const ambientJSON = json.al as JSONType;
			if (ambientJSON.c === undefined) {
				this.ambientLight.color.updateToDefaultText('#ffffff');
			}
			if (ambientJSON.i === undefined) {
				this.ambientLight.intensity.updateToDefaultNumber(this.isSunlight ? Math.PI - 14 / 9 : Math.PI, true);
			} else if (this.ambientLight.intensity.kind === DYNAMIC_VALUE_KIND.NUMBER) {
				this.ambientLight.intensity.updateToDefaultNumber(this.ambientLight.intensity.value as number, true);
			}
		}
		if (json.slpu !== 'px') {
			if (this.sunlightX === -1 && this.sunlightY === 1 && this.sunlightZ === 1) {
				const totalY = (this.sunlightY + (json.slyp === undefined ? 75 : this.sunlightYPlus) / 100) * 10;
				this.sunlightX = -10;
				this.sunlightY = Math.floor(totalY);
				this.sunlightYPlus = (totalY - this.sunlightY) * Project.SQUARE_SIZE;
				this.sunlightZ = 10;
			} else {
				this.sunlightYPlus = ((json.slyp === undefined ? 50 : this.sunlightYPlus) / 100) * Project.SQUARE_SIZE;
			}
		}
		this.music.kind = SONG_KIND.MUSIC;
		this.backgroundSound.kind = SONG_KIND.BACKGROUND_SOUND;
		if (this.isSkyColor) {
			this.skyColorID.read(json.sky as JSONType);
		} else if (this.isSkyImage) {
			this.skyImageID = json.ipid as number;
		} else {
			this.skyboxID.read(json.sbid as JSONType);
		}
	}

	write(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.write(json, Map.getBindings(additionnalBinding));
		if (!this.ambientLightCustomized) delete json.al;
		json.slpu = 'px';
		if (this.isSkyColor) {
			const obj: JSONType = {};
			this.skyColorID.write(obj);
			json.sky = obj;
		} else if (this.isSkyImage) {
			json.ipid = this.skyImageID;
		} else {
			const obj: JSONType = {};
			this.skyboxID.write(obj);
			json.sbid = obj;
		}
		json.of3d = [];
		json.ofmoun = [];
		json.ofsprites = [];
	}
}

export { Map };
