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
import { BINDING, ELEMENT_MAP_KIND, JSONType, Mathf, PICTURE_KIND } from '../common';
import { CustomGeometry } from '../core/CustomGeometry';
import { CustomGeometryFace } from '../core/CustomGeometryFace';
import { Position } from '../core/Position';
import { Project } from '../core/Project';
import { Rectangle } from '../core/Rectangle';
import { BindingType } from '../core/Serializable';
import { Manager, MapElement, Scene } from '../Editor';
import { Base } from './Base';

const { t } = i18next;
class Sprite extends Base {
	public static readonly MODEL = [
		new THREE.Vector3(-0.5, 1.0, 0.0),
		new THREE.Vector3(0.5, 1.0, 0.0),
		new THREE.Vector3(0.5, 0.0, 0.0),
		new THREE.Vector3(-0.5, 0.0, 0.0),
	];

	public texture!: Rectangle;

	public static readonly bindings: BindingType[] = [['kind', 'k', undefined, BINDING.NUMBER]];

	static getBindings(additionnalBinding: BindingType[]) {
		return [...Sprite.bindings, ...additionnalBinding];
	}

	static fromJSON(json: JSONType): Sprite {
		const sprite = new Sprite();
		if (json) {
			sprite.read(json);
		}
		return sprite;
	}

	static create(
		kind: ELEMENT_MAP_KIND,
		texture: Rectangle,
		front = true,
		xOffset = 0,
		yOffset = 0,
		zOffset = 0,
	): Sprite {
		const sprite = new Sprite();
		sprite.kind = kind;
		sprite.texture = texture;
		sprite.front = front;
		sprite.xOffset = xOffset;
		sprite.yOffset = yOffset;
		sprite.zOffset = zOffset;
		return sprite;
	}

	static addStaticSpriteToGeometry(
		geometry: CustomGeometry,
		vecA: THREE.Vector3,
		vecB: THREE.Vector3,
		vecC: THREE.Vector3,
		vecD: THREE.Vector3,
		texA: THREE.Vector2,
		texB: THREE.Vector2,
		texC: THREE.Vector2,
		texD: THREE.Vector2,
		count: number,
		position: Position,
	): number {
		geometry.pushQuadVertices(vecA, vecB, vecC, vecD);
		geometry.pushQuadIndices(count, position);
		geometry.pushQuadUVs(texA, texB, texC, texD);
		return count + 4;
	}

	static getCharacterTexture(map: Scene.Map, id: number): THREE.MeshPhongMaterial | null {
		return map.texturesCharacters[id] || null;
	}

	static async loadCharacterTexture(map: Scene.Map | null, id: number): Promise<THREE.MeshPhongMaterial> {
		let textureCharacter = map ? map.texturesCharacters[id] : null;
		if (!textureCharacter) {
			const picture = Project.current!.pictures.getByID(PICTURE_KIND.CHARACTERS, id);
			if (picture) {
				const path = await picture.getPathOrBase64();
				textureCharacter = path ? await Manager.GL.loadTexture(path) : Manager.GL.loadTextureEmpty();
			} else {
				textureCharacter = Manager.GL.loadTextureEmpty();
			}
			map!.texturesCharacters[id] = textureCharacter;
		}
		return textureCharacter;
	}

	equals(mapElement: MapElement.Base) {
		if (mapElement.kind === this.kind) {
			const floor = mapElement as MapElement.Floor;
			return floor.texture.equals(this.texture);
		} else {
			return false;
		}
	}

	toString(): string {
		let type = '';
		switch (this.kind) {
			case ELEMENT_MAP_KIND.SPRITE_FACE:
				type = t('face.sprite');
				break;
			case ELEMENT_MAP_KIND.SPRITE_FIX:
				type = t('fix.sprite');
				break;
			case ELEMENT_MAP_KIND.SPRITE_DOUBLE:
				type = t('double.sprite');
				break;
			case ELEMENT_MAP_KIND.SPRITE_QUADRA:
				type = t('quadra.sprite');
				break;
		}
		return `${type} ${this.texture.toString()}`;
	}

	getLayerSign(): number {
		return this.kind !== ELEMENT_MAP_KIND.SPRITE_FACE && !this.front ? -1 : 1;
	}

