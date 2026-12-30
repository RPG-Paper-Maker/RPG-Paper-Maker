/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import i18next from 'i18next';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils';

import {
	ACTION_KIND,
	CUSTOM_SHAPE_KIND,
	ELEMENT_MAP_KIND,
	Mathf,
	PICTURE_KIND,
	RAYCASTING_LAYER,
	SHAPE_KIND,
} from '../common';
import { Manager, MapElement, Model, Scene } from '../Editor';
import { getMapObjectLightIntensity } from '../models/MapObjectLight';
import { CustomGeometry } from './CustomGeometry';
import { CustomGeometryFace } from './CustomGeometryFace';
import { Portion } from './Portion';
import { Position } from './Position';
import { Position3D } from './Position3D';
import { Project } from './Project';
import { Rectangle } from './Rectangle';
import { UndoRedoState } from './UndoRedoState';
import { ShadowTint } from '../managers/ShadowTint';

type GeometryMaterialType = {
	geometry: CustomGeometry;
	material: THREE.MeshPhongMaterial | null;
	count?: number;
};

class MapPortion {
	public static readonly PREVIEW_BOX_MARGIN = 0.02;
	public static readonly PREVIEW_BOX_MATERIAL = new THREE.LineBasicMaterial({ color: 0xffffff });
	public map!: Scene.Map;
	public model!: Model.MapPortion;
	public floorsMeshes!: [THREE.Mesh[], THREE.Mesh[]]; // [0 for up, 1 for down][layer]
	public spritesFaceMeshes!: THREE.Mesh[]; // [layer]
	public spritesFixMeshes!: [THREE.Mesh[], THREE.Mesh[]]; // [0 for front, 1 for back][layer]
	public autotilesList!: MapElement.Autotiles[][];
	public wallsMeshes!: THREE.Mesh[];
	public mountainsList!: Map<number, MapElement.Mountains>;
	public objects3DMeshes!: THREE.Mesh[];
	public objectsMesh: THREE.Mesh | null = null;
	public objectsMeshes: THREE.Mesh[] = [];
	public previewBoxes: THREE.Vector3[][] = [];
	public previewBoxesMesh: THREE.LineSegments | null = null;
	public objectsGltfMeshes: THREE.Group[] = [];
	public objectsGltfMixers: THREE.AnimationMixer[] = [];
	public objectsSpritesFaceMeshes: THREE.Mesh[] = [];
	public objectsLightsGroups: THREE.Group[] = [];
	private animatedLights: { light: THREE.Light; settings: Model.MapObjectLight }[] = [];
	public hasStopAnimation = false;
	private lightsStartTime = performance.now();
	private gltfAnimationElapsedTime = 0;
	private gltfAnimationTimer = new THREE.Timer();
	public lastPreviewRemove: [position: Position, element: MapElement.Base | null, kind: ELEMENT_MAP_KIND][] = [];

	static offsetMeshPositionLayer(map: Scene.Map, mesh: THREE.Mesh, side: number, layer: number, up = true) {
		let offset = layer * map.camera.getYOffsetDepth();
		if (side === 1) {
			offset *= -1;
		}
		if (up) {
			mesh.position.setY(offset);
		} else {
			mesh.position.setZ(offset);
		}
	}

	createCurrentMountain(): MapElement.Mountain {
		const s = Project.current!.settings;
		return MapElement.Mountain.create(
			s.mapEditorCurrentMountainID,
			s.mapEditorCurrentMountainWidthSquaresBot,
			Position3D.getPercentOfPixels(s.mapEditorCurrentMountainWidthPixelsBot),
			s.mapEditorCurrentMountainWidthSquaresTop,
			Position3D.getPercentOfPixels(s.mapEditorCurrentMountainWidthPixelsTop),
			s.mapEditorCurrentMountainWidthSquaresLeft,
			Position3D.getPercentOfPixels(s.mapEditorCurrentMountainWidthPixelsLeft),
			s.mapEditorCurrentMountainWidthSquaresRight,
			Position3D.getPercentOfPixels(s.mapEditorCurrentMountainWidthPixelsRight),
			s.mapEditorCurrentMountainHeightSquares,
			Position3D.getPercentOfPixels(s.mapEditorCurrentMountainHeightPixels),
		);
	}

	getPositionBelow(position: Position, heightSquares: number, heightPixels: number): Position {
		const below = position.clone();
		const diffPixels = below.yPixels - heightPixels;
		if (diffPixels < 0) {
			below.yPixels = diffPixels + 100;
			below.y -= heightSquares + 1;
		} else {
			below.yPixels = diffPixels;
			below.y -= heightSquares;
		}
		return below;
	}

	updateMountainTopFloor(position: Position, preview: boolean, updateAutotiles: boolean): void {
		const s = Project.current!.settings;
		if (s.mapEditorCurrentMountainTopFloorIsAutotile) {
			this.updateMapElement(
				position,
				MapElement.Autotile.create(
					s.mapEditorCurrentMountainTopFloorAutotileID,
					MapElement.Autotiles.PREVIEW_TILE,
					s.mapEditorCurrentMountainTopFloorAutotileRect,
					this.map.camera.getUp(),
				),
				ELEMENT_MAP_KIND.AUTOTILE,
				preview,
				false,
				false,
				false,
				updateAutotiles,
			);
		} else {
			this.updateMapElement(
				position,
				MapElement.Floor.create(
					new Rectangle(
						s.mapEditorCurrentMountainTopFloorTilesetRect.x,
						s.mapEditorCurrentMountainTopFloorTilesetRect.y,
					),
				),
				ELEMENT_MAP_KIND.FLOOR,
				preview,
			);
		}
	}

	addMountain(position: Position, preview: boolean, updateAutotiles: boolean) {
		const newMountain = this.createCurrentMountain();
		const previousMountain = this.model.getMapElement(
			position,
			ELEMENT_MAP_KIND.MOUNTAIN,
		) as MapElement.Mountain | null;
		const floorPosition = position.clone();
		floorPosition.addY(newMountain.heightSquares, newMountain.heightPixels);
		if (previousMountain && !previousMountain.equals(newMountain)) {
			const previousFloorPosition = position.clone();
			previousFloorPosition.addY(previousMountain.heightSquares, previousMountain.heightPixels);
			if (
				previousFloorPosition.y !== floorPosition.y ||
				previousFloorPosition.yPixels !== floorPosition.yPixels
			) {
				const previousFloorPortion = this.map.getMapPortionByPosition(previousFloorPosition);
				if (previousFloorPortion) {
					previousFloorPortion.updateMapElement(previousFloorPosition, null, ELEMENT_MAP_KIND.FLOOR, preview);
					previousFloorPortion.updateMapElement(
						previousFloorPosition,
						null,
						ELEMENT_MAP_KIND.AUTOTILE,
						preview,
						false,
						false,
						false,
						updateAutotiles,
					);
				}
			}
		}
		const floorPortion = this.map.getMapPortionByPosition(floorPosition);
		if (floorPortion) {
			floorPortion.updateMountainTopFloor(floorPosition, preview, updateAutotiles);
		}
		this.updateMapElement(position, newMountain, ELEMENT_MAP_KIND.MOUNTAIN, preview);
	}

	addMountainDig(position: Position, preview: boolean, updateAutotiles: boolean) {
		const sourceLand = this.model.lands.get(position.toKey());
		if (!sourceLand) {
			return;
		}
		const digDirections = [
			[-1, 0],
			[1, 0],
			[0, -1],
			[0, 1],
		];
		const hasTopNeighborFloor = (dx: number, dz: number): boolean => {
			const topPosition = position.clone();
			topPosition.x = position.x + dx;
			topPosition.z = position.z + dz;
			if (!topPosition.isInMap(this.map.model)) {
				return false;
			}
			return !!this.map.getMapPortionByPosition(topPosition)?.model.lands.get(topPosition.toKey());
		};
		const mountain = this.createCurrentMountain();
		const floorPosition = this.getPositionBelow(position, mountain.heightSquares, mountain.heightPixels);
		if (!floorPosition.isInMap(this.map.model)) {
			if (!preview) {
				console.warn(i18next.t('warning.map.depth.not.high.enough'));
			}
			return;
		}
		const floorPortion = this.map.getMapPortionByPosition(floorPosition);
		if (!floorPortion) {
			if (!preview) {
				console.warn(i18next.t('warning.map.depth.not.high.enough'));
			}
			return;
		}
		this.updateMapElement(position, null, ELEMENT_MAP_KIND.FLOOR, preview);
		this.updateMapElement(position, null, ELEMENT_MAP_KIND.AUTOTILE, preview, false, false, false, updateAutotiles);
		floorPortion.updateMapElement(floorPosition, null, ELEMENT_MAP_KIND.MOUNTAIN, preview);
		floorPortion.updateMountainTopFloor(floorPosition, preview, updateAutotiles);

		for (const [dx, dz] of digDirections) {
			if (!hasTopNeighborFloor(dx, dz)) {
				continue;
			}
			const mountainPosition = floorPosition.clone();
			mountainPosition.x = floorPosition.x + dx;
			mountainPosition.z = floorPosition.z + dz;
			if (!mountainPosition.isInMap(this.map.model)) {
				continue;
			}
			const mountainPortion = this.map.getMapPortionByPosition(mountainPosition);
			const land = mountainPortion?.model.lands.get(mountainPosition.toKey());
			if (mountainPortion && !land) {
				mountainPortion.updateMapElement(
					mountainPosition,
					mountainPortion.createCurrentMountain(),
					ELEMENT_MAP_KIND.MOUNTAIN,
					preview,
				);
			}
		}
	}

	initialize(globalPortion: Portion, map: Scene.Map) {
		this.model = new Model.MapPortion(globalPortion);
		this.map = map;
		this.floorsMeshes = [[], []];
		this.spritesFaceMeshes = [];
		this.spritesFixMeshes = [[], []];
		this.autotilesList = [];
		this.wallsMeshes = [];
		this.mountainsList = new Map();
		this.objects3DMeshes = [];
	}

	static isSameElementGroup(kindA: ELEMENT_MAP_KIND, kindB: ELEMENT_MAP_KIND): boolean {
		const isLand = (kind: ELEMENT_MAP_KIND) =>
			kind === ELEMENT_MAP_KIND.FLOOR || kind === ELEMENT_MAP_KIND.AUTOTILE;
		const isSprite = (kind: ELEMENT_MAP_KIND) =>
			kind >= ELEMENT_MAP_KIND.SPRITE_FACE && kind <= ELEMENT_MAP_KIND.SPRITE_QUADRA;
		return kindA === kindB || (isLand(kindA) && isLand(kindB)) || (isSprite(kindA) && isSprite(kindB));
	}

	getElementWithoutPreview(position: Position, kind: ELEMENT_MAP_KIND): MapElement.Base | null {
		const element = this.model.getMapElement(position, kind);
		if (!element?.isPreview) {
			return element;
		}
		const replaced = this.lastPreviewRemove.find(
			([previewPosition, , previewKind]) =>
				MapPortion.isSameElementGroup(previewKind, kind) && previewPosition.equals(position),
		);
		return replaced?.[1] ?? null;
	}

