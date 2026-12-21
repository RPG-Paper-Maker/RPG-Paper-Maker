/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import i18next from 'i18next';
import { toast } from 'react-toastify';
import * as THREE from 'three';
import { Paths, Utils } from '../common';
import { readPublicFile } from '../common/Platform';
import { TOASTER_OPTIONS } from '../common/ToasterUtils';
import { ShadowTint } from './ShadowTint';

export type LightingOverride = {
	color: THREE.Color;
	intensity: number;
};

class GL {
	public static SHADER_DEFAULT_VERTEX: string;
	public static SHADER_DEFAULT_FRAGMENT: string;
	public static textureLoader = new THREE.TextureLoader();
	public static raycaster = new THREE.Raycaster();
	public static mainContext: GL;
	public static dialogContext: GL;
	public static isGameTestOpen = false;
	public static readonly FRAME_INTERVAL_FOCUSED = 1000 / 60;
	public static readonly FRAME_INTERVAL_UNFOCUSED = 1000 / 15;
	private static lastFrameTime = 0;
	private static lastFrameRequest = -1;
	private static lastFrameDecision = true;
	private static gpuLostWarned = false;

	static shouldRenderFrame(time: number): boolean {
		if (time === this.lastFrameRequest) {
			return this.lastFrameDecision;
		}
		this.lastFrameRequest = time;
		const interval = document.hasFocus() ? this.FRAME_INTERVAL_FOCUSED : this.FRAME_INTERVAL_UNFOCUSED;
		const elapsed = time - this.lastFrameTime;
		this.lastFrameDecision = elapsed >= interval - 1;
		if (this.lastFrameDecision) {
			this.lastFrameTime = elapsed >= interval * 2 ? time : time - Math.max(0, elapsed - interval);
		}
		return this.lastFrameDecision;
	}
	public static MATERIAL_EMPTY = this.loadTextureEmpty();
	public static screenTone = new THREE.Vector4(0, 0, 0, 1);
	/** @deprecated Screen tone legacy mode (pre-3.2.30 projects), to remove. */
	public static screenToneLegacy = { value: false };
	public static lightingSun: LightingOverride | null = null;
	public static lightingAmbient: LightingOverride | null = null;
	public static lightingSky = new THREE.Color(1, 1, 1);
	private static skyTintRGB = { r: 1, g: 1, b: 1 };
	public parent!: HTMLElement;
	public renderer!: THREE.WebGLRenderer;
	public canvasWidth: number = 0;
	public canvasHeight: number = 0;

	static async loadTexture(path: string): Promise<THREE.MeshPhongMaterial> {
		const texture: THREE.Texture = await new Promise((resolve) => {
			this.textureLoader.load(
				path,
				(t: THREE.Texture) => {
					const maxSize = GL.mainContext?.renderer?.capabilities?.maxTextureSize ?? 4096;
					const img = t.image as HTMLImageElement;
					if (img && (img.width > maxSize || img.height > maxSize)) {
						console.warn(
							`Texture "${path}" (${img.width}×${img.height}) exceeds the GPU maximum texture size of ${maxSize}px, loading empty texture instead.`,
						);
						t.dispose();
						const empty = new THREE.Texture();
						empty.image = new Image();
						resolve(empty);
						return;
					}
					resolve(t);
				},
				() => {
					// Nothing to do on progress
				},
				() => {
					const t = new THREE.Texture();
					t.image = new Image();
					if (path !== '') {
						console.warn('Could not load ' + path);
					}
					resolve(t);
				},
			);
		});
		return this.createMaterial({ texture });
	}

	static loadTextureEmpty(): THREE.MeshPhongMaterial {
		const material = new THREE.MeshPhongMaterial({ opacity: 0, transparent: true });
		material.userData.uniforms = {
			t: { value: undefined },
		};
		return material;
	}

