/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import * as THREE from 'three';
import { Mathf } from '../common';
import { Position } from './Position';

class CustomGeometry extends THREE.BufferGeometry {
	public _vertices: number[] = [];
	public _indices: number[] = [];
	public _uvs: number[] = [];
	public facePositions: string[] = [];
	public _layerDirs: number[] = [];
	public layerDirs: Float32Array | null = null;
	public layerDepth = 0;

	static uvsQuadToTex(
		texA: THREE.Vector2,
		texB: THREE.Vector2,
		texC: THREE.Vector2,
		texD: THREE.Vector2,
		x: number,
		y: number,
		w: number,
		h: number,
	) {
		texA.set(x, y);
		texB.set(x + w, y);
		texC.set(x + w, y + h);
		texD.set(x, y + h);
	}

	static rotateVertex(
		vec: THREE.Vector3,
		center: THREE.Vector3,
		angle: number,
		axis: THREE.Vector3,
		isDegree: boolean = true,
	) {
		vec.sub(center);
		vec.applyAxisAngle(axis, isDegree ? Mathf.degreesToRadians(angle) : angle);
		vec.add(center);
	}

	static rotateVertexEuler(vec: THREE.Vector3, center: THREE.Vector3, euler: THREE.Euler) {
		vec.sub(center);
		vec.applyEuler(euler);
		vec.add(center);
	}

	isEmpty(): boolean {
		return this._vertices.length === 0;
	}

	getVerticesVectors(): THREE.Vector3[] {
		const vertices = [];
		const array = this.getVertices();
		for (let i = 0, l = array.length; i < l; i += 3) {
			vertices.push(new THREE.Vector3(array[i], array[i + 1], array[i + 2]));
		}
		return vertices;
	}

	getVertices(): ArrayLike<number> {
		return this.getAttribute('position')?.array || [];
	}

	getIndices(): ArrayLike<number> {
		const index = this.getIndex();
		return index === null ? [] : index.array;
	}

	getUVs(): ArrayLike<number> {
		return this.getAttribute('uv').array;
	}

	getNormals(): ArrayLike<number> {
		return this.getAttribute('normal').array;
	}

	rotateA(angle: number, axis: THREE.Vector3, center: THREE.Vector3) {
		const vertices = this.getVertices();
		const vertex = new THREE.Vector3();
		for (let i = 0, l = vertices.length; i < l; i += 3) {
			vertex.set(vertices[i], vertices[i + 1], vertices[i + 2]);
			CustomGeometry.rotateVertex(vertex, center, angle, axis);
			this._vertices.push(vertex.x, vertex.y, vertex.z);
		}
		this.setAttribute('position', new THREE.Float32BufferAttribute(this._vertices, 3));
		this._vertices = [];
	}

	pushTriangleVertices(vecA: THREE.Vector3, vecB: THREE.Vector3, vecC: THREE.Vector3) {
		this._vertices.push(vecA.x, vecA.y, vecA.z);
		this._vertices.push(vecB.x, vecB.y, vecB.z);
		this._vertices.push(vecC.x, vecC.y, vecC.z);
	}

	pushTriangleIndices(count: number, position: Position) {
		this._indices.push(count, count + 1, count + 2);
		this.facePositions.push(position.toKey());
	}

	pushTriangleUVs(texA: THREE.Vector2, texB: THREE.Vector2, texC: THREE.Vector2) {
		this._uvs.push(texA.x, texA.y);
		this._uvs.push(texB.x, texB.y);
		this._uvs.push(texC.x, texC.y);
	}

	pushQuadVertices(vecA: THREE.Vector3, vecB: THREE.Vector3, vecC: THREE.Vector3, vecD: THREE.Vector3) {
		this._vertices.push(vecA.x, vecA.y, vecA.z);
		this._vertices.push(vecB.x, vecB.y, vecB.z);
		this._vertices.push(vecC.x, vecC.y, vecC.z);
		this._vertices.push(vecD.x, vecD.y, vecD.z);
	}

	pushQuadIndices(count: number, position?: Position) {
		this._indices.push(count, count + 1, count + 2);
		this._indices.push(count, count + 2, count + 3);
		if (position) {
			const key = position.toKey();
			this.facePositions.push(key, key);
		}
	}

	pushQuadUVs(texA: THREE.Vector2, texB: THREE.Vector2, texC: THREE.Vector2, texD: THREE.Vector2) {
		this._uvs.push(texA.x, texA.y);
		this._uvs.push(texB.x, texB.y);
		this._uvs.push(texC.x, texC.y);
		this._uvs.push(texD.x, texD.y);
	}

	pushLayerDir(dir: THREE.Vector3, vertexCount: number, depth: number) {
		const start = this._vertices.length - vertexCount * 3;
		for (let i = this._layerDirs.length; i < start; i++) {
			this._layerDirs.push(0);
		}
		for (let i = 0; i < vertexCount; i++) {
			this._layerDirs.push(dir.x, dir.y, dir.z);
		}
		this.layerDepth = depth;
	}

	flushLayerDirs() {
		if (this._layerDirs.length > 0) {
			for (let i = this._layerDirs.length, l = this._vertices.length; i < l; i++) {
				this._layerDirs.push(0);
			}
			this.layerDirs = new Float32Array(this._layerDirs);
		} else {
			this.layerDirs = null;
		}
		this._layerDirs = [];
	}

	setLayerDepth(depth: number): boolean {
		const delta = depth - this.layerDepth;
		this.layerDepth = depth;
		const dirs = this.layerDirs;
		const attribute = this.getAttribute('position');
		if (delta === 0 || !dirs || !attribute) {
			return false;
		}
		const array = attribute.array;
		for (let i = 0, l = Math.min(array.length, dirs.length); i < l; i++) {
			array[i] += delta * dirs[i];
		}
		attribute.needsUpdate = true;
		this.boundingBox = null;
		this.boundingSphere = null;
		return true;
	}

	updateUVs() {
		this.setAttribute('uv', new THREE.Float32BufferAttribute(this._uvs, 2));
		this._uvs = [];
	}

	updateAttributes() {
		this.flushLayerDirs();
		this.setAttribute('position', new THREE.Float32BufferAttribute(this._vertices, 3));
		this._vertices = [];
		this.setIndex(this._indices);
		this._indices = [];
		this.updateUVs();
		this.computeVertexNormals();
	}
}

export { CustomGeometry };