	getVectors(
		map: Scene.Map,
		vecA: THREE.Vector3,
		vecB: THREE.Vector3,
		vecC: THREE.Vector3,
		vecD: THREE.Vector3,
		pos: THREE.Vector3,
		position: Position,
		size: THREE.Vector3,
	) {
		// Apply an offset according to layer position
		const zPlus = this.getLayerSign() * position.layer * map.camera.getYOffsetDepth();
		pos.setX(this.xOffset);
		pos.setY(this.yOffset);
		pos.setZ(this.zOffset + zPlus);
		vecA.multiply(size);
		vecB.multiply(size);
		vecC.multiply(size);
		vecD.multiply(size);
		vecA.add(pos);
		vecB.add(pos);
		vecC.add(pos);
		vecD.add(pos);
	}

	pushLayerDir(
		geometry: CustomGeometry,
		layerDir: THREE.Vector3,
		angleY: number,
		position: Position,
		layerDepth: number,
	) {
		if (position.layer === 0) {
			return;
		}
		const dir = layerDir.clone();
		if (angleY !== 0) {
			dir.applyAxisAngle(Sprite.Y_AXIS, Mathf.degreesToRadians(angleY));
		}
		geometry.pushLayerDir(dir.applyEuler(position.toRotationEuler()), 4, layerDepth);
	}

