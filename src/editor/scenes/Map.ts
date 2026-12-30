/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls';
import { Base } from '.';
import { ShadowTint } from '../managers/ShadowTint';
import {
	ACTION_KIND,
	ArrayUtils,
	Constants,
	ELEMENT_MAP_KIND,
	ELEMENT_POSITION_KIND,
	LAYER_KIND,
	Mathf,
	MOBILE_ACTION,
	Paths,
	PICTURE_KIND,
	RAYCASTING_LAYER,
	SPRITE_WALL_TYPE,
	Utils,
} from '../common';
import { checkFileExists, createFile, createFolder, getFiles, moveFile, readJSON } from '../common/Platform';
import { Battler } from '../core/Battler';
import { Cursor } from '../core/Cursor';
import { CursorWall } from '../core/CursorWall';
import { CustomGeometry } from '../core/CustomGeometry';
import { CustomGeometryFace } from '../core/CustomGeometryFace';
import { Frame } from '../core/Frame';
import { Grid } from '../core/Grid';
import { MapPortion } from '../core/MapPortion';
import { Portion } from '../core/Portion';
import { Position } from '../core/Position';
import { Project } from '../core/Project';
import { Rectangle } from '../core/Rectangle';
import { TextureBundle } from '../core/TextureBundle';
import { UndoRedoState } from '../core/UndoRedoState';
import { Manager, MapElement, Model } from '../Editor';
import { default as i18n, default as i18next } from '../i18n/i18n';
import { Inputs, LightingOverride } from '../managers';
import { Previewer3D } from './Previewer3D';

const { t } = i18next;

type SimulationCameraOffset = {
	horizontalAngle: number;
	verticalAngle: number;
	distance: number;
};

type EraseDrag = {
	meshes: THREE.Object3D[];
	erasedKeys: Set<string>;
	topY: number | null;
	x: number;
	y: number;
};

class Map extends Base {
	public static readonly MENU_BAR_HEIGHT = 26;
	private static readonly ERASE_DRAG_PRECISION = 0.001;
	private static readonly ERASE_DRAG_STEP = 6;
	private static readonly ERASE_DRAG_MAX_STEPS = 40;

	public static MAX_OBJECT_LIGHT_SHADOWS = 6;
	public static current: Map | null;
	public static currentpositionSelector: Map | null = null;
	public static currentBattle: Map | null = null;
	public static currentSelectedMapElementKind = ELEMENT_MAP_KIND.FLOOR;
	public static currentSelectedMobileAction = MOBILE_ACTION.PLUS;
	public static currentMountainDigMode = false;
	public static previewOnly = false;
	public static onStartPositionSet: (() => void) | null = null;
	public static onSelectMapID: ((id: number) => void) | null = null;
	public static elapsedTime = 0;
	public static averageElapsedTime = 0;
	public static lastUpdateTime = new Date().getTime();
	public static canvasHUD: HTMLCanvasElement | null = null;
	public static canvasRendering: HTMLCanvasElement | null = null;
	public static ctxHUD: CanvasRenderingContext2D | null = null;
	public static ctxRendering: CanvasRenderingContext2D | null = null;
	public static animationFrameID: number;
	public static positionSelectorAnimationFrameID: number;
	public static materialCursor: THREE.MeshPhongMaterial;
	public static materialObjectSquareCursor: THREE.MeshPhongMaterial;
	public static materialObjectSquare: THREE.MeshPhongMaterial;
	public static materialDetectionBox: THREE.MeshPhongMaterial;
	public static materialDetectionArrow: THREE.MeshPhongMaterial;
	public static pictureTilesetCursor: HTMLImageElement;
	public static pictureLayersOnCursor: HTMLImageElement;
	public static materialStartPosition: THREE.MeshPhongMaterial;

	public id: number;
	public tag?: Model.TreeMapTag;
	public canEdit = true;
	public isDetection: boolean;
	public isBattle: boolean;
	public shouldUpdateScreenTone: boolean;
	public detectionFieldLeft?: number;
	public detectionFieldRight?: number;
	public detectionFieldTop?: number;
	public detectionFieldBot?: number;
	public detectionBoxes?: globalThis.Map<string, MapElement.Object3DBox>;
	public detectionBoxesMesh?: THREE.Mesh;
	public detectionCurrentData?: Model.Object3D;
	public detectionSquare = true;
	public detectionTransformMode: ACTION_KIND | null = null;
	public detectionTransformControls: TransformControls | null = null;
	public detectionSelectedKey: string | null = null;
	public detectionTransformObject: THREE.Object3D | null = null;
	public detectionTransformStartPosition: THREE.Vector3 | null = null;
	public detectionHoverMesh: THREE.Mesh | null = null;
	public detectionHoveredKey: string | null = null;
	public needsTreeMapUpdate = false;
	public needsUpdateIndex: number | null = null;
	public needsUpdateLength: number | null = null;
	public needsUpdateSelectedPosition?: Position | null;
	public needsUpdateSelectedMapElement = false;
	public needsClose = false;
	public cursorPositionUpdated = false;
	public model = new Model.Map();
	public grid = new Grid();
	public cursor: Cursor;
	public cursorStartPosition!: Cursor;
	public cursorObject!: Cursor;
	public cursorDetection!: Cursor;
	public cursorWall = new CursorWall();
	public meshPlane: THREE.Object3D | null = null;
	public sunLight: THREE.DirectionalLight | null = null;
	public ambientLight: THREE.AmbientLight | null = null;
	public transformControls!: TransformControls;
	public mapPortions!: (MapPortion | null)[];
	public currentPortion!: Portion;
	public previousPortion!: Portion;
	public isLoadingPortions = false;
	public materialTileset!: THREE.MeshPhongMaterial;
	public materialTilesetHover!: THREE.MeshPhongMaterial;
	public selectionOffset = new THREE.Vector2();
	public selectedPivotOffset = new THREE.Vector3();
	public portionsToUpdate: Set<MapPortion> = new Set();
	public portionsToSave: Set<MapPortion> = new Set();
	public portionsSaving: Set<MapPortion> = new Set();
	public savePortionsTempPromise: Promise<void> | null = null;
	public undoRedoStates: UndoRedoState[] = [];
	public undoRedoStatesSaving: UndoRedoState[] = [];
	public lastPosition: Position | null = null;
	public heroPreviewPosition: Position | null = null;
	public heroPreviewOrientation = 0;
	public layerRayPosition: Portion | null = null;
	public pointedMapElementPosition: Position | null = null;
	public pointedMapElement: MapElement.Base | null = null;
	private eraseDrag: EraseDrag | null = null;
	private needsPreviewAfterErase = false;

	public texturesAutotiles: TextureBundle[][] = [];
	public texturesWalls: THREE.MeshPhongMaterial[] = [];
	public texturesObjects3D: THREE.MeshPhongMaterial[] = [];
	public texturesObjects3DHover: THREE.MeshPhongMaterial[] = [];
	public texturesMountains: globalThis.Map<number, THREE.MeshPhongMaterial> = new globalThis.Map();
	public texturesCharacters: THREE.MeshPhongMaterial[] = [];
	public autotilesOffset = new THREE.Vector2();
	public autotileFrame = new Frame(Project.current!.systems.autotilesFrameDuration, {
		frames: Project.current!.systems.autotilesFrames,
	});
	public objectStopAnimationFrame = new Frame(150, {
		frames: Number.MAX_SAFE_INTEGER,
	});
	private lastMapOrientation = -1;
	public selectedMesh!: THREE.Mesh;
	public selectedGltfClone: THREE.Group | null = null;
	public gltfClones: globalThis.Map<MapElement.Base, THREE.Group> = new globalThis.Map();
	public selectedElement: MapElement.Base | null = null;
	public selectedPosition: Position | null = null;
	public lastTransformPosition: Position | null = null;
	public lastTransformKind: ELEMENT_MAP_KIND | null = null;
	public hoveredMesh!: THREE.Mesh;
	public rectangleStartPosition: Position | null = null;
	public lastRectangleEndPosition: Position | null = null;
	public isRectangleAdding: boolean | null = null;
	public lockedY: number | null = null;
	public lockedYPixels: number | null = null;
	public lockedLayer: number | null = null;
	private previousLayerOffset = Number.NaN;
	public requestPaintHUD = false;
	public needsUpdateRaycasting = false;
	public needsMouseDown = false;
	public needsSaveSystems = false;
	private startPositionBefore: { mapID: number; position: Position } | null = null;
	public needsUpdateComponent = false;
	public needsUpdateCursor = false;
	public mouseUp = false;
	public isTransforming = false;
	public isDraggingTransforming = false;
	public movingObject: Model.CommonObject | null = null;
	public movingObjectInitialPosition: Position | null = null;
	public previewDeletedMovingObject: Model.CommonObject | null = null;
	public skyboxMesh: THREE.Mesh | null = null;
	public previewSizeActive = false;
	public previewShiftX = 0;
	public previewShiftZ = 0;
	public simulationHiddenObjectKeys = new Set<string>();
	public simulationActive = false;
	public simulationCameraOffset: SimulationCameraOffset = { horizontalAngle: 0, verticalAngle: 0, distance: 0 };
	public viewEnabled = false;
	public objectDialogActive = false;
	public previewObjectSquarePosition: Position | null = null;
	public cameraPreviewSnapshot: {
		distance: number;
		horizontalAngle: number;
		verticalAngle: number;
		targetOffset: THREE.Vector3;
		isPerspective: boolean;
		fov: number;
		near: number;
		far: number;
	} | null = null;
	public showCoordinates = true;
	public pointedObjectLabel: string | null = null;

	constructor(
		tag?: Model.TreeMapTag,
		canEdit = true,
		isDetection = false,
		isBattle = false,
		shouldUpdateScreenTone = true,
	) {
		super(tag, isDetection);
		this.isDetection = isDetection;
		this.isBattle = isBattle;
		this.shouldUpdateScreenTone = shouldUpdateScreenTone;
		this.id = tag?.id ?? -1;
		this.tag = tag;
		this.canEdit = canEdit;
		this.cursor = new Cursor(tag?.cursorPosition || new Position(), this);
		this.cursorObject = new Cursor(
			new Position(0, tag?.cursorPosition?.y ?? 0, tag?.cursorPosition?.yPixels ?? 0, 0),
			this,
		);
		this.cursorDetection = new Cursor(new Position(), this);
		if (this.isDetection) {
			this.detectionCurrentData = new Model.Object3D();
			this.detectionCurrentData.applyDefault();
			this.detectionCurrentData.stretch = true;
		}
	}

	static getCurrentMapObjectsList = () => [
		...[Model.Base.create(0, t('hero')), Model.Base.create(-1, t('this.object'))],
		...(Map.current?.model?.objects ?? []),
	];

	static isAdding(): boolean {
		return Constants.IS_MOBILE
			? Map.currentSelectedMobileAction === MOBILE_ACTION.PLUS && Inputs.isPointerPressed
			: Inputs.isPointerPressed;
	}

	static isRemoving(): boolean {
		return Constants.IS_MOBILE
			? Map.currentSelectedMobileAction === MOBILE_ACTION.MINUS && Inputs.isPointerPressed
			: Inputs.isMouseRightPressed;
	}

	static isTransforming(): boolean {
		return (
			Project.current!.settings.mapEditorCurrentActionIndex >= ACTION_KIND.TRANSLATE &&
			Project.current!.settings.mapEditorCurrentActionIndex <= ACTION_KIND.SCALE
		);
	}

	static isDrawing(): boolean {
		return (
			Project.current!.settings.mapEditorCurrentActionIndex >= ACTION_KIND.PENCIL &&
			Project.current!.settings.mapEditorCurrentActionIndex <= ACTION_KIND.PIN
		);
	}

	static isRotateDisabled(): boolean {
		return [
			ELEMENT_MAP_KIND.AUTOTILE,
			ELEMENT_MAP_KIND.SPRITE_WALL,
			ELEMENT_MAP_KIND.MOUNTAIN,
			ELEMENT_MAP_KIND.OBJECT,
			ELEMENT_MAP_KIND.START_POSITION,
			ELEMENT_MAP_KIND.VIEW,
		].includes(Map.currentSelectedMapElementKind);
	}

	static isScaleDisabled(): boolean {
		return [
			ELEMENT_MAP_KIND.FLOOR,
			ELEMENT_MAP_KIND.AUTOTILE,
			ELEMENT_MAP_KIND.SPRITE_WALL,
			ELEMENT_MAP_KIND.MOUNTAIN,
			ELEMENT_MAP_KIND.OBJECT,
			ELEMENT_MAP_KIND.START_POSITION,
			ELEMENT_MAP_KIND.VIEW,
		].includes(Map.currentSelectedMapElementKind);
	}

	getPath(): string {
		return Paths.join(Project.current?.getPathMaps(), Model.Map.generateMapName(this.id));
	}

	async load() {
		Model.Picture.invalidateCache();
		if (!this.isDetection) {
			// Load map model
			this.model.id = this.id;
			await this.model.load();

			if (this.canEdit && this.tag && !this.tag.cursorPosition) {
				this.cursor.position.x = Math.floor(this.model.length / 2);
				this.cursor.position.z = Math.floor(this.model.width / 2);
				this.tag.cursorPosition = this.cursor.position;
				await Project.current!.treeMaps.save();
			}

			// Ensure temp folders exist (may be missing for imported, tutorial, or converted projects)
			const folderMap = this.getPath();
			await createFolder(Paths.join(folderMap, Paths.TEMP));
			await createFolder(Paths.join(folderMap, Paths.TEMP_UNDO_REDO));
			const indexPath = Paths.join(folderMap, Paths.TEMP_UNDO_REDO, Paths.INDEX);
			if (!(await checkFileExists(indexPath))) {
				await createFile(indexPath, '-1');
			}

			// Tileset texture material
			await this.loadTileset();

			// Background
			await this.updateBackground();
		} else {
			this.scene.background = new THREE.Color(0x221f2e);
		}

		// Create grid plane
		if (!this.isBattle) {
			const material = new THREE.Material();
			material.visible = false;
			material.side = THREE.DoubleSide;
			const length = this.model.length;
			const width = this.model.width;
			const extremeSize = 1000;
			this.meshPlane = new THREE.Mesh(
				new THREE.PlaneGeometry(length + extremeSize, width + extremeSize, 1),
				material,
			);
			this.meshPlane.visible = false;
			this.meshPlane.position.set(Math.floor(length / 2), 0, Math.floor(width / 2));
			this.meshPlane.rotation.set(Math.PI / -2, 0, 0);
			this.meshPlane.layers.enable(RAYCASTING_LAYER.PLANE);
			this.scene.add(this.meshPlane);
		}

		// Cursors
		if (!this.isBattle) {
			this.cursor.initialize(Map.materialCursor, 4, true, 3);
			this.cursor.yOffsetExtra = 0.001;
			if (this.canEdit) {
				this.cursorObject.initialize(Map.materialObjectSquareCursor, 1, false);
				if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT) {
					this.cursorObject.addToScene();
				}
				this.cursorWall.initialize();
			}
			if (this.isDetection) {
				this.cursorDetection.initialize(Map.materialDetectionArrow, 1);
			}
		}

		// Light
		this.initializeSunLight();

		// Fog
		if (!this.isDetection) {
			this.updateFog();
		}

		// Screen tone
		if (!this.isDetection && !this.isBattle && this.shouldUpdateScreenTone) {
			this.updateScreenTone();
		}

		// Grid
		if (!this.isDetection && !this.isBattle) {
			this.grid.initialize(this);
			this.showGrid(Project.current!.settings.showGrid);
			this.syncCursorGrid();
		}

		// Transform controls
		if (this.canEdit) {
			this.transformControls = new TransformControls(this.camera.getThreeCamera(), this.canvas!);
			this.transformControls.setTranslationSnap(1);
			if (Map.isTransforming()) {
				this.setTransformMode(Project.current!.settings.mapEditorCurrentActionIndex);
			}
			this.scene.add(this.transformControls.getHelper());
			this.selectedMesh = new THREE.Mesh(new CustomGeometry(), this.materialTilesetHover);
			this.selectedMesh.receiveShadow = true;
			this.selectedMesh.castShadow = true;
			this.transformControls.addEventListener('objectChange', () => {
				if (
					!this.transformControls.dragging ||
					Project.current?.settings.mapEditorCurrentActionIndex !== ACTION_KIND.SCALE ||
					!(this.selectedElement instanceof MapElement.Object3DBox) ||
					!this.selectedPosition
				) {
					return;
				}
				this.isDraggingTransforming = true;
				this.updateMoveTransformDragging();
				this.getMapPortionContainingElement(
					this.selectedPosition,
					ELEMENT_MAP_KIND.OBJECT3D,
				)?.updateObjects3DGeometry();
			});
			this.hoveredMesh = new THREE.Mesh(new CustomGeometry(), this.materialTilesetHover);
			Manager.GL.applyShadowMaterials(this.hoveredMesh, this.materialTilesetHover);
			this.hoveredMesh.receiveShadow = true;
			this.hoveredMesh.castShadow = true;
		}

		// Start position
		const isStartInMap = this.id === Project.current!.systems.heroMapID;
		this.cursorStartPosition = new Cursor(
			isStartInMap ? Project.current!.systems.heroMapPosition : new Position(),
			this,
		);
		this.cursorStartPosition.initialize(Map.materialStartPosition, 1, isStartInMap);
		this.cursorStartPosition.updateMeshPosition();

		// Load portions
		this.currentPortion = this.cursor.position.getGlobalPortion();
		await this.initializePortions();

