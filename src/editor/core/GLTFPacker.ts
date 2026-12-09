/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

export type ImportFile = { file: File; path: string };

export type GLTFPackReport = { model: string; missing: string[]; failed: boolean };

type GLTFJSON = {
	buffers?: { uri?: string; byteLength: number }[];
	bufferViews?: { buffer: number; byteOffset?: number; byteLength: number }[];
	images?: { uri?: string; bufferView?: number; mimeType?: string }[];
	[key: string]: unknown;
};

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;
const ALIGNMENT = 8;

const IMAGE_MIME_TYPES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	ktx2: 'image/ktx2',
};

const MODEL_EXTENSIONS = ['.gltf', '.glb'];

export const isGLTFModelPath = (path: string) => MODEL_EXTENSIONS.some((ext) => path.toLowerCase().endsWith(ext));

const normalizePath = (path: string): string => {
	const segments: string[] = [];
	for (const segment of path.replace(/\\/g, '/').split('/')) {
		if (segment === '' || segment === '.') {
			continue;
		}
		if (segment === '..') {
			segments.pop();
		} else {
			segments.push(segment);
		}
	}
	return segments.join('/').toLowerCase();
};

const dirname = (path: string): string => {
	const normalized = path.replace(/\\/g, '/');
	const index = normalized.lastIndexOf('/');
	return index === -1 ? '' : normalized.substring(0, index);
};

const basename = (path: string): string => {
	const normalized = path.replace(/\\/g, '/');
	return normalized.substring(normalized.lastIndexOf('/') + 1);
};

const safeDecodeURI = (uri: string): string => {
	try {
		return decodeURIComponent(uri);
	} catch {
		return uri;
	}
};

const decodeDataURI = (uri: string): Uint8Array => {
	const base64 = uri.substring(uri.indexOf(',') + 1);
	const binary = atob(base64);
	const bytes = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i++) {
		bytes[i] = binary.charCodeAt(i);
	}
	return bytes;
};

const align = (value: number, alignment: number) => Math.ceil(value / alignment) * alignment;

class FileIndex {
	private byPath = new Map<string, File>();
	private byName = new Map<string, File[]>();

	constructor(files: ImportFile[]) {
		for (const { file, path } of files) {
			this.byPath.set(normalizePath(path), file);
			const name = basename(path).toLowerCase();
			const list = this.byName.get(name) ?? [];
			list.push(file);
			this.byName.set(name, list);
		}
	}

	resolve(modelPath: string, uri: string): File | null {
		const relative = safeDecodeURI(uri);
		const exact = this.byPath.get(normalizePath(`${dirname(modelPath)}/${relative}`));
		if (exact) {
			return exact;
		}
		const candidates = this.byName.get(basename(relative).toLowerCase());
		return candidates && candidates.length === 1 ? candidates[0] : null;
	}
}

const readGLB = (bytes: Uint8Array): { json: GLTFJSON; bin: Uint8Array | null } => {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (view.getUint32(0, true) !== GLB_MAGIC) {
		throw new Error('Invalid GLB header');
	}
	const length = Math.min(view.getUint32(8, true), bytes.byteLength);
	let offset = 12;
	let json: GLTFJSON | null = null;
	let bin: Uint8Array | null = null;
	while (offset + 8 <= length) {
		const chunkLength = view.getUint32(offset, true);
		const chunkType = view.getUint32(offset + 4, true);
		const chunk = bytes.subarray(offset + 8, offset + 8 + chunkLength);
		if (chunkType === CHUNK_JSON) {
			json = JSON.parse(new TextDecoder().decode(chunk)) as GLTFJSON;
		} else if (chunkType === CHUNK_BIN && bin === null) {
			bin = chunk;
		}
		offset += 8 + align(chunkLength, 4);
	}
	if (!json) {
		throw new Error('Missing GLB JSON chunk');
	}
	return { json, bin };
};

const writeGLB = (json: GLTFJSON, bin: Uint8Array): Uint8Array => {
	const jsonBytes = new TextEncoder().encode(JSON.stringify(json));
	const jsonLength = align(jsonBytes.byteLength, 4);
	const binLength = align(bin.byteLength, 4);
	const hasBin = bin.byteLength > 0;
	const total = 12 + 8 + jsonLength + (hasBin ? 8 + binLength : 0);
	const out = new Uint8Array(total);
	const view = new DataView(out.buffer);
	view.setUint32(0, GLB_MAGIC, true);
	view.setUint32(4, 2, true);
	view.setUint32(8, total, true);
	view.setUint32(12, jsonLength, true);
	view.setUint32(16, CHUNK_JSON, true);
	out.set(jsonBytes, 20);
	out.fill(0x20, 20 + jsonBytes.byteLength, 20 + jsonLength);
	if (hasBin) {
		const binOffset = 20 + jsonLength;
		view.setUint32(binOffset, binLength, true);
		view.setUint32(binOffset + 4, CHUNK_BIN, true);
		out.set(bin, binOffset + 8);
	}
	return out;
};

const isExternalURI = (uri: string | undefined): uri is string => !!uri && !uri.startsWith('data:');