	static async initializeShaders() {
		const vertexPath = Paths.join('Scripts', 'Shaders', 'default.vert');
		const fragmentPath = Paths.join('Scripts', 'Shaders', 'default.frag');
		const [vertex, fragment] = await Promise.all([readPublicFile(vertexPath), readPublicFile(fragmentPath)]);
		if (!vertex.trimStart().startsWith('#')) {
			throw new Error(`Invalid vertex shader content: ${vertexPath}`);
		}
		if (!fragment.trimStart().startsWith('#')) {
			throw new Error(`Invalid fragment shader content: ${fragmentPath}`);
		}
		ShadowTint.patchShaderChunks();
		this.SHADER_DEFAULT_VERTEX = vertex;
		this.SHADER_DEFAULT_FRAGMENT = fragment;
	}

	static renderToDataURL(
		renders: { scene: THREE.Scene; camera: THREE.Camera; clearDepth?: boolean }[],
		width: number,
		height: number,
	): string {
		const renderer = GL.dialogContext?.renderer;
		if (!renderer) return '';
		const target = new THREE.WebGLRenderTarget(width, height);
		const prevScissorTest = renderer.getScissorTest();
		const prevAutoClear = renderer.autoClear;
		const prevShadowMap = renderer.shadowMap.enabled;
		renderer.setScissorTest(false);
		renderer.autoClear = false;
		renderer.shadowMap.enabled = true;
		renderer.setRenderTarget(target);
		renderer.clear(true, true, true);
		for (const { scene, camera, clearDepth } of renders) {
			if (clearDepth) renderer.clearDepth();
			renderer.render(scene, camera);
		}
		const pixels = new Uint8Array(width * height * 4);
		renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
		renderer.setRenderTarget(null);
		renderer.setScissorTest(prevScissorTest);
		renderer.autoClear = prevAutoClear;
		renderer.shadowMap.enabled = prevShadowMap;
		target.dispose();
		const canvas2d = document.createElement('canvas');
		canvas2d.width = width;
		canvas2d.height = height;
		const ctx = canvas2d.getContext('2d')!;
		const imageData = ctx.createImageData(width, height);
		for (let y = 0; y < height; y++) {
			const srcRow = (height - 1 - y) * width * 4;
			const dstRow = y * width * 4;
			for (let x = 0; x < width; x++) {
				const s = srcRow + x * 4;
				const d = dstRow + x * 4;
				for (let c = 0; c < 3; c++) {
					const linear = pixels[s + c] / 255;
					const srgb = linear <= 0.0031308 ? linear * 12.92 : 1.055 * Math.pow(linear, 1 / 2.4) - 0.055;
					imageData.data[d + c] = Math.round(Math.min(1, srgb) * 255);
				}
				imageData.data[d + 3] = pixels[s + 3]; // alpha unchanged
			}
		}
		ctx.putImageData(imageData, 0, 0);
		return canvas2d.toDataURL('image/png');
	}

	static withNeutralScreenTone<T>(callback: () => T): T {
		const tone = GL.screenTone;
		const x = tone.x;
		const y = tone.y;
		const z = tone.z;
		const w = tone.w;
		tone.set(0, 0, 0, 1);
		try {
			return callback();
		} finally {
			tone.set(x, y, z, w);
		}
	}

	static resetLighting() {
		this.lightingSun = null;
		this.lightingAmbient = null;
		this.lightingSky.setRGB(1, 1, 1);
	}

	static updateLightingSky(currentLight: THREE.Color, isSunLight: boolean, ignoreLights: boolean) {
		if (ignoreLights) {
			this.lightingSky.setRGB(1, 1, 1);
		} else {
			this.lightingSky.copy(currentLight).multiplyScalar(1 / (isSunLight ? 2 + Math.PI - 14 / 9 : Math.PI));
		}
	}

	static updateSkyTint(materials: THREE.Material | THREE.Material[]) {
		const sky = this.lightingSky.getRGB(this.skyTintRGB, THREE.SRGBColorSpace);
		for (const material of Array.isArray(materials) ? materials : [materials]) {
			if (material instanceof THREE.MeshPhongMaterial) {
				material.color.setRGB(sky.r, sky.g, sky.b);
			}
		}
	}

	static getMaterialTextureSize(material: THREE.MeshPhongMaterial | null): { width: number; height: number } {
		return {
			width: (material?.map?.image as HTMLImageElement)?.width ?? 0,
			height: (material?.map?.image as HTMLImageElement)?.height ?? 0,
		};
	}

