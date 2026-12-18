/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import * as THREE from 'three';
import { Constants, Mathf, Utils } from '../common';
import { Manager, MapElement, Model, Scene } from '../Editor';
import { Inputs } from '../managers';
import { ShadowTint } from '../managers/ShadowTint';
import { Project } from './Project';

class Camera {
	public static MIN_ZOOM = 20 / Constants.BASE_SQUARE_SIZE;
	public static MAX_ZOOM = 45000 / Constants.BASE_SQUARE_SIZE;
	public static readonly SUN_FORWARD = new THREE.Vector3();
	public static readonly SUN_RIGHT = new THREE.Vector3();
	public static readonly SUN_UP = new THREE.Vector3();
	private static readonly _sunOffset = new THREE.Vector3();
	private static _snapTarget = new THREE.Vector3();
	private static readonly MIN_VIEW_DISTANCE_SQ = 1e-6;
	private static readonly _lookTarget = new THREE.Vector3();

	public perspectiveCamera: THREE.PerspectiveCamera;
	public orthographicCamera: THREE.OrthographicCamera | null = null;
	public isPerspective: boolean = true;
	public targetPosition: THREE.Vector3;
	public targetOffset: THREE.Vector3 = new THREE.Vector3();
	public distance: number;
	private _stableD: number = 0;
	private _effectiveTarget: THREE.Vector3 = new THREE.Vector3();
	public horizontalAngle: number;
	public verticalAngle: number;
	public fov: number = 45;
	public near: number = 0.1;
	public far: number = 100000;
	public canvasWidth: number = 1280;
	public canvasHeight: number = 720;
	public defaultCameraPosition: THREE.Vector3;
	public tag?: Model.TreeMapTag;

	constructor(tag?: Model.TreeMapTag, isDetection = false) {
		this.tag = tag;
		this.perspectiveCamera = new THREE.PerspectiveCamera(this.fov, 1, this.near, this.far);
		this.distance = Utils.defaultValue(
			tag?.cameraDistance,
			(isDetection ? 400 : 1600) / Constants.BASE_SQUARE_SIZE,
		);
		this.horizontalAngle = Utils.defaultValue(tag?.cameraHorizontalAngle, isDetection ? -125 : -90);
		this.verticalAngle = Utils.defaultValue(tag?.cameraVerticalAngle, 55);
		this.targetPosition =
			tag && tag.cursorPosition ? tag.cursorPosition.toVector3() : new THREE.Vector3(0.5, 0, 0.5);
		this.update();
		this.defaultCameraPosition = this.getThreeCamera().position.clone();
	}

	zoomIn(coef: number, updateTag = true) {
		this.distance = Math.max(Camera.MIN_ZOOM, this.distance - this.getZoom(coef));
		if (updateTag && this.tag) {
			this.tag.cameraDistance = this.distance;
		}
	}

	zoomOut(coef: number, updateTag = true) {
		this.distance = Math.min(Camera.MAX_ZOOM, this.distance + this.getZoom(coef));
		if (updateTag && this.tag) {
			this.tag.cameraDistance = this.distance;
		}
	}

	getZoom(coef: number): number {
		return ((50 / Constants.BASE_SQUARE_SIZE + this.distance) * coef) / (Constants.BASE_SQUARE_SIZE / 4);
	}

	getDistance(): number {
		return this.distance * Math.sin((this.verticalAngle * Math.PI) / 180.0);
	}

	getHeight(): number {
		return this.distance * Math.cos((this.verticalAngle * Math.PI) / 180.0);
	}