	removeLastPreview() {
		const needUpdate = this.lastPreviewRemove.length > 0;
		for (const [position, element, kind] of this.lastPreviewRemove) {
			this.updateMapElement(position, element, kind, false, true, false, true);
		}
		this.lastPreviewRemove = [];
		if (needUpdate) {
			// Full-portion sweep: recalculate every autotile's tileID so no stale borders remain
			for (const [key, land] of this.model.lands) {
				if (land instanceof MapElement.Autotile) {
					land.update(this.map, Position.fromKey(key));
				}
			}
			this.map.portionsToUpdate.add(this);
		}
	}

	add(
		position: Position,
		preview: boolean = false,
		removePreview = true,
		allowBorders = false,
		updateAutotiles = true,
	) {
		if (removePreview) {
			this.map.forEachMapPortions((mapPortion) => {
				mapPortion?.removeLastPreview();
			});
		}
		switch (Scene.Map.currentSelectedMapElementKind) {
			case ELEMENT_MAP_KIND.FLOOR:
				this.updateMapElement(
					position,
					MapElement.Floor.create(
						Project.current!.settings.mapEditorCurrentTilesetFloorSpriteTexture,
						this.map.camera.getUp(),
					),
					ELEMENT_MAP_KIND.FLOOR,
					preview,
					false,
					false,
					false,
					updateAutotiles,
				);
				break;
			case ELEMENT_MAP_KIND.AUTOTILE:
				this.updateMapElement(
					position,
					MapElement.Autotile.create(
						Project.current!.settings.mapEditorCurrentAutotileID,
						MapElement.Autotiles.PREVIEW_TILE,
						Project.current!.settings.mapEditorCurrentAutotileTexture,
						this.map.camera.getUp(),
					),
					ELEMENT_MAP_KIND.AUTOTILE,
					preview,
					false,
					false,
					false,
					updateAutotiles,
				);
				break;
			case ELEMENT_MAP_KIND.SPRITE_FACE:
			case ELEMENT_MAP_KIND.SPRITE_FIX:
			case ELEMENT_MAP_KIND.SPRITE_DOUBLE:
			case ELEMENT_MAP_KIND.SPRITE_QUADRA:
				this.updateMapElement(
					position,
					MapElement.Sprite.create(
						Scene.Map.currentSelectedMapElementKind,
						Project.current!.settings.mapEditorCurrentTilesetFloorSpriteTexture,
						this.map.camera.getFront(Manager.GL.raycaster.ray.direction, position.angleY),
						this.map.layerRayPosition ? this.map.layerRayPosition.x - position.x : 0,
						this.map.layerRayPosition ? this.map.layerRayPosition.y - position.y : 0,
						this.map.layerRayPosition ? this.map.layerRayPosition.z - position.z : 0,
					),
					Scene.Map.currentSelectedMapElementKind,
					preview,
					false,
					false,
					allowBorders,
				);
				break;
			case ELEMENT_MAP_KIND.MOUNTAIN: {
				if (Scene.Map.currentMountainDigMode) {
					this.addMountainDig(position, preview, updateAutotiles);
				} else {
					this.addMountain(position, preview, updateAutotiles);
				}
				break;
			}
			case ELEMENT_MAP_KIND.OBJECT3D: {
				const data = Project.current!.specialElements.getObject3DByID(
					Project.current!.settings.mapEditorCurrentObject3DID,
				);
				if (data) {
					this.updateMapElement(
						position,
						MapElement.Object3D.create(data),
						Scene.Map.currentSelectedMapElementKind,
						preview,
					);
				}
				break;
			}
		}
	}

	remove(position: Position, preview = false, removePreview = true, updateAutotiles = true) {
		if (removePreview) {
			this.map.forEachMapPortions((mapPortion) => {
				mapPortion?.removeLastPreview();
			});
		}
		if (Scene.Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.MOUNTAIN) {
			const previous = this.model.getMapElement(
				position,
				ELEMENT_MAP_KIND.MOUNTAIN,
			) as MapElement.Mountain | null;
			if (previous) {
				const mountain = previous as MapElement.Mountain;
				const floorPosition = position.clone();
				floorPosition.addY(mountain.heightSquares, mountain.heightPixels);
				const floorPortion = this.map.getMapPortionByPosition(floorPosition);
				floorPortion?.updateMapElement(
					floorPosition,
					null,
					ELEMENT_MAP_KIND.FLOOR,
					preview,
					false,
					false,
					false,
					updateAutotiles,
				);
			}
		}
		this.updateMapElement(
			position,
			null,
			Scene.Map.currentSelectedMapElementKind,
			preview,
			false,
			false,
			false,
			updateAutotiles,
		);
	}

	updateMapElement(
		position: Position,
		element: MapElement.Base | null,
		kind: ELEMENT_MAP_KIND = ELEMENT_MAP_KIND.NONE,
		preview = false,
		removingPreview = false,
		undoRedo = false,
		allowBorders = false,
		updateAutotiles = true,
	) {
		if (element !== null) {
			kind = element.kind;
		}
		switch (kind) {
			case ELEMENT_MAP_KIND.FLOOR:
				this.updateFloor(
					position,
					element as MapElement.Floor,
					preview,
					removingPreview,
					undoRedo,
					updateAutotiles,
				);
				break;
			case ELEMENT_MAP_KIND.AUTOTILE:
				this.updateAutotile(
					position,
					element as MapElement.Autotile,
					preview,
					removingPreview,
					undoRedo,
					updateAutotiles,
				);
				break;
			case ELEMENT_MAP_KIND.SPRITE_FACE:
			case ELEMENT_MAP_KIND.SPRITE_FIX:
			case ELEMENT_MAP_KIND.SPRITE_DOUBLE:
			case ELEMENT_MAP_KIND.SPRITE_QUADRA:
				this.updateSprite(
					position,
					element as MapElement.Sprite,
					kind,
					preview,
					removingPreview,
					undoRedo,
					allowBorders,
				);
				break;
			case ELEMENT_MAP_KIND.SPRITE_WALL:
				this.updateWall(position, element as MapElement.SpriteWall, preview, removingPreview, undoRedo);
				break;
			case ELEMENT_MAP_KIND.MOUNTAIN:
				this.updateMountain(position, element as MapElement.Mountain, preview, removingPreview, undoRedo);
				break;
			case ELEMENT_MAP_KIND.OBJECT3D:
				this.updateObject3D(position, element as MapElement.Object3D, preview, removingPreview, undoRedo);
				break;
			default:
				break;
		}
	}

	updateFloor(
		position: Position,
		floor: MapElement.Floor | null,
		preview = false,
		removingPreview = false,
		undoRedo = false,
		updateAutotiles = true,
	) {
		if (floor === null || undoRedo || removingPreview) {
			this.setMapElement(
				position,
				floor,
				ELEMENT_MAP_KIND.FLOOR,
				this.model.lands,
				preview,
				removingPreview,
				undoRedo,
			);
		} else {
			switch (Project.current!.settings.mapEditorCurrentActionIndex) {
				case ACTION_KIND.PENCIL:
					for (let i = 0; i < floor.texture.width; i++) {
						for (let j = 0; j < floor.texture.height; j++) {
							const newPosition = position.clone();
							newPosition.x = position.x + i;
							newPosition.z = position.z + j;
							const targetPortion = this.map.getMapPortionByPosition(newPosition);
							if (targetPortion) {
								targetPortion.setMapElement(
									newPosition,
									MapElement.Floor.create(
										new Rectangle(floor.texture.x + i, floor.texture.y + j, 1, 1),
										floor.up,
									),
									ELEMENT_MAP_KIND.FLOOR,
									targetPortion.model.lands,
									preview,
									removingPreview,
									undoRedo,
								);
							}
						}
					}
					break;
				case ACTION_KIND.RECTANGLE: {
					const x = this.map.rectangleStartPosition
						? Mathf.mod(position.x - this.map.rectangleStartPosition.x, floor.texture.width)
						: 0;
					const y = this.map.rectangleStartPosition
						? Mathf.mod(position.z - this.map.rectangleStartPosition.z, floor.texture.height)
						: 0;
					this.setMapElement(
						position,
						MapElement.Floor.create(
							new Rectangle(floor.texture.x + x, floor.texture.y + y, 1, 1),
							floor.up,
						),
						ELEMENT_MAP_KIND.FLOOR,
						this.model.lands,
						preview,
						removingPreview,
						undoRedo,
					);
					break;
				}
				case ACTION_KIND.PIN:
					this.setMapElement(
						position,
						MapElement.Floor.create(new Rectangle(floor.texture.x, floor.texture.y, 1, 1), floor.up),
						ELEMENT_MAP_KIND.FLOOR,
						this.model.lands,
						preview,
						removingPreview,
						undoRedo,
					);
					break;
				default:
					break;
			}
		}
		if (updateAutotiles) {
			MapElement.Autotiles.updateAround(this.map, position, preview || removingPreview);
		}
	}

	updateAutotile(
		position: Position,
		autotile: MapElement.Autotile | null,
		preview = false,
		removingPreview = false,
		undoRedo = false,
		updateAutotiles = true,
	) {
		this.setMapElement(
			position,
			autotile,
			ELEMENT_MAP_KIND.AUTOTILE,
			this.model.lands,
			preview,
			removingPreview,
			undoRedo,
		);
		if (updateAutotiles) {
			MapElement.Autotiles.updateAround(this.map, position, preview || removingPreview);
		}
	}

	updateSprite(
		position: Position,
		sprite: MapElement.Sprite | null,
		kind: ELEMENT_MAP_KIND,
		preview = false,
		removingPreview = false,
		undoRedo = false,
		allowBorders = false,
	) {
		this.setMapElement(
			position,
			sprite,
			kind,
			this.model.sprites,
			preview,
			removingPreview,
			undoRedo,
			allowBorders,
		);
	}

	updateWall(
		position: Position,
		wall: MapElement.SpriteWall | null,
		preview = false,
		removingPreview = false,
		undoRedo = false,
	) {
		this.setMapElement(
			position,
			wall,
			ELEMENT_MAP_KIND.SPRITE_WALL,
			this.model.walls,
			preview,
			removingPreview,
			undoRedo,
			true,
		);
		MapElement.SpriteWall.updateAround(this.map, position, !preview);
	}

	updateMountain(
		position: Position,
		mountain: MapElement.Mountain | null,
		preview = false,
		removingPreview = false,
		undoRedo = false,
	) {
		this.setMapElement(
			position,
			mountain,
			ELEMENT_MAP_KIND.MOUNTAIN,
			this.model.mountains,
			preview,
			removingPreview,
			undoRedo,
		);
		MapElement.Mountains.updateAround(this.map, position, preview || removingPreview);
	}