	/**
	 * Apply the map screen tone while preserving an imported GLTF material's
	 * native textures and lighting shader.
	 *
	 * @param material The GLTF material to update
	 */
	static applyScreenTone(material: THREE.Material): void {
		if (material.userData.rpmScreenToneApplied || !(material instanceof THREE.MeshStandardMaterial)) {
			return;
		}

		material.userData.rpmScreenToneApplied = true;
		const onBeforeCompile = material.onBeforeCompile;
		const customProgramCacheKey = material.customProgramCacheKey;
		material.onBeforeCompile = (shader, renderer): void => {
			onBeforeCompile(shader, renderer);
			shader.uniforms.rpmScreenTone = { value: GL.screenTone };
			shader.uniforms.rpmScreenToneLegacy = GL.screenToneLegacy;
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <common>',
				'#include <common>\nuniform vec4 rpmScreenTone;\nuniform bool rpmScreenToneLegacy;',
			);
			shader.fragmentShader = shader.fragmentShader.replace(
				'#include <fog_fragment>',
				`vec3 rpmScreenToneRgb = (rpmScreenToneLegacy ? gl_FragColor.rgb : clamp(gl_FragColor.rgb, 0.0, 1.0)) + rpmScreenTone.rgb;
const vec3 rpmScreenToneWeights = vec3(0.2125, 0.7154, 0.0721);
gl_FragColor.rgb = mix(
	vec3(dot(rpmScreenToneRgb, rpmScreenToneWeights)),
	rpmScreenToneRgb,
	rpmScreenTone.a
);
#include <fog_fragment>`,
			);
		};
		material.customProgramCacheKey = (): string => `${customProgramCacheKey.call(material)}|rpm-screen-tone`;
		material.needsUpdate = true;
	}

	static createMaterial(opts: {
		texture?: THREE.Texture | null;
		flipX?: boolean;
		flipY?: boolean;
		uniforms?: Record<string, THREE.IUniform<unknown>>;
		side?: THREE.Side;
		repeat?: number;
		opacity?: number;
		shadows?: boolean;
		depthWrite?: boolean;
		hovered?: boolean;
	}): THREE.MeshPhongMaterial {
		if (!opts.texture) {
			opts.texture = new THREE.Texture();
		}
		opts.texture.magFilter = THREE.NearestFilter;
		opts.texture.minFilter = THREE.NearestFilter;
		opts.texture.colorSpace = THREE.NoColorSpace;
		opts.texture.flipY = opts.flipY ? true : false;
		opts.texture.wrapS = THREE.RepeatWrapping;
		opts.texture.wrapT = THREE.RepeatWrapping;
		const repeat = Utils.defaultValue(opts.repeat, 1.0);
		const opacity = Utils.defaultValue(opts.opacity, 1.0);
		const shadows = Utils.defaultValue(opts.shadows, true);
		const side = Utils.defaultValue(opts.side, THREE.DoubleSide);
		const hovered = Utils.defaultValue(opts.hovered, false);
		const fragment = this.SHADER_DEFAULT_FRAGMENT;
		const vertex = this.SHADER_DEFAULT_VERTEX;
		const screenTone = this.screenTone;
		const uniforms = Utils.defaultValue(opts.uniforms, {
			offset: { value: new THREE.Vector2() },
			colorD: { value: screenTone },
			repeat: { value: repeat },
			enableShadows: { value: shadows },
			hovered: { value: hovered },
		});

		// Program cache key for multiple shader programs
		const key = fragment === this.SHADER_DEFAULT_FRAGMENT ? 0 : 1;

		// Create material
		const material = new THREE.MeshPhongMaterial({
			map: opts.texture,
			side,
			transparent: true,
			alphaTest: 0.01,
			depthWrite: Utils.defaultValue(opts.depthWrite, true),
			opacity,
			shininess: 0,
			specular: new THREE.Color(0x000000),
		});
		material.userData.uniforms = uniforms;
		// Receives the colored translucent shadows (see ShadowTint)
		material.defines = { USE_SHADOW_TINT: '' };
		GL.attachShadowMaterials(material);
		const alphaThreshold = { value: 0.01 };
		Object.defineProperty(material.userData, 'rpmAlphaThreshold', {
			value: alphaThreshold,
			enumerable: false,
			writable: true,
			configurable: true,
		});

		// Edit shader information before compiling shader
		material.onBeforeCompile = (shader) => {
			shader.fragmentShader = fragment;
			shader.vertexShader = vertex;
			shader.uniforms.colorD = uniforms.colorD;
			shader.uniforms.screenToneLegacy = GL.screenToneLegacy;
			shader.uniforms.reverseH = { value: opts.flipX };
			shader.uniforms.repeat = { value: repeat };
			shader.uniforms.offset = uniforms.offset;
			shader.uniforms.enableShadows = { value: shadows };
			shader.uniforms.hovered = { value: hovered };
			shader.uniforms.alpha_threshold = alphaThreshold;
			// Not enumerable: the uniforms end up in userData, which three.js copies as JSON when cloning a material,
			// and the tint textures cannot be serialized
			for (const [name, uniform] of Object.entries(ShadowTint.uniforms)) {
				Object.defineProperty(shader.uniforms, name, {
					value: uniform,
					enumerable: false,
					writable: true,
					configurable: true,
				});
			}
			material.userData.uniforms = shader.uniforms;

			// Important to run a unique shader only once and be able to use
			// multiple shader with before compile
			material.customProgramCacheKey = () => {
				return '' + key;
			};
		};

		return material;
	}

	/** Alpha below this (texture alpha * opacity) casts no shadow. */
	static SHADOW_ALPHA_THRESHOLD = 0.9;
	static SHADOW_ALPHA_THRESHOLD_SIMPLE = 0.5;

	static createShadowMaterials(
		map?: THREE.Texture | null,
		opacity: number | (() => number) = 1,
		alphaMap?: THREE.Texture | null,
	): { depth: THREE.MeshDepthMaterial; distance: THREE.MeshDistanceMaterial } {
		const getOpacity = typeof opacity === 'function' ? opacity : () => opacity;
		// Only set maps that exist: three.js warns on undefined parameters
		const opts: THREE.MeshDepthMaterialParameters & THREE.MeshDistanceMaterialParameters = {};
		if (map) opts.map = map;
		if (alphaMap) opts.alphaMap = alphaMap;
		const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...opts });
		const distance = new THREE.MeshDistanceMaterial(opts);

		// The depth and distance shaders ignore material opacity, so fold it into
		// the threshold: texture alpha * opacity < T  <=>  texture alpha < T / opacity.
		// three.js copies alphaTest from the scene material into custom shadow
		// materials on every shadow pass (the engine uses 0.01), so lock the value.
		// The opacity is read when drawing, so an object whose opacity changes keeps the right shadow.
		const threshold = () => {
			const value = getOpacity();
			const cut = ShadowTint.advanced ? GL.SHADOW_ALPHA_THRESHOLD : GL.SHADOW_ALPHA_THRESHOLD_SIMPLE;
			return value > 0 ? cut / value : 2;
		};
		for (const material of [depth, distance]) {
			Object.defineProperty(material, 'alphaTest', { get: threshold, set: () => {} });
		}
		return { depth, distance };
	}

	/**
	 *  Give an engine material its shadow materials. They follow the opacity of the material, and are kept out of
	 *  the enumerable userData: three.js copies the userData as JSON when cloning a material, and the textures in
	 *  the shadow materials cannot be serialized (it would log a warning for each clone).
	 */
	static attachShadowMaterials(material: THREE.MeshPhongMaterial) {
		const shadows = GL.createShadowMaterials(material.map, () => material.opacity, material.alphaMap);
		Object.defineProperty(material.userData, 'customDepthMaterial', {
			value: shadows.depth,
			enumerable: false,
			writable: true,
			configurable: true,
		});
		Object.defineProperty(material.userData, 'customDistanceMaterial', {
			value: shadows.distance,
			enumerable: false,
			writable: true,
			configurable: true,
		});
	}

	static applyShadowMaterials(mesh: THREE.Mesh, material?: THREE.Material | null) {
		if (!material) return;
		mesh.customDepthMaterial = material.userData.customDepthMaterial;
		mesh.customDistanceMaterial = material.userData.customDistanceMaterial;
	}

	static cloneMaterial(material: THREE.MeshPhongMaterial): THREE.MeshPhongMaterial {
		const uniforms = material.userData.uniforms as Record<string, THREE.IUniform<unknown>>;
		const offset = uniforms.offset.value as THREE.Vector2;
		return this.createMaterial({
			texture: material.map,
			flipY: material.map?.flipY,
			side: material.side,
			repeat: uniforms.repeat.value as number,
			shadows: uniforms.enableShadows.value as boolean,
			depthWrite: material.depthWrite,
			opacity: material.opacity,
			uniforms: {
				colorD: uniforms.colorD,
				offset: { value: offset.clone() },
				repeat: { value: uniforms.repeat.value },
				enableShadows: { value: uniforms.enableShadows.value },
				hovered: { value: uniforms.hovered.value },
			},
		});
	}

	initialize(layer = 0) {
		if (!this.renderer) {
			const parent = document.getElementById('root');
			if (parent === null) {
				throw new Error('No root found in document for GL renderer.');
			}
			this.parent = parent;
			this.renderer = new THREE.WebGLRenderer({
				alpha: true,
				powerPreference: 'high-performance',
			});
			this.renderer.setPixelRatio(Utils.getPixelRatio());
			this.renderer.setSize(window.innerWidth, window.innerHeight);
			this.renderer.shadowMap.enabled = true;
			this.renderer.domElement.classList.add(`canvasRenderer${layer}`);
			this.renderer.autoClear = false;
			this.renderer.setScissorTest(false);
			this.renderer.setClearColor(0x000000, 0);
			this.renderer.clear(true, true);
			this.renderer.setScissorTest(true);
			this.renderer.debug.onShaderError = (gl, program, vertShader, fragShader) => {
				const shaderFingerprint = (shader: WebGLShader): string => {
					const source = gl.getShaderSource(shader) ?? '';
					let hash = 2166136261;
					for (let i = 0; i < source.length; i++) {
						hash ^= source.charCodeAt(i);
						hash = Math.imul(hash, 16777619);
					}
					return `${source.length} chars, fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`;
				};
				const sourceContext = (source: string | null, errorLine: number): string => {
					if (!source) {
						return '';
					}
					const lines = source.split('\n');
					const from = Math.max(0, errorLine - 6);
					const to = Math.min(lines.length, errorLine + 5);
					return lines
						.slice(from, to)
						.map((line, i) => {
							const n = from + i + 1;
							return `${n === errorLine ? '>' : ' '} ${n}: ${line}`;
						})
						.join('\n');
				};
				const formatShader = (label: string, shader: WebGLShader, log: string, compiled: boolean): string => {
					let out = `${label}: ${compiled ? 'compiled' : 'FAILED to compile'}`;
					if (log) {
						out += `\n${log}`;
					}
					const match = /ERROR: 0:(\d+)/.exec(log);
					if (match) {
						const context = sourceContext(gl.getShaderSource(shader), parseInt(match[1], 10));
						if (context) {
							out += `\n${context}`;
						}
					}
					return out;
				};
				const vertCompiled = gl.getShaderParameter(vertShader, gl.COMPILE_STATUS);
				const fragCompiled = gl.getShaderParameter(fragShader, gl.COMPILE_STATUS);
				const linkStatus = gl.getProgramParameter(program, gl.LINK_STATUS);
				// Three.js calls this handler only after linking has failed. Validating an
				// unlinked program creates a new INVALID_OPERATION error (1282).
				const validateStatus = 'skipped (link failed)';
				const programLog = gl.getProgramInfoLog(program)?.trim() ?? '';
				const vertLog = gl.getShaderInfoLog(vertShader)?.trim() ?? '';
				const fragLog = gl.getShaderInfoLog(fragShader)?.trim() ?? '';
				const glError = gl.getError();
				let msg = `THREE.WebGLProgram: Shader Error ${glError} - LINK_STATUS ${linkStatus} - VALIDATE_STATUS ${validateStatus}\n\n`;
				if (programLog) {
					msg += `Program Info Log:\n${programLog}\n\n`;
				}
				msg += `${formatShader('Vertex Shader', vertShader, vertLog, vertCompiled)}\n\n`;
				msg += `${formatShader('Fragment Shader', fragShader, fragLog, fragCompiled)}\n`;
				const maxVaryings = gl.getParameter(gl.MAX_VARYING_VECTORS);
				const maxVertUniforms = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS);
				const maxFragUniforms = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS);
				const activeAttributes = linkStatus
					? gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES)
					: 'unavailable';
				const activeUniforms = linkStatus ? gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) : 'unavailable';
				const debugRendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
				const vendor = debugRendererInfo
					? gl.getParameter(debugRendererInfo.UNMASKED_VENDOR_WEBGL)
					: gl.getParameter(gl.VENDOR);
				const renderer = debugRendererInfo
					? gl.getParameter(debugRendererInfo.UNMASKED_RENDERER_WEBGL)
					: gl.getParameter(gl.RENDERER);
				msg +=
					`\nGL limits - varying vectors: ${maxVaryings}, vertex uniforms: ${maxVertUniforms}, ` +
					`fragment uniforms: ${maxFragUniforms}. Active attributes: ${activeAttributes}, ` +
					`active uniforms: ${activeUniforms}.\n` +
					`WebGL: ${gl.getParameter(gl.VERSION)} | GLSL: ${gl.getParameter(gl.SHADING_LANGUAGE_VERSION)}\n` +
					`GPU: ${vendor} | ${renderer}\n` +
					`Context lost: ${gl.isContextLost()}\n` +
					`Context: ${JSON.stringify(gl.getContextAttributes())}\n` +
					`Generated shader fingerprints - vertex: ${shaderFingerprint(vertShader)}; ` +
					`fragment: ${shaderFingerprint(fragShader)}.\n`;
				const fragSource = gl.getShaderSource(fragShader) ?? '';
				const shadowCount = (name: string): string =>
					new RegExp(`#define ${name} (\\d+)`).exec(fragSource)?.[1] ?? '?';
				const advancedShadows = ShadowTint.advanced;
				msg +=
					`Advanced shadows: ${advancedShadows ? 'on' : 'off'} | Shadow casting lights - ` +
					`directional: ${shadowCount('NUM_DIR_LIGHT_SHADOWS')}, spot: ${shadowCount('NUM_SPOT_LIGHT_SHADOWS')}, ` +
					`point: ${shadowCount('NUM_POINT_LIGHT_SHADOWS')}.\n`;
				const advice = advancedShadows ? ` ${i18next.t('warning.gpu.advanced.shadows')}` : '';
				if (!vertCompiled && !fragCompiled && !programLog && !vertLog && !fragLog) {
					console.warn(`GPU process lost while compiling shaders.\n\n${msg}`);
					if (!GL.gpuLostWarned) {
						GL.gpuLostWarned = true;
						toast.warn(`${i18next.t('warning.gpu.lost')}${advice}`, TOASTER_OPTIONS);
					}
					return;
				}
				console.error(`${i18next.t('error.shader.driver')}${advice}\n\n${msg}`);
			};
			this.renderer.domElement.addEventListener('webglcontextlost', (event) => {
				event.preventDefault();
			});
			this.renderer.domElement.addEventListener('webglcontextrestored', () => {
				this.renderer.setPixelRatio(Utils.getPixelRatio());
				this.renderer.setSize(this.canvasWidth || window.innerWidth, this.canvasHeight || window.innerHeight);
				this.renderer.shadowMap.enabled = true;
				this.renderer.autoClear = false;
				this.renderer.setScissorTest(true);
				this.renderer.setClearColor(0x000000, 0);
			});
		}
		this.parent.appendChild(this.renderer.domElement);
	}

	remove() {
		if (this.renderer) {
			this.parent.removeChild(this.renderer.domElement);
		}
	}

	resize(scroll: boolean = false, forcedWidth = -1, forcedHeight = -1, updateStyle?: boolean) {
		if (this.renderer && this.parent) {
			this.canvasWidth = forcedWidth === -1 ? this.parent.getBoundingClientRect().width : forcedWidth;
			this.canvasHeight =
				forcedHeight === -1
					? scroll
						? this.parent.scrollHeight
						: this.parent.getBoundingClientRect().height
					: forcedHeight;
			this.renderer.setSize(this.canvasWidth, this.canvasHeight, updateStyle);
		}
	}
}

export { GL };