		this.loading = false;
		this.initialized = true;
		this.requestPaintHUD = true;
	}

	async loadBattlers() {
		for (let i = 0, l = Project.current!.systems.initialPartyMembers.length; i < l; i++) {
			await Battler.addToScene(this.cursor.position, i);
		}
		await this.loadMonstersBattlers();
	}

	async loadMonstersBattlers() {
		for (let i = 0, l = Battler.monsters.length; i < l; i++) {
			await Battler.addToScene(this.cursor.position, i, false);
		}
	}

	async loadTileset() {
		if (this.materialTileset) {
			this.materialTileset.map?.dispose();
			this.materialTileset.dispose();
			this.materialTilesetHover.dispose();
		}
		const picture = Project.current!.pictures.getByID(
			PICTURE_KIND.TILESETS,
			Project.current!.tilesets.getTilesetByID(this.model.tilesetID)?.pictureID ?? 1,
		);
		this.materialTileset = picture
			? await Manager.GL.loadTexture(await picture.getPathOrBase64())
			: Manager.GL.loadTextureEmpty();
		this.materialTilesetHover = Manager.GL.createMaterial({ texture: this.materialTileset.map, hovered: true });
	}

	async reloadTextures(kind?: PICTURE_KIND) {
		Model.Picture.invalidateCache();
		if (kind === undefined || kind === PICTURE_KIND.AUTOTILES) {
			for (const bundles of this.texturesAutotiles) {
				if (bundles) {
					for (const bundle of bundles) {
						bundle?.material?.map?.dispose();
						bundle?.material?.dispose();
					}
				}
			}
			this.texturesAutotiles = [];
		}
		if (kind === undefined || kind === PICTURE_KIND.WALLS) {
			for (const mat of this.texturesWalls) {
				mat?.map?.dispose();
				mat?.dispose();
			}
			this.texturesWalls = [];
		}
		if (kind === undefined || kind === PICTURE_KIND.OBJECTS_3D) {
			for (const mat of this.texturesObjects3D) {
				mat?.map?.dispose();
				mat?.dispose();
			}
			for (const mat of this.texturesObjects3DHover) {
				mat?.map?.dispose();
				mat?.dispose();
			}
			this.texturesObjects3D = [];
			this.texturesObjects3DHover = [];
		}
		if (kind === undefined || kind === PICTURE_KIND.MOUNTAINS) {
			for (const mat of this.texturesMountains.values()) {
				mat?.map?.dispose();
				mat?.dispose();
			}
			this.texturesMountains = new globalThis.Map();
		}
		if (kind === undefined || kind === PICTURE_KIND.CHARACTERS) {
			for (const mat of this.texturesCharacters) {
				mat?.map?.dispose();
				mat?.dispose();
			}
			this.texturesCharacters = [];
		}
		if (kind === undefined || kind === PICTURE_KIND.SKYBOXES) {
			await this.updateBackground();
		}
		if (kind === undefined || kind === PICTURE_KIND.TILESETS) {
			await this.loadTileset();
		}
		if (kind !== PICTURE_KIND.SKYBOXES && this.mapPortions) {
			for (const mapPortion of this.mapPortions) {
				if (mapPortion) {
					await mapPortion.loadTexturesAndUpdateGeometries();
				}
			}
		}
	}

	async save() {
		this.loading = true;
		await this.model.save();
		const path = this.getPath();
		const tempPath = Paths.join(path, Paths.TEMP);
		const fileNames = await getFiles(tempPath);
		for (const fileName of fileNames) {
			await moveFile(Paths.join(tempPath, fileName), Paths.join(path, fileName));
		}
		this.loading = false;
	}

	async savePortionsTemp() {
		try {
			if (this.portionsSaving.size > 0) {
				for (const mapPortion of this.portionsSaving) {
					if (mapPortion.lastPreviewRemove.length > 0) {
						this.portionsToSave.add(mapPortion);
						continue;
					}
					await mapPortion.model.save(true);
				}
			}
		} finally {
			this.portionsSaving.clear();
		}
		if (this.tag?.saved) {
			this.tag.saved = false;
			this.needsTreeMapUpdate = true;
			if (Map.current === this && Project.current?.loaded) {
				await Project.current.treeMaps.save();
			}
		}
	}

	async saveUndoRedoStates() {
		const savePromise = Manager.UndoRedo.createStates(this.undoRedoStatesSaving);
		Manager.UndoRedo.pendingSave = savePromise.then(() => {}).catch(() => {});
		try {
			const { index, length } = await savePromise;
			this.undoRedoStatesSaving = [];
			this.needsUpdateIndex = index;
			this.needsUpdateLength = length;
		} catch (e) {
			console.error('Failed to save undo/redo states:', e);
			this.undoRedoStatesSaving = [];
		} finally {
			Manager.UndoRedo.pendingSave = null;
		}
	}

	getMapLight(isSun: boolean): LightingOverride {
		const light = isSun ? this.model.sunlightLight : this.model.ambientLight;
		const isEnabled = isSun ? this.model.isSunlight : this.model.isAmbientLight;
		return {
			color: new THREE.Color(light.color.value as string),
			intensity: isEnabled ? light.intensity.getFixNumberValue() : 0,
		};
	}

	getCurrentLight(isSun: boolean): LightingOverride {
		const override = isSun ? Manager.GL.lightingSun : Manager.GL.lightingAmbient;
		return override ? { color: override.color.clone(), intensity: override.intensity } : this.getMapLight(isSun);
	}

	updateLights() {
		const getFactor = (light: Model.MapObjectLight) => {
			const offset = light.intensityOffset.getFixNumberValue();
			const time = light.intensityTime.getFixNumberValue();
			return (
				1 +
				(offset / 100) *
					(time > 0 && offset !== 0 ? (1 - Math.cos((Math.PI * performance.now()) / time)) / 2 : 0)
			);
		};
		const currentLight = new THREE.Color(0, 0, 0);
		const lights: [THREE.Light | null, boolean, Model.MapObjectLight][] = [
			[this.sunLight, true, this.model.sunlightLight],
			[this.ambientLight, false, this.model.ambientLight],
		];
		for (const [light, isSun, model] of lights) {
			if (!light) {
				continue;
			}
			const current = this.getCurrentLight(isSun);
			light.intensity = Math.max(0, current.intensity * getFactor(model));
			light.color.copy(current.color);
			currentLight.add(current.color.multiplyScalar(current.intensity));
		}
		Manager.GL.updateLightingSky(currentLight, this.model.isSunlight, this.model.skyIgnoreLights);
	}

	removeLights() {
		if (this.ambientLight) {
			this.scene.remove(this.ambientLight);
			this.ambientLight.dispose();
			this.ambientLight = null;
		}
		if (this.sunLight) {
			this.scene.remove(this.sunLight);
			this.sunLight.dispose();
			this.sunLight = null;
		}
	}

	initializeSunLight() {
		this.removeLights();
		this.ambientLight = new THREE.AmbientLight(
			this.model.ambientLight.color.value as string,
			this.model.isAmbientLight ? this.model.ambientLight.intensity.getFixNumberValue() : 0,
		);
		this.scene.add(this.ambientLight);
		if (this.model.isSunlight) {
			this.sunLight = new THREE.DirectionalLight(
				this.model.sunlightLight.color.value as string,
				this.model.sunlightLight.intensity.getFixNumberValue(),
			);
			this.sunLight.position.set(
				this.model.sunlightX,
				this.model.sunlightY + this.model.sunlightYPlus / Project.SQUARE_SIZE,
				this.model.sunlightZ,
			);
			this.sunLight.target.position.set(0, 0, 0);
			this.scene.add(this.sunLight);
			this.sunLight.castShadow = true;
			const shadowMapSize = ShadowTint.advanced ? ShadowTint.SUN_MAP_SIZE_ADVANCED : ShadowTint.SUN_MAP_SIZE;
			this.sunLight.shadow.mapSize.width = shadowMapSize;
			this.sunLight.shadow.mapSize.height = shadowMapSize;
			const d = 10;
			this.sunLight.shadow.camera.left = -d;
			this.sunLight.shadow.camera.right = d;
			this.sunLight.shadow.camera.top = d;
			this.sunLight.shadow.camera.bottom = -d;
			this.sunLight.shadow.camera.far = 350;
			this.sunLight.shadow.bias = -0.0003;
		}
	}

	updateObjectLightsShadows() {
		this.scene.traverse((object) => {
			if (object.userData.isObjectLight && object instanceof THREE.Light) {
				object.castShadow = this.model.objectLightsShadows && object.userData.castShadow !== false;
			}
		});
	}

	private limitObjectLightShadows(GL: Manager.GL) {
		const shadowBudget = Math.max(0, GL.renderer.capabilities.maxTextures - 8);
		const cameraPosition = this.camera.getThreeCamera().getWorldPosition(new THREE.Vector3());
		const lightPosition = new THREE.Vector3();
		const objectLights: { light: THREE.Light; distance: number }[] = [];
		let otherShadows = 0;
		this.scene.traverse((object) => {
			if (!(object instanceof THREE.Light)) return;
			if (!object.userData.isObjectLight) {
				if (object.castShadow) otherShadows++;
				return;
			}
			if (object.userData.castShadow === false) {
				object.castShadow = false;
				return;
			}
			if (
				object instanceof THREE.PointLight ||
				object instanceof THREE.SpotLight ||
				object instanceof THREE.DirectionalLight
			) {
				objectLights.push({
					light: object,
					distance:
						object instanceof THREE.DirectionalLight
							? -1
							: object.getWorldPosition(lightPosition).distanceToSquared(cameraPosition),
				});
			}
		});
		objectLights.sort((a, b) => a.distance - b.distance || a.light.id - b.light.id);
		const allowed = this.model.objectLightsShadows
			? Math.min(
					Math.max(0, shadowBudget - otherShadows),
					ShadowTint.advanced
						? Math.max(0, ShadowTint.MAX_LIGHTS - otherShadows)
						: Map.MAX_OBJECT_LIGHT_SHADOWS,
				)
			: 0;
		for (let i = 0; i < objectLights.length; i++) {
			objectLights[i].light.castShadow = i < allowed;
		}
	}

	updateFog() {
		if (this.model.isFog) {
			const color = (
				Model.Base.getByIDOrFirst(
					Project.current!.systems.colors,
					this.model.fogColorID.getFixNumberValue(),
				) as Model.Color
			).getTHREEColor();
			this.scene.fog = new THREE.FogExp2(color.getHex(), this.model.fogIntensity.getFixNumberValue());
		} else {
			this.scene.fog = null;
		}
	}

	updateScreenTone() {
		Manager.GL.screenTone.set(
			Math.max(Math.min(this.model.screenToneRed.getFixNumberValue() / 255, 1), -1),
			Math.max(Math.min(this.model.screenToneGreen.getFixNumberValue() / 255, 1), -1),
			Math.max(Math.min(this.model.screenToneBlue.getFixNumberValue() / 255, 1), -1),
			Math.max(Math.min(1 - this.model.screenToneGrey.getFixNumberValue() / 100, 1), -1),
		);
		Manager.GL.screenToneLegacy.value = this.model.screenToneLegacy;
	}

	async updateBackground() {
		if (this.model.isSkyColor) {
			this.removeSkybox();
			this.updateBackgroundColor();
		} else if (this.model.isSkyImage) {
			this.removeSkybox();
			this.updateBackgroundImage();
		} else {
			await this.updateBackgroundSkybox();
		}
	}

	removeSkybox() {
		if (this.skyboxMesh) {
			this.scene.remove(this.skyboxMesh);
			this.skyboxMesh.geometry.dispose();
			if (Array.isArray(this.skyboxMesh.material)) {
				for (const mat of this.skyboxMesh.material) {
					(mat as THREE.MeshBasicMaterial)?.map?.dispose();
					mat?.dispose();
				}
			} else {
				(this.skyboxMesh.material as THREE.MeshBasicMaterial).map?.dispose();
				this.skyboxMesh.material.dispose();
			}
			this.skyboxMesh = null;
		}
	}

	applyCameraProperty(id: number) {
		if (!this.camera) {
			return;
		}
		const cameraProperty = Model.Base.getByIDOrFirst(
			Project.current!.systems.cameraProperties,
			id,
		) as Model.CameraProperty;
		if (!cameraProperty) {
			return;
		}
		this.previewCameraProperty(cameraProperty);
		if (this.tag) {
			this.tag.cameraDistance = this.camera.distance;
			this.tag.cameraHorizontalAngle = this.camera.horizontalAngle;
			this.tag.cameraVerticalAngle = this.camera.verticalAngle;
		}
	}

	startCameraPropertyPreview() {
		if (!this.camera) {
			return;
		}
		this.cameraPreviewSnapshot = {
			distance: this.camera.distance,
			horizontalAngle: this.camera.horizontalAngle,
			verticalAngle: this.camera.verticalAngle,
			targetOffset: this.camera.targetOffset.clone(),
			isPerspective: this.camera.isPerspective,
			fov: this.camera.fov,
			near: this.camera.near,
			far: this.camera.far,
		};
	}

	previewCameraProperty(cameraProperty: Model.CameraProperty) {
		if (!this.camera || !cameraProperty) {
			return;
		}
		const camera = this.camera;
		const squareSize = Project.SQUARE_SIZE;
		camera.distance = cameraProperty.distance.getFixNumberValue() / Constants.BASE_SQUARE_SIZE;
		camera.horizontalAngle = cameraProperty.horizontalAngle.getFixNumberValue();
		camera.verticalAngle = cameraProperty.verticalAngle.getFixNumberValue();
		let offsetX = cameraProperty.targetOffsetX.getFixNumberValue();
		if (!cameraProperty.isSquareTargetOffsetX) {
			offsetX /= squareSize;
		}
		let offsetY = cameraProperty.targetOffsetY.getFixNumberValue();
		if (!cameraProperty.isSquareTargetOffsetY) {
			offsetY /= squareSize;
		}
		let offsetZ = cameraProperty.targetOffsetZ.getFixNumberValue();
		if (!cameraProperty.isSquareTargetOffsetZ) {
			offsetZ /= squareSize;
		}
		camera.targetOffset.set(offsetX, offsetY, offsetZ);
		camera.fov = cameraProperty.fov.getFixNumberValue();
		camera.near = cameraProperty.near.getFixNumberValue() / Constants.BASE_SQUARE_SIZE;
		camera.far = cameraProperty.far.getFixNumberValue() / Constants.BASE_SQUARE_SIZE;
		camera.isPerspective = !cameraProperty.orthographic;
		camera.applyProjection();
	}

	stopCameraPropertyPreview() {
		if (!this.camera || !this.cameraPreviewSnapshot) {
			return;
		}
		const camera = this.camera;
		const snapshot = this.cameraPreviewSnapshot;
		camera.distance = snapshot.distance;
		camera.horizontalAngle = snapshot.horizontalAngle;
		camera.verticalAngle = snapshot.verticalAngle;
		camera.targetOffset.copy(snapshot.targetOffset);
		camera.isPerspective = snapshot.isPerspective;
		camera.fov = snapshot.fov;
		camera.near = snapshot.near;
		camera.far = snapshot.far;
		camera.applyProjection();
		this.cameraPreviewSnapshot = null;
	}

	showPreviewSizeBox() {
		this.grid.updateBox(this);
		this.grid.setBoxVisible(this, true);
	}

	previewSize() {
		this.previewSizeActive = true;
		this.grid.initialize(this);
		this.grid.updateBox(this);
		if (this.meshPlane) {
			this.meshPlane.position.set(Math.floor(this.model.length / 2), 0, Math.floor(this.model.width / 2));
		}
		this.updatePreviewStartPosition();
		this.forEachMapPortions((mapPortion) => mapPortion.updateGeometries());
	}

	clearPreviewSize() {
		this.previewSizeActive = false;
		this.previewShiftX = 0;
		this.previewShiftZ = 0;
		this.updatePreviewStartPosition();
		this.grid.setBoxVisible(this, false);
	}

	updatePreviewStartPosition() {
		if (this.id !== Project.current!.systems.heroMapID) {
			this.cursorStartPosition.mesh.visible = false;
			return;
		}
		const position = Project.current!.systems.heroMapPosition.clone();
		if (this.previewSizeActive) {
			position.x += this.previewShiftX;
			position.z += this.previewShiftZ;
		}
		this.cursorStartPosition.position = position;
		this.cursorStartPosition.updateMeshPosition();
		this.cursorStartPosition.mesh.visible = position.isInMap(this.model);
		if (this.cursorStartPosition.mesh.visible) {
			this.scene.add(this.cursorStartPosition.mesh);
		}
	}

	updateBackgroundColor() {
		this.scene.background = (
			Model.Base.getByIDOrFirst(
				Project.current!.systems.colors,
				this.model.skyColorID.getFixNumberValue(),
			) as Model.Color
		)
			.getTHREEColor()
			.multiply(Manager.GL.lightingSky);
	}

	updateBackgroundImage() {
		if (this.scene.background instanceof THREE.Texture) {
			this.scene.background.dispose();
		}
		const picture = Project.current!.pictures.getByID(PICTURE_KIND.PICTURES, this.model.skyImageID);
		if (!picture) {
			this.scene.background = new THREE.Color(0x000000);
			return;
		}
		const texture = Manager.GL.textureLoader.load(picture.getPath());
		texture.magFilter = THREE.NearestFilter;
		texture.minFilter = THREE.NearestFilter;
		texture.colorSpace = THREE.SRGBColorSpace;
		this.scene.background = texture;
	}

	async updateBackgroundSkybox() {
		this.removeSkybox();
		const size = 3;
		const skyboxGeometry = new THREE.BoxGeometry(size, size, size);
		const mesh = new THREE.Mesh(
			skyboxGeometry,
			await (
				Model.Base.getByIDOrFirst(
					Project.current!.systems.skyboxes,
					this.model.skyboxID.getFixNumberValue(),
				) as Model.Skybox
			)?.createTextures(),
		);
		this.removeSkybox();
		this.skyboxMesh = mesh;
		this.scene.add(this.skyboxMesh);
	}

	updateDetectionGrid(left: number, right: number, top: number, bot: number) {
		this.grid.updateDetectionGrid(this, left, right, top, bot);
		this.detectionFieldLeft = left;
		this.detectionFieldRight = right;
		this.detectionFieldTop = top;
		this.detectionFieldBot = bot;
		this.syncCursorGrid();
	}

	initializeDetectionBoxes(boxes: globalThis.Map<string, MapElement.Object3DBox>) {
		this.detectionBoxes = boxes;
		const geometry = new CustomGeometry();
		let count = 0;
		for (const [positionKey, box] of boxes) {
			const position = Position.fromKey(positionKey);
			count = box.updateGeometry(geometry, position, count, true);
		}
		geometry.updateAttributes();
		this.detectionBoxesMesh = new THREE.Mesh(geometry, Map.materialDetectionBox);
		this.detectionBoxesMesh.layers.enable(RAYCASTING_LAYER.OBJECTS3D);
		this.detectionBoxesMesh.renderOrder = 999;
		this.scene.add(this.detectionBoxesMesh);
		this.detectionHoverMesh = new THREE.Mesh(
			new CustomGeometry(),
			new THREE.MeshBasicMaterial({
				color: 0xffffff,
				transparent: true,
				opacity: 0.35,
				depthWrite: false,
				polygonOffset: true,
				polygonOffsetFactor: -1,
				polygonOffsetUnits: -1,
			}),
		);
		this.detectionHoverMesh.visible = false;
		this.detectionHoverMesh.renderOrder = 1000;
		this.detectionHoverMesh.raycast = () => {};
		this.scene.add(this.detectionHoverMesh);
	}

	clearDetectionHover() {
		this.detectionHoveredKey = null;
		if (this.detectionHoverMesh) this.detectionHoverMesh.visible = false;
	}

	getDetectionBoxKeyAtPointer(): string | null {
		if (
			!this.detectionBoxesMesh ||
			!this.detectionBoxes ||
			Inputs.getPositionX() < 0 ||
			Inputs.getPositionY() < 0
		) {
			return null;
		}
		const pointer = new THREE.Vector2(
			(Inputs.getPositionX() / this.canvas!.clientWidth) * 2 - 1,
			-(Inputs.getPositionY() / this.canvas!.clientHeight) * 2 + 1,
		);
		const raycaster = new THREE.Raycaster();
		raycaster.layers.set(RAYCASTING_LAYER.OBJECTS3D);
		raycaster.setFromCamera(pointer, this.camera.getThreeCamera());
		const hit = raycaster.intersectObject(this.detectionBoxesMesh)[0];
		const key =
			hit?.faceIndex == null
				? null
				: (this.detectionBoxesMesh.geometry as CustomGeometry).facePositions[hit.faceIndex];
		return key && this.detectionBoxes.has(key) ? key : null;
	}

	updateDetectionHover() {
		if (!this.detectionHoverMesh || !this.detectionBoxes || this.detectionTransformControls?.dragging) {
			this.clearDetectionHover();
			return;
		}
		const key = this.getDetectionBoxKeyAtPointer();
		if (key === this.detectionHoveredKey) return;
		this.clearDetectionHover();
		if (!key) return;
		const box = this.detectionBoxes.get(key)!;
		const geometry = new CustomGeometry();
		box.updateGeometry(geometry, Position.fromKey(key), 0, true);
		geometry.updateAttributes();
		this.detectionHoverMesh.geometry.dispose();
		this.detectionHoverMesh.geometry = geometry;
		this.detectionHoverMesh.visible = true;
		this.detectionHoveredKey = key;
	}

	setDetectionTransformMode(mode: ACTION_KIND | null) {
		this.detectionTransformMode = mode;
		if (mode === null) {
			this.clearDetectionHover();
			this.detectionTransformControls?.detach();
			this.detectionSelectedKey = null;
			this.detectionTransformStartPosition = null;
			return;
		}
		if (!this.detectionTransformControls) {
			this.detectionTransformObject = new THREE.Object3D();
			this.scene.add(this.detectionTransformObject);
			this.detectionTransformControls = new TransformControls(this.camera.getThreeCamera(), this.canvas!);
			this.detectionTransformControls.addEventListener('mouseDown', () => {
				this.detectionTransformStartPosition = this.detectionTransformObject!.position.clone();
			});
			this.detectionTransformControls.addEventListener('mouseUp', () => {
				this.detectionTransformStartPosition = null;
			});
			this.detectionTransformControls.addEventListener('objectChange', () => this.updateDetectionTransform());
			this.scene.add(this.detectionTransformControls.getHelper());
		}
		this.detectionTransformControls.setMode(this.getTransformMode(mode));
		this.detectionTransformControls.setTranslationSnap(null);
		this.detectionTransformControls.setRotationSnap(this.detectionSquare ? Math.PI / 4 : null);
		if (this.detectionSelectedKey) {
			this.detectionTransformControls.attach(this.detectionTransformObject!);
		}
		if (this.detectionBoxes) this.updateDetectionBoxes(this.detectionBoxes);
		this.updateDetectionHover();
	}

	selectDetectionBox() {
		if (!this.detectionTransformControls) return;
		const key = this.getDetectionBoxKeyAtPointer();
		if (!key) {
			this.detectionSelectedKey = null;
			this.detectionTransformStartPosition = null;
			this.detectionTransformControls.detach();
			return;
		}
		this.detectionSelectedKey = key;
		const position = Position.fromKey(key);
		const box = this.detectionBoxes!.get(key)!;
		const size = box.data.getSizeVector().multiply(position.toScaleVector());
		this.detectionTransformObject!.position.copy(
			box.getLocalPosition(position).addScaledVector(size, 0.5).addScalar(-MapElement.Object3DBox.COEF),
		);
		this.detectionTransformObject!.rotation.copy(position.toRotationEuler());
		this.detectionTransformObject!.scale.copy(position.toScaleVector());
		this.detectionTransformControls.attach(this.detectionTransformObject!);
	}

	updateDetectionTransform() {
		this.clearDetectionHover();
		const key = this.detectionSelectedKey;
		if (!key || !this.detectionBoxes || !this.detectionTransformObject) return;
		const box = this.detectionBoxes.get(key);
		if (!box) return;
		const position = Position.fromKey(key);
		const object = this.detectionTransformObject;
		const transformed = Position.createFromVector3(object.position, object.rotation, object.scale);
		position.angleX = transformed.angleX;
		position.angleY = transformed.angleY;
		position.angleZ = transformed.angleZ;
		position.scaleX = Math.max(0.001, transformed.scaleX);
		position.scaleY = Math.max(0.001, transformed.scaleY);
		position.scaleZ = Math.max(0.001, transformed.scaleZ);
		object.scale.set(position.scaleX, position.scaleY, position.scaleZ);
		if (this.detectionTransformMode === ACTION_KIND.TRANSLATE && this.detectionTransformStartPosition) {
			const stepsPerSquare = this.detectionSquare ? 1 : Project.SQUARE_SIZE;
			const start = this.detectionTransformStartPosition;
			object.position.set(
				start.x + Math.round((object.position.x - start.x) * stepsPerSquare) / stepsPerSquare,
				start.y + Math.round((object.position.y - start.y) * stepsPerSquare) / stepsPerSquare,
				start.z + Math.round((object.position.z - start.z) * stepsPerSquare) / stepsPerSquare,
			);
		}
		const halfSize = box.data.getSizeVector().multiply(position.toScaleVector()).multiplyScalar(0.5);
		const origin = object.position.clone().sub(halfSize);
		const x = Mathf.forceDecimals(origin.x + 0.5, 6);
		const y = Mathf.forceDecimals(origin.y, 6);
		const z = Mathf.forceDecimals(origin.z + 0.5, 6);
		position.x = Math.floor(x);
		position.y = Math.floor(y);
		position.z = Math.floor(z);
		position.centerX = Mathf.forceDecimals((x - position.x) * 100, 6);
		position.yPixels = Mathf.forceDecimals((y - position.y) * 100, 6);
		position.centerZ = Mathf.forceDecimals((z - position.z) * 100, 6);
		this.detectionBoxes.delete(key);
		this.detectionSelectedKey = position.toKey();
		this.detectionBoxes.set(this.detectionSelectedKey, box);
		this.updateDetectionBoxes(this.detectionBoxes);
	}

	updateDetectionBoxes(boxes: globalThis.Map<string, MapElement.Object3DBox>) {
		if (this.detectionHoveredKey && !this.detectionBoxes?.has(this.detectionHoveredKey)) {
			this.clearDetectionHover();
		}
		const geometry = new CustomGeometry();
		let count = 0;
		for (const [positionKey, box] of boxes) {
			const position = Position.fromKey(positionKey);
			count = box.updateGeometry(geometry, position, count, true);
		}
		geometry.updateAttributes();
		this.detectionBoxesMesh!.geometry.dispose();
		this.detectionBoxesMesh!.geometry = geometry;
	}

	async initializePortions() {
		this.updateCurrentPortion();
		await this.loadPortions();
	}

	updateCurrentPortion(): boolean {
		if (!this.camera) {
			return false;
		}
		this.previousPortion = this.currentPortion;
		this.currentPortion = this.cursor.position.getGlobalPortion();
		return !this.previousPortion.equals(this.currentPortion);
	}

	async loadPortions(update: boolean = false) {
		this.isLoadingPortions = true;
		try {
			await this.loadPortionsInternal(update);
		} finally {
			this.isLoadingPortions = false;
		}
	}

	async loadPortionsInternal(update: boolean) {
		if (!update) {
			this.mapPortions = new Array(this.getMapPortionTotalSize()).fill(null);
		}
		const offsetX = this.currentPortion.x - this.previousPortion.x;
		const offsetY = this.currentPortion.y - this.previousPortion.y;
		const offsetZ = this.currentPortion.z - this.previousPortion.z;
		const limit = Project.current!.systems.PORTIONS_RAY;
		if (!update) {
			const toLoad: [number, number, number][] = [];
			for (let i = -limit; i <= limit; i++) {
				for (let j = -limit; j <= limit; j++) {
					for (let k = -limit; k <= limit; k++) {
						toLoad.push([i, j, k]);
					}
				}
			}
			await this.loadPortionsBatch(toLoad, false);
			return;
		}

		// Make a temp copy for moving stuff correctly
		const temp = new Array(this.mapPortions.length);
		for (let i = 0, l = this.mapPortions.length; i < l; i++) {
			temp[i] = this.mapPortions[i];
		}

		// Remove existing portions
		for (let i = -limit; i <= limit; i++) {
			for (let j = -limit; j <= limit; j++) {
				for (let k = -limit; k <= limit; k++) {
					const oi = i - offsetX;
					const oj = j - offsetY;
					const ok = k - offsetZ;
					// If with negative offset, out of ray boundaries, remove
					if (oi < -limit || oi > limit || oj < -limit || oj > limit || ok < -limit || ok > limit) {
						this.removePortion(i, j, k);
					}
				}
			}
		}
		// Move (synchronous)
		for (let i = -limit; i <= limit; i++) {
			for (let j = -limit; j <= limit; j++) {
				for (let k = -limit; k <= limit; k++) {
					const oi = i - offsetX;
					const oj = j - offsetY;
					const ok = k - offsetZ;
					// If with negative offset, in ray boundaries, move
					if (oi >= -limit && oi <= limit && oj >= -limit && oj <= limit && ok >= -limit && ok <= limit) {
						const previousIndex = this.getPortionIndex(i, j, k);
						const newIndex = this.getPortionIndex(oi, oj, ok);
						this.mapPortions[newIndex] = temp[previousIndex];
					}
				}
			}
		}
		const toLoad: [number, number, number][] = [];
		for (let i = -limit; i <= limit; i++) {
			for (let j = -limit; j <= limit; j++) {
				for (let k = -limit; k <= limit; k++) {
					const oi = i + offsetX;
					const oj = j + offsetY;
					const ok = k + offsetZ;
					if (oi < -limit || oi > limit || oj < -limit || oj > limit || ok < -limit || ok > limit) {
						this.mapPortions[this.getPortionIndex(i, j, k)] = null;
						toLoad.push([i, j, k]);
					}
				}
			}
		}
		this.updateShiftBorderAutotiles(offsetX, offsetY, offsetZ, limit);
		await this.loadPortionsBatch(toLoad, true);
		if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT) {
			this.needsUpdateComponent = true;
		}
		this.updateShiftBorderAutotiles(offsetX, offsetY, offsetZ, limit);
	}

	updateShiftBorderAutotiles(offsetX: number, offsetY: number, offsetZ: number, limit: number) {
		const inRay = (x: number, y: number, z: number) =>
			x >= -limit && x <= limit && y >= -limit && y <= limit && z >= -limit && z <= limit;
		this.forEachMapPortions((mapPortion) => {
			const globalPortion = mapPortion.model.globalPortion;
			const x = globalPortion.x - this.currentPortion.x;
			const y = globalPortion.y - this.currentPortion.y;
			const z = globalPortion.z - this.currentPortion.z;
			let isBorder = false;
			for (let i = -1; i <= 1 && !isBorder; i++) {
				for (let j = -1; j <= 1 && !isBorder; j++) {
					for (let k = -1; k <= 1 && !isBorder; k++) {
						isBorder =
							inRay(x + i, y + j, z + k) !== inRay(x + i + offsetX, y + j + offsetY, z + k + offsetZ);
					}
				}
			}
			if (!isBorder) {
				return;
			}
			let changed = false;
			for (const [key, land] of mapPortion.model.lands) {
				if (land instanceof MapElement.Autotile && !land.isPreview) {
					if (land.update(this, Position.fromKey(key))) {
						changed = true;
					}
				}
			}
			if (changed) {
				this.portionsToUpdate.add(mapPortion);
			}
		});
	}

	isPortionInMap(realX: number, realY: number, realZ: number): boolean {
		const lx = Math.ceil(this.model.length / Constants.PORTION_SIZE);
		const lz = Math.ceil(this.model.width / Constants.PORTION_SIZE);
		const ld = Math.ceil(this.model.depth / Constants.PORTION_SIZE);
		const lh = Math.ceil(this.model.height / Constants.PORTION_SIZE);
		return realX >= 0 && realX < lx && realY >= -ld && realY < lh && realZ >= 0 && realZ < lz;
	}

	async readPortionJSON(portion: Portion): Promise<Awaited<ReturnType<typeof readJSON>>> {
		const modelMapPortion = new Model.MapPortion(portion);
		const json = await readJSON(modelMapPortion.getPath(true));
		return json === null ? await readJSON(modelMapPortion.getPath(false)) : json;
	}

	async loadPortionsBatch(positions: [number, number, number][], move: boolean) {
		const center = this.currentPortion;
		positions.sort(([ai, aj, ak], [bi, bj, bk]) => ai * ai + aj * aj + ak * ak - (bi * bi + bj * bj + bk * bk));
		const reads = positions.map(([i, j, k]) => {
			const portion = new Portion(center.x + i, center.y + j, center.z + k);
			return this.isPortionInMap(portion.x, portion.y, portion.z)
				? this.readPortionJSON(portion).then((json) => ({ portion, json }))
				: null;
		});
		let frameStart = performance.now();
		for (let index = 0; index < positions.length; index++) {
			if (move && performance.now() - frameStart > 6) {
				await new Promise((resolve) => requestAnimationFrame(resolve));
				frameStart = performance.now();
			}
			const [i, j, k] = positions[index];
			const read = reads[index];
			if (read === null) {
				this.setMapPortion(i, j, k, null, move);
				continue;
			}
			const { portion, json } = await read;
			const mapPortion = new MapPortion();
			mapPortion.initialize(portion, this);
			this.setMapPortion(i, j, k, mapPortion, move);
			if (json?.['lands']) {
				mapPortion.model.read(json);
				await mapPortion.loadTexturesAndUpdateGeometries(false);
			}
		}
	}

	async loadPortion(
		realX: number,
		realY: number,
		realZ: number,
		x: number,
		y: number,
		z: number,
		move: boolean = false,
	) {
		const lx = Math.ceil(this.model.length / Constants.PORTION_SIZE);
		const lz = Math.ceil(this.model.width / Constants.PORTION_SIZE);
		const ld = Math.ceil(this.model.depth / Constants.PORTION_SIZE);
		const lh = Math.ceil(this.model.height / Constants.PORTION_SIZE);
		if (realX >= 0 && realX < lx && realY >= -ld && realY < lh && realZ >= 0 && realZ < lz) {
			const portion = new Portion(realX, realY, realZ);
			const modelMapPortion = new Model.MapPortion(portion);
			let json = await readJSON(modelMapPortion.getPath(true));
			if (json === null) {
				json = await readJSON(modelMapPortion.getPath(false));
			}
			const mapPortion = new MapPortion();
			mapPortion.initialize(portion, this);
			this.setMapPortion(x, y, z, mapPortion, move);
			if (json?.['lands']) {
				mapPortion.model.read(json);
				await mapPortion.loadTexturesAndUpdateGeometries(false);
			}
		} else {
			this.setMapPortion(x, y, z, null, move);
		}
	}

	async loadPortionFromPortion(portion: Portion, x: number, y: number, z: number, move: boolean) {
		await this.loadPortion(portion.x + x, portion.y + y, portion.z + z, x, y, z, move);
	}

	removePortion(x: number, y: number, z: number) {
		const index = this.getPortionIndex(x, y, z);
		const mapPortion = this.mapPortions[index];
		if (mapPortion) {
			mapPortion.cleanAll();
			this.mapPortions[index] = null;
		}
	}

	setPortion(i: number, j: number, k: number, m: number, n: number, o: number) {
		this.setMapPortion(i, j, k, this.getMapPortion(m, n, o), true);
	}

	setMapPortion(x: number, y: number, z: number, mapPortion: MapPortion | null, move: boolean) {
		const index = this.getPortionIndex(x, y, z);
		const currentMapPortion = this.mapPortions[index];
		if (currentMapPortion && !move) {
			currentMapPortion.cleanAll();
		}
		this.mapPortions[index] = mapPortion;
	}

	getMapPortion(x: number, y: number, z: number): MapPortion | null {
		return this.getBrutMapPortion(this.getPortionIndex(x, y, z));
	}

	getMapPortionFromPortion(portion: Portion): MapPortion | null {
		return this.getMapPortion(portion.x, portion.y, portion.z);
	}

	getMapPortionFromGlobalPortion(globalPortion: Portion): MapPortion | null {
		const portion = this.getLocalPortionFromGlobal(globalPortion);
		if (!this.isInPortion(portion)) {
			return null;
		}
		const mapPortion = this.getMapPortion(portion.x, portion.y, portion.z);
		return mapPortion?.model.globalPortion.equals(globalPortion) ? mapPortion : null;
	}

	getMapPortionByPosition(position: Position): MapPortion | null {
		return this.getMapPortionFromGlobalPortion(position.getGlobalPortion());
	}

	getMapPortionContainingElement(
		position: Position,
		kind: ELEMENT_MAP_KIND,
		allowBorders = false,
	): MapPortion | null {
		const expected = allowBorders
			? this.getMapPortionByPositionWall(position)
			: this.getMapPortionByPosition(position);
		if (expected?.model.getMapElement(position, kind)) {
			return expected;
		}
		for (const portion of this.mapPortions ?? []) {
			if (portion && portion !== expected && portion.model.getMapElement(position, kind)) {
				return portion;
			}
		}
		return expected;
	}

	getMapPortionByPositionWall(position: Position): MapPortion | null {
		const portion = position.getGlobalPortion();
		if (position.x === this.model.length) {
			portion.x = Math.ceil(this.model.length / Constants.PORTION_SIZE) - 1;
		}
		if (position.z === this.model.width) {
			portion.z = Math.ceil(this.model.width / Constants.PORTION_SIZE) - 1;
		}
		return this.getMapPortionFromGlobalPortion(portion);
	}

	getBrutMapPortion(index: number): MapPortion | null {
		return this.mapPortions?.[index] ?? null;
	}

	getPortionIndex(x: number, y: number, z: number): number {
		const size = this.getMapPortionSize();
		const limit = Project.current!.systems.PORTIONS_RAY;
		return (x + limit) * size * size + (y + limit) * size + (z + limit);
	}

	getPortionIndexFromPortion(portion: Portion): number {
		return this.getPortionIndex(portion.x, portion.y, portion.z);
	}

	getLocalPortion(position: Position): Portion {
		return new Portion(
			Math.floor(position.x / Constants.PORTION_SIZE) -
				Math.floor(this.cursor.position.x / Constants.PORTION_SIZE),
			Math.floor(position.y / Constants.PORTION_SIZE) -
				Math.floor(this.cursor.position.y / Constants.PORTION_SIZE),
			Math.floor(position.z / Constants.PORTION_SIZE) -
				Math.floor(this.cursor.position.z / Constants.PORTION_SIZE),
		);
	}

	getLocalPortionFromGlobal(globalPortion: Portion): Portion {
		return new Portion(
			globalPortion.x - Math.floor(this.cursor.position.x / Constants.PORTION_SIZE),
			globalPortion.y - Math.floor(this.cursor.position.y / Constants.PORTION_SIZE),
			globalPortion.z - Math.floor(this.cursor.position.z / Constants.PORTION_SIZE),
		);
	}

	isInPortion(portion: Portion, offset = 0): boolean {
		return (
			portion.x <= Project.current!.systems.PORTIONS_RAY + offset &&
			portion.x >= -(Project.current!.systems.PORTIONS_RAY + offset) &&
			portion.y <= Project.current!.systems.PORTIONS_RAY + offset &&
			portion.y >= -(Project.current!.systems.PORTIONS_RAY + offset) &&
			portion.z <= Project.current!.systems.PORTIONS_RAY + offset &&
			portion.z >= -(Project.current!.systems.PORTIONS_RAY + offset)
		);
	}

	getMapPortionSize(): number {
		return Project.current!.systems.PORTIONS_RAY * 2 + 1;
	}

	getMapPortionTotalSize(): number {
		const size = this.getMapPortionSize();
		const limit = Project.current!.systems.PORTIONS_RAY;
		return limit * 2 * size * size + limit * 2 * size + limit * 2;
	}

	forEachMapPortions(callback: (mapPortion: MapPortion) => void) {
		if (!this.mapPortions) {
			return;
		}
		for (let i = 0; i < this.mapPortions.length; i++) {
			const mapPortion = this.mapPortions[i];
			if (mapPortion) {
				callback(mapPortion);
			}
		}
	}

	add(position: Position, preview = false, removePreview = true, updateAutotiles = true) {
		const spriteLayer =
			Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON &&
			Map.currentSelectedMapElementKind >= ELEMENT_MAP_KIND.SPRITE_FACE &&
			Map.currentSelectedMapElementKind <= ELEMENT_MAP_KIND.SPRITE_QUADRA;
		const allowBorders = Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.SPRITE_WALL || spriteLayer;
		switch (Map.currentSelectedMapElementKind) {
			case ELEMENT_MAP_KIND.SPRITE_WALL:
				this.updateWallFromCursor(true, preview, removePreview);
				break;
			case ELEMENT_MAP_KIND.OBJECT: {
				const previousPosition = this.cursorObject.position.clone();
				position.layer = 0;
				const objectAtPosition = this.getMapPortionByPosition(position)?.model.objects.get(position.toKey());
				if (
					this.movingObject !== null &&
					!position.equals(previousPosition) &&
					objectAtPosition !== undefined
				) {
					break;
				}
				this.updateObjectCursor(preview, position);
				this.moveObject(previousPosition, position);
				break;
			}
			default: {
				if (!preview) {
					const positions = spriteLayer ? [position] : Mathf.traceLine(this.lastPosition, position);
					for (const p of positions) {
						(allowBorders ? this.getMapPortionByPositionWall(p) : this.getMapPortionByPosition(p))?.add(
							p,
							preview,
							removePreview,
							allowBorders,
							updateAutotiles,
						);
					}
					this.lastTransformPosition = position.clone();
					this.lastTransformKind = Map.currentSelectedMapElementKind;
				} else {
					(allowBorders
						? this.getMapPortionByPositionWall(position)
						: this.getMapPortionByPosition(position)
					)?.add(position, preview, removePreview, allowBorders, updateAutotiles);
				}
				break;
			}
		}
	}

	remove(position: Position, preview = false, removePreview = true, updateAutotiles = true) {
		switch (Map.currentSelectedMapElementKind) {
			case ELEMENT_MAP_KIND.SPRITE_WALL:
				this.updateWallFromCursor(false, preview, removePreview);
				break;
			case ELEMENT_MAP_KIND.OBJECT:
				this.updateObjectCursor(preview, position);
				break;
			default: {
				const isSpriteKind =
					Map.currentSelectedMapElementKind >= ELEMENT_MAP_KIND.SPRITE_FACE &&
					Map.currentSelectedMapElementKind <= ELEMENT_MAP_KIND.SPRITE_QUADRA;
				const spriteLayer =
					isSpriteKind && Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON;
				if (!preview) {
					const positions = spriteLayer ? [position] : Mathf.traceLine(this.lastPosition, position);
					for (const p of positions) {
						this.getMapPortionContainingElement(p, Map.currentSelectedMapElementKind, isSpriteKind)?.remove(
							p,
							preview,
							removePreview,
							updateAutotiles,
						);
					}
				} else {
					this.getMapPortionContainingElement(
						position,
						Map.currentSelectedMapElementKind,
						isSpriteKind,
					)?.remove(position, preview, removePreview, updateAutotiles);
				}
				break;
			}
		}
	}

	isPositionDetectionInField(position: Position): boolean {
		return (
			position.x >= -this.detectionFieldLeft! &&
			position.x <= this.detectionFieldRight! &&
			position.z >= -this.detectionFieldTop! &&
			position.z <= this.detectionFieldBot!
		);
	}

	addDetection(position: Position, preview = false) {
		if (this.detectionBoxes && this.detectionBoxesMesh && this.detectionCurrentData) {
			const newBoxes = preview ? new globalThis.Map(this.detectionBoxes) : this.detectionBoxes;
			if (!this.detectionCurrentData.isZeroSize() && this.isPositionDetectionInField(position)) {
				let newPosition: Position;
				if (!Map.currentpositionSelector!.detectionSquare) {
					newPosition = position.clone();
					newPosition.centerX += 50;
					newPosition.x += Math.floor(newPosition.centerX / 100);
					newPosition.centerX = Mathf.mod(newPosition.centerX, 100);
					newPosition.centerZ += 50;
					newPosition.z += Math.floor(newPosition.centerZ / 100);
					newPosition.centerZ = Mathf.mod(newPosition.centerZ, 100);
				} else {
					newPosition = position;
				}
				newBoxes.set(newPosition.toKey(), MapElement.Object3DBox.create(this.detectionCurrentData!.clone()));
			}
			this.updateDetectionBoxes(newBoxes);
		}
	}

	removeDetection(position: Position) {
		if (this.detectionBoxes && this.detectionBoxesMesh) {
			this.detectionBoxes.delete(position.toKey());
			this.updateDetectionBoxes(this.detectionBoxes);
		}
	}

	generateDetectionCircle(radius: number) {
		if (this.detectionBoxes && this.detectionCurrentData && !this.detectionCurrentData.isZeroSize()) {
			for (let z = -radius; z <= radius; z++) {
				for (let x = -radius; x <= radius; x++) {
					if (x * x + z * z <= radius * radius) {
						this.generateDetectionXZ(x, z);
					}
				}
			}
			this.updateDetectionBoxes(this.detectionBoxes);
		}
	}

	generateDetectionRectangle(length: number, width: number) {
		if (this.detectionBoxes && this.detectionCurrentData && !this.detectionCurrentData.isZeroSize()) {
			for (let z = -width; z <= width; z++) {
				for (let x = -length; x <= length; x++) {
					this.generateDetectionXZ(x, z);
				}
			}
			this.updateDetectionBoxes(this.detectionBoxes);
		}
	}

	generateDetectionXZ(x: number, z: number) {
		const position = new Position(
			this.cursor.position.x + x,
			this.cursor.position.y,
			this.cursor.position.yPixels,
			this.cursor.position.z + z,
		);
		if (this.isPositionDetectionInField(position)) {
			this.detectionBoxes!.set(
				position.toKey(),
				MapElement.Object3DBox.create(this.detectionCurrentData!.clone()),
			);
		}
	}

	updateWallFromCursor(add = true, preview = false, removePreview = true) {
		const positions = this.cursorWall.getPositions();
		if (removePreview) {
			this.forEachMapPortions((mapPortion) => {
				mapPortion.removeLastPreview();
			});
		}
		for (const position of positions) {
			(add
				? this.getMapPortionByPositionWall(position)
				: this.getMapPortionContainingElement(position, ELEMENT_MAP_KIND.SPRITE_WALL, true)
			)?.updateWall(
				position,
				add
					? MapElement.SpriteWall.create(
							Project.current!.settings.mapEditorCurrentWallID,
							SPRITE_WALL_TYPE.MIDDLE,
						)
					: null,
				preview,
			);
		}
		for (const position of positions) {
			MapElement.SpriteWall.updateAround(Map.current!, position, !preview);
		}
	}

	updateObjectCursor(preview: boolean, position: Position) {
		if (!preview && position.isInMap(this.model)) {
			this.cursorObject.position.setCoords(position.x, position.y, position.yPixels, position.z);
			if (this.movingObject === null) {
				this.needsUpdateComponent = true;
			}
			this.cursorObject.updateMeshPosition();
		}
	}

	moveObject(previousPosition: Position, position: Position) {
		if (this.movingObject !== null && position.isInMap(this.model)) {
			const previousPortion = this.getMapPortionByPosition(previousPosition);
			const newPortion = this.getMapPortionByPosition(position);
			if (previousPortion && newPortion) {
				previousPortion.model.objects.delete(previousPosition.toKey());
				if (this.previewDeletedMovingObject && this.previewDeletedMovingObject !== this.movingObject) {
					previousPortion.model.objects.set(previousPosition.toKey(), this.previewDeletedMovingObject);
				}
				this.previewDeletedMovingObject = newPortion.model.objects.get(position.toKey()) ?? null;
				newPortion.model.objects.set(position.toKey(), this.movingObject);
				this.portionsToUpdate.add(previousPortion);
				this.portionsToUpdate.add(newPortion);
			}
		}
	}

	async updateObject(object: Model.CommonObject | null) {
		const position = this.cursorObject.position.clone();
		const mapPortion = this.getMapPortionByPosition(position);
		if (!mapPortion) {
			return;
		}
		mapPortion.updateObject(position, object);
		await this.model.updateObject(position, object);
		this.needsUpdateComponent = true;
	}

	getSelectedObject(): Model.CommonObject | null {
		const position = this.cursorObject.position.clone();
		const mapPortion = this.getMapPortionByPosition(position);
		if (mapPortion) {
			return mapPortion.model.objects.get(position.toKey()) ?? null;
		}
		return null;
	}

	selectPointedObject(): boolean {
		const position = this.pointedMapElementPosition;
		if (!position) {
			return false;
		}
		const mapPortion = this.getMapPortionByPosition(position);
		if (!mapPortion?.model.objects.get(position.toKey())) {
			return false;
		}
		this.updateObjectCursor(false, position);
		return true;
	}

	isCursorObjectNew(): boolean {
		const position = this.cursorObject.position;
		const mapPortion = this.getMapPortionByPosition(position);
		if (mapPortion) {
			return !mapPortion.model.objects.has(position.toKey());
		}
		return !this.model?.getObjectAt(position);
	}

	enableView(b: boolean) {
		this.viewEnabled = b;
		if (!this.initialized) {
			return;
		}
		this.showGrid(!b && Project.current!.settings.showGrid);
		this.cursorStartPosition.mesh.visible = !b;
		this.cursorObject.mesh.visible = !b;
		this.forEachMapPortions((mapPortion) => {
			if (mapPortion.objectsMesh) {
				mapPortion.objectsMesh.visible = !b;
			}
		});
		this.cursor.mesh.visible = !b;
		this.showSquareCoordinates(!b && Project.current!.settings.showSquareInformation);
	}

	showGrid(b: boolean) {
		if (this.grid.line) {
			this.grid.line.visible = b;
		}
	}

	showPreviewObjectsBoxes(b: boolean) {
		this.forEachMapPortions((mapPortion) => {
			if (mapPortion.previewBoxesMesh) {
				mapPortion.previewBoxesMesh.visible = b;
			}
		});
	}

	showSquareCoordinates(b: boolean) {
		this.showCoordinates = b;
		this.requestPaintHUD = true;
	}

	paintPin(p: Position, kindAfter: ELEMENT_MAP_KIND, autotileID: number, textureAfter: Rectangle) {
		const up = this.camera.getUp();
		this.forEachMapPortions((mapPortion) => {
			mapPortion.removeLastPreview();
		});
		if (p.isInMap(this.model)) {
			let portion = this.getLocalPortion(p);
			if (this.isInPortion(portion)) {
				const mapPortionBefore = this.getMapPortionFromPortion(portion);
				const landBefore = mapPortionBefore?.model.lands.get(p.toKey()) || null;
				const autotileBefore =
					landBefore && landBefore instanceof MapElement.Autotile ? landBefore.autotileID : 0;
				const textureBefore = landBefore ? landBefore.texture.clone() : new Rectangle();
				const kindBefore = landBefore ? landBefore.kind : ELEMENT_MAP_KIND.NONE;
				let textureAfterReduced = MapElement.Floor.getTextureReduced(textureAfter, 0, 0);
				// If the texture is different, start the algorithm
				if (!MapElement.Land.areLandsEquals(landBefore, autotileID, textureAfterReduced, kindAfter)) {
					const array = [p];
					if (kindAfter === ELEMENT_MAP_KIND.NONE) {
						this.remove(p);
					} else {
						if (kindAfter === ELEMENT_MAP_KIND.FLOOR) {
							mapPortionBefore?.updateFloor(p, MapElement.Floor.create(textureAfterReduced, up));
						} else {
							mapPortionBefore?.updateAutotile(
								p,
								MapElement.Autotile.create(autotileID, 0, textureAfter, up),
							);
						}
					}
					while (array.length > 0) {
						const adjacent: Position[] = [];
						const firstPosition = array[0];
						const x = firstPosition.x;
						const y = firstPosition.y;
						const yPlus = firstPosition.yPixels;
						const z = firstPosition.z;
						const layer = firstPosition.layer;

						// Getting all the adjacent squares
						adjacent.push(new Position(x - 1, y, yPlus, z, layer));
						adjacent.push(new Position(x + 1, y, yPlus, z, layer));
						adjacent.push(new Position(x, y, yPlus, z + 1, layer));
						adjacent.push(new Position(x, y, yPlus, z - 1, layer));

						ArrayUtils.removeAt(array, 0);
						for (const adjacentPosition of adjacent) {
							const localX = adjacentPosition.x - p.x;
							const localZ = adjacentPosition.z - p.z;
							textureAfterReduced = MapElement.Floor.getTextureReduced(textureAfter, localX, localZ);
							if (adjacentPosition.isInMap(this.model)) {
								portion = this.getLocalPortion(adjacentPosition);
								if (this.isInPortion(portion)) {
									const mapPortionHere = this.getMapPortionFromPortion(portion);
									const landHere = mapPortionHere?.model.lands.get(adjacentPosition.toKey()) || null;
									if (
										MapElement.Land.areLandsEquals(
											landHere,
											autotileBefore,
											textureBefore,
											kindBefore,
										)
									) {
										if (kindAfter === ELEMENT_MAP_KIND.NONE && landHere) {
											if (landHere.kind === ELEMENT_MAP_KIND.FLOOR) {
												mapPortionHere?.updateFloor(adjacentPosition, null);
											} else {
												mapPortionHere?.updateAutotile(adjacentPosition, null);
											}
										} else {
											if (kindAfter === ELEMENT_MAP_KIND.FLOOR) {
												mapPortionHere?.updateFloor(
													adjacentPosition,
													MapElement.Floor.create(textureAfterReduced, up),
												);
											} else {
												mapPortionHere?.updateAutotile(
													adjacentPosition,
													MapElement.Autotile.create(autotileID, 0, textureAfter, up),
												);
											}
										}
										array.push(adjacentPosition);
									}
								}
							}
						}
					}
				}
			}
		}
	}

	syncCursorGrid() {
		if (
			this.isDetection &&
			this.detectionFieldLeft !== undefined &&
			this.detectionFieldRight !== undefined &&
			this.detectionFieldTop !== undefined &&
			this.detectionFieldBot !== undefined
		) {
			this.cursor.position.x = Math.min(
				this.detectionFieldRight,
				Math.max(-this.detectionFieldLeft, this.cursor.position.x),
			);
			this.cursor.position.z = Math.min(
				this.detectionFieldBot,
				Math.max(-this.detectionFieldTop, this.cursor.position.z),
			);
		}
		this.updateGridHeight(this.cursor.position);
		this.cursor.syncWithCameraTargetPosition();
		this.camera.update();
	}

	updateGridHeight(position: Position) {
		const totalY = position.getTotalY();
		this.meshPlane!.position.setY(totalY);
		this.grid.line.position.setY(totalY + this.camera.getYOffsetDepth());
	}

	moveCursorPixelHeight(up: boolean) {
		const position = this.cursor.position;
		let nextY = position.y;
		let nextYPixels = position.getYPixelCount() + (up ? 1 : -1);
		if (nextYPixels >= Project.SQUARE_SIZE) {
			nextY++;
			nextYPixels = 0;
		} else if (nextYPixels < 0) {
			nextY--;
			nextYPixels = Project.SQUARE_SIZE - 1;
		}
		if ((this.isDetection || nextY >= -this.model.depth) && nextY < this.model.height) {
			position.y = nextY;
			position.updateYPixels(nextYPixels);
		}
	}

	async moveCursorHeight(square: boolean, up: boolean) {
		const addition = up ? 1 : -1;
		if (square) {
			const newY = this.cursor.position.y + addition;
			if ((this.isDetection || newY >= -this.model.depth) && newY < this.model.height) {
				this.cursor.position.y = newY;
			}
		} else {
			this.moveCursorPixelHeight(up);
		}
		this.syncCursorGrid();
		this.requestPaintHUD = true;
		if (this.tag) {
			this.tag.cursorPosition = this.cursor.position;
			if (this.canEdit) {
				await Project.current!.treeMaps.save();
			}
		}
	}

	async moveCursorSquareUp() {
		await this.moveCursorHeight(true, true);
	}

	async moveCursorPixelUp() {
		await this.moveCursorHeight(false, true);
	}

	async moveCursorSquareDown() {
		await this.moveCursorHeight(true, false);
	}

	async moveCursorPixelDown() {
		await this.moveCursorHeight(false, false);
	}

	get isCameraCursorLocked(): boolean {
		return this.simulationActive || this.objectDialogActive;
	}

	get isCameraRotationLocked(): boolean {
		return this.simulationActive;
	}

	get isZoomLocked(): boolean {
		return this.simulationActive;
	}

	rotateSimulationCamera(dx: number, dy: number) {
		const horizontalAngle = this.camera.horizontalAngle;
		const verticalAngle = this.camera.verticalAngle;
		this.camera.rotate(dx, dy, false);
		this.simulationCameraOffset.horizontalAngle += this.camera.horizontalAngle - horizontalAngle;
		this.simulationCameraOffset.verticalAngle += this.camera.verticalAngle - verticalAngle;
	}

	zoomSimulationCamera(delta: number) {
		const distance = this.camera.distance;
		if (delta < 0) {
			this.camera.zoomIn(0.5, false);
		} else {
			this.camera.zoomOut(0.5, false);
		}
		this.simulationCameraOffset.distance += this.camera.distance - distance;
	}

	centerCameraOnObject() {
		this.cursorObject.syncWithCameraTargetPosition();
	}

	zoom(isIn: boolean, coef = 1) {
		if (this.isZoomLocked) {
			return;
		}
		if (isIn) {
			this.camera.zoomIn(coef);
		} else {
			this.camera.zoomOut(coef);
		}
		this.grid.line.position.setY(this.cursor.position.getTotalY() + this.camera.getYOffsetDepth());
		this.cursor.updateMeshPosition();
		this.updateLayerOffsets();
	}

	updateLayerOffsets() {
		const offset = this.camera.getYOffsetDepth();
		if (offset === this.previousLayerOffset) {
			return;
		}
		this.previousLayerOffset = offset;
		this.forEachMapPortions((mapPortion) => {
			mapPortion.updatePositionLayers();
			mapPortion.updateLayerGeometries(offset);
		});
		const hoveredGeometry = this.hoveredMesh?.geometry;
		if (hoveredGeometry instanceof CustomGeometry) {
			hoveredGeometry.setLayerDepth(offset);
		}
	}

	getFaceSpriteAngle() {
		const vector = new THREE.Vector3();
		this.camera.getThreeCamera().getWorldDirection(vector);
		return Math.atan2(vector.x, vector.z) + Math.PI;
	}

	zoomIn(coef = 1) {
		this.zoom(true, coef);
	}

	zoomOut(coef = 1) {
		this.zoom(false, coef);
	}

	updateMoveTransformDragging() {
		if (this.isDraggingTransforming) {
			if (this.selectedElement && this.selectedPosition) {
				this.updateTransformPosition();
				if (this.selectedGltfClone && this.selectedElement instanceof MapElement.Object3DCustom) {
					const s = this.selectedElement.data.scale;
					this.selectedGltfClone.position.copy(this.selectedMesh.position);
					this.selectedGltfClone.rotation.copy(this.selectedMesh.rotation);
					this.selectedGltfClone.scale.set(
						this.selectedMesh.scale.x * s,
						this.selectedMesh.scale.y * s,
						this.selectedMesh.scale.z * s,
					);
					const posScale = this.selectedGltfClone.scale.clone().divideScalar(s);
					this.needsUpdateSelectedPosition = Position.createFromVector3(
						this.selectedGltfClone.position,
						this.selectedGltfClone.rotation,
						posScale,
					);
				} else {
					this.needsUpdateSelectedPosition = this.selectedElement.getPositionFromVec3(
						this.selectedMesh.position,
						this.selectedMesh.rotation,
						this.selectedMesh.scale,
					);
				}
				this.needsUpdateSelectedPosition.layer = this.selectedPosition.layer;
			}
		}
	}

	updateTransform() {
		this.updateTransformPosition();
		if (this.selectedPosition && this.selectedElement) {
			const newPosition =
				this.selectedGltfClone && this.selectedElement instanceof MapElement.Object3DCustom
					? Position.createFromVector3(
							this.selectedGltfClone.position,
							this.selectedGltfClone.rotation,
							this.selectedGltfClone.scale.clone().divideScalar(this.selectedElement.data.scale),
						)
					: this.selectedElement.getPositionFromVec3(
							this.selectedMesh.position,
							this.selectedMesh.rotation,
							this.selectedMesh.scale,
						);
			newPosition.layer = this.selectedPosition.layer;
			const destination = newPosition.isInMap(this.model) ? this.getMapPortionByPosition(newPosition) : null;
			const source = this.getMapPortionContainingElement(this.selectedPosition, this.selectedElement.kind);
			if (!destination || !source?.model.getMapElement(this.selectedPosition, this.selectedElement.kind)) {
				return;
			}
			source.removeSelected();
			destination.addSelected(newPosition);
		}
	}

	updateTransformPosition() {
		// Remove pivot offset before snapping/clamping, re-add after
		this.selectedMesh.position.sub(this.selectedPivotOffset);
		if (
			this.selectedElement &&
			Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
		) {
			if (Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.TRANSLATE) {
				this.selectedMesh.position.setX(
					this.selectedMesh.position.x -
						(this.selectedMesh.position.x % 1) +
						this.selectedElement.getAdditionalX(),
				);
				this.selectedMesh.position.setY(
					this.selectedMesh.position.y -
						(this.selectedMesh.position.y % 1) +
						this.selectedElement.getAdditionalY() +
						(this.selectedPosition?.getTotalYPixels() ?? 0),
				);
				this.selectedMesh.position.setZ(
					this.selectedMesh.position.z -
						(this.selectedMesh.position.z % 1) +
						this.selectedElement.getAdditionalZ(),
				);
			}
			this.selectedMesh.scale.setX(Math.max(1, this.selectedMesh.scale.x - (this.selectedMesh.scale.x % 1)));
			this.selectedMesh.scale.setY(Math.max(1, this.selectedMesh.scale.y - (this.selectedMesh.scale.y % 1)));
			this.selectedMesh.scale.setZ(Math.max(1, this.selectedMesh.scale.z - (this.selectedMesh.scale.z % 1)));
		}
		if (this.selectedMesh.position.x < 0) {
			this.selectedMesh.position.setX(
				Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
					? (this.selectedElement?.getAdditionalX() ?? 0.5)
					: 0,
			);
		} else if (Math.floor(this.selectedMesh.position.x) > this.model.length - 1) {
			this.selectedMesh.position.setX(
				Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
					? this.model.length - 1 + (this.selectedElement?.getAdditionalX() ?? 0.5)
					: this.model.length - 1 / Project.SQUARE_SIZE,
			);
		}
		if (this.selectedMesh.position.y < -this.model.depth) {
			this.selectedMesh.position.setY(-this.model.depth);
		} else if (Math.floor(this.selectedMesh.position.y) > this.model.height - 1) {
			this.selectedMesh.position.setY(
				this.model.height -
					1 +
					(Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
						? 0
						: 1 - 1 / Project.SQUARE_SIZE),
			);
		}
		if (this.selectedMesh.position.z < 0) {
			this.selectedMesh.position.setZ(
				Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
					? (this.selectedElement?.getAdditionalZ() ?? 0.5)
					: 0,
			);
		} else if (Math.floor(this.selectedMesh.position.z) > this.model.width - 1) {
			this.selectedMesh.position.setZ(
				Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE
					? this.model.width - 1 + (this.selectedElement?.getAdditionalZ() ?? 0.5)
					: this.model.width - 1 / Project.SQUARE_SIZE,
			);
		}
		if (this.transformControls.axis === null || this.transformControls.axis.includes('X')) {
			this.selectedMesh.scale.setX(this.selectedMesh.scale.x <= 0 ? 0.001 : this.selectedMesh.scale.x);
			this.selectedMesh.scale.setZ(this.selectedMesh.scale.x);
		} else {
			this.selectedMesh.scale.setZ(this.selectedMesh.scale.z <= 0 ? 0.001 : this.selectedMesh.scale.z);
			this.selectedMesh.scale.setX(this.selectedMesh.scale.z);
		}
		this.selectedMesh.scale.setY(this.selectedMesh.scale.y <= 0 ? 0.001 : this.selectedMesh.scale.y);
		this.selectedMesh.position.add(this.selectedPivotOffset);
	}

	removeTransform() {
		if (this.selectedElement) {
			this.transformControls.detach();
			const mapPortion = this.selectedPosition
				? this.getMapPortionContainingElement(this.selectedPosition, this.selectedElement.kind)
				: null;
			if (mapPortion) {
				this.portionsToUpdate.add(mapPortion);
			}
			this.selectedPosition = null;
			this.selectedElement = null;
			this.selectedGltfClone = null;
			this.selectedPivotOffset.set(0, 0, 0);
			this.scene.remove(this.selectedMesh);
			this.needsUpdateSelectedPosition = null;
			this.needsUpdateSelectedMapElement = true;
		}
	}

	getTransformMode(action: ACTION_KIND) {
		switch (action) {
			case ACTION_KIND.TRANSLATE:
				return 'translate';
			case ACTION_KIND.ROTATE:
				return 'rotate';
			case ACTION_KIND.SCALE:
				return 'scale';
			default:
				throw Error('Not a transformation');
		}
	}

	setTransformMode(action: ACTION_KIND) {
		this.transformControls.setMode(this.getTransformMode(action));
		this.updateRotationSnap(action);
		this.updateTranslationSnap(action);
		if (this.selectedElement === null && this.lastTransformPosition !== null && this.lastTransformKind !== null) {
			const mapPortion = this.getMapPortionContainingElement(this.lastTransformPosition, this.lastTransformKind);
			if (mapPortion) {
				const element = mapPortion.model.getMapElement(this.lastTransformPosition, this.lastTransformKind);
				if (element && !(action === ACTION_KIND.ROTATE && element.kind === ELEMENT_MAP_KIND.SPRITE_FACE)) {
					this.selectedElement = element as MapElement.Base;
					this.selectedPosition = this.lastTransformPosition.clone();
					this.portionsToUpdate.add(mapPortion);
					this.needsUpdateSelectedPosition = this.selectedPosition;
					this.needsUpdateSelectedMapElement = true;
				}
			}
		}
	}

	updateRotationSnap(action = Project.current!.settings.mapEditorCurrentActionIndex as ACTION_KIND) {
		const isSquare =
			Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE;
		this.transformControls.setRotationSnap(
			action === ACTION_KIND.ROTATE && isSquare ? Mathf.degreesToRadians(45) : null,
		);
	}

	updateTranslationSnap(action = Project.current!.settings.mapEditorCurrentActionIndex as ACTION_KIND) {
		const isSquare =
			Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.SQUARE;
		this.transformControls.setTranslationSnap(
			action === ACTION_KIND.TRANSLATE && !isSquare ? 1 / Project.SQUARE_SIZE : 1,
		);
	}

	updateUndoRedoSave() {
		if (this.undoRedoStatesSaving.length === 0 && this.undoRedoStates.length > 0) {
			this.undoRedoStatesSaving = [...this.undoRedoStates];
			this.saveUndoRedoStates().catch(console.error);
			this.undoRedoStates = [];
		}
	}

	updateLockedY(position: Position) {
		if (this.lockedY === null) {
			this.lockedY = position.y;
			this.lockedYPixels = position.yPixels;
			this.lockedLayer = position.layer;
		}
	}

	isGridErasing(): boolean {
		return (
			this.canEdit &&
			!Map.previewOnly &&
			Map.isRemoving() &&
			Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.PENCIL &&
			[ELEMENT_MAP_KIND.FLOOR, ELEMENT_MAP_KIND.AUTOTILE, ELEMENT_MAP_KIND.MOUNTAIN].includes(
				Map.currentSelectedMapElementKind,
			)
		);
	}

	isPointedElementErasable(): boolean {
		return (
			this.pointedMapElement !== null &&
			this.pointedMapElementPosition !== null &&
			MapPortion.isSameElementGroup(this.pointedMapElement.kind, Map.currentSelectedMapElementKind)
		);
	}

	startEraseDrag() {
		const position = this.pointedMapElementPosition!;
		const element = this.pointedMapElement;
		this.forEachMapPortions((mapPortion) => {
			mapPortion.removeLastPreview();
		});
		for (const mapPortion of this.portionsToUpdate) {
			mapPortion.updateGeometries();
		}
		this.portionsToUpdate.clear();
		const layers = new THREE.Layers();
		layers.set(RAYCASTING_LAYER.LANDS);
		let topY: number | null = null;
		if (element instanceof MapElement.Mountain) {
			layers.enable(RAYCASTING_LAYER.MOUNTAINS);
			topY = position.getTotalY() + element.getHeightTotalPixels() / Project.SQUARE_SIZE;
		}
		const meshes = this.scene.children.filter((child) => child.layers.test(layers));
		for (const mesh of meshes) {
			mesh.updateMatrixWorld();
		}
		this.eraseDrag = {
			meshes,
			erasedKeys: new Set(),
			topY,
			x: Inputs.getPositionX(),
			y: Inputs.getPositionY(),
		};
		this.lockedY = position.y;
		this.lockedYPixels = position.yPixels;
		this.lockedLayer = position.layer;
		this.eraseDragElement(position);
	}

	eraseDragElement(position: Position) {
		this.eraseDrag!.erasedKeys.add(position.toKey());
		this.lastPosition = position;
		this.remove(position);
	}

	isOnEraseDragHeight(position: Position): boolean {
		return position.y === this.lockedY && position.yPixels === this.lockedYPixels;
	}

	getEraseDragPosition(): Position | null {
		const { meshes, erasedKeys, topY } = this.eraseDrag!;
		const raycaster = Manager.GL.raycaster;
		const isMountain = topY !== null;
		raycaster.layers.set(RAYCASTING_LAYER.LANDS);
		if (isMountain) {
			raycaster.layers.enable(RAYCASTING_LAYER.MOUNTAINS);
		}
		const hits = raycaster.intersectObjects(meshes, false);
		if (isMountain && raycaster.ray.direction.y < 0) {
			const top = raycaster.ray.intersectPlane(
				new THREE.Plane(new THREE.Vector3(0, 1, 0), -topY),
				new THREE.Vector3(),
			);
			if (
				top &&
				(hits.length === 0 ||
					raycaster.ray.origin.distanceTo(top) <= hits[0].distance + Map.ERASE_DRAG_PRECISION)
			) {
				const position = new Position(
					Math.floor(top.x),
					this.lockedY!,
					this.lockedYPixels!,
					Math.floor(top.z),
					this.lockedLayer!,
				);
				if (erasedKeys.has(position.toKey())) {
					return null;
				}
				const mountain = this.getMapPortionByPosition(position)?.model.getMapElement(
					position,
					ELEMENT_MAP_KIND.MOUNTAIN,
				);
				if (
					mountain instanceof MapElement.Mountain &&
					Math.abs(position.getTotalY() + mountain.getHeightTotalPixels() / Project.SQUARE_SIZE - topY) <
						Map.ERASE_DRAG_PRECISION
				) {
					return position;
				}
			}
		}
		for (const hit of hits) {
			const key = ((hit.object as THREE.Mesh).geometry as CustomGeometry)?.facePositions?.[hit.faceIndex ?? 0];
			if (!key) {
				continue;
			}
			let position: Position | null = Position.fromKey(key);
			if (isMountain && hit.object.layers.isEnabled(RAYCASTING_LAYER.LANDS)) {
				position = this.getMountainUnderFloor(position)?.[0] ?? null;
			}
			if (!position || !this.isOnEraseDragHeight(position)) {
				return null;
			}
			if (!isMountain && position.layer !== this.lockedLayer) {
				continue;
			}
			return this.getMapPortionContainingElement(
				position,
				Map.currentSelectedMapElementKind,
			)?.model.getMapElement(position, Map.currentSelectedMapElementKind)
				? position
				: null;
		}
		return null;
	}

	updateEraseDrag() {
		const drag = this.eraseDrag!;
		const startX = drag.x;
		const startY = drag.y;
		drag.x = Inputs.getPositionX();
		drag.y = Inputs.getPositionY();
		const steps = Math.min(
			Map.ERASE_DRAG_MAX_STEPS,
			Math.max(1, Math.ceil(Math.hypot(drag.x - startX, drag.y - startY) / Map.ERASE_DRAG_STEP)),
		);
		const pointer = new THREE.Vector2();
		for (let i = 1; i <= steps; i++) {
			const x = startX + ((drag.x - startX) * i) / steps;
			const y = startY + ((drag.y - startY) * i) / steps;
			pointer.set((x / this.canvas!.clientWidth) * 2 - 1, -(y / this.canvas!.clientHeight) * 2 + 1);
			Manager.GL.raycaster.setFromCamera(pointer, this.camera.getThreeCamera());
			const position = this.getEraseDragPosition();
			if (position) {
				this.eraseDragElement(position);
			}
		}
		this.pointedMapElementPosition = this.lastPosition;
		this.pointedMapElement = null;
		this.pointedObjectLabel = null;
		this.requestPaintHUD = true;
	}

	getElementWithoutPreview(position: Position, kind: ELEMENT_MAP_KIND, allowBorders = false) {
		return (
			this.getMapPortionContainingElement(position, kind, allowBorders)?.getElementWithoutPreview(
				position,
				kind,
			) ?? null
		);
	}

	getMountainUnderFloor(floorPosition: Position): [Position, MapElement.Mountain] | null {
		const prefix = `${floorPosition.x}+`;
		const portionPosition = floorPosition.clone();
		let mapPortion = this.getMapPortionByPosition(portionPosition);
		while (mapPortion) {
			for (const key of mapPortion.model.mountains.keys()) {
				if (!key.startsWith(prefix)) {
					continue;
				}
				const position = Position.fromKey(key);
				if (position.z !== floorPosition.z) {
					continue;
				}
				const mountain = mapPortion.getElementWithoutPreview(position, ELEMENT_MAP_KIND.MOUNTAIN);
				if (!(mountain instanceof MapElement.Mountain)) {
					continue;
				}
				const top = position.clone();
				top.addY(mountain.heightSquares, mountain.heightPixels);
				if (top.y === floorPosition.y && Math.abs(top.yPixels - floorPosition.yPixels) < 0.01) {
					return [position, mountain];
				}
			}
			portionPosition.y -= Constants.PORTION_SIZE;
			mapPortion = this.getMapPortionByPosition(portionPosition);
		}
		return null;
	}

	updateStartPosition(position: Position) {
		if (position.isInMap(this.model)) {
			const systems = Project.current!.systems;
			if (systems.heroMapID === this.id && systems.heroMapPosition.equals(position)) return;
			if (!this.startPositionBefore) {
				this.startPositionBefore = {
					mapID: systems.heroMapID,
					position: systems.heroMapPosition.clone(),
				};
			}
			systems.heroMapID = this.id;
			systems.heroMapPosition = position.clone();
			this.cursorStartPosition.position = systems.heroMapPosition;
			this.cursorStartPosition.updateMeshPosition();
			this.cursorStartPosition.mesh.visible = true;
			this.scene.add(this.cursorStartPosition.mesh);
			this.needsSaveSystems = true;
		}
	}

	updateRaycasting() {
		if (this.isDetection && this.detectionTransformMode !== null) return;
		if (this.eraseDrag !== null && this.isGridErasing()) {
			this.updateEraseDrag();
			return;
		}
		if (this.isDetection && Map.isRemoving() && this.detectionBoxes && this.detectionBoxesMesh) {
			this.updateDetectionBoxes(this.detectionBoxes);
		}
		const isLayerOn = this.canEdit && Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON;
		const isSpriteOptionSelected =
			this.canEdit &&
			Map.currentSelectedMapElementKind >= ELEMENT_MAP_KIND.SPRITE_FACE &&
			Map.currentSelectedMapElementKind <= ELEMENT_MAP_KIND.SPRITE_WALL;
		const isGridErasing = this.isGridErasing();
		const isWallDrawing =
			this.canEdit && Map.isDrawing() && Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.SPRITE_WALL;
		const pointer = new THREE.Vector2(
			(Inputs.getPositionX() / this.canvas!.clientWidth) * 2 - 1,
			-(Inputs.getPositionY() / this.canvas!.clientHeight) * 2 + 1,
		);
		Manager.GL.raycaster.setFromCamera(pointer, this.camera.getThreeCamera());
		let layer = RAYCASTING_LAYER.LANDS;
		if (this.canEdit && Map.isRemoving() && this.rectangleStartPosition === null) {
			switch (Map.currentSelectedMapElementKind) {
				case ELEMENT_MAP_KIND.SPRITE_FACE:
				case ELEMENT_MAP_KIND.SPRITE_FIX:
				case ELEMENT_MAP_KIND.SPRITE_DOUBLE:
				case ELEMENT_MAP_KIND.SPRITE_QUADRA:
					layer = RAYCASTING_LAYER.SPRITES;
					break;
				case ELEMENT_MAP_KIND.MOUNTAIN:
					layer = RAYCASTING_LAYER.MOUNTAINS;
					break;
				case ELEMENT_MAP_KIND.OBJECT3D:
					layer = RAYCASTING_LAYER.OBJECTS3D;
					break;
			}
		}
		if (this.isDetection && Map.isRemoving()) {
			layer = RAYCASTING_LAYER.OBJECTS3D;
		}
		if (isLayerOn && isSpriteOptionSelected && !Map.isRemoving()) {
			Manager.GL.raycaster.layers.enable(layer);
			Manager.GL.raycaster.layers.enable(RAYCASTING_LAYER.SPRITES);
			Manager.GL.raycaster.layers.enable(RAYCASTING_LAYER.WALLS);
		} else {
			Manager.GL.raycaster.layers.set(layer);
		}
		const previousPointedMapElementPosition = this.pointedMapElementPosition;
		const previousPointedMapElement = this.pointedMapElement;
		const previousPointedObjectLabel = this.pointedObjectLabel;
		const previousPlaneY = this.meshPlane!.position.y;
		if (this.lockedY !== null && this.lockedYPixels !== null) {
			this.meshPlane!.position.setY(this.lockedY + this.lockedYPixels / 100);
			this.meshPlane!.updateMatrixWorld();
		}
		if (
			this.canEdit &&
			!Map.previewOnly &&
			Map.currentMountainDigMode &&
			Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.MOUNTAIN &&
			!Inputs.isPointerPressed &&
			!Inputs.isMouseRightPressed
		) {
			let hadDigPreview = false;
			this.forEachMapPortions((mapPortion) => {
				if (mapPortion && mapPortion.lastPreviewRemove.length > 0) {
					hadDigPreview = true;
				}
			});
			if (hadDigPreview) {
				this.forEachMapPortions((mapPortion) => {
					mapPortion?.removeLastPreview();
				});
				for (const mapPortion of this.portionsToUpdate) {
					mapPortion.updateGeometries();
				}
				this.portionsToUpdate.clear();
			}
		}
		let intersects = Manager.GL.raycaster.intersectObjects(this.scene.children);
		Manager.GL.raycaster.layers.set(RAYCASTING_LAYER.PLANE);
		const intersectsPlane = Manager.GL.raycaster.intersectObjects(this.scene.children);
		const planeGridY = this.meshPlane!.position.y;
		// When layer mode is on for floors, ignore hits strictly below the grid plane to prevent cursor glitching
		if (isLayerOn && !isSpriteOptionSelected) {
			intersects = intersects.filter((i) => i.point.y >= planeGridY - Constants.PRECISION_POSITION);
		}
		let meshHitGridY: number;
		if (this.canEdit && !Map.previewOnly && !Map.isRemoving()) {
			meshHitGridY = -Infinity;
			for (const obj of intersects) {
				const faceKey = ((obj.object as THREE.Mesh).geometry as CustomGeometry)?.facePositions?.[
					obj.faceIndex ?? 0
				];
				if (faceKey) {
					const newPos = Position.fromKey(faceKey);
					const floorEl = this.getMapPortionByPosition(newPos)?.model.getMapElement(
						newPos,
						ELEMENT_MAP_KIND.FLOOR,
					);
					if (floorEl?.isPreview && (!this.lastPosition || !newPos.equals(this.lastPosition))) continue;
				}
				meshHitGridY = Math.max(meshHitGridY, obj.point.y);
				break;
			}
		} else {
			meshHitGridY = intersects.length > 0 ? intersects[0].point.y : -Infinity;
		}
		const hasTransformedSpriteHit =
			Map.isRemoving() &&
			layer === RAYCASTING_LAYER.SPRITES &&
			intersects.some((obj) => {
				const positionKey = ((obj.object as THREE.Mesh).geometry as CustomGeometry)?.facePositions?.[
					obj.faceIndex ?? 0
				];
				if (!positionKey) {
					return false;
				}
				const position = Position.fromKey(positionKey);
				return (
					position.centerX !== 50 ||
					position.centerZ !== 50 ||
					position.angleX !== 0 ||
					position.angleY !== 0 ||
					position.angleZ !== 0 ||
					position.scaleX !== 1 ||
					position.scaleY !== 1 ||
					position.scaleZ !== 1
				);
			});
		const isAddingOnLockedGrid =
			this.lockedY !== null && Map.isAdding() && !(isLayerOn && isSpriteOptionSelected);
		const isPlane =
			isWallDrawing ||
			isAddingOnLockedGrid ||
			(intersectsPlane.length > 0 && meshHitGridY <= planeGridY && !hasTransformedSpriteHit) ||
			this.rectangleStartPosition !== null;
		if (isPlane) {
			intersects = isWallDrawing
				? intersectsPlane.filter(
						({ point }) =>
							Math.round(point.x) >= 0 &&
							Math.round(point.x) <= this.model.length &&
							Math.round(point.z) >= 0 &&
							Math.round(point.z) <= this.model.width,
					)
				: intersectsPlane;
			layer = RAYCASTING_LAYER.PLANE;
		}
		if (
			intersects.length === 0 &&
			this.canEdit &&
			!Map.previewOnly &&
			Map.currentMountainDigMode &&
			Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.MOUNTAIN &&
			!Inputs.isPointerPressed &&
			!Inputs.isMouseRightPressed &&
			this.lastPosition
		) {
			this.add(this.lastPosition, true);
			this.pointedMapElementPosition = this.lastPosition;
			this.pointedMapElement = null;
			this.pointedObjectLabel = null;
			this.meshPlane!.position.setY(previousPlaneY);
			return;
		}
		// Intersection for deleting or adding stuff
		for (const obj of intersects) {
			if (!isPlane && obj.point.y < meshHitGridY - Constants.PRECISION_POSITION) {
				continue;
			}
			let position = new Position(
				isWallDrawing
					? Math.round(obj.point.x)
					: obj.point.x > 0
						? Math.floor(obj.point.x)
						: Math.ceil(obj.point.x - 1),
				this.lockedY === null ? this.cursor.position.y : this.lockedY,
				this.lockedYPixels === null ? this.cursor.position.yPixels : this.lockedYPixels,
				isWallDrawing
					? Math.round(obj.point.z)
					: obj.point.z > 0
						? Math.floor(obj.point.z)
						: Math.ceil(obj.point.z - 1),
			);
			if (
				obj.faceIndex !== undefined &&
				(Map.isRemoving() ||
					(this.lockedY === null && this.lockedYPixels === null && this.lockedLayer === null))
			) {
				const newPositionKey =
					((obj.object as THREE.Mesh).geometry as CustomGeometry)?.facePositions?.[obj.faceIndex ?? 0] ??
					(obj.object.userData.gltfPositionKey as string | undefined);
				if (newPositionKey && (Map.isRemoving() || layer === RAYCASTING_LAYER.LANDS)) {
					const newPosition = Position.fromKey(newPositionKey);
					if (this.isDetection) {
						if (Map.isRemoving() && !this.detectionBoxes?.has(newPositionKey)) {
							continue;
						}
					} else {
						if (Map.isRemoving() || isLayerOn) {
							const element = (
								isSpriteOptionSelected
									? this.getMapPortionByPositionWall(newPosition)
									: this.getMapPortionByPosition(newPosition)
							)?.model.getMapElement(newPosition, Map.currentSelectedMapElementKind);
							if (element && element.isPreview) {
								if (!Map.isRemoving() || (this.lastPosition && newPosition.equals(this.lastPosition))) {
									continue;
								}
							}
						}
						if (layer === RAYCASTING_LAYER.LANDS) {
							const element = this.getMapPortionByPosition(newPosition)?.model.getMapElement(
								newPosition,
								ELEMENT_MAP_KIND.FLOOR,
							);
							if (element && element.isPreview) {
								if (!Map.isRemoving() || (this.lastPosition && newPosition.equals(this.lastPosition))) {
									continue;
								}
							}
						} else if (
							this.lockedY !== null &&
							this.lockedYPixels !== null &&
							this.lockedLayer !== null &&
							Map.isRemoving() &&
							(newPosition.y !== this.lockedY ||
								newPosition.yPixels !== this.lockedYPixels ||
								newPosition.layer !== this.lockedLayer)
						) {
							continue;
						}
					}
					if (Map.currentSelectedMapElementKind !== ELEMENT_MAP_KIND.SPRITE_WALL) {
						position = newPosition;
					}
				}
			}
			if ((this.canEdit || this.isDetection) && !Map.isRemoving()) {
				if (
					(this.isDetection && !this.detectionSquare) ||
					(!this.isDetection &&
						Project.current!.settings.mapEditorCurrentElementPositionIndex === ELEMENT_POSITION_KIND.PIXEL)
				) {
					position.centerX =
						(Mathf.mod(Math.floor(obj.point.x * Project.SQUARE_SIZE), Project.SQUARE_SIZE) /
							Project.SQUARE_SIZE) *
						100;
					position.centerZ =
						(Mathf.mod(Math.floor(obj.point.z * Project.SQUARE_SIZE), Project.SQUARE_SIZE) /
							Project.SQUARE_SIZE) *
						100;
				}
				if (isLayerOn) {
					position.layer =
						(isSpriteOptionSelected
							? this.getMapPortionByPositionWall(position)?.model.getLastSpriteLayerAt(position) || 0
							: (this.getMapPortionByPosition(position)?.model.getLastLandLayerAt(position) ??
								position.layer)) + 1;
				} else {
					const previewer = Previewer3D.mainPreviewerScene;
					if (previewer) {
						if (!Map.isRotateDisabled()) {
							position.angleX = previewer.previewRotateX;
							position.angleY = previewer.previewRotateY;
							position.angleZ = previewer.previewRotateZ;
						}
						if (!Map.isScaleDisabled()) {
							position.scaleX = previewer.previewScaleX;
							position.scaleY = previewer.previewScaleY;
							position.scaleZ = previewer.previewScaleZ;
						}
					}
				}
			}
			if (this.lockedLayer !== null) {
				position.layer = this.lockedLayer;
				if (isLayerOn && isSpriteOptionSelected && this.lastPosition) {
					position.angleX = this.lastPosition.angleX;
					position.angleY = this.lastPosition.angleY;
					position.angleZ = this.lastPosition.angleZ;
					position.centerX = this.lastPosition.centerX;
					position.centerZ = this.lastPosition.centerZ;
				}
			}
			const zPlus = position.layer * this.camera.getYOffsetDepth();
			const newLayerRayPosition = new Portion(
				Math.floor(obj.point.x + Constants.PRECISION_POSITION + zPlus),
				Math.floor(obj.point.y + Constants.PRECISION_POSITION),
				Math.floor(obj.point.z + Constants.PRECISION_POSITION + zPlus),
			);
			if (
				this.canEdit &&
				!Map.previewOnly &&
				((Map.currentMountainDigMode &&
					Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.MOUNTAIN &&
					!Inputs.isPointerPressed &&
					!Inputs.isMouseRightPressed) ||
					this.lastPosition === null ||
					!this.lastPosition.equals(position) ||
					(isLayerOn &&
						(this.layerRayPosition === null || !newLayerRayPosition.equals(this.layerRayPosition))))
			) {
				if (
					Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.RECTANGLE &&
					this.rectangleStartPosition === null &&
					Map.isRemoving() &&
					this.lastPosition === null
				) {
					this.rectangleStartPosition = position.clone();
					this.lastRectangleEndPosition = position.clone();
					this.isRectangleAdding = false;
				}
				this.layerRayPosition = isLayerOn ? newLayerRayPosition : null;
				if (Map.isDrawing()) {
					switch (Map.currentSelectedMapElementKind) {
						case ELEMENT_MAP_KIND.START_POSITION:
							if (Map.isAdding()) {
								this.updateStartPosition(position);
							}
							break;
						case ELEMENT_MAP_KIND.SPRITE_WALL:
							if (Map.isAdding()) {
								this.updateLockedY(position);
								this.cursorWall.update(position);
								this.add(position, true);
							} else if (Map.isRemoving()) {
								this.updateLockedY(position);
								this.cursorWall.update(position);
								this.remove(position, true);
							}
							break;
						default:
							if (!Inputs.isPointerPressed && !Inputs.isMouseRightPressed) {
								this.add(position, true);
							} else if (this.rectangleStartPosition && this.lastRectangleEndPosition) {
								this.updateLockedY(position);
								const positions = this.rectangleStartPosition.getPositionsRectangle(position);
								this.forEachMapPortions((mapPortion) => {
									mapPortion.removeLastPreview();
								});
								const adding = Map.isAdding();
								for (const rectanglePosition of positions) {
									if (adding) {
										this.add(rectanglePosition, true, false, false);
									} else {
										this.remove(rectanglePosition, true, false, false);
									}
								}
								this.rectangleStartPosition.addPositionRectOutline(positions, position);
								for (const rectanglePosition of positions) {
									const land = this.getMapPortionByPosition(rectanglePosition)?.model.lands.get(
										rectanglePosition.toKey(),
									);
									if (land instanceof MapElement.Autotile) {
										land.update(this, rectanglePosition);
									}
								}
							} else if (
								Map.isAdding() &&
								(!Constants.IS_MOBILE ||
									Project.current!.settings.mapEditorCurrentActionIndex !== ACTION_KIND.PIN)
							) {
								this.updateLockedY(position);
								this.add(position);
							} else if (
								Map.isRemoving() &&
								!isGridErasing &&
								(!Constants.IS_MOBILE ||
									Project.current!.settings.mapEditorCurrentActionIndex !== ACTION_KIND.PIN)
							) {
								this.updateLockedY(position);
								this.remove(position);
							}
							break;
					}
				}
			}
			if (this.isDetection) {
				if (Map.isAdding()) {
					this.addDetection(position, false);
				} else if (Map.isRemoving()) {
					this.removeDetection(position);
				} else {
					this.addDetection(position, true);
				}
			}
			this.lastPosition = position;
			this.pointedMapElementPosition = position;
			this.pointedMapElement = null;
			this.pointedObjectLabel = null;
			if (this.rectangleStartPosition) {
				this.lastRectangleEndPosition = position.clone();
			}
			break;
		}
		if (intersects.length === 0) {
			this.forEachMapPortions((mapPortion) => {
				mapPortion.removeLastPreview();
			});
			this.lastPosition = null;
			this.layerRayPosition = null;
			this.pointedMapElementPosition = null;
			this.pointedMapElement = null;
			this.pointedObjectLabel = null;
		}

		// For displaying information on left bottom corner
		switch (Map.currentSelectedMapElementKind) {
			case ELEMENT_MAP_KIND.FLOOR:
			case ELEMENT_MAP_KIND.AUTOTILE:
				layer = RAYCASTING_LAYER.LANDS;
				break;
			case ELEMENT_MAP_KIND.SPRITE_FACE:
			case ELEMENT_MAP_KIND.SPRITE_FIX:
			case ELEMENT_MAP_KIND.SPRITE_DOUBLE:
			case ELEMENT_MAP_KIND.SPRITE_QUADRA:
				layer = RAYCASTING_LAYER.SPRITES;
				break;
			case ELEMENT_MAP_KIND.SPRITE_WALL:
				layer = RAYCASTING_LAYER.WALLS;
				break;
			case ELEMENT_MAP_KIND.MOUNTAIN:
				layer = RAYCASTING_LAYER.MOUNTAINS;
				break;
			case ELEMENT_MAP_KIND.OBJECT3D:
				layer = RAYCASTING_LAYER.OBJECTS3D;
				break;
			case ELEMENT_MAP_KIND.OBJECT:
				layer = RAYCASTING_LAYER.OBJECTS;
				break;
			default:
				layer = RAYCASTING_LAYER.PLANE;
				break;
		}
		if (isLayerOn && isSpriteOptionSelected) {
			Manager.GL.raycaster.layers.enable(layer);
			Manager.GL.raycaster.layers.enable(RAYCASTING_LAYER.SPRITES);
			Manager.GL.raycaster.layers.enable(RAYCASTING_LAYER.WALLS);
		} else {
			Manager.GL.raycaster.layers.set(layer);
		}
		const isPointingMountain = Map.isDrawing() && Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.MOUNTAIN;
		if (isPointingMountain) {
			Manager.GL.raycaster.layers.enable(RAYCASTING_LAYER.LANDS);
		}
		intersects = Manager.GL.raycaster.intersectObjects(this.scene.children);
		for (const obj of intersects) {
			if (obj.faceIndex !== undefined) {
				const newPositionKey =
					((obj.object as THREE.Mesh).geometry as CustomGeometry)?.facePositions?.[obj.faceIndex ?? 0] ??
					(obj.object.userData.gltfPositionKey as string | undefined);
				if (newPositionKey) {
					let newPosition = Position.fromKey(newPositionKey);
					const mapPortion =
						Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT
							? this.getMapPortionByPositionWall(newPosition)
							: this.getMapPortionContainingElement(
									newPosition,
									Map.currentSelectedMapElementKind,
									isSpriteOptionSelected,
								);
					if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT) {
						const object = mapPortion?.model.objects.get(newPositionKey);
						if (object) {
							const state = object.getFirstState();
							if (state) {
								newPosition.centerX = state.centerX.getFixNumberValue(50);
								newPosition.centerZ = state.centerZ.getFixNumberValue(50);
								newPosition.angleX = state.angleX.getFixNumberValue(0);
								newPosition.angleY = state.angleY.getFixNumberValue(0);
								newPosition.angleZ = state.angleZ.getFixNumberValue(0);
								newPosition.scaleX = state.scaleX.getFixNumberValue();
								newPosition.scaleY = state.scaleY.getFixNumberValue();
								newPosition.scaleZ = state.scaleZ.getFixNumberValue();
							}
							this.pointedMapElementPosition = newPosition;
							this.pointedObjectLabel = `${t('object')} ID: ${Utils.formatNumberID(object.id)} - ${object.name}`;
						} else {
							continue;
						}
					} else {
						let element =
							mapPortion?.getElementWithoutPreview(newPosition, Map.currentSelectedMapElementKind) ?? null;
						if (isLayerOn && isSpriteOptionSelected && !element) {
							element =
								mapPortion?.getElementWithoutPreview(newPosition, ELEMENT_MAP_KIND.SPRITE_WALL) ?? null;
						}
						if (isPointingMountain && obj.object.layers.isEnabled(RAYCASTING_LAYER.LANDS)) {
							const land = this.getElementWithoutPreview(newPosition, ELEMENT_MAP_KIND.FLOOR);
							const mountainUnderFloor = land ? this.getMountainUnderFloor(newPosition) : null;
							element = null;
							if (mountainUnderFloor) {
								[newPosition, element] = mountainUnderFloor;
							}
						}
						if (element) {
							this.pointedMapElement = element;
							this.pointedMapElementPosition = newPosition;
						} else {
							continue;
						}
					}
				}
			}
			break;
		}
		if (
			Map.isDrawing() &&
			this.pointedMapElement === null &&
			this.lastPosition !== null &&
			this.pointedMapElementPosition !== null &&
			this.lastPosition.equals(this.pointedMapElementPosition)
		) {
			this.pointedMapElement = this.getElementWithoutPreview(
				this.lastPosition,
				Map.currentSelectedMapElementKind,
				isSpriteOptionSelected,
			);
		}
		if (isGridErasing && !this.needsMouseDown && this.isPointedElementErasable()) {
			this.startEraseDrag();
		}
		if (
			previousPointedMapElement !== this.pointedMapElement ||
			previousPointedObjectLabel !== this.pointedObjectLabel ||
			(previousPointedMapElementPosition === null && this.pointedMapElementPosition !== null) ||
			(previousPointedMapElementPosition !== null && this.pointedMapElementPosition === null) ||
			(previousPointedMapElementPosition !== null &&
				this.pointedMapElementPosition !== null &&
				!previousPointedMapElementPosition.equals(this.pointedMapElementPosition))
		) {
			this.requestPaintHUD = true;
			if (Map.isTransforming()) {
				if (this.pointedMapElementPosition !== null || previousPointedMapElementPosition !== null) {
					const isGltfObj = (el: MapElement.Base | null): el is MapElement.Object3DCustom =>
						el instanceof MapElement.Object3DCustom && el.data?.gltfID !== -1 && el.data?.pictureID === -1;
					const gltfRemoveHoverOverlays = (clone: THREE.Group) => {
						const toRemove: THREE.Object3D[] = [];
						clone.traverse((child) => {
							if (child.userData.isHoverOverlay) toRemove.push(child);
						});
						for (const o of toRemove) o.parent?.remove(o);
					};
					const gltfAddHoverOverlays = (clone: THREE.Group) => {
						const overlapMat = new THREE.MeshBasicMaterial({
							color: 0xffffff,
							transparent: true,
							opacity: 0.35,
							depthWrite: false,
							side: THREE.FrontSide,
						});
						clone.traverse((child) => {
							if (child instanceof THREE.Mesh && !child.userData.isHoverOverlay) {
								const overlay = new THREE.Mesh(child.geometry, overlapMat);
								overlay.userData.isHoverOverlay = true;
								overlay.renderOrder = 1;
								child.add(overlay);
							}
						});
					};
					const wasGltf = isGltfObj(previousPointedMapElement);
					const isGltf = isGltfObj(this.pointedMapElement);
					if (wasGltf && previousPointedMapElement !== this.pointedMapElement) {
						const oldClone = this.gltfClones.get(previousPointedMapElement);
						if (oldClone) gltfRemoveHoverOverlays(oldClone);
					}
					if (isGltf && this.pointedMapElement !== previousPointedMapElement) {
						const newClone = this.gltfClones.get(this.pointedMapElement!);
						if (newClone) gltfAddHoverOverlays(newClone);
					}
					if (!wasGltf && previousPointedMapElementPosition) {
						const mapPortion = this.getMapPortionContainingElement(
							previousPointedMapElementPosition,
							Map.currentSelectedMapElementKind,
						);
						if (mapPortion) this.portionsToUpdate.add(mapPortion);
					}
					if (!isGltf && this.pointedMapElementPosition) {
						const mapPortion = this.getMapPortionContainingElement(
							this.pointedMapElementPosition,
							Map.currentSelectedMapElementKind,
						);
						if (mapPortion) this.portionsToUpdate.add(mapPortion);
					}
				}
			}
		}
		this.meshPlane!.position.setY(previousPlaneY);
		if (this.needsMouseDown) {
			this.onMouseDown();
			this.needsMouseDown = false;
		}
		if (
			!Inputs.isPointerPressed &&
			!Inputs.isMouseRightPressed &&
			(!this.pointedMapElementPosition || !this.pointedMapElementPosition.isInMap(this.model, true))
		) {
			this.forEachMapPortions((mapPortion) => {
				mapPortion.removeLastPreview();
			});
		}
	}

	onKeyDown() {}

	onKeyDownImmediate() {
		if (this.isCameraCursorLocked) {
			return;
		}
		if (this.rectangleStartPosition === null && this.movingObject === null) {
			this.needsUpdateCursor = true;
		}
	}

	onKeyUp() {
		if (this.isCameraCursorLocked) {
			return;
		}
		this.cursor.onKeyUp();
		if (this.canEdit && this.tag) {
			this.tag.cursorPosition = this.cursor.position;
			Project.current!.treeMaps.save().catch(console.error);
		}
	}

	onMouseDown() {
		if (this.isCameraRotationLocked) {
			return;
		}
		if (this.isDetection && this.detectionTransformMode !== null) {
			if (Inputs.isPointerPressed && !this.detectionTransformControls?.axis) this.selectDetectionBox();
			return;
		}
		this.needsPreviewAfterErase =
			!Constants.IS_MOBILE && this.canEdit && Map.isRemoving() && Map.isDrawing();
		if (this.isGridErasing() && this.isPointedElementErasable()) {
			this.startEraseDrag();
			return;
		}
		if (
			this.canEdit &&
			Map.isRemoving() &&
			Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.PENCIL &&
			Map.currentSelectedMapElementKind !== ELEMENT_MAP_KIND.SPRITE_WALL &&
			this.pointedMapElementPosition !== null &&
			this.pointedMapElement?.kind === Map.currentSelectedMapElementKind
		) {
			this.updateLockedY(this.pointedMapElementPosition);
			this.lastPosition = this.pointedMapElementPosition;
			this.remove(this.pointedMapElementPosition);
			return;
		}
		if (
			!Inputs.isSHIFT &&
			!this.isCameraCursorLocked &&
			!Inputs.isCTRL &&
			Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT &&
			this.selectPointedObject()
		) {
			this.lastPosition = this.cursorObject.position.clone();
		}
		if (Inputs.isSHIFT) {
			this.camera.onMouseWheelUpdate(this === Map.current);
			this.requestPaintHUD = true;
		} else if (this.isCameraCursorLocked) {
			return;
		} else if (
			!Inputs.isMouseWheelPressed &&
			(Inputs.isCTRL || (!this.canEdit && !this.isDetection)) &&
			!this.cursorWall.isMouseDown &&
			!this.isRectangleAdding &&
			!(Inputs.isPointerPressed && Inputs.isMouseRightPressed) &&
			this.lastPosition &&
			this.lastPosition.isInMap(this.model)
		) {
			this.cursor.position = this.lastPosition.clone();
			this.syncCursorGrid();
		} else if (!Map.previewOnly) {
			if ((this.canEdit && Map.isDrawing()) || this.isDetection) {
				if (this.isDetection) {
					if (Map.isAdding() && this.lastPosition) {
						this.addDetection(this.lastPosition);
					} else if (Map.isRemoving()) {
						this.needsUpdateRaycasting = true;
					}
				} else {
					if (Map.isAdding() && this.lastPosition) {
						switch (Map.currentSelectedMapElementKind) {
							case ELEMENT_MAP_KIND.START_POSITION:
								this.updateStartPosition(this.lastPosition);
								break;
							case ELEMENT_MAP_KIND.SPRITE_WALL:
								this.cursorWall.onMouseDown(this.lastPosition);
								break;
							default:
								this.updateLockedY(this.lastPosition);
								switch (Project.current!.settings.mapEditorCurrentActionIndex) {
									case ACTION_KIND.PENCIL:
										this.add(this.lastPosition);
										break;
									case ACTION_KIND.RECTANGLE:
										this.forEachMapPortions((mapPortion) => {
											mapPortion.removeLastPreview();
										});
										this.rectangleStartPosition = this.lastPosition.clone();
										this.lastRectangleEndPosition = this.lastPosition.clone();
										this.isRectangleAdding = true;
										this.add(this.lastPosition, true, false);
										break;
									case ACTION_KIND.PIN:
										this.paintPin(
											this.lastPosition,
											Map.currentSelectedMapElementKind,
											Project.current!.settings.mapEditorCurrentAutotileID,
											Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.FLOOR
												? Project.current!.settings.mapEditorCurrentTilesetFloorSpriteTexture
												: Project.current!.settings.mapEditorCurrentAutotileTexture,
										);
										break;
								}
								if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT) {
									this.movingObject = this.getSelectedObject();
									this.movingObjectInitialPosition = this.lastPosition;
								}
								break;
						}
					} else if (Map.isRemoving()) {
						if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.SPRITE_WALL && this.lastPosition) {
							this.cursorWall.onMouseDown(this.lastPosition);
						} else {
							const keepLastPosition =
								Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.RECTANGLE &&
								this.lastPosition !== null;
							switch (Project.current!.settings.mapEditorCurrentActionIndex) {
								case ACTION_KIND.RECTANGLE:
									if (this.lastPosition) {
										this.forEachMapPortions((mapPortion) => {
											mapPortion.removeLastPreview();
										});
										const start = this.lastPosition.clone();
										if (
											Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON &&
											this.pointedMapElementPosition !== null &&
											this.pointedMapElement?.kind === Map.currentSelectedMapElementKind
										) {
											start.layer = this.pointedMapElementPosition.layer;
										}
										this.rectangleStartPosition = start;
										this.lastRectangleEndPosition = start.clone();
										this.isRectangleAdding = false;
										this.remove(start, true, false);
									}
									break;
								case ACTION_KIND.PIN:
									if (this.lastPosition) {
										this.paintPin(this.lastPosition, ELEMENT_MAP_KIND.NONE, -1, new Rectangle());
									}
									break;
							}
							if (this.isGridErasing()) {
								this.forEachMapPortions((mapPortion) => {
									mapPortion.removeLastPreview();
								});
							}
							if (!keepLastPosition) {
								this.lastPosition = null;
							}
							this.needsUpdateRaycasting = true;
						}
					}
				}
			} else if (
				this.canEdit &&
				!this.transformControls.dragging &&
				(Inputs.isPointerPressed || this.needsMouseDown)
			) {
				const previousSelectedPosition = this.selectedPosition;
				const previousSelectedElement = this.selectedElement;
				this.selectedElement =
					this.pointedMapElement === null ||
					(Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.ROTATE &&
						this.pointedMapElement.kind === ELEMENT_MAP_KIND.SPRITE_FACE)
						? null
						: this.pointedMapElement;
				if (this.selectedElement === null) {
					this.scene.remove(this.selectedMesh);
				}
				this.selectedPosition = this.selectedElement === null ? null : this.pointedMapElementPosition;
				if (this.selectedElement !== null && this.selectedPosition !== null) {
					this.lastTransformPosition = this.selectedPosition.clone();
					this.lastTransformKind = this.selectedElement.kind;
				}
				this.selectedPivotOffset.set(0, 0, 0);
				this.transformControls.detach();
				const previousPortion =
					previousSelectedPosition && previousSelectedElement
						? this.getMapPortionContainingElement(previousSelectedPosition, previousSelectedElement.kind)
						: null;
				if (previousPortion) {
					this.portionsToUpdate.add(previousPortion);
				}
				const mapPortion =
					this.selectedPosition && this.selectedElement
						? this.getMapPortionContainingElement(this.selectedPosition, this.selectedElement.kind)
						: null;
				if (mapPortion) {
					this.portionsToUpdate.add(mapPortion);
				}
				this.needsUpdateSelectedPosition = this.selectedPosition;
				this.needsUpdateSelectedMapElement = true;
			}
			if (this.canEdit && this.transformControls.dragging && Inputs.isPointerPressed) {
				this.isDraggingTransforming = true;
			}
		}
		if (!Map.previewOnly && this.canEdit && Map.isTransforming()) {
			const mapPortion =
				this.selectedPosition && this.selectedElement
					? this.getMapPortionContainingElement(this.selectedPosition, this.selectedElement.kind)
					: null;
			if (mapPortion) {
				mapPortion.updateGeometriesWithoutCheck();
			}
		}
	}

	onPointerDown() {
		if (this.isDetection && this.detectionTransformMode !== null) {
			if (!this.detectionTransformControls?.axis) this.selectDetectionBox();
			return;
		}
		if (Inputs.previousTouchDistance === 0 && this.rectangleStartPosition === null) {
			if (Map.currentSelectedMobileAction !== MOBILE_ACTION.MOVE) {
				this.needsUpdateRaycasting = true;
				this.needsMouseDown = true;
			}
		}
	}

	onMouseMove() {
		if (this.simulationActive) {
			if (Inputs.isMouseRightPressed || Inputs.isMouseWheelPressed || (Inputs.isPointerPressed && Inputs.isSHIFT)) {
				this.rotateSimulationCamera(
					Inputs.getPositionX() - Inputs.getPreviousPositionX(),
					Inputs.getPositionY() - Inputs.getPreviousPositionY(),
				);
			}
			return;
		}
		if (Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON) {
			this.requestPaintHUD = true;
		}
		if (Inputs.isMouseWheelPressed || (Inputs.isPointerPressed && Inputs.isSHIFT)) {
			if (this.isDetection) this.clearDetectionHover();
			if (!this.isCameraRotationLocked) {
				this.camera.onMouseWheelUpdate(this === Map.current);
				this.requestPaintHUD = true;
			}
		} else if (this.isDetection && this.detectionTransformMode !== null) {
			this.updateDetectionHover();
		} else {
			// Avoid to draw undesired new preview
			if (!this.mouseUp) {
				this.needsUpdateRaycasting = true;
			}
			this.updateMoveTransformDragging();
		}
	}

	onPointerMove() {
		if (this.simulationActive) {
			return;
		}
		if (Inputs.isPointerPressed) {
			if (Inputs.previousTouchDistance !== 0) {
				const zoomFactor = Inputs.touchDistance / Inputs.previousTouchDistance;
				if (zoomFactor > 1) {
					this.zoomIn(zoomFactor / 10);
				} else {
					this.zoomOut(zoomFactor / 10);
				}
			} else {
				if (Map.currentSelectedMobileAction !== MOBILE_ACTION.MOVE) {
					if (this.canEdit && this.transformControls.dragging) {
						this.isDraggingTransforming = true;
					}
					this.needsUpdateRaycasting = true;
				} else if (!this.isCameraRotationLocked) {
					this.camera.onMouseWheelUpdate(this === Map.current);
					this.requestPaintHUD = true;
				}
			}
		}
	}

	onTouchMove() {
		// TODO
	}

	async onMouseUp() {
		this.mouseUp = true;
		this.needsUpdateRaycasting = false;
		this.lockedY = null;
		this.lockedYPixels = null;
		this.lockedLayer = null;
		this.eraseDrag = null;
		const needsPreviewAfterErase = this.needsPreviewAfterErase;
		this.needsPreviewAfterErase = false;
		if (
			this.movingObject &&
			this.movingObjectInitialPosition &&
			!this.cursorObject.position.equals(this.movingObjectInitialPosition)
		) {
			const previousPortion = this.getMapPortionByPosition(this.movingObjectInitialPosition);
			const newPortion = this.getMapPortionByPosition(this.cursorObject.position);
			if (previousPortion && newPortion) {
				const newPosition = this.cursorObject.position.clone();
				this.portionsToSave.add(previousPortion);
				this.portionsToSave.add(newPortion);
				this.model.moveObject(this.movingObjectInitialPosition, newPosition);
				this.needsUpdateComponent = true;
				this.undoRedoStates.push(
					UndoRedoState.create(
						this.movingObjectInitialPosition,
						this.movingObject,
						ELEMENT_MAP_KIND.OBJECT,
						null,
						ELEMENT_MAP_KIND.OBJECT,
					),
				);
				this.undoRedoStates.push(
					UndoRedoState.create(
						newPosition,
						this.previewDeletedMovingObject,
						ELEMENT_MAP_KIND.OBJECT,
						this.movingObject,
						ELEMENT_MAP_KIND.OBJECT,
					),
				);
				await this.model.save(true);
			}
		}
		this.movingObjectInitialPosition = null;
		this.movingObject = null;
		this.previewDeletedMovingObject = null;
		this.cursorWall.onMouseUp();
		if (this.isDraggingTransforming) {
			this.updateTransform();
		}
		this.isDraggingTransforming = false;
		if (this.rectangleStartPosition && this.lastPosition) {
			let hasRectanglePreview = false;
			this.forEachMapPortions((mapPortion) => {
				hasRectanglePreview ||= mapPortion.lastPreviewRemove.length > 0;
			});
			if (
				!hasRectanglePreview &&
				Project.current!.settings.mapEditorCurrentActionIndex === ACTION_KIND.RECTANGLE &&
				this.rectangleStartPosition.equals(this.lastPosition)
			) {
				if (this.isRectangleAdding === false) {
					this.remove(this.lastPosition, true, false);
				} else {
					this.add(this.lastPosition, true, false);
				}
			}
			this.forEachMapPortions((mapPortion) => {
				for (const [position, previous, kind] of mapPortion.lastPreviewRemove) {
					const element = mapPortion.model.getMapElement(position, kind);
					if (element) {
						element.isPreview = false;
					}
					this.undoRedoStates.push(
						UndoRedoState.create(
							position,
							previous,
							previous === null ? kind : previous.kind,
							element,
							element?.kind || kind,
						),
					);
				}
				mapPortion.lastPreviewRemove = [];
				for (const element of mapPortion.model.lands.values()) {
					if (element.isPreview) element.isPreview = false;
				}
				for (const element of mapPortion.model.sprites.values()) {
					if (element.isPreview) element.isPreview = false;
				}
				for (const element of mapPortion.model.walls.values()) {
					if (element.isPreview) element.isPreview = false;
				}
				for (const element of mapPortion.model.mountains.values()) {
					if (element.isPreview) element.isPreview = false;
				}
				for (const element of mapPortion.model.objects3D.values()) {
					if (element.isPreview) element.isPreview = false;
				}
				mapPortion.previewBoxes = [];
				mapPortion.removePreviewBoxesMesh();
				this.portionsToSave.add(mapPortion);
			});
		}
		this.rectangleStartPosition = null;
		this.lastRectangleEndPosition = null;
		this.isRectangleAdding = null;
		if (this.canEdit) {
			if (this.startPositionBefore) {
				const before = this.startPositionBefore;
				const systems = Project.current!.systems;
				if (before.mapID !== systems.heroMapID || !before.position.equals(systems.heroMapPosition)) {
					this.undoRedoStates.push(
						UndoRedoState.createStartPosition(
							before.mapID,
							before.position,
							systems.heroMapID,
							systems.heroMapPosition,
						),
					);
				}
				this.startPositionBefore = null;
			}
			this.updateUndoRedoSave();
			await Project.current!.treeMaps.save();
			if (this.needsSaveSystems) {
				this.needsSaveSystems = false;
				await Project.current!.systems.save();
				if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.START_POSITION && Map.onStartPositionSet) {
					Map.onStartPositionSet();
				}
			}
		}
		this.mouseUp = false;
		if (needsPreviewAfterErase && !Inputs.isPointerPressed && !Inputs.isMouseRightPressed) {
			const x = Inputs.getPositionX();
			const y = Inputs.getPositionY();
			if (x >= 0 && y >= 0 && x <= this.canvas!.clientWidth && y <= this.canvas!.clientHeight) {
				this.lastPosition = null;
				this.needsUpdateRaycasting = true;
			}
		}
	}

	async onTouchEnd() {
		await this.onMouseUp();
		this.lastPosition = null;
		Inputs.keys = [];
	}

	async onMouseWheel(delta: number) {
		if (Inputs.isCTRL) {
			if (this.isCameraCursorLocked) {
				return;
			}
			if (delta < 0) {
				if (Inputs.isSHIFT) {
					await this.moveCursorPixelUp();
				} else {
					await this.moveCursorSquareUp();
				}
			} else {
				if (Inputs.isSHIFT) {
					await this.moveCursorPixelDown();
				} else {
					await this.moveCursorSquareDown();
				}
			}
		} else if (this.simulationActive) {
			this.zoomSimulationCamera(delta);
		} else {
			if (this.isZoomLocked) {
				return;
			}
			if (delta < 0) {
				this.zoomIn(0.5);
			} else {
				this.zoomOut(0.5);
			}
			if (this.canEdit) {
				await Project.current!.treeMaps.save();
			}
		}
	}

	update(force = false): boolean {
		if (force || super.update()) {
			if (this.needsUpdateCursor) {
				this.cursor.onKeyDownImmediate();
				this.requestPaintHUD = true;
				this.needsUpdateCursor = false;
			}

			this.camera.update(this);
			this.updateLights();
			if (this.skyboxMesh) {
				Manager.GL.updateSkyTint(this.skyboxMesh.material);
			}
			if (this.model.isSkyColor && this.scene.background instanceof THREE.Color) {
				this.updateBackgroundColor();
			}

			if (!this.isLoadingPortions && this.updateCurrentPortion()) {
				this.loadPortions(true).catch(console.error);
			}

			// Update portions
			if (this.needsUpdateRaycasting) {
				this.updateRaycasting();
				this.needsUpdateRaycasting = false;
			}

			// Apply transform snapping in the update loop so it runs after TransformControls has updated the mesh position
			if (Constants.IS_MOBILE) {
				this.updateMoveTransformDragging();
			}

			// Skybox
			if (this.skyboxMesh) {
				this.skyboxMesh.position.copy(this.camera.getThreeCamera().position);
				const distance = Math.max(
					1000,
					this.camera.getThreeCamera().position.distanceTo(this.camera.targetPosition),
				);
				this.skyboxMesh.scale.set(distance, distance, distance);
			}

			// Cursors
			this.cursor.update();
			if (this.canEdit) {
				if (Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.SPRITE_WALL) {
					if (
						this.lastPosition !== null &&
						this.lastPosition.isInMap(this.model, false, true) &&
						this.cursorWall.needsUpdate(this.lastPosition)
					) {
						this.cursorWall.update(this.lastPosition);
					}
				} else {
					this.cursorWall.remove();
				}
			}

			// Update portions
			if (this.canEdit && !this.isDetection) {
				for (const mapPortion of this.portionsToUpdate) {
					mapPortion.updateGeometries();
				}
				this.portionsToUpdate.clear();
				if (this.portionsSaving.size === 0 && this.portionsToSave.size > 0) {
					this.portionsSaving = new Set([...this.portionsToSave]);
					this.savePortionsTempPromise = this.savePortionsTemp();
					this.savePortionsTempPromise.catch(console.error);
					this.portionsToSave.clear();
				}
			}

			// Update face sprites
			const angle = this.getFaceSpriteAngle();
			const mapOrientation = this.camera.getMapOrientation();
			if (this.lastMapOrientation !== mapOrientation) {
				this.lastMapOrientation = mapOrientation;
				this.forEachMapPortions((mapPortion) => mapPortion.updateObjectsGeometry(true));
			}
			this.forEachMapPortions((mapPortion) => {
				mapPortion.updateFaceSprites(angle);
			});
			if (this.canEdit) {
				if (this.selectedMesh.geometry instanceof CustomGeometryFace) {
					this.selectedMesh.geometry.rotate(angle, MapElement.Base.Y_AXIS, this.selectedMesh.scale);
				}
				if (this.hoveredMesh.geometry instanceof CustomGeometryFace) {
					this.hoveredMesh.geometry.rotate(angle, MapElement.Base.Y_AXIS, this.hoveredMesh.scale);
				}
			}

			// Update autotiles animated
			if (this.autotileFrame.update()) {
				this.autotilesOffset.setY(
					(this.autotileFrame.value * MapElement.Autotiles.COUNT_LIST * 2 * Project.SQUARE_SIZE) /
						Constants.MAX_PICTURE_SIZE,
				);
			}

			Map.elapsedTime = new Date().getTime() - Map.lastUpdateTime;
			Map.averageElapsedTime = (Map.averageElapsedTime + Map.elapsedTime) / 2;
			Map.lastUpdateTime = new Date().getTime();
			if (this.objectStopAnimationFrame.update()) {
				this.forEachMapPortions((mapPortion) => {
					if (mapPortion.hasStopAnimation) {
						mapPortion.updateObjectsGeometry(true);
					}
				});
			}
			this.forEachMapPortions((mapPortion) => mapPortion.updateLights());
			return true;
		}
		return false;
	}

	draw3D(GL = Manager.GL.mainContext) {
		if (this.needsClose) {
			this.scene.background = new THREE.Color(0x2e324a);
		}
		if (GL.renderer) {
			this.limitObjectLightShadows(GL);
			ShadowTint.applyQuality(this.sunLight);
			ShadowTint.render(GL.renderer, this.scene, Manager.GL.SHADOW_ALPHA_THRESHOLD);
		}
		super.draw3D(GL);
	}

	drawCursorCoords(ctx = Map.ctxHUD!) {
		const space = 18;
		const padding = 10;
		const lines = this.cursor.position.toStringCoords().split('\n');
		ctx.textBaseline = 'top';
		for (const [index, line] of lines.entries()) {
			Utils.drawStrokedText(ctx, line, padding, padding + index * space);
		}
	}

	drawPointedCoords() {
		if (this.pointedMapElementPosition && this.pointedMapElementPosition.isInMap(this.model, true)) {
			const lines = this.pointedMapElementPosition.toString().split('\n');
			let label: string;
			if (this.pointedMapElement !== null) {
				label = this.pointedMapElement.toString();
			} else if (this.pointedObjectLabel !== null) {
				label = this.pointedObjectLabel;
			} else {
				label = i18n.t('none').toUpperCase();
			}
			ArrayUtils.insertFirst(lines, label);
			Map.ctxHUD!.textBaseline = 'bottom';
			const space = 18;
			const padding = 10;
			const y = this.canvas!.clientHeight - (lines.length - 1) * space - padding;
			for (const [index, line] of lines.entries()) {
				Utils.drawStrokedText(Map.ctxHUD!, line, padding, y + index * space);
			}
		}
	}

	drawLayersOnCursor() {
		if (Project.current!.settings.mapEditorCurrentLayerIndex === LAYER_KIND.ON) {
			Map.ctxHUD!.drawImage(Map.pictureLayersOnCursor, Inputs.mouseX + 20, Inputs.mouseY - 20);
		}
	}

	drawHUD() {
		if (this.requestPaintHUD) {
			this.clearHUD();
			if (this.showCoordinates) {
				this.drawCursorCoords();
				this.drawPointedCoords();
				this.drawLayersOnCursor();
				this.drawCompass();
			}
			this.requestPaintHUD = false;
		}
	}

	drawCompass() {
		const ctx = Map.ctxHUD!;
		const canvasW = Map.canvasHUD!.width / Utils.getPixelRatio();
		const radius = 40;
		const padding = 14;
		const cx = canvasW - radius - padding;
		const cy = radius + padding;

		const angleRad = (this.camera.horizontalAngle * Math.PI) / 180;
		const compassRot = -(angleRad + Math.PI / 2);

		ctx.save();
		ctx.translate(cx, cy);

		// Background circle
		ctx.beginPath();
		ctx.arc(0, 0, radius, 0, Math.PI * 2);
		ctx.fillStyle = 'rgba(20, 20, 40, 0.65)';
		ctx.fill();
		ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
		ctx.lineWidth = 1;
		ctx.lineJoin = 'miter';
		ctx.stroke();

		// Rotate for compass direction
		ctx.rotate(compassRot);

		const arrowLen = radius * 0.7;
		const arrowHalfW = radius * 0.18;

		// North arrow (red)
		ctx.beginPath();
		ctx.moveTo(0, -arrowLen);
		ctx.lineTo(arrowHalfW, 0);
		ctx.lineTo(-arrowHalfW, 0);
		ctx.closePath();
		ctx.fillStyle = '#25bbb9';
		ctx.fill();

		// South arrow (light grey)
		ctx.beginPath();
		ctx.moveTo(0, arrowLen);
		ctx.lineTo(arrowHalfW, 0);
		ctx.lineTo(-arrowHalfW, 0);
		ctx.closePath();
		ctx.fillStyle = 'rgba(180, 180, 180, 0.8)';
		ctx.fill();

		// Center dot
		ctx.beginPath();
		ctx.arc(0, 0, 3, 0, Math.PI * 2);
		ctx.fillStyle = 'white';
		ctx.fill();

		// Cardinal direction labels (rotate with the compass)
		ctx.font = 'bold 10px sans-serif';
		ctx.textAlign = 'center';
		ctx.textBaseline = 'middle';
		ctx.lineJoin = 'round';
		ctx.lineWidth = 2.5;
		const labelDist = radius * 0.86;

		const labels: [string, number, number, string][] = [
			['N', 0, -labelDist, '#25bbb9'],
			['S', 0, labelDist, 'rgba(220, 220, 220, 0.9)'],
			['E', labelDist, 0, 'rgba(220, 220, 220, 0.9)'],
			['W', -labelDist, 0, 'rgba(220, 220, 220, 0.9)'],
		];
		for (const [text, lx, ly, color] of labels) {
			ctx.strokeStyle = '#29273d';
			ctx.strokeText(text, lx, ly);
			ctx.fillStyle = color;
			ctx.fillText(text, lx, ly);
		}

		ctx.restore();
	}

	close() {
		super.close();
		this.detectionTransformControls?.detach();
		this.detectionTransformControls?.dispose();
		// Dispose per-map GPU resources to prevent VRAM leaks
		if (this.materialTileset) {
			this.materialTileset.map?.dispose();
			this.materialTileset.dispose();
			this.materialTilesetHover.dispose();
		}
		for (const bundles of this.texturesAutotiles) {
			if (bundles) {
				for (const bundle of bundles) {
					bundle?.material?.map?.dispose();
					bundle?.material?.dispose();
				}
			}
		}
		for (const mat of this.texturesWalls) {
			mat?.map?.dispose();
			mat?.dispose();
		}
		for (const mat of this.texturesObjects3D) {
			mat?.map?.dispose();
			mat?.dispose();
		}
		for (const mat of this.texturesObjects3DHover) {
			mat?.map?.dispose();
			mat?.dispose();
		}
		for (const mat of this.texturesMountains.values()) {
			mat?.map?.dispose();
			mat?.dispose();
		}
		for (const mat of this.texturesCharacters) {
			mat?.map?.dispose();
			mat?.dispose();
		}
		if (this.scene.background instanceof THREE.Texture) {
			this.scene.background?.dispose();
		}
		if (this.isBattle) {
			Battler.clearScene();
		}
	}

	clearHUD() {
		Map.ctxHUD!.clearRect(
			0,
			0,
			Map.canvasHUD!.width / Utils.getPixelRatio(),
			Map.canvasHUD!.height / Utils.getPixelRatio(),
		);
		Map.ctxHUD!.imageSmoothingEnabled = false;
		Map.ctxHUD!.font = 'bold 12px sans-serif';
		Map.ctxHUD!.fillStyle = 'white';
		Map.ctxHUD!.strokeStyle = '#29273d';
		Map.ctxHUD!.lineJoin = 'round';
		Map.ctxHUD!.lineWidth = 3;
	}
}

export { Map };
export type { SimulationCameraOffset };
