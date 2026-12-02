/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import * as THREE from 'three';
import { CustomGeometry } from './CustomGeometry';

class CustomGeometryFace extends CustomGeometry {
	public _size: number[] = [];
	public _center: number[] = [];
	public centerPoints: number[] = [];
	public currentAngle: number = 0;

	pushQuadVerticesFace(
		vecA: THREE.Vector3,
		vecB: THREE.Vector3,
		vecC: THREE.Vector3,
		vecD: THREE.Vector3,
		center: THREE.Vector3,
	) {
		this._vertices.push(vecA.x, vecA.y, vecA.z);
		this._vertices.push(vecB.x, vecB.y, vecB.z);
		this._vertices.push(vecC.x, vecC.y, vecC.z);
		this._vertices.push(vecD.x, vecD.y, vecD.z);
		this._center.push(center.x, center.y, center.z);
	}

	rotate(angle: number, axis: THREE.Vector3, scaled?: THREE.Vector3) {
		const a = angle - this.currentAngle;
		if (a === 0) {
			return;
		}
		this.currentAngle = angle;
		const vertices = this.getVertices();
		const vertex = new THREE.Vector3();
		const center = new THREE.Vector3();
		if (scaled) {
			scaled = new THREE.Vector3(scaled.x || 1, scaled.y || 1, scaled.z || 1);
		}
		let ic = 0;
		for (let i = 0, l = vertices.length; i < l; i += 3) {
			ic = Math.floor(i / 12) * 3;
			vertex.set(vertices[i], vertices[i + 1], vertices[i + 2]);
			center.set(this.centerPoints[ic], this.centerPoints[ic + 1], this.centerPoints[ic + 2]);
			if (scaled) {
				vertex.multiply(scaled);
				center.multiply(scaled);
			}
			CustomGeometry.rotateVertex(vertex, center, a, axis, false);
			if (scaled) {
				vertex.divide(scaled);
				center.divide(scaled);
			}
			this._vertices.push(vertex.x, vertex.y, vertex.z);
		}
		this.setAttribute('position', new THREE.Float32BufferAttribute(this._vertices, 3));
		this._vertices = [];
		const dirs = this.layerDirs;
		if (dirs) {
			for (let i = 0, l = dirs.length; i < l; i += 3) {
				vertex.set(dirs[i], dirs[i + 1], dirs[i + 2]).applyAxisAngle(axis, a);
				dirs[i] = vertex.x;
				dirs[i + 1] = vertex.y;
				dirs[i + 2] = vertex.z;
			}
		}
		this.computeVertexNormals();
	}

	updateAttributes() {
		this.flushLayerDirs();
		this.setAttribute('position', new THREE.Float32BufferAttribute(this._vertices, 3));
		this._vertices = [];
		this.setIndex(this._indices);
		this._indices = [];
		this.centerPoints = this._center;
		this._center = [];
		this.updateUVs();
		this.computeVertexNormals();
	}
}

export { CustomGeometryFace };
