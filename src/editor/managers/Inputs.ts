/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { Scene } from '../Editor';
import { ArrayUtils, Constants } from '../common';

class Inputs {
	public static isInitialized: boolean = false;
	public static isPointerPressed: boolean = false;
	public static isMouseRightPressed: boolean = false;
	public static isMouseWheelPressed: boolean = false;
	public static previousMouseX: number = -1;
	public static previousMouseY: number = -1;
	public static mouseX: number = -1;
	public static mouseY: number = -1;
	public static previousPointerX: number = -1;
	public static previousPointerY: number = -1;
	public static pointerX: number = -1;
	public static pointerY: number = -1;
	public static isALT: boolean = false;
	public static isCTRL: boolean = false;
	public static isCTRLUsedByShortcut: boolean = false;
	public static isSHIFT: boolean = false;
	public static keys: string[] = [];
	public static previousTouchDistance = 0;
	public static touchDistance = 0;
	public static isMapFocused = true;
	public static allowMapMouseDuringDialog = false;

	static isMapKeyboardAllowed(e: globalThis.KeyboardEvent) {
		if (this.isMapFocused || Scene.Map.currentpositionSelector) {
			return true;
		}
		if (this.allowMapMouseDuringDialog) {
			const target = (e.target as HTMLElement) ?? (document.activeElement as HTMLElement | null);
			const tag = target?.tagName;
			const isEditable =
				tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable === true;
			return !isEditable;
		}
		return false;
	}

	static isCTRLForMap(e: MouseEvent): boolean {
		const isCTRL = e.getModifierState('Control');
		if (!isCTRL) {
			Inputs.isCTRLUsedByShortcut = false;
		}
		return isCTRL && !Inputs.isCTRLUsedByShortcut;
	}

	static getPositionX() {
		return Constants.IS_MOBILE ? this.pointerX : this.mouseX;
	}

	static getPositionY() {
		return Constants.IS_MOBILE ? this.pointerY : this.mouseY;
	}

	static getPreviousPositionX() {
		return Constants.IS_MOBILE ? this.previousPointerX : this.previousMouseX;
	}

	static getPreviousPositionY() {
		return Constants.IS_MOBILE ? this.previousPointerY : this.previousMouseY;
	}