	updateObject3D(
		position: Position,
		object: MapElement.Object3D | null,
		preview = false,
		removingPreview = false,
		undoRedo = false,
	) {
		this.setMapElement(
			position,
			object,
			ELEMENT_MAP_KIND.OBJECT3D,
			this.model.objects3D,
			preview,
			removingPreview,
			undoRedo,
		);
	}

	setMapElement(
		position: Position,
		element: MapElement.Base | null,
		kind: ELEMENT_MAP_KIND,
		elements: Map<string, MapElement.Base>,
		preview = false,
		removingPreview = false,
		undoRedo = false,
		allowBorders = false,
	): MapElement.Base | null {
		if (!this.map || (element && !position.isInMap(this.map.model, allowBorders))) {
			return null;
		}
		if (element && !removingPreview) {
			const owner = allowBorders
				? this.map.getMapPortionByPositionWall(position)
				: this.map.getMapPortionByPosition(position);
			if (owner !== this) {
				const ownerElements = owner?.model.getModelsByKind(kind);
				if (!owner || !ownerElements) {
					return null;
				}
				return owner.setMapElement(
					position,
					element,
					kind,
					ownerElements as Map<string, MapElement.Base>,
					preview,
					removingPreview,
					undoRedo,
					allowBorders,
				);
			}
		}
		const key = position.toKey();
		let changed = false;
		const previous = elements.get(key) || null;
		if (element && preview && !removingPreview) {
			element.isPreview = true;
		}
		if (element === null) {
			changed = elements.delete(key);
		} else {
			changed = previous ? !previous.equals(element) : true;
			elements.set(key, element);
		}
		if (changed && this.map) {
			this.map.portionsToUpdate.add(this);
			if (!preview && !removingPreview) {
				this.map.portionsToSave.add(this);
				if (!undoRedo) {
					this.map.undoRedoStates.push(
						UndoRedoState.create(
							position,
							previous,
							previous === null ? kind : previous.kind,
							element,
							kind,
						),
					);
				}
			}
		}
		if (preview && !removingPreview && (changed || (previous !== null && !previous.isPreview))) {
			this.lastPreviewRemove.push([position, previous, previous === null ? kind : previous.kind]);
			if (!changed && this.map) {
				this.map.portionsToUpdate.add(this);
			}
		}
		return previous;
	}

	removeSelected() {
		if (this.map.selectedPosition && this.map.selectedElement) {
			const position = this.map.selectedPosition;
			const models = this.model.getModelsByKind(this.map.selectedElement.kind);
			if (models) {
				this.setMapElement(
					position.clone(),
					null,
					this.map.selectedElement.kind,
					models as Map<string, MapElement.Base>,
					false,
					false,
					false,
				);
			}
		}
	}

	addSelected(position: Position) {
		if (this.map.selectedElement && this.map.selectedPosition) {
			const models = this.model.getModelsByKind(this.map.selectedElement.kind);
			if (models) {
				this.setMapElement(
					position.clone(),
					this.map.selectedElement,
					this.map.selectedElement.kind,
					models as Map<string, MapElement.Base>,
					false,
					false,
					false,
				);
				this.map.selectedPosition = position;
			}
		}
	}

	updateSelected(
		geometry: CustomGeometry,
		material: THREE.Material | THREE.Material[],
		localPosition: THREE.Vector3,
		position: Position,
	) {
		geometry.updateAttributes();
		if (this.map.selectedMesh.geometry !== geometry) {
			this.map.selectedMesh.geometry.dispose();
		}
		this.map.selectedMesh.geometry = geometry;
		this.map.selectedMesh.material = material;
		if (!this.map.transformControls.dragging) {
			this.map.selectedMesh.position.copy(localPosition);
			this.map.selectedMesh.rotation.copy(this.map.selectedElement!.getLocalRotation(position));
			this.map.selectedMesh.scale.copy(this.map.selectedElement!.getLocalScale(position));
		}
		this.map.scene.add(this.map.selectedMesh);
		this.map.transformControls.attach(this.map.selectedMesh);
	}

	updateObject(position: Position, object: Model.CommonObject | null, undoRedo = false) {
		if (object) {
			const owner = this.map.getMapPortionByPosition(position);
			if (owner !== this) {
				owner?.updateObject(position, object, undoRedo);
				return;
			}
		}
		const key = position.toKey();
		const previous = this.model.objects.get(key) || null;
		if (object === null) {
			this.model.objects.delete(key);
		} else {
			this.model.objects.set(key, object);
		}
		this.map.portionsToUpdate.add(this);
		for (let x = -1; x <= 1; x++) {
			for (let z = -1; z <= 1; z++) {
				const neighbor = position.clone();
				neighbor.x += x;
				neighbor.z += z;
				const portion = this.map.getMapPortionByPosition(neighbor);
				if (portion) {
					this.map.portionsToUpdate.add(portion);
				}
			}
		}
		this.map.portionsToSave.add(this);
		if (!undoRedo) {
			this.map.undoRedoStates.push(
				UndoRedoState.create(
					position,
					previous,
					ELEMENT_MAP_KIND.OBJECT,
					object?.clone() ?? null,
					ELEMENT_MAP_KIND.OBJECT,
				),
			);
		}
	}

	private getObjectAutotileTileID(position: Position, state: Model.MapObjectState) {
		const sameAutotileAt = (x: number, z: number) => {
			const neighbor = position.clone();
			neighbor.x = x;
			neighbor.z = z;
			const object = this.map.getMapPortionByPosition(neighbor)?.model.objects.get(neighbor.toKey());
			const other = object?.getFirstState();
			return (
				other?.graphicsKind === ELEMENT_MAP_KIND.AUTOTILE &&
				other.graphicsID === state.graphicsID &&
				other.layer.getFixNumberValue() === state.layer.getFixNumberValue() &&
				other.rectTileset?.x === state.rectTileset?.x &&
				other.rectTileset?.y === state.rectTileset?.y
			);
		};
		const left = sameAutotileAt(position.x - 1, position.z);
		const right = sameAutotileAt(position.x + 1, position.z);
		const top = sameAutotileAt(position.x, position.z - 1);
		const bottom = sameAutotileAt(position.x, position.z + 1);
		const topLeft = sameAutotileAt(position.x - 1, position.z - 1);
		const topRight = sameAutotileAt(position.x + 1, position.z - 1);
		const bottomLeft = sameAutotileAt(position.x - 1, position.z + 1);
		const bottomRight = sameAutotileAt(position.x + 1, position.z + 1);
		const corner = (horizontal: boolean, vertical: boolean, diagonal: boolean) =>
			!horizontal && !vertical ? 1 : !vertical ? 3 : !horizontal ? 4 : diagonal ? 2 : 0;
		return (
			corner(left, top, topLeft) * 128 +
			corner(right, top, topRight) * 25 +
			corner(left, bottom, bottomLeft) * 5 +
			corner(right, bottom, bottomRight)
		);
	}

	checkTextures() {
		for (const [, land] of this.model.lands) {
			if (land instanceof MapElement.Autotile) {
				const texturesAutotile = MapElement.Autotiles.getAutotileTexture(this.map, land.autotileID);
				if (texturesAutotile === null) {
					this.map.loading = true;
					this.loadTexturesAndUpdateGeometries().catch(console.error);
					return false;
				}
			}
		}
		for (const [, wall] of this.model.walls) {
			const textureWall = MapElement.SpriteWall.getWallTexture(this.map, wall.wallID);
			if (textureWall === null) {
				this.map.loading = true;
				this.loadTexturesAndUpdateGeometries().catch(console.error);
				return false;
			}
		}
		for (const [, mountain] of this.model.mountains) {
			const textureMountain = MapElement.Mountains.getMountainTexture(this.map, mountain.mountainID);
			if (textureMountain === null) {
				this.map.loading = true;
				this.loadTexturesAndUpdateGeometries().catch(console.error);
				return false;
			}
		}
		for (const [, object3D] of this.model.objects3D) {
			const objectData = Project.current!.specialElements.getObject3DByID(object3D.id);
			if (
				objectData?.shapeKind === SHAPE_KIND.CUSTOM &&
				objectData.gltfID !== -1 &&
				objectData.pictureID === -1
			) {
				continue; // GLTF: no pictureID texture; skip texture check
			}
			const textureObject3D = MapElement.Object3D.getObject3DTexture(this.map, object3D.id);
			if (textureObject3D === null || !MapElement.Object3D.isShapeLoaded(object3D.id)) {
				this.map.loading = true;
				this.loadTexturesAndUpdateGeometries().catch(console.error);
				return false;
			}
		}
		for (const [, object] of this.model.objects) {
			const state = object.getFirstState();
			if (state) {
				switch (state.graphicsKind) {
					case ELEMENT_MAP_KIND.AUTOTILE:
						if (MapElement.Autotiles.getAutotileTexture(this.map, state.graphicsID) === null) {
							this.map.loading = true;
							this.loadTexturesAndUpdateGeometries().catch(console.error);
							return false;
						}
						break;
					case ELEMENT_MAP_KIND.SPRITE_FIX:
					case ELEMENT_MAP_KIND.SPRITE_FACE:
					case ELEMENT_MAP_KIND.FLOOR:
						if (state.graphicsID !== 0) {
							const textureCharacter = MapElement.Sprite.getCharacterTexture(this.map, state.graphicsID);
							if (textureCharacter === null) {
								this.map.loading = true;
								this.loadTexturesAndUpdateGeometries().catch(console.error);
								return false;
							}
						}
						break;
					case ELEMENT_MAP_KIND.OBJECT3D: {
						const textureObject3D = MapElement.Object3D.getObject3DTexture(this.map, state.graphicsID);
						if (textureObject3D === null || !MapElement.Object3D.isShapeLoaded(state.graphicsID)) {
							this.map.loading = true;
							this.loadTexturesAndUpdateGeometries().catch(console.error);
							return false;
						}
						break;
					}
				}
			}
		}
		return true;
	}

	async loadTexturesAndUpdateGeometries(updateLoading = true) {
		for (const [, land] of this.model.lands) {
			if (land instanceof MapElement.Autotile) {
				await MapElement.Autotiles.loadAutotileTexture(this.map, land.autotileID);
			}
		}
		for (const [, wall] of this.model.walls) {
			await MapElement.SpriteWall.loadWallTexture(this.map, wall.wallID);
		}
		for (const [, mountain] of this.model.mountains) {
			await MapElement.Mountains.loadMountainTexture(this.map, mountain.mountainID);
		}
		for (const [, object3D] of this.model.objects3D) {
			await MapElement.Object3D.loadObject3DTexture(this.map, object3D.id);
			await MapElement.Object3D.loadShapeOBJ(object3D.id);
		}
		for (const [, object] of this.model.objects) {
			const state = object.getFirstState();
			if (state) {
				switch (state.graphicsKind) {
					case ELEMENT_MAP_KIND.AUTOTILE:
						await MapElement.Autotiles.loadAutotileTexture(this.map, state.graphicsID);
						break;
					case ELEMENT_MAP_KIND.SPRITE_FIX:
					case ELEMENT_MAP_KIND.SPRITE_FACE:
					case ELEMENT_MAP_KIND.FLOOR:
						if (state.graphicsID !== 0) {
							await MapElement.Sprite.loadCharacterTexture(this.map, state.graphicsID);
						}
						break;
					case ELEMENT_MAP_KIND.OBJECT3D:
						await MapElement.Object3D.loadObject3DTexture(this.map, state.graphicsID);
						await MapElement.Object3D.loadShapeOBJ(state.graphicsID);
						break;
				}
			}
		}
		this.updateGeometriesWithoutCheck();
		if (updateLoading) {
			this.map.loading = false;
		}
	}