const packModel = async (
	model: ImportFile,
	index: FileIndex,
): Promise<{ file: File | null; missing: string[]; failed: boolean }> => {
	const bytes = new Uint8Array(await model.file.arrayBuffer());
	const isGLB = model.path.toLowerCase().endsWith('.glb');
	const { json, bin } = isGLB
		? readGLB(bytes)
		: { json: JSON.parse(new TextDecoder().decode(bytes)) as GLTFJSON, bin: null };
	const buffers = json.buffers ?? [];
	const images = json.images ?? [];
	if (!buffers.some((buffer) => isExternalURI(buffer.uri)) && !images.some((image) => isExternalURI(image.uri))) {
		return { file: model.file, missing: [], failed: false };
	}
	const missing: string[] = [];
	const parts: Uint8Array[] = [];
	let length = 0;
	const append = (data: Uint8Array): number => {
		const offset = align(length, ALIGNMENT);
		if (offset > length) {
			parts.push(new Uint8Array(offset - length));
		}
		parts.push(data);
		length = offset + data.byteLength;
		return offset;
	};
	const bufferOffsets: number[] = [];
	for (let i = 0; i < buffers.length; i++) {
		const uri = buffers[i].uri;
		let data: Uint8Array | null = null;
		if (uri === undefined) {
			data = i === 0 ? bin : null;
		} else if (uri.startsWith('data:')) {
			data = decodeDataURI(uri);
		} else {
			const file = index.resolve(model.path, uri);
			if (file) {
				data = new Uint8Array(await file.arrayBuffer());
			}
		}
		if (!data) {
			missing.push(uri ?? `buffer ${i}`);
			return { file: null, missing, failed: true };
		}
		bufferOffsets.push(append(data));
	}
	const bufferViews = json.bufferViews ?? [];
	for (const bufferView of bufferViews) {
		bufferView.byteOffset = (bufferView.byteOffset ?? 0) + bufferOffsets[bufferView.buffer];
		bufferView.buffer = 0;
	}
	for (const image of images) {
		if (!isExternalURI(image.uri)) {
			continue;
		}
		const file = index.resolve(model.path, image.uri);
		if (!file) {
			missing.push(safeDecodeURI(image.uri));
			continue;
		}
		const data = new Uint8Array(await file.arrayBuffer());
		const extension = image.uri.split(/[?#]/)[0].split('.').pop()?.toLowerCase() ?? '';
		const byteOffset = append(data);
		bufferViews.push({ buffer: 0, byteOffset, byteLength: data.byteLength });
		image.bufferView = bufferViews.length - 1;
		image.mimeType = image.mimeType ?? IMAGE_MIME_TYPES[extension] ?? (file.type || 'image/png');
		delete image.uri;
	}
	const merged = new Uint8Array(length);
	let offset = 0;
	for (const part of parts) {
		merged.set(part, offset);
		offset += part.byteLength;
	}
	if (bufferViews.length > 0) {
		json.bufferViews = bufferViews;
	}
	if (length > 0) {
		json.buffers = [{ byteLength: length }];
	} else {
		delete json.buffers;
	}
	const name = basename(model.path).replace(/\.gltf$/i, '.glb');
	const glb = writeGLB(json, merged);
	return {
		file: new File([glb.buffer as ArrayBuffer], name, { type: 'model/gltf-binary' }),
		missing,
		failed: false,
	};
};

const stem = (path: string) =>
	basename(path)
		.replace(/\.(gltf|glb)$/i, '')
		.toLowerCase();

const isFormatFolderPair = (glbDir: string, gltfDir: string): boolean =>
	dirname(glbDir).toLowerCase() === dirname(gltfDir).toLowerCase() &&
	basename(glbDir).toLowerCase().includes('glb') &&
	basename(gltfDir).toLowerCase().includes('gltf');

const isGLBCounterpart = (gltfPath: string, glbPaths: string[]): boolean => {
	const gltfDir = dirname(gltfPath);
	return glbPaths.some(
		(glbPath) =>
			stem(glbPath) === stem(gltfPath) &&
			(dirname(glbPath).toLowerCase() === gltfDir.toLowerCase() || isFormatFolderPair(dirname(glbPath), gltfDir)),
	);
};

export const packGLTFImportFiles = async (
	files: ImportFile[],
): Promise<{ files: ImportFile[]; reports: GLTFPackReport[] }> => {
	const index = new FileIndex(files);
	const result: ImportFile[] = [];
	const reports: GLTFPackReport[] = [];
	const allModels = files.filter(({ path }) => isGLTFModelPath(path));
	const glbPaths = allModels.map(({ path }) => path).filter((path) => path.toLowerCase().endsWith('.glb'));
	const models = allModels.filter(
		({ path }) => !path.toLowerCase().endsWith('.gltf') || !isGLBCounterpart(path, glbPaths),
	);
	for (const model of models) {
		try {
			const { file, missing, failed } = await packModel(model, index);
			if (file) {
				result.push({ file, path: file.name });
			}
			if (missing.length > 0 || failed) {
				reports.push({ model: basename(model.path), missing, failed });
			}
		} catch (error) {
			reports.push({
				model: basename(model.path),
				missing: [error instanceof Error ? error.message : String(error)],
				failed: true,
			});
		}
	}
	return { files: result, reports };
};