	getThreeCamera(): THREE.Camera {
		if (!this.isPerspective) {
			if (!this.orthographicCamera) {
				this.orthographicCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -this.far, this.far);
			}
			return this.orthographicCamera;
		}
		return this.perspectiveCamera;
	}

	getEffectiveTarget(): THREE.Vector3 {
		return this._effectiveTarget.copy(this.targetPosition).add(this.targetOffset);
	}

	getPositionFromAngles(): THREE.Vector3 {
		const distance = this.getDistance();
		const target = this.getEffectiveTarget();
		return new THREE.Vector3(
			target.x - distance * Math.cos((this.horizontalAngle * Math.PI) / 180.0),
			target.y + this.getHeight(),
			target.z - distance * Math.sin((this.horizontalAngle * Math.PI) / 180.0),
		);
	}

	updateTargetOffset(position: THREE.Vector3) {
		this.targetOffset.add(position.clone().sub(this.getPositionFromAngles()));
	}

	applyProjection() {
		if (this.isPerspective) {
			this.perspectiveCamera.fov = this.fov;
			this.perspectiveCamera.near = this.near;
			this.perspectiveCamera.far = this.far;
			this.perspectiveCamera.updateProjectionMatrix();
		}
	}

	getYOffsetDepth() {
		return 0.05 * Math.min((this.distance / 50) ** 2, 1);
	}

	getUp() {
		return this.verticalAngle < 90;
	}

	getMapOrientation(): number {
		return Mathf.mod(Math.round(this.horizontalAngle / 90) - 1, 4);
	}

	getFront(direction: THREE.Vector3, angle: number) {
		const planeDirection = new THREE.Vector3(0, 0, 1);
		const m = new THREE.Matrix4();
		m.makeRotationAxis(MapElement.Sprite.Y_AXIS, Mathf.degreesToRadians(angle));
		planeDirection.applyMatrix4(m);
		return direction.dot(planeDirection) < 0;
	}

	updateCameraPosition() {
		const distance = this.getDistance();
		const camera = this.getThreeCamera();
		const target = this.getEffectiveTarget();
		camera.position.x = target.x - distance * Math.cos((this.horizontalAngle * Math.PI) / 180.0);
		camera.position.y = target.y + this.getHeight();
		camera.position.z = target.z - distance * Math.sin((this.horizontalAngle * Math.PI) / 180.0);
		if (!this.isPerspective && this.orthographicCamera) {
			const x = this.canvasWidth * (distance / 1000);
			const y = this.canvasHeight * (distance / 1000);
			const farRaw = this.far * Constants.BASE_SQUARE_SIZE;
			this.orthographicCamera.left = -x;
			this.orthographicCamera.right = x;
			this.orthographicCamera.top = y;
			this.orthographicCamera.bottom = -y;
			this.orthographicCamera.near = -farRaw;
			this.orthographicCamera.far = farRaw;
			this.orthographicCamera.updateProjectionMatrix();
		}
	}

	updateView() {
		const camera = this.getThreeCamera();
		const target = this.getEffectiveTarget();
		if (camera.position.distanceToSquared(target) < Camera.MIN_VIEW_DISTANCE_SQ) {
			const h = (this.horizontalAngle * Math.PI) / 180.0;
			const v = (this.verticalAngle * Math.PI) / 180.0;
			Camera._lookTarget
				.set(Math.sin(v) * Math.cos(h), -Math.cos(v), Math.sin(v) * Math.sin(h))
				.add(camera.position);
			camera.lookAt(Camera._lookTarget);
		} else {
			camera.lookAt(target);
		}
	}

	update(map?: Scene.Map) {
		// Update position
		this.updateCameraPosition();

		// Update view
		this.updateView();

		// Update light
		if (map && map.sunLight) {
			Camera._sunOffset.set(
				map.model.sunlightX,
				map.model.sunlightY + map.model.sunlightYPlus / Project.SQUARE_SIZE,
				map.model.sunlightZ,
			);
			if (Camera._sunOffset.lengthSq() === 0) Camera._sunOffset.set(-10, 17.5, 10);
			Camera.SUN_FORWARD.copy(Camera._sunOffset).negate().normalize();
			Camera.SUN_RIGHT.set(-Camera.SUN_FORWARD.z, 0, Camera.SUN_FORWARD.x);
			if (Camera.SUN_RIGHT.lengthSq() === 0) Camera.SUN_RIGHT.set(1, 0, 0);
			Camera.SUN_RIGHT.normalize();
			Camera.SUN_UP.crossVectors(Camera.SUN_RIGHT, Camera.SUN_FORWARD).normalize();
			// Advanced shadows: a bigger shadow map covers a wider area at the same sharpness
			const d = Math.max(this.distance * (ShadowTint.advanced ? 5.0 : 3.0), 10);
			const far = Math.max(d * 2, 350);
			if (
				this._stableD === 0 ||
				Math.abs(d - this._stableD) / this._stableD > 0.05 ||
				map.sunLight.shadow.camera.right !== this._stableD ||
				far !== map.sunLight.shadow.camera.far
			) {
				this._stableD = d;
				map.sunLight.shadow.camera.left = -d;
				map.sunLight.shadow.camera.right = d;
				map.sunLight.shadow.camera.top = d;
				map.sunLight.shadow.camera.bottom = -d;
				map.sunLight.shadow.camera.far = far;
				map.sunLight.shadow.camera.updateProjectionMatrix();
				// Small depth bias (a large one detaches shadows from the objects casting them)
				// plus a normal offset of about a texel to keep the floor free of acne
				map.sunLight.shadow.bias = -0.00002 * (d / 10);
				map.sunLight.shadow.normalBias = ((2 * d) / map.sunLight.shadow.mapSize.x) * 1.0;
			}
			const texelSize = (2 * this._stableD) / map.sunLight.shadow.mapSize.x;
			const snappedR = Math.round(Camera.SUN_RIGHT.dot(this.targetPosition) / texelSize) * texelSize;
			const snappedU = Math.round(Camera.SUN_UP.dot(this.targetPosition) / texelSize) * texelSize;
			Camera._snapTarget
				.set(0, 0, 0)
				.addScaledVector(Camera.SUN_RIGHT, snappedR)
				.addScaledVector(Camera.SUN_UP, snappedU)
				.addScaledVector(Camera.SUN_FORWARD, Camera.SUN_FORWARD.dot(this.targetPosition));
			map.sunLight.target.position.copy(Camera._snapTarget);
			map.sunLight.target.updateMatrixWorld();
			map.sunLight.position.copy(Camera._sunOffset).add(Camera._snapTarget);
		}
	}

	onMouseWheelUpdate(updateTag: boolean) {
		this.rotate(
			Inputs.getPositionX() - Inputs.getPreviousPositionX(),
			Inputs.getPositionY() - Inputs.getPreviousPositionY(),
			updateTag,
		);
	}

	rotate(dx: number, dy: number, updateTag: boolean) {
		this.horizontalAngle += dx / 2;
		this.verticalAngle -= dy / 2;
		if (this.verticalAngle < 1) {
			this.verticalAngle = 1;
		}
		if (this.verticalAngle > 179) {
			this.verticalAngle = 179;
		}
		if (updateTag && this.tag) {
			this.tag.cameraHorizontalAngle = this.horizontalAngle;
			this.tag.cameraVerticalAngle = this.verticalAngle;
		}
	}

	resizeGL(GL: Manager.GL, width?: number, height?: number) {
		if (GL.parent) {
			this.perspectiveCamera.aspect =
				(width ? width : GL.parent.clientWidth) / (height ? height : GL.parent.clientHeight);
			this.perspectiveCamera.updateProjectionMatrix();
		}
	}
}

export { Camera };