	static initialize(canvas: HTMLDivElement, canvasOnly = false) {
		Inputs.keys = [];

		const getMap = canvasOnly ? () => Scene.Map.currentpositionSelector : () => Scene.Map.current;

		if (Constants.IS_MOBILE) {
			// Pointer down
			const handlePointerDown = (e: PointerEvent) => {
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				Inputs.isPointerPressed = true;
				const rect = canvas.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const y = e.clientY - rect.top;
				Inputs.pointerX = x;
				Inputs.pointerY = y;
				Inputs.previousPointerX = x;
				Inputs.previousPointerY = y;
				map.onPointerDown();
			};
			canvas.addEventListener('pointerdown', handlePointerDown, false);

			// Pointer move
			const handlePointerMove = (e: PointerEvent) => {
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				Inputs.isPointerPressed = true;
				const rect = canvas.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const y = e.clientY - rect.top;
				Inputs.previousPointerX = Inputs.pointerX;
				Inputs.previousPointerY = Inputs.pointerY;
				Inputs.pointerX = x;
				Inputs.pointerY = y;
				map.onPointerMove();
			};
			canvas.addEventListener('pointermove', handlePointerMove, false);

			// Touch start
			const handleTouchStart = (e: TouchEvent) => {
				if (e.touches.length === 2) {
					const touch1 = e.touches[0];
					const touch2 = e.touches[1];
					Inputs.touchDistance = Math.hypot(touch2.pageX - touch1.pageX, touch2.pageY - touch1.pageY);
					Inputs.previousTouchDistance = Inputs.touchDistance;
				}
			};
			const touchTarget: EventTarget = canvasOnly ? canvas : document;
			touchTarget.addEventListener('touchstart', handleTouchStart as EventListener, false);

			// Touch move
			const handleTouchMove = (e: TouchEvent) => {
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				if (e.touches.length === 2) {
					const touch1 = e.touches[0];
					const touch2 = e.touches[1];
					Inputs.previousTouchDistance = Inputs.touchDistance;
					Inputs.touchDistance = Math.hypot(touch2.pageX - touch1.pageX, touch2.pageY - touch1.pageY);
					if (Inputs.previousTouchDistance === 0) {
						Inputs.previousTouchDistance = Inputs.touchDistance;
					}
				} else {
					Inputs.previousTouchDistance = 0;
					Inputs.touchDistance = 0;
				}
				map.onTouchMove();
			};
			touchTarget.addEventListener('touchmove', handleTouchMove as EventListener, false);

			// Touch end
			const handleTouchEnd = async () => {
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				Inputs.previousTouchDistance = 0;
				Inputs.touchDistance = 0;
				await map.onTouchEnd();
				Inputs.isPointerPressed = false;
			};
			touchTarget.addEventListener('touchend', handleTouchEnd as EventListener, false);

			return () => {
				canvas.removeEventListener('pointerdown', handlePointerDown, false);
				canvas.removeEventListener('pointermove', handlePointerMove, false);
				touchTarget.removeEventListener('touchstart', handleTouchStart as EventListener, false);
				touchTarget.removeEventListener('touchmove', handleTouchMove as EventListener, false);
				touchTarget.removeEventListener('touchend', handleTouchEnd as EventListener, false);
			};
		} else {
			// Key down
			const handleKeyDown = (e: globalThis.KeyboardEvent) => {
				if (e.ctrlKey && e.key !== 'Control') {
					Inputs.isCTRLUsedByShortcut = true;
				}
				if (
					!Inputs.isMapKeyboardAllowed(e) ||
					(e.ctrlKey && e.key === 's') ||
					!Scene.Map.current ||
					Scene.Map.current.loading
				) {
					return;
				}
				if (!ArrayUtils.contains(Inputs.keys, e.key)) {
					Inputs.keys.push(e.key);
				}
				(Scene.Map.currentpositionSelector ?? Scene.Map.current).onKeyDown();
			};
			if (!canvasOnly) {
				window.addEventListener('keydown', handleKeyDown);
			}

			// Key up
			const handleKeyUp = (e: globalThis.KeyboardEvent) => {
				ArrayUtils.removeElement(Inputs.keys, e.key);
				if (e.key === 'Control') {
					Inputs.isCTRLUsedByShortcut = false;
				}
				if (!Inputs.isMapKeyboardAllowed(e) || !Scene.Map.current) {
					return;
				}
				(Scene.Map.currentpositionSelector ?? Scene.Map.current).onKeyUp();
			};
			if (!canvasOnly) {
				window.addEventListener('keyup', handleKeyUp);
			}

			// Mouse down
			const handleMouseDown = (e: MouseEvent) => {
				const map = getMap();
				if (
					(!this.isMapFocused && !Scene.Map.currentpositionSelector && !this.allowMapMouseDuringDialog) ||
					!map ||
					map.loading
				) {
					return;
				}
				Inputs.isALT = e.getModifierState('Alt');
				Inputs.isCTRL = Inputs.isCTRLForMap(e);
				Inputs.isSHIFT = e.getModifierState('Shift');
				switch (e.button) {
					case 0:
						Inputs.isPointerPressed = true;
						break;
					case 1:
						e.preventDefault();
						Inputs.isMouseWheelPressed = true;
						break;
					case 2:
						Inputs.isMouseRightPressed = true;
						break;
					default:
						break;
				}
				const rect = canvas.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const y = e.clientY - rect.top;
				Inputs.mouseX = x;
				Inputs.mouseY = y;
				Inputs.previousMouseX = x;
				Inputs.previousMouseY = y;
				map.onMouseDown();
			};
			canvas.addEventListener('mousedown', handleMouseDown, false);

			// Mouse move
			const handleMouseMove = (e: MouseEvent) => {
				if (!canvasOnly && Scene.Map.currentpositionSelector) {
					return;
				}
				const map = getMap();
				if (
					(!this.isMapFocused && !Scene.Map.currentpositionSelector && !this.allowMapMouseDuringDialog) ||
					!map ||
					map.loading
				) {
					return;
				}
				Inputs.isALT = e.getModifierState('Alt');
				Inputs.isCTRL = Inputs.isCTRLForMap(e);
				Inputs.isSHIFT = e.getModifierState('Shift');
				if (Inputs.isPointerPressed && (e.buttons & 1) === 0) {
					Inputs.isPointerPressed = false;
				}
				if (Inputs.isMouseRightPressed && (e.buttons & 2) === 0) {
					Inputs.isMouseRightPressed = false;
				}
				if (Inputs.isMouseWheelPressed && (e.buttons & 4) === 0) {
					Inputs.isMouseWheelPressed = false;
				}
				const rect = canvas.getBoundingClientRect();
				const x = e.clientX - rect.left;
				const y = e.clientY - rect.top;
				const isOutsideCanvas = x < 0 || y < 0 || x > rect.width || y > rect.height;
				Inputs.previousMouseX = Inputs.mouseX;
				Inputs.previousMouseY = Inputs.mouseY;
				Inputs.mouseX = x;
				Inputs.mouseY = y;
				if (
					!isOutsideCanvas ||
					Inputs.isPointerPressed ||
					Inputs.isMouseRightPressed ||
					Inputs.isMouseWheelPressed
				) {
					map.onMouseMove();
				}
			};
			document.addEventListener('mousemove', handleMouseMove, false);

			// Mouse leave canvas
			const handleMouseLeave = () => {
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				if (!Inputs.isPointerPressed && !Inputs.isMouseRightPressed && !Inputs.isMouseWheelPressed) {
					if (map.isDetection) {
						map.clearDetectionHover();
						if (map.detectionBoxes && map.detectionBoxesMesh) map.updateDetectionBoxes(map.detectionBoxes);
					} else {
						map.forEachMapPortions((mapPortion) => mapPortion.removeLastPreview());
						map.requestPaintHUD = true;
					}
				}
			};
			canvas.addEventListener('mouseleave', handleMouseLeave, false);

			// Mouse up
			const handleMouseUp = async (e: MouseEvent) => {
				if (!canvasOnly && Scene.Map.currentpositionSelector) {
					return;
				}
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				switch (e.button) {
					case 0:
						Inputs.isPointerPressed = false;
						break;
					case 1:
						Inputs.isMouseWheelPressed = false;
						break;
					case 2:
						Inputs.isMouseRightPressed = false;
						break;
					default:
						break;
				}
				await map.onMouseUp();
			};
			document.addEventListener('mouseup', handleMouseUp, false);

			// Mouse wheel
			const handleWheel = async (e: WheelEvent) => {
				if (!this.isMapFocused && !Scene.Map.currentpositionSelector && !this.allowMapMouseDuringDialog) {
					return;
				}
				e.preventDefault();
				const map = getMap();
				if (!map || map.loading) {
					return;
				}
				await map.onMouseWheel(e.deltaY);
			};
			canvas.addEventListener('wheel', handleWheel);

			const handleWindowBlur = async () => {
				if (!canvasOnly && Scene.Map.currentpositionSelector) return;
				const map = getMap();
				const wasMousePressed =
					Inputs.isPointerPressed || Inputs.isMouseRightPressed || Inputs.isMouseWheelPressed;
				const hadPressedKeys = Inputs.keys.length > 0;
				Inputs.isPointerPressed = false;
				Inputs.isMouseRightPressed = false;
				Inputs.isMouseWheelPressed = false;
				Inputs.isALT = false;
				Inputs.isCTRL = false;
				Inputs.isCTRLUsedByShortcut = false;
				Inputs.isSHIFT = false;
				Inputs.keys.length = 0;
				if (map && !map.loading) {
					if (hadPressedKeys) {
						map.onKeyUp();
					}
					if (!wasMousePressed) {
						return;
					}
					await map.onMouseUp();
				}
			};
			window.addEventListener('blur', handleWindowBlur);

			return () => {
				if (!canvasOnly) {
					window.removeEventListener('keydown', handleKeyDown);
					window.removeEventListener('keyup', handleKeyUp);
				}
				document.removeEventListener('mousemove', handleMouseMove, false);
				document.removeEventListener('mouseup', handleMouseUp, false);
				canvas.removeEventListener('mousedown', handleMouseDown, false);
				canvas.removeEventListener('mouseleave', handleMouseLeave, false);
				canvas.removeEventListener('wheel', handleWheel);
				window.removeEventListener('blur', handleWindowBlur);
			};
		}
	}
}

export { Inputs };
