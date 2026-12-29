/*
    RPG Paper Maker Copyright (C) 2017-2026 Wano

    RPG Paper Maker engine is under proprietary license.
    This source code is also copyrighted.

    Use Commercial edition for commercial use of your games.
    See RPG Paper Maker EULA here:
        http://rpg-paper-maker.com/index.php/eula.
*/

import { Constants, IO, Paths } from '../common';
import { createFile } from '../common/Platform';
import { LocalFile } from './LocalFile';

const SALT_WORDS = 4;
const KEY = [0x7c1f93a5, 0x2be04d69, 0xd58a3617, 0x90e7bc42];
const WARMUP_ROUNDS = 16;

const applyCipher = (words: Uint32Array) => {
	let a = words[0] ^ KEY[0];
	let b = words[1] ^ KEY[1];
	let c = words[2] ^ KEY[2];
	let d = words[3] ^ KEY[3];
	for (let i = SALT_WORDS - WARMUP_ROUNDS; i < words.length; i++) {
		const t = (((a + b) | 0) + d) | 0;
		d = (d + 1) | 0;
		a = b ^ (b >>> 9);
		b = (c + (c << 3)) | 0;
		c = (((c << 21) | (c >>> 11)) + t) | 0;
		if (i >= SALT_WORDS) {
			words[i] ^= t;
		}
	}
};

const protect = async (content: string): Promise<Uint8Array<ArrayBuffer>> => {
	const blob = content.startsWith('data:') ? LocalFile.base64FileToBlob(content) : new Blob([content]);
	const data = new Uint8Array(await blob.arrayBuffer());
	const type = new TextEncoder().encode(blob.type);
	const headerSize = SALT_WORDS * 4 + 8;
	const words = new Uint32Array(Math.ceil((headerSize + type.length + data.length) / 4));
	crypto.getRandomValues(words.subarray(0, SALT_WORDS));
	words[SALT_WORDS] = type.length;
	words[SALT_WORDS + 1] = data.length;
	const bytes = new Uint8Array(words.buffer);
	bytes.set(type, headerSize);
	bytes.set(data, headerSize + type.length);
	applyCipher(words);
	return bytes;
};

const toDataURL = (bytes: Uint8Array<ArrayBuffer>): Promise<string> =>
	new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(reader.result as string);
		reader.onerror = () => reject(reader.error ?? new Error('Could not encode the protected asset.'));
		reader.readAsDataURL(new Blob([bytes], { type: 'application/octet-stream' }));
	});

export const writeProtectedAsset = async (folder: string, content: string): Promise<string> => {
	const name = Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => n.toString(16).padStart(2, '0')).join(
		'',
	);
	const path = Paths.join(folder, name);
	const bytes = await protect(content);
	if (Constants.IS_DESKTOP) {
		await IO.createFile(path, bytes);
	} else {
		await createFile(path, await toDataURL(bytes));
	}
	return name;
};