	updateGeometries() {
		if (this.checkTextures()) {
			this.updateGeometriesWithoutCheck();
		}
	}

	updateGeometriesWithoutCheck() {
		this.map.scene.remove(this.map.hoveredMesh);
		this.updateLandsGeometries();
		this.updateSpritesGeometry();
		this.updateWallsGeometry();
		this.updateMountainsGeometry();
		this.updateObjects3DGeometry();
		this.updateObjectsGeometry(true);
		this.updatePreviewBoxes();
	}

	updateLayerGeometries(depth: number) {
		for (let i = 0; i < 2; i++) {
			for (const mesh of this.spritesFixMeshes[i]) {
				if (mesh) {
					(mesh.geometry as CustomGeometry).setLayerDepth(depth);
				}
			}
		}
		for (const mesh of this.spritesFaceMeshes) {
			if (mesh) {
				(mesh.geometry as CustomGeometry).setLayerDepth(depth);
			}
		}
		if (this.previewBoxes.length > 0) {
			this.updatePreviewBoxes();
		}
	}

	getDisplayPosition(positionKey: string): Position | null {
		const position = Position.fromKey(positionKey);
		if (this.map.previewSizeActive) {
			position.x += this.map.previewShiftX;
			position.z += this.map.previewShiftZ;
			if (!position.isInMap(this.map.model, true)) {
				return null;
			}
		}
		return position;
	}

	addPreviewBox(box: THREE.Box3) {
		if (box.isEmpty()) {
			return;
		}
		box.expandByScalar(MapPortion.PREVIEW_BOX_MARGIN);
		this.previewBoxes.push(
			Array.from(
				{ length: 8 },
				(_, i) =>
					new THREE.Vector3(
						i & 1 ? box.max.x : box.min.x,
						i & 2 ? box.max.y : box.min.y,
						i & 4 ? box.max.z : box.min.z,
					),
			),
		);
	}

	addPreviewGeometryBox(geometry: CustomGeometry) {
		if (!geometry.isEmpty()) {
			this.addPreviewBox(new THREE.Box3().setFromArray(geometry._vertices));
		}
	}

	addPreviewFaceSpriteBox(sprite: MapElement.Sprite, position: Position, width: number, height: number) {
		const flatPosition = position.clone();
		flatPosition.angleX = 0;
		flatPosition.angleZ = 0;
		const geometry = new CustomGeometryFace();
		sprite.updateGeometry(this.map, geometry, width, height, flatPosition, 0, true, flatPosition.toVector3());
		if (geometry.isEmpty() || geometry._center.length < 3) {
			return;
		}
		const box = new THREE.Box3().setFromArray(geometry._vertices);
		const center = new THREE.Vector3().fromArray(geometry._center);
		const margin = MapPortion.PREVIEW_BOX_MARGIN;
		const halfDiagonal = (box.max.x - box.min.x) / 2 + margin;
		const centerX = (box.min.x + box.max.x) / 2;
		const footprint = [
			[-halfDiagonal, 0],
			[0, -halfDiagonal],
			[0, halfDiagonal],
			[halfDiagonal, 0],
		];
		const euler = position.toRotationEuler();
		this.previewBoxes.push(
			Array.from({ length: 8 }, (_, i) => {
				const [x, z] = footprint[(i & 1) | ((i & 4) >> 1)];
				const corner = new THREE.Vector3(
					centerX + x,
					i & 2 ? box.max.y + margin : box.min.y - margin,
					center.z + z,
				);
				CustomGeometry.rotateVertexEuler(corner, center, euler);
				return corner;
			}),
		);
	}

	updatePreviewBoxes() {
		this.previewBoxes = [];
		const { width, height } = Manager.GL.getMaterialTextureSize(this.map.materialTileset);
		for (const [positionKey, land] of this.model.lands) {
			const position = land.isPreview ? this.getDisplayPosition(positionKey) : null;
			if (position) {
				const geometry = new CustomGeometry();
				land.updateGeometryLand(this.map, geometry, position, 1, 1, 0, 0, 0, 0, 0, 1, 1, true);
				this.addPreviewGeometryBox(geometry);
			}
		}
		for (const [positionKey, sprite] of this.model.sprites) {
			const position = sprite.isPreview ? this.getDisplayPosition(positionKey) : null;
			if (position) {
				if (sprite.kind === ELEMENT_MAP_KIND.SPRITE_FACE) {
					this.addPreviewFaceSpriteBox(sprite, position, width, height);
				} else {
					const geometry = new CustomGeometry();
					sprite.updateGeometry(this.map, geometry, width, height, position, 0, true, position.toVector3());
					this.addPreviewGeometryBox(geometry);
				}
			}
		}
		for (const [positionKey, mountain] of this.model.mountains) {
			const position = mountain.isPreview ? this.getDisplayPosition(positionKey) : null;
			if (position) {
				const geometry = new CustomGeometry();
				mountain.updateGeometry(geometry, position, 0);
				this.addPreviewGeometryBox(geometry);
			}
		}
		for (const [positionKey, object3D] of this.model.objects3D) {
			const position = object3D.isPreview ? this.getDisplayPosition(positionKey) : null;
			if (position && object3D.data) {
				const clone = this.map.gltfClones.get(object3D);
				if (clone) {
					this.addPreviewBox(new THREE.Box3().setFromObject(clone));
				} else {
					const geometry = new CustomGeometry();
					object3D.updateGeometry(geometry, position, 0);
					this.addPreviewGeometryBox(geometry);
				}
			}
		}
		this.updatePreviewBoxesMesh();
	}

	removePreviewBoxesMesh() {
		if (this.previewBoxesMesh) {
			this.map.scene.remove(this.previewBoxesMesh);
			this.previewBoxesMesh.geometry.dispose();
			this.previewBoxesMesh = null;
		}
	}

	updatePreviewBoxesMesh() {
		this.removePreviewBoxesMesh();
		if (this.previewBoxes.length === 0) {
			return;
		}
		const vertices: number[] = [];
		for (const corners of this.previewBoxes) {
			for (let i = 0; i < 8; i++) {
				for (const bit of [1, 2, 4]) {
					if (!(i & bit)) {
						corners[i].toArray(vertices, vertices.length);
						corners[i | bit].toArray(vertices, vertices.length);
					}
				}
			}
		}
		const geometry = new THREE.BufferGeometry();
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
		this.previewBoxesMesh = new THREE.LineSegments(geometry, MapPortion.PREVIEW_BOX_MATERIAL);
		this.previewBoxesMesh.renderOrder = 4;
		this.previewBoxesMesh.visible = Project.current!.settings.showPreviewObjectsBoxes;
		this.map.scene.add(this.previewBoxesMesh);
	}

