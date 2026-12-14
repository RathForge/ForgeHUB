// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	fitsImageTarget,
	initialImageScale,
	isAcceptedImageFile,
	scaledSize,
} from '@app/features/forge/board/BoardHelpers';

export type ImageFileProblem = 'unsupported' | 'too_big';

export class ImageFileError extends Error {
	readonly problem: ImageFileProblem;

	constructor(problem: ImageFileProblem) {
		super(`Card image refused: ${problem}`);
		this.name = 'ImageFileError';
		this.problem = problem;
	}
}

const ATTEMPTS = 5;
const SHRINK = 0.72;
const WEBP_QUALITY = 0.78;

/**
 * Turns a PNG, JPEG or WebP file into a WebP data URL the board can store: at most 1280 px on its longest side,
 * shrunk further until the data URL fits in 200,000 characters.
 */
export async function imageFileToDataUrl(file: File): Promise<string> {
	if (!isAcceptedImageFile(file.type, file.size)) throw new ImageFileError('unsupported');
	const bitmap = await createImageBitmap(file);
	try {
		const canvas = document.createElement('canvas');
		const context = canvas.getContext('2d');
		if (!context) throw new ImageFileError('unsupported');
		let scale = initialImageScale(bitmap.width, bitmap.height);
		for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
			const size = scaledSize(bitmap.width, bitmap.height, scale);
			canvas.width = size.width;
			canvas.height = size.height;
			context.clearRect(0, 0, size.width, size.height);
			context.drawImage(bitmap, 0, 0, size.width, size.height);
			let dataUrl = canvas.toDataURL('image/webp', WEBP_QUALITY);
			// Browsers that can't encode WebP (older Safari) hand back a PNG; JPEG keeps those small.
			if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', WEBP_QUALITY);
			if (fitsImageTarget(dataUrl)) return dataUrl;
			scale *= SHRINK;
		}
		throw new ImageFileError('too_big');
	} finally {
		bitmap.close();
	}
}