	updateGeometry(
		map: Scene.Map,
		geometry: CustomGeometry | CustomGeometryFace,
		width: number,
		height: number,
		position: Position,
		count: number,
		tileset: boolean,
		localPosition: THREE.Vector3 | null,
	): number {
		const vecA = Sprite.MODEL[0].clone();
		const vecB = Sprite.MODEL[1].clone();
		const vecC = Sprite.MODEL[2].clone();
		const vecD = Sprite.MODEL[3].clone();
		const center = new THREE.Vector3();
		const pos = new THREE.Vector3();
		const size = new THREE.Vector3(
			this.texture.width * position.scaleX,
			this.texture.height * position.scaleY,
			1.0,
		);

		// For static sprites
		this.getVectors(map, vecA, vecB, vecC, vecD, pos, position, size);
		const layerDepth = map.camera.getYOffsetDepth();
		const layerDir = new THREE.Vector3(0, 0, this.getLayerSign() * position.layer);
		if (localPosition !== null) {
			vecA.add(localPosition);
			vecB.add(localPosition);
			vecC.add(localPosition);
			vecD.add(localPosition);
			center.add(localPosition);
			pos.add(localPosition);
		} else {
			localPosition = tileset ? position.toVector3() : new THREE.Vector3();
		}

		// Getting UV coordinates
		let x = (this.texture.x * Project.SQUARE_SIZE) / width;
		let y = (this.texture.y * Project.SQUARE_SIZE) / height;
		let w = (this.texture.width * Project.SQUARE_SIZE) / width;
		let h = (this.texture.height * Project.SQUARE_SIZE) / height;
		const coefX = Base.COEF_TEX / width;
		const coefY = Base.COEF_TEX / height;
		x += coefX;
		y += coefY;
		w -= coefX * 2;
		h -= coefY * 2;
		const texA = new THREE.Vector2();
		const texB = new THREE.Vector2();
		const texC = new THREE.Vector2();
		const texD = new THREE.Vector2();
		CustomGeometry.uvsQuadToTex(texA, texB, texC, texD, x, y, w, h);

		if (geometry instanceof CustomGeometryFace) {
			// Face sprite
			const p = new THREE.Vector3(pos.x, localPosition!.y + this.yOffset, pos.z);
			const c = new THREE.Vector3(center.x, localPosition!.y + this.yOffset, center.z);
			const vecFaceA = Sprite.MODEL[0].clone().multiply(size).add(p);
			const vecFaceB = Sprite.MODEL[1].clone().multiply(size).add(p);
			const vecFaceC = Sprite.MODEL[2].clone().multiply(size).add(p);
			const vecFaceD = Sprite.MODEL[3].clone().multiply(size).add(p);
			const rotation = position.toRotationEuler();
			rotation.y = 0;
			Base.rotateQuadEuler(vecFaceA, vecFaceB, vecFaceC, vecFaceD, c, rotation);
			geometry.pushQuadVerticesFace(vecFaceA, vecFaceB, vecFaceC, vecFaceD, c);
			if (position.layer !== 0) {
				geometry.pushLayerDir(layerDir.clone().applyEuler(rotation), 4, layerDepth);
			}
			geometry.pushQuadIndices(count, position);
			geometry.pushQuadUVs(texA, texB, texC, texD);
			count = count + 4;
		} else {
			// Simple sprite
			center.setX(center.x + this.xOffset);
			center.setZ(center.z + this.zOffset);
			const vecSimpleA = vecA.clone();
			const vecSimpleB = vecB.clone();
			const vecSimpleC = vecC.clone();
			const vecSimpleD = vecD.clone();
			Base.rotateQuadEuler(vecSimpleA, vecSimpleB, vecSimpleC, vecSimpleD, center, position.toRotationEuler());
			count = Sprite.addStaticSpriteToGeometry(
				geometry,
				vecSimpleA,
				vecSimpleB,
				vecSimpleC,
				vecSimpleD,
				texA,
				texB,
				texC,
				texD,
				count,
				position,
			);
			this.pushLayerDir(geometry, layerDir, 0, position, layerDepth);
		}

		// Double sprite
		if (this.kind === ELEMENT_MAP_KIND.SPRITE_DOUBLE || this.kind === ELEMENT_MAP_KIND.SPRITE_QUADRA) {
			const vecDoubleA = vecA.clone();
			const vecDoubleB = vecB.clone();
			const vecDoubleC = vecC.clone();
			const vecDoubleD = vecD.clone();
			Base.rotateQuad(vecDoubleA, vecDoubleB, vecDoubleC, vecDoubleD, center, 90, Sprite.Y_AXIS);
			Base.rotateQuadEuler(vecDoubleA, vecDoubleB, vecDoubleC, vecDoubleD, center, position.toRotationEuler());
			count = Sprite.addStaticSpriteToGeometry(
				geometry,
				vecDoubleA,
				vecDoubleB,
				vecDoubleC,
				vecDoubleD,
				texA,
				texB,
				texC,
				texD,
				count,
				position,
			);
			this.pushLayerDir(geometry, layerDir, 90, position, layerDepth);

			// Quadra sprite
			if (this.kind === ELEMENT_MAP_KIND.SPRITE_QUADRA) {
				const vecQuadra1A = vecA.clone();
				const vecQuadra1B = vecB.clone();
				const vecQuadra1C = vecC.clone();
				const vecQuadra1D = vecD.clone();
				const vecQuadra2A = vecA.clone();
				const vecQuadra2B = vecB.clone();
				const vecQuadra2C = vecC.clone();
				const vecQuadra2D = vecD.clone();
				Base.rotateQuad(vecQuadra1A, vecQuadra1B, vecQuadra1C, vecQuadra1D, center, 45, Sprite.Y_AXIS);
				Base.rotateQuadEuler(
					vecQuadra1A,
					vecQuadra1B,
					vecQuadra1C,
					vecQuadra1D,
					center,
					position.toRotationEuler(),
				);
				Base.rotateQuad(vecQuadra2A, vecQuadra2B, vecQuadra2C, vecQuadra2D, center, -45, Sprite.Y_AXIS);
				Base.rotateQuadEuler(
					vecQuadra2A,
					vecQuadra2B,
					vecQuadra2C,
					vecQuadra2D,
					center,
					position.toRotationEuler(),
				);
				count = Sprite.addStaticSpriteToGeometry(
					geometry,
					vecQuadra1A,
					vecQuadra1B,
					vecQuadra1C,
					vecQuadra1D,
					texA,
					texB,
					texC,
					texD,
					count,
					position,
				);
				this.pushLayerDir(geometry, layerDir, 45, position, layerDepth);
				count = Sprite.addStaticSpriteToGeometry(
					geometry,
					vecQuadra2A,
					vecQuadra2B,
					vecQuadra2C,
					vecQuadra2D,
					texA,
					texB,
					texC,
					texD,
					count,
					position,
				);
				this.pushLayerDir(geometry, layerDir, -45, position, layerDepth);
			}
		}
		return count;
	}

	createGeometry(
		map: Scene.Map,
		width: number,
		height: number,
		tileset: boolean,
		position: Position,
		localPosition: THREE.Vector3 | null = null,
	): [CustomGeometry, number] {
		const geometry = new CustomGeometry();
		const count = this.updateGeometry(map, geometry, width, height, position, 0, tileset, localPosition);
		geometry.updateAttributes();
		return [geometry, count];
	}

	read(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.read(json, Sprite.getBindings(additionnalBinding));
		this.texture = new Rectangle();
		if (json.t != null) {
			this.texture.read(json.t as number[]);
		}
	}

	write(json: JSONType, additionnalBinding: BindingType[] = []) {
		super.write(json, Sprite.getBindings(additionnalBinding));
		json.t = [];
		this.texture.write(json.t as number[], true);
	}
}

export { Sprite };