	updateLandsGeometries() {
		const isPointedFloor =
			this.map.canEdit &&
			Scene.Map.isTransforming() &&
			!this.map.isDraggingTransforming &&
			Scene.Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.FLOOR;
		const material = this.map.materialTileset;
		const { width, height } = Manager.GL.getMaterialTextureSize(material);
		const floorCounts: [number[], number[]] = [[], []];
		for (let i = 0; i < 2; i++) {
			for (const mesh of this.floorsMeshes[i]) {
				this.disposeMesh(mesh);
			}
		}
		this.floorsMeshes = [[], []];
		for (const list of this.autotilesList) {
			if (list) {
				for (const autotiles of list) {
					for (let i = 0; i < 2; i++) {
						const meshes = autotiles.meshes[i];
						for (const mesh of meshes) {
							this.disposeMesh(mesh);
						}
					}
				}
			}
		}
		this.autotilesList = [];

		// Create autotiles according to the textures
		for (const autotile of Project.current!.specialElements.autotiles) {
			const autotileID = autotile.id;
			const pictureID = autotile.pictureID;
			const texturesAutotile = this.map.texturesAutotiles[pictureID];
			if (texturesAutotile) {
				for (const textureAutotile of texturesAutotile) {
					if (!this.autotilesList[autotileID]) {
						this.autotilesList[autotileID] = [];
					}
					this.autotilesList[autotileID].push(new MapElement.Autotiles(textureAutotile));
				}
			}
		}

		for (const [positionKey, land] of this.model.lands) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}
			if (land instanceof MapElement.Floor) {
				this.updateFloorGeometry(position, land, width, height, isPointedFloor, floorCounts);
			} else if (land instanceof MapElement.Autotile) {
				this.updateAutotileGeometry(position, land);
			}
		}

		for (let i = 0; i < 2; i++) {
			const meshes = this.floorsMeshes[i];
			for (let j = 0, l = meshes.length; j < l; j++) {
				const mesh = meshes[j];
				if (mesh) {
					MapPortion.offsetMeshPositionLayer(this.map, mesh, i, j);
					(mesh.geometry as CustomGeometry).updateAttributes();
					this.map.scene.add(mesh);
				}
			}
		}

		if (isPointedFloor) {
			const hoveredGeometry = this.map.hoveredMesh.geometry as CustomGeometry;
			if (!hoveredGeometry.isEmpty()) {
				hoveredGeometry.updateAttributes();
				this.map.hoveredMesh.renderOrder = 0;
				this.map.hoveredMesh.layers.enable(RAYCASTING_LAYER.LANDS);
				this.map.scene.add(this.map.hoveredMesh);
			}
		}

		// Autotiles: update all the geometry uvs and put it in the scene
		for (const list of this.autotilesList) {
			if (list) {
				for (const autotiles of list) {
					for (let i = 0; i < 2; i++) {
						const meshes = autotiles.meshes[i];
						for (let j = 0, l = meshes.length; j < l; j++) {
							const mesh = meshes[j];
							if (mesh) {
								MapPortion.offsetMeshPositionLayer(this.map, mesh, i, j);
								(mesh.geometry as CustomGeometry).updateAttributes();
								this.map.scene.add(mesh);
							}
						}
					}
				}
			}
		}
	}

	updateFloorGeometry(
		position: Position,
		floor: MapElement.Floor,
		width: number,
		height: number,
		isPointedFloor: boolean,
		floorCounts: [number[], number[]],
	) {
		if (this.map.selectedElement === floor) {
			const selectedGeometry = new CustomGeometry();
			floor.updateGeometry(this.map, selectedGeometry, new Position(0, 0, 0, 0, 0, 0, 0), width, height, 0, true);
			this.map.selectedPivotOffset.set(0, 0, 0);
			this.updateSelected(
				selectedGeometry,
				this.map.hoveredMesh.material,
				this.map.selectedElement.getLocalPosition(position),
				position,
			);
		} else if (isPointedFloor && this.map.pointedMapElement === floor) {
			this.map.hoveredMesh.geometry = new CustomGeometry();
			floor.updateGeometry(
				this.map,
				this.map.hoveredMesh.geometry as CustomGeometry,
				position,
				width,
				height,
				0,
				true,
			);
		} else {
			const side = floor.up ? 0 : 1;
			let mesh = this.floorsMeshes[side][position.layer];
			if (!mesh) {
				mesh = new THREE.Mesh(new CustomGeometry(), this.map.materialTileset);
				mesh.receiveShadow = true;
				mesh.castShadow = true;
				mesh.renderOrder = 0;
				mesh.layers.enable(RAYCASTING_LAYER.LANDS);
				this.floorsMeshes[side][position.layer] = mesh;
				floorCounts[side][position.layer] = 0;
			}
			const geometry = mesh.geometry as CustomGeometry;
			let count = floorCounts[side][position.layer];
			floor.updateGeometry(this.map, geometry, position, width, height, count);
			count++;
			floorCounts[side][position.layer] = count;
		}
	}

	updateAutotileGeometry(position: Position, autotile: MapElement.Autotile) {
		let texture = null;
		const texturesAutotile = MapElement.Autotiles.getAutotileTexture(this.map, autotile.autotileID);
		let autotiles: MapElement.Autotiles | null = null;
		if (texturesAutotile) {
			const autotileModel = Project.current!.specialElements.getAutotileByID(autotile.autotileID);
			if (!autotileModel) {
				return;
			}
			const pictureID = autotileModel.pictureID;
			for (let j = 0, m = texturesAutotile.length; j < m; j++) {
				const textureAutotile = texturesAutotile[j];
				if (textureAutotile.isInTexture(pictureID, autotile.texture)) {
					texture = textureAutotile;
					autotiles = this.autotilesList[autotile.autotileID][j];
					break;
				}
			}
		}
		if (texture !== null && texture.material !== null) {
			autotiles!.updateGeometry(this.map, position, autotile);
		}
	}

	updateSpritesGeometry() {
		// Clear
		for (let i = 0; i < 2; i++) {
			for (const mesh of this.spritesFixMeshes[i]) {
				this.disposeMesh(mesh);
			}
		}
		for (const mesh of this.spritesFaceMeshes) {
			this.disposeMesh(mesh);
		}
		this.spritesFixMeshes = [[], []];
		this.spritesFaceMeshes = [];

		// New
		const isPointedSprite =
			Scene.Map.isTransforming() &&
			!this.map.isDraggingTransforming &&
			Scene.Map.currentSelectedMapElementKind >= ELEMENT_MAP_KIND.SPRITE_FACE &&
			Scene.Map.currentSelectedMapElementKind <= ELEMENT_MAP_KIND.SPRITE_QUADRA;
		const material = this.map.materialTileset;
		const { width, height } = Manager.GL.getMaterialTextureSize(material);
		const staticCounts: [number[], number[]] = [[], []];
		const faceCounts: number[] = [];
		for (const [positionKey, sprite] of this.model.sprites) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}
			const localPosition = position.toVector3();
			if (sprite.kind === ELEMENT_MAP_KIND.SPRITE_FACE) {
				if (this.map.selectedElement === sprite) {
					const geometry = new CustomGeometryFace();
					sprite.updateGeometry(
						this.map,
						geometry,
						width,
						height,
						new Position(),
						0,
						true,
						new THREE.Vector3(),
					);
					this.map.selectedPivotOffset.set(0, 0, 0);
					this.updateSelected(geometry, this.map.hoveredMesh.material, localPosition, position);
					geometry.rotate(this.map.getFaceSpriteAngle(), MapElement.Base.Y_AXIS);
				} else if (
					Project.current!.settings.mapEditorCurrentActionIndex !== ACTION_KIND.ROTATE &&
					isPointedSprite &&
					this.map.pointedMapElement === sprite
				) {
					const hoveredGeometry = new CustomGeometryFace();
					this.map.hoveredMesh.geometry = hoveredGeometry;
					sprite.updateGeometry(this.map, hoveredGeometry, width, height, position, 0, true, localPosition);
				} else {
					let mesh = this.spritesFaceMeshes[position.layer];
					if (!mesh) {
						mesh = new THREE.Mesh(new CustomGeometryFace(), this.map.materialTileset);
						mesh.receiveShadow = true;
						mesh.castShadow = true;
						mesh.renderOrder = 3;
						Manager.GL.applyShadowMaterials(mesh, material);
						mesh.layers.enable(RAYCASTING_LAYER.SPRITES);
						this.spritesFaceMeshes[position.layer] = mesh;
						faceCounts[position.layer] = 0;
					}
					const geometry = mesh.geometry as CustomGeometryFace;
					let faceCount = faceCounts[position.layer];
					faceCount = sprite.updateGeometry(
						this.map,
						geometry,
						width,
						height,
						position,
						faceCount,
						true,
						localPosition,
					);
					faceCounts[position.layer] = faceCount;
				}
			} else {
				const side = sprite.front ? 0 : 1;
				if (this.map.selectedElement === sprite) {
					const geometry = new CustomGeometry();
					sprite.updateGeometry(
						this.map,
						geometry,
						width,
						height,
						new Position(),
						0,
						true,
						new THREE.Vector3(),
					);
					this.map.selectedPivotOffset.set(0, 0, 0);
					this.updateSelected(geometry, this.map.hoveredMesh.material, localPosition, position);
				} else if (isPointedSprite && this.map.pointedMapElement === sprite) {
					const hoveredGeometry = new CustomGeometry();
					this.map.hoveredMesh.geometry = hoveredGeometry;
					sprite.updateGeometry(this.map, hoveredGeometry, width, height, position, 0, true, localPosition);
				} else {
					let mesh = this.spritesFixMeshes[side][position.layer];
					if (!mesh) {
						mesh = new THREE.Mesh(new CustomGeometry(), this.map.materialTileset);
						mesh.receiveShadow = true;
						mesh.castShadow = true;
						mesh.renderOrder = 3;
						Manager.GL.applyShadowMaterials(mesh, material);
						mesh.layers.enable(RAYCASTING_LAYER.SPRITES);
						this.spritesFixMeshes[side][position.layer] = mesh;
						staticCounts[side][position.layer] = 0;
					}
					const geometry = mesh.geometry as CustomGeometry;
					let staticCount = staticCounts[side][position.layer];
					staticCount = sprite.updateGeometry(
						this.map,
						geometry,
						width,
						height,
						position,
						staticCount,
						true,
						localPosition,
					);
					staticCounts[side][position.layer] = staticCount;
				}
			}
		}

		for (let i = 0; i < 2; i++) {
			const meshes = this.spritesFixMeshes[i];
			for (let j = 0, l = meshes.length; j < l; j++) {
				const mesh = meshes[j];
				if (mesh) {
					(mesh.geometry as CustomGeometry).updateAttributes();
					this.map.scene.add(mesh);
				}
			}
		}
		for (let j = 0, l = this.spritesFaceMeshes.length; j < l; j++) {
			const mesh = this.spritesFaceMeshes[j];
			if (mesh) {
				const geometry = mesh.geometry as CustomGeometryFace;
				geometry.updateAttributes();
				geometry.rotate(this.map.getFaceSpriteAngle(), MapElement.Base.Y_AXIS);
				this.map.scene.add(mesh);
			}
		}

		if (isPointedSprite && this.map.hoveredMesh) {
			const hoveredGeometry = this.map.hoveredMesh.geometry as CustomGeometry;
			if (!hoveredGeometry.isEmpty()) {
				hoveredGeometry.updateAttributes();
				if (hoveredGeometry instanceof CustomGeometryFace) {
					hoveredGeometry.rotate(this.map.getFaceSpriteAngle(), MapElement.Base.Y_AXIS);
				}
				this.map.hoveredMesh.renderOrder = 3;
				this.map.hoveredMesh.layers.enable(RAYCASTING_LAYER.SPRITES);
				this.map.scene.add(this.map.hoveredMesh);
			}
		}
	}

	updateWallsGeometry() {
		for (const mesh of this.wallsMeshes) {
			this.disposeMesh(mesh);
		}
		this.wallsMeshes = [];
		const hash = new Map<number, GeometryMaterialType>();
		for (const [positionKey, wall] of this.model.walls) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}
			let obj = hash.get(wall.wallID);
			let material: THREE.MeshPhongMaterial | null;
			let geometry: CustomGeometry;
			let count: number;
			if (obj) {
				geometry = obj.geometry;
				material = obj.material;
				count = obj.count as number;
			} else {
				material = MapElement.SpriteWall.getWallTexture(this.map, wall.wallID);
				geometry = new CustomGeometry();
				count = 0;
				obj = {
					geometry,
					material,
					count,
				};
				hash.set(wall.wallID, obj);
			}
			const { width, height } = Manager.GL.getMaterialTextureSize(material);
			obj.count = wall.updateGeometry(geometry, position, width, height, count);
		}
		// Add to scene
		for (const [, obj] of hash) {
			const geometry = obj.geometry;
			if (!geometry.isEmpty() && obj.material) {
				geometry.updateAttributes();
				const mesh = new THREE.Mesh(geometry, obj.material);
				mesh.receiveShadow = true;
				mesh.castShadow = true;
				Manager.GL.applyShadowMaterials(mesh, obj.material);
				mesh.layers.enable(RAYCASTING_LAYER.WALLS);
				mesh.renderOrder = 3;
				this.wallsMeshes.push(mesh);
				this.map.scene.add(mesh);
			}
		}
	}

	updateMountainsGeometry() {
		for (const [, mountains] of this.mountainsList) {
			this.disposeMesh(mountains.mesh);
		}
		this.mountainsList = new Map();
		for (const [positionKey, mountain] of this.model.mountains) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}
			const pictureID = Project.current!.specialElements.getMountainByID(mountain.mountainID)?.pictureID;
			let mountains = this.mountainsList.get(pictureID);
			if (!mountains) {
				mountains = new MapElement.Mountains(pictureID, this.map.texturesMountains.get(pictureID)!);
				this.mountainsList.set(pictureID, mountains);
			}
			mountains.updateGeometry(position, mountain);
		}
		// Update all the geometry uvs and put it in the scene
		for (const [, mountains] of this.mountainsList) {
			if (mountains.createMesh()) {
				mountains.mesh!.receiveShadow = true;
				mountains.mesh!.castShadow = true;
				Manager.GL.applyShadowMaterials(mountains.mesh!, mountains.material);
				mountains.mesh!.layers.enable(RAYCASTING_LAYER.MOUNTAINS);
				this.map.scene.add(mountains.mesh!);
			}
		}
	}

	updateObjects3DGeometry() {
		const isPointedObject3D =
			Scene.Map.isTransforming() &&
			!this.map.isDraggingTransforming &&
			Scene.Map.currentSelectedMapElementKind === ELEMENT_MAP_KIND.OBJECT3D;
		for (const mesh of this.objects3DMeshes) {
			this.map.scene.remove(mesh);
			mesh.geometry?.dispose();
		}
		this.objects3DMeshes = [];
		for (const [, object3D] of this.model.objects3D) {
			this.map.gltfClones.delete(object3D);
		}
		const hash = new Map<number, GeometryMaterialType>();
		for (const [positionKey, object3D] of this.model.objects3D) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}
			if (!object3D.data) {
				object3D.data = Project.current!.specialElements.getObject3DByID(object3D.id);
			}
			if (object3D.data) {
				if (
					object3D.data.shapeKind === SHAPE_KIND.CUSTOM &&
					object3D.data.gltfID !== -1 &&
					object3D.data.pictureID === -1
				) {
					const shape = Project.current!.shapes.getByID(CUSTOM_SHAPE_KIND.GLTF, object3D.data.gltfID);
					if (shape?.gltfScene) {
						const clone = SkeletonUtils.clone(shape.gltfScene) as THREE.Group;
						const s = object3D.data.scale;
						clone.scale.set(s * position.scaleX, s * position.scaleY, s * position.scaleZ);
						const localPosition = object3D.getLocalPosition(position);
						clone.position.copy(localPosition);
						clone.rotation.set(
							(position.angleX * Math.PI) / 180,
							(position.angleY * Math.PI) / 180,
							(position.angleZ * Math.PI) / 180,
						);
						clone.traverse((child) => {
							if (child instanceof THREE.Mesh) {
								const materials = Array.isArray(child.material) ? child.material : [child.material];
								for (const material of materials) {
									Manager.GL.applyScreenTone(material);
								}
								child.receiveShadow = true;
								child.castShadow = true;
								child.layers.enable(RAYCASTING_LAYER.OBJECTS3D);
								child.userData.gltfPositionKey = positionKey;
							}
						});
						clone.renderOrder = 3;
						clone.layers.enable(RAYCASTING_LAYER.OBJECTS3D);
						this.map.gltfClones.set(object3D, clone);
						this.objects3DMeshes.push(clone as unknown as THREE.Mesh);
						this.map.scene.add(clone);
						if (this.map.selectedElement === object3D) {
							this.map.selectedGltfClone = clone;
							this.map.selectedPivotOffset.set(0, 0, 0);
							const selectedLocalPosition = object3D.getLocalPosition(position);
							this.updateSelected(
								new CustomGeometry(),
								this.map.materialTilesetHover,
								selectedLocalPosition,
								position,
							);
							const selectedOverlayMat = new THREE.MeshBasicMaterial({
								color: 0xffffff,
								transparent: true,
								opacity: 0.5,
								depthWrite: false,
								side: THREE.FrontSide,
							});
							clone.traverse((child) => {
								if (child instanceof THREE.Mesh && !child.userData.isHoverOverlay) {
									const overlay = new THREE.Mesh(child.geometry, selectedOverlayMat);
									overlay.userData.isHoverOverlay = true;
									overlay.renderOrder = 1;
									child.add(overlay);
								}
							});
							if (this.map.isDraggingTransforming) {
								const s = object3D.data.scale;
								clone.position.copy(this.map.selectedMesh.position);
								clone.rotation.copy(this.map.selectedMesh.rotation);
								clone.scale.set(
									this.map.selectedMesh.scale.x * s,
									this.map.selectedMesh.scale.y * s,
									this.map.selectedMesh.scale.z * s,
								);
							}
						} else if (isPointedObject3D && this.map.pointedMapElement === object3D) {
							// Re-apply hover overlays if portion rebuilt while this clone was already hovered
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
						}
					}
					continue;
				}
				// Constructing the geometry
				let obj = hash.get(object3D.data.pictureID);
				let material: THREE.MeshPhongMaterial | null;
				let geometry: CustomGeometry | null = null;
				let count = 0;
				if (
					(isPointedObject3D && this.map.pointedMapElement === object3D) ||
					this.map.selectedElement === object3D
				) {
					material = MapElement.Object3D.getObject3DTexture(this.map, object3D.id, true);
					geometry = new CustomGeometry();
					if (object3D && material) {
						if (this.map.selectedElement === object3D) {
							const isBox = object3D instanceof MapElement.Object3DBox;
							const boxPosition =
								isBox && this.map.transformControls.dragging
									? Position.createFromVector3(
											this.map.selectedMesh.position,
											this.map.selectedMesh.rotation,
											this.map.selectedMesh.scale,
										)
									: position;
							object3D.updateGeometry(
								geometry,
								isBox ? boxPosition : new Position(0, 0, 0, 0, 0, 0, 0),
								0,
							);
							const selectedLocalPosition = isBox
								? boxPosition.toVector3()
								: object3D.getLocalPosition(position);
							if (isBox) {
								const inverse = new THREE.Matrix4()
									.compose(
										this.map.transformControls.dragging
											? this.map.selectedMesh.position
											: selectedLocalPosition,
										new THREE.Quaternion().setFromEuler(
											this.map.transformControls.dragging
												? this.map.selectedMesh.rotation
												: boxPosition.toRotationEuler(),
										),
										this.map.transformControls.dragging
											? this.map.selectedMesh.scale
											: boxPosition.toScaleVector(),
									)
									.invert();
								const vertex = new THREE.Vector3();
								for (let vi = 0; vi < geometry._vertices.length; vi += 3) {
									vertex
										.fromArray(geometry._vertices, vi)
										.applyMatrix4(inverse)
										.toArray(geometry._vertices, vi);
								}
							}
							// For custom OBJ models, center geometry at origin for correct
							// rotation pivot. The selected mesh applies scale after this offset.
							if (object3D instanceof MapElement.Object3DCustom) {
								const localCenter = object3D.getScaledCenter(new THREE.Vector3(1, 1, 1));
								const center = localCenter.clone().multiply(position.toScaleVector());
								const verts = geometry._vertices;
								for (let vi = 0; vi < verts.length; vi += 3) {
									verts[vi] -= localCenter.x;
									verts[vi + 1] -= localCenter.y;
									verts[vi + 2] -= localCenter.z;
								}
								this.map.selectedPivotOffset.copy(center);
								selectedLocalPosition.add(center);
							} else {
								this.map.selectedPivotOffset.set(0, 0, 0);
							}
							this.updateSelected(geometry, material, selectedLocalPosition, position);
						} else {
							object3D.updateGeometry(geometry, position, 0);
							obj = {
								geometry,
								material,
							};
							hash.set(0, obj);
						}
					}
				} else {
					if (obj) {
						geometry = obj.geometry;
						material = obj.material;
						count = obj.count as number;
					} else {
						material = MapElement.Object3D.getObject3DTexture(this.map, object3D.id);
						geometry = new CustomGeometry();
						obj = {
							geometry,
							material,
							count,
						};
						hash.set(object3D.data.pictureID, obj);
					}
					if (object3D && geometry) {
						obj.count = object3D.updateGeometry(geometry, position, count);
					}
				}
			}
		}

		// Add meshes
		for (const [, obj] of hash) {
			const geometry = obj.geometry;
			if (!geometry.isEmpty() && obj.material) {
				geometry.updateAttributes();
				const mesh = new THREE.Mesh(geometry, obj.material);
				this.objects3DMeshes.push(mesh);
				mesh.renderOrder = 3;
				mesh.receiveShadow = true;
				mesh.castShadow = true;
				Manager.GL.applyShadowMaterials(mesh, obj.material);
				mesh.layers.enable(RAYCASTING_LAYER.OBJECTS3D);
				this.map.scene.add(mesh);
			}
		}
	}

	updateObjectsGeometry(preserveLightAnimation = false) {
		this.disposeObjectLights();
		this.animatedLights = [];
		this.hasStopAnimation = false;
		if (!preserveLightAnimation) {
			this.lightsStartTime = performance.now();
			this.gltfAnimationElapsedTime = 0;
			this.gltfAnimationTimer.reset();
		}
		if (this.objectsMesh !== null) {
			this.map.scene.remove(this.objectsMesh);
			this.objectsMesh.geometry.dispose();
			this.objectsMesh = null;
		}
		for (const mesh of this.objectsMeshes) {
			this.map.scene.remove(mesh);
			mesh.geometry.dispose();
		}
		for (const mesh of this.objectsGltfMeshes) {
			this.map.scene.remove(mesh);
		}
		for (const mixer of this.objectsGltfMixers) {
			mixer.stopAllAction();
		}
		for (const mesh of this.objectsSpritesFaceMeshes) {
			this.map.scene.remove(mesh);
			mesh.geometry.dispose();
		}
		for (const lights of this.objectsLightsGroups) {
			this.map.scene.remove(lights);
		}
		this.objectsMeshes = [];
		this.objectsGltfMeshes = [];
		this.objectsGltfMixers = [];
		this.objectsSpritesFaceMeshes = [];
		this.objectsLightsGroups = [];
		const geometry = new CustomGeometry();
		let count = 0;
		for (const [positionKey, object] of this.model.objects) {
			const position = Position.fromKey(positionKey);
			if (this.map.previewSizeActive) {
				position.x += this.map.previewShiftX;
				position.z += this.map.previewShiftZ;
				if (!position.isInMap(this.map.model, true)) {
					continue;
				}
			}

			// Object square cursor
			const vec = position.toVector3(false);
			const vecA = new THREE.Vector3(vec.x, vec.y, vec.z);
			const vecB = new THREE.Vector3(vec.x + 1, vec.y, vec.z);
			const vecC = new THREE.Vector3(vec.x + 1, vec.y, vec.z + 1);
			const vecD = new THREE.Vector3(vec.x, vec.y, vec.z + 1);
			geometry.pushQuadVertices(vecA, vecB, vecC, vecD);
			geometry.pushQuadIndices(count, position);
			const coef = MapElement.Base.COEF_TEX / Project.SQUARE_SIZE;
			const texA = new THREE.Vector2();
			const texB = new THREE.Vector2();
			const texC = new THREE.Vector2();
			const texD = new THREE.Vector2();
			CustomGeometry.uvsQuadToTex(texA, texB, texC, texD, coef, coef, 1 - coef, 1 - coef);
			geometry.pushQuadUVs(texA, texB, texC, texD);
			count += 4;

			// Simulation replaces an object's graphic, but its map square must remain visible
			if (this.map.simulationHiddenObjectKeys.has(positionKey)) {
				continue;
			}

			// Apply transforms from first state for sprite geometry
			const state = object.getFirstState();
			if (state) {
				position.centerX = state.centerX.getFixNumberValue(50);
				position.centerZ = state.centerZ.getFixNumberValue(50);
				position.angleX = state.angleX.getFixNumberValue(0);
				position.angleY = state.angleY.getFixNumberValue(0);
				position.angleZ = state.angleZ.getFixNumberValue(0);
				position.scaleX = state.scaleX.getFixNumberValue();
				position.scaleY = state.scaleY.getFixNumberValue();
				position.scaleZ = state.scaleZ.getFixNumberValue();
				position.layer += state.layer.getFixNumberValue() - 1;
			}

			if (state) {
				let mesh: THREE.Mesh | null = null;
				let pixelOffset = 0;
				switch (state.graphicsKind) {
					case ELEMENT_MAP_KIND.NONE:
						break;
					case ELEMENT_MAP_KIND.FLOOR: {
						this.hasStopAnimation ||= state.graphicsID !== 0 && state.stopAnimation;
						const material =
							state.graphicsID === 0
								? this.map.materialTileset
								: this.map.texturesCharacters[state.graphicsID];
						const { width, height } = Manager.GL.getMaterialTextureSize(material);
						const picture = Project.current!.pictures.getByID(PICTURE_KIND.CHARACTERS, state.graphicsID);
						const frames = picture ? picture.getFrames() : Project.current!.systems.FRAMES;
						const column = state.stopAnimation
							? state.graphicsIndexX -
								(state.graphicsIndexX % frames) +
								((state.graphicsIndexX + this.map.objectStopAnimationFrame.value) % frames)
							: state.graphicsIndexX;
						const orientation = state.setWithCamera
							? Mathf.mod(state.graphicsIndexY - this.map.camera.getMapOrientation() + 2, 4)
							: state.graphicsIndexY % 4;
						const row =
							state.graphicsIndexY -
							(state.graphicsIndexY % 4) +
							orientation +
							(state.stopAnimation && picture?.isStopAnimation ? 4 : 0);
						const texture =
							state.graphicsID === 0 || !picture
								? (state.rectTileset ?? new Rectangle())
								: MapElement.Floor.getCharacterTexture(picture, column, row, width, height);
						const geometryFloor = new CustomGeometry();
						const floor = MapElement.Floor.create(texture);
						floor.updateGeometry(this.map, geometryFloor, position, width, height, 0);
						geometryFloor.updateAttributes();
						mesh = new THREE.Mesh(geometryFloor, this.getObjectMaterial(material, state));
						this.objectsMeshes.push(mesh);
						break;
					}
					case ELEMENT_MAP_KIND.AUTOTILE: {
						const bundles = MapElement.Autotiles.getAutotileTexture(this.map, state.graphicsID);
						const autotileModel = Project.current!.specialElements.getAutotileByID(state.graphicsID);
						const bundle = bundles?.find((entry) =>
							entry.isInTexture(autotileModel?.pictureID ?? -1, state.rectTileset),
						);
						if (!bundle) {
							break;
						}
						const geometryAutotile = new CustomGeometry();
						const autotile = MapElement.Autotile.create(
							state.graphicsID,
							this.getObjectAutotileTileID(position, state),
							state.rectTileset ?? new Rectangle(),
						);
						const { width, height } = Manager.GL.getMaterialTextureSize(bundle.material);
						autotile.updateGeometryAutotile(this.map, geometryAutotile, bundle, position, width, height, 0);
						geometryAutotile.updateAttributes();
						mesh = new THREE.Mesh(geometryAutotile, this.getObjectMaterial(bundle.material!, state));
						this.objectsMeshes.push(mesh);
						break;
					}
					case ELEMENT_MAP_KIND.SPRITE_FIX:
					case ELEMENT_MAP_KIND.SPRITE_FACE: {
						this.hasStopAnimation ||= state.stopAnimation;
						const material =
							state.graphicsID === 0
								? this.map.materialTileset
								: this.map.texturesCharacters[state.graphicsID];
						const { width, height } = Manager.GL.getMaterialTextureSize(material);
						const characterRect = new Rectangle();
						if (state.graphicsID !== 0) {
							const picture = Project.current!.pictures.getByID(
								PICTURE_KIND.CHARACTERS,
								state.graphicsID,
							);
							if (picture) {
								const rows = picture.getRows();
								const squareWidth = width / Project.SQUARE_SIZE / picture.getFrames();
								const squareHeight = height / Project.SQUARE_SIZE / rows;
								const frames = picture.getFrames();
								const column = state.stopAnimation
									? state.graphicsIndexX -
										(state.graphicsIndexX % frames) +
										((state.graphicsIndexX + this.map.objectStopAnimationFrame.value) % frames)
									: state.graphicsIndexX;
								pixelOffset =
									state.stopAnimation &&
									state.pixelOffset &&
									!picture.isStopAnimation &&
									column % 2 !== 0
										? 1 / Project.SQUARE_SIZE
										: 0;
								characterRect.x = column * squareWidth;
								const orientation = state.setWithCamera
									? Mathf.mod(state.graphicsIndexY - this.map.camera.getMapOrientation() + 2, 4)
									: state.graphicsIndexY % 4;
								characterRect.y =
									(state.graphicsIndexY -
										(state.graphicsIndexY % 4) +
										orientation +
										(state.stopAnimation && picture.isStopAnimation ? 4 : 0)) *
									squareHeight;
								characterRect.width = squareWidth;
								characterRect.height = squareHeight;
							}
						}
						const sprite = MapElement.Sprite.create(
							state.graphicsKind,
							state.graphicsID === 0 ? (state.rectTileset ?? new Rectangle()) : characterRect,
						);
						const geometrySprite =
							state.graphicsKind === ELEMENT_MAP_KIND.SPRITE_FIX
								? new CustomGeometry()
								: new CustomGeometryFace();
						const localPosition = position.toVector3();
						localPosition.y += pixelOffset;
						sprite.updateGeometry(
							this.map,
							geometrySprite,
							width,
							height,
							position,
							0,
							false,
							localPosition,
						);
						geometrySprite.updateAttributes();
						if (geometrySprite instanceof CustomGeometryFace) {
							const cameraDirection = new THREE.Vector3();
							this.map.camera.getThreeCamera().getWorldDirection(cameraDirection);
							geometrySprite.rotate(
								Math.atan2(cameraDirection.x, cameraDirection.z) + Math.PI,
								MapElement.Base.Y_AXIS,
							);
						}
						mesh = new THREE.Mesh(geometrySprite, this.getObjectMaterial(material, state));
						Manager.GL.applyShadowMaterials(mesh, mesh.material as THREE.Material);
						if (state.graphicsKind === ELEMENT_MAP_KIND.SPRITE_FIX) {
							this.objectsMeshes.push(mesh);
						} else {
							this.objectsSpritesFaceMeshes.push(mesh);
						}
						break;
					}
					case ELEMENT_MAP_KIND.OBJECT3D: {
						const objectData = Project.current!.specialElements.getObject3DByID(state.graphicsID);
						if (
							objectData?.shapeKind === SHAPE_KIND.CUSTOM &&
							objectData.gltfID !== -1 &&
							objectData.pictureID === -1
						) {
							const shape = Project.current!.shapes.getByID(CUSTOM_SHAPE_KIND.GLTF, objectData.gltfID);
							if (shape?.gltfScene) {
								const clone = SkeletonUtils.clone(shape.gltfScene) as THREE.Group;
								const scale = objectData.scale;
								clone.scale.set(
									scale * position.scaleX,
									scale * position.scaleY,
									scale * position.scaleZ,
								);
								const object3D = MapElement.Object3D.create(objectData);
								clone.position.copy(object3D.getLocalPosition(position));
								clone.rotation.set(
									(position.angleX * Math.PI) / 180,
									(position.angleY * Math.PI) / 180,
									(position.angleZ * Math.PI) / 180,
								);
								clone.traverse((child) => {
									if (child instanceof THREE.Mesh) {
										const materials = Array.isArray(child.material)
											? child.material
											: [child.material];
										const objectMaterials = materials.map((source) => {
											const material = this.getObjectMaterial(
												source as THREE.MeshPhongMaterial,
												state,
											)!;
											Manager.GL.applyScreenTone(material);
											return material;
										});
										child.material = Array.isArray(child.material)
											? objectMaterials
											: objectMaterials[0];
										const first = (Array.isArray(child.material) ? child.material[0] : child.material) as
											| THREE.MeshPhongMaterial
											| undefined;
										if (first) {
											const shadows = Manager.GL.createShadowMaterials(first.map, first.opacity, first.alphaMap);
											child.customDepthMaterial = shadows.depth;
											child.customDistanceMaterial = shadows.distance;
										}
										child.receiveShadow = true;
										child.castShadow = true;
										child.renderOrder = 4;
									}
								});
								this.objectsGltfMeshes.push(clone);
								const stopAnimation = state.stopAnimation ? objectData.stopAnimationIndex : -1;
								if (stopAnimation >= 0 && stopAnimation < shape.gltfAnimations.length) {
									const mixer = new THREE.AnimationMixer(clone);
									const action = mixer.clipAction(shape.gltfAnimations[stopAnimation]);
									action.setLoop(THREE.LoopRepeat, Infinity);
									action.play();
									const duration = shape.gltfAnimations[stopAnimation].duration;
									action.time = duration > 0 ? this.gltfAnimationElapsedTime % duration : 0;
									this.objectsGltfMixers.push(mixer);
								}
								this.addObjectLights(clone, state, position.toVector3());
								this.map.scene.add(clone);
								continue;
							}
							break;
						}
						const material = MapElement.Object3D.getObject3DTexture(this.map, state.graphicsID);
						if (material) {
							const geometryObject3D = new CustomGeometry();
							const object3D = MapElement.Object3D.create(
								Project.current!.specialElements.getObject3DByID(state.graphicsID),
							);
							object3D.updateGeometry(geometryObject3D, position, 0);
							geometryObject3D.updateAttributes();
							mesh = new THREE.Mesh(geometryObject3D, this.getObjectMaterial(material, state));
							this.objectsMeshes.push(mesh);
						}
						break;
					}
				}
				if (mesh) {
					Manager.GL.applyShadowMaterials(mesh, mesh.material as THREE.Material);
					mesh.receiveShadow = true;
					mesh.castShadow = true;
					mesh.renderOrder = 4;
					this.addObjectLights(mesh, state, position.toVector3());
					mesh.onBeforeRender = () => this.updateLights();
					this.map.scene.add(mesh);
				} else {
					this.addObjectLights(undefined, state, position.toVector3());
				}
			}
		}
		const previewObjectSquarePosition = this.map.previewObjectSquarePosition;
		if (previewObjectSquarePosition && this.map.getMapPortionByPosition(previewObjectSquarePosition) === this) {
			const vec = previewObjectSquarePosition.toVector3(false);
			const vecA = new THREE.Vector3(vec.x, vec.y, vec.z);
			const vecB = new THREE.Vector3(vec.x + 1, vec.y, vec.z);
			const vecC = new THREE.Vector3(vec.x + 1, vec.y, vec.z + 1);
			const vecD = new THREE.Vector3(vec.x, vec.y, vec.z + 1);
			geometry.pushQuadVertices(vecA, vecB, vecC, vecD);
			geometry.pushQuadIndices(count, previewObjectSquarePosition);
			const coef = MapElement.Base.COEF_TEX / Project.SQUARE_SIZE;
			const texA = new THREE.Vector2();
			const texB = new THREE.Vector2();
			const texC = new THREE.Vector2();
			const texD = new THREE.Vector2();
			CustomGeometry.uvsQuadToTex(texA, texB, texC, texD, coef, coef, 1 - coef, 1 - coef);
			geometry.pushQuadUVs(texA, texB, texC, texD);
		}
		// Object square cursors
		if (!geometry.isEmpty()) {
			geometry.updateAttributes();
			this.objectsMesh = new THREE.Mesh(geometry, Scene.Map.materialObjectSquare);
			this.objectsMesh.receiveShadow = true;
			this.objectsMesh.renderOrder = 0;
			this.objectsMesh.layers.enable(RAYCASTING_LAYER.OBJECTS);
			this.objectsMesh.visible = !this.map.viewEnabled;
			MapPortion.offsetMeshPositionLayer(this.map, this.objectsMesh, 0, 1);
			this.map.scene.add(this.objectsMesh);
		}
	}

	private getObjectMaterial(
		material: THREE.MeshPhongMaterial | null | undefined,
		state: Model.MapObjectState,
	): THREE.MeshPhongMaterial | undefined {
		if (!material) {
			return undefined;
		}
		if (state.opacity.getFixNumberValue() >= 1) {
			return material;
		}
		const clone =
			material instanceof THREE.MeshPhongMaterial &&
			material.map &&
			material.userData.uniforms?.offset &&
			material.userData.uniforms?.repeat &&
			material.userData.uniforms?.enableShadows &&
			material.userData.uniforms?.colorD &&
			material.userData.uniforms?.hovered
				? Manager.GL.cloneMaterial(material)
				: material.clone();
		clone.opacity = state.opacity.getFixNumberValue();
		clone.transparent = true;
		clone.depthWrite = false;
		return clone;
	}

	private addObjectLights(parent: THREE.Object3D | undefined, state: Model.MapObjectState, position: THREE.Vector3) {
		if (!state.lights?.length) {
			return;
		}
		const lights = new THREE.Group();
		lights.position.copy(position);
		lights.rotation.set(
			THREE.MathUtils.degToRad(state.angleX.getFixNumberValue(0)),
			THREE.MathUtils.degToRad(state.angleY.getFixNumberValue(0)),
			THREE.MathUtils.degToRad(state.angleZ.getFixNumberValue(0)),
		);
		lights.scale.set(
			state.scaleX.getFixNumberValue(),
			state.scaleY.getFixNumberValue(),
			state.scaleZ.getFixNumberValue(),
		);
		if (parent) {
			parent.add(lights);
		} else {
			this.map.scene.add(lights);
			this.objectsLightsGroups.push(lights);
		}
		for (const settings of state.lights ?? []) {
			let light: THREE.Light;
			let lightParent: THREE.Object3D = lights;
			switch (settings.kind.getFixNumberValue()) {
				case 1: {
					const spotParent = new THREE.Group();
					const orientationEye = state.setWithCamera
						? state.graphicsIndexY % 4
						: Mathf.mod(state.graphicsIndexY + this.map.camera.getMapOrientation() - 2, 4);
					spotParent.rotation.y = THREE.MathUtils.degToRad(
						settings.followOrientation.getFixNumberValue() === 1 ? [0, 270, 180, 90][orientationEye] : 0,
					);
					lights.add(spotParent);
					const spot = new THREE.SpotLight(
						settings.color.value as string,
						settings.intensity.getFixNumberValue(),
						settings.distance.getFixNumberValue(),
						THREE.MathUtils.degToRad(settings.angle.getFixNumberValue()),
						settings.penumbra.getFixNumberValue(),
						settings.decay.getFixNumberValue(),
					);
					spot.target.position.set(
						settings.targetX.getFixNumberValue() / Project.SQUARE_SIZE,
						settings.targetY.getFixNumberValue() / Project.SQUARE_SIZE,
						settings.targetZ.getFixNumberValue() / Project.SQUARE_SIZE,
					);
					spotParent.add(spot.target);
					light = spot;
					lightParent = spotParent;
					break;
				}
				case 2: {
					const directional = new THREE.DirectionalLight(
						settings.color.value as string,
						settings.intensity.getFixNumberValue(),
					);
					directional.target.position.set(0, 0, -1);
					(parent ?? lights).add(directional.target);
					light = directional;
					break;
				}
				case 3:
					light = new THREE.HemisphereLight(
						settings.color.value as string,
						settings.groundColor.value as string,
						settings.intensity.getFixNumberValue(),
					);
					break;
				default: {
					light = new THREE.PointLight(
						settings.color.value as string,
						settings.intensity.getFixNumberValue(),
						settings.distance.getFixNumberValue(),
						settings.decay.getFixNumberValue(),
					);
					if (settings.followOrientation.getFixNumberValue() === 1) {
						const pointParent = new THREE.Group();
						const orientationEye = state.setWithCamera
							? state.graphicsIndexY % 4
							: Mathf.mod(state.graphicsIndexY + this.map.camera.getMapOrientation() - 2, 4);
						pointParent.rotation.y = THREE.MathUtils.degToRad([0, 270, 180, 90][orientationEye]);
						lights.add(pointParent);
						lightParent = pointParent;
					}
					break;
				}
			}
			if (
				light instanceof THREE.PointLight ||
				light instanceof THREE.SpotLight ||
				light instanceof THREE.DirectionalLight
			) {
				light.userData.isObjectLight = true;
				light.userData.castShadow = settings.castShadow.getFixNumberValue() === 1;
				light.castShadow = this.map.model.objectLightsShadows && light.userData.castShadow;
				if (light instanceof THREE.PointLight || light instanceof THREE.SpotLight) {
					const shadowMapSize = ShadowTint.getLightShadowMapSize(light);
					light.shadow.mapSize.set(shadowMapSize, shadowMapSize);
				}
				if (light instanceof THREE.PointLight || light instanceof THREE.SpotLight) {
					light.shadow.camera.near = 0.01;
					light.shadow.camera.updateProjectionMatrix();
					// No depth bias (it opens a gap for point lights); a small normal offset prevents acne
					light.shadow.bias = 0;
					light.shadow.normalBias = 0.1;
				}
			}
			light.position.set(
				settings.x.getFixNumberValue() / Project.SQUARE_SIZE,
				settings.y.getFixNumberValue() / Project.SQUARE_SIZE,
				settings.z.getFixNumberValue() / Project.SQUARE_SIZE,
			);
			lightParent.add(light);
			this.animatedLights.push({ light, settings });
		}
	}

	private disposeMesh(mesh: THREE.Object3D | null | undefined) {
		if (mesh) {
			this.map.scene.remove(mesh);
			(mesh as THREE.Mesh).geometry?.dispose();
		}
	}

	updateLights() {
		const lightsElapsedTime = performance.now() - this.lightsStartTime;
		for (const { light, settings } of this.animatedLights) {
			light.intensity = getMapObjectLightIntensity(settings, lightsElapsedTime);
		}
		if (this.objectsGltfMixers.length > 0) {
			this.gltfAnimationTimer.update();
			const delta = this.gltfAnimationTimer.getDelta();
			for (const mixer of this.objectsGltfMixers) {
				mixer.update(delta);
			}
			this.gltfAnimationElapsedTime += delta;
		}
	}

	private disposeObjectLights() {
		for (const { light } of this.animatedLights) {
			if (
				light instanceof THREE.PointLight ||
				light instanceof THREE.SpotLight ||
				light instanceof THREE.DirectionalLight
			) {
				light.shadow.dispose();
			}
		}
	}

	updateFaceSprites(angle: number) {
		for (const mesh of this.spritesFaceMeshes) {
			if (mesh) {
				(mesh.geometry as CustomGeometryFace).rotate(angle, MapElement.Base.Y_AXIS);
			}
		}
		for (const mesh of this.objectsSpritesFaceMeshes) {
			if (mesh) {
				(mesh.geometry as CustomGeometryFace).rotate(angle, MapElement.Base.Y_AXIS);
			}
		}
	}

	updatePositionLayers() {
		for (let i = 0; i < 2; i++) {
			const meshes = this.floorsMeshes[i];
			for (let j = 0, l = meshes.length; j < l; j++) {
				const mesh = meshes[j];
				if (mesh) {
					MapPortion.offsetMeshPositionLayer(this.map, mesh, i, j);
				}
			}
			for (const list of this.autotilesList) {
				if (list) {
					for (const autotiles of list) {
						const meshes = autotiles.meshes[i];
						for (let j = 0, l = meshes.length; j < l; j++) {
							const mesh = meshes[j];
							if (mesh) {
								MapPortion.offsetMeshPositionLayer(this.map, mesh, i, j);
							}
						}
					}
				}
			}
		}
		if (this.objectsMesh) {
			MapPortion.offsetMeshPositionLayer(this.map, this.objectsMesh, 0, 1);
		}
	}

	cleanAll() {
		this.previewBoxes = [];
		this.removePreviewBoxesMesh();
		for (let i = 0; i < 2; i++) {
			for (const mesh of this.floorsMeshes[i]) {
				this.disposeMesh(mesh);
			}
			for (const mesh of this.spritesFixMeshes[i]) {
				this.disposeMesh(mesh);
			}
		}
		this.floorsMeshes = [[], []];
		this.spritesFixMeshes = [[], []];
		for (const mesh of this.spritesFaceMeshes) {
			this.disposeMesh(mesh);
		}
		this.spritesFaceMeshes = [];
		for (const list of this.autotilesList) {
			if (list) {
				for (const autotiles of list) {
					for (let i = 0; i < 2; i++) {
						for (const mesh of autotiles.meshes[i]) {
							this.disposeMesh(mesh);
						}
					}
				}
			}
		}
		this.autotilesList = [];
		for (const walls of this.wallsMeshes) {
			this.disposeMesh(walls);
		}
		this.wallsMeshes = [];
		for (const [, mountains] of this.mountainsList) {
			this.disposeMesh(mountains.mesh);
		}
		this.mountainsList = new Map();
		for (const objects of this.objects3DMeshes) {
			this.disposeMesh(objects);
		}
		this.objects3DMeshes = [];
		if (this.objectsMesh !== null) {
			this.map.scene.remove(this.objectsMesh);
			this.objectsMesh.geometry.dispose();
			this.objectsMesh = null;
		}
		for (const mesh of this.objectsMeshes) {
			this.map.scene.remove(mesh);
			mesh.geometry.dispose();
		}
		for (const mesh of this.objectsGltfMeshes) {
			this.map.scene.remove(mesh);
		}
		for (const mixer of this.objectsGltfMixers) {
			mixer.stopAllAction();
		}
		for (const mesh of this.objectsSpritesFaceMeshes) {
			this.map.scene.remove(mesh);
			mesh.geometry.dispose();
		}
		for (const lights of this.objectsLightsGroups) {
			this.map.scene.remove(lights);
		}
		this.disposeObjectLights();
		this.objectsLightsGroups = [];
		this.animatedLights = [];
	}
}

export { MapPortion };
