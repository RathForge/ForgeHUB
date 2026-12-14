// SPDX-License-Identifier: AGPL-3.0-or-later

import {imageFileToDataUrl} from '@app/features/forge/board/BoardImages';
import {fetchPageFile, uploadPageFile} from '@app/features/forge/docs/DocCommands';
import {fileIdOf, PAGE_LIMITS} from '@app/features/forge/docs/DocHelpers';

/**
 * A page's images. The editor hands a file to `uploadImage`, which shrinks it the way card images are shrunk (but
 * larger: at most 1920 px, aiming at a 500,000-character data URL, under the bridge's 700,000), uploads it and gives
 * back the address the image block stores: /forge/files/<id>. That address needs the person's token, which an <img>
 * can't send, so `resolveImage` fetches it and hands the editor an object URL; each file is fetched once per session.
 */

const PAGE_IMAGE = {maxSide: PAGE_LIMITS.imageMaxSide, dataUrlTarget: PAGE_LIMITS.fileDataUrlTarget};

export async function uploadImage(slug: string, page: string, file: File): Promise<string> {
	const data = await imageFileToDataUrl(file, PAGE_IMAGE);
	return (await uploadPageFile(slug, page, data)).url;
}

/** Object URLs by file id, for the whole session: a file's bytes never change. */
const resolved = new Map<string, Promise<string>>();

export function resolveImage(slug: string, url: string): Promise<string> {
	const id = fileIdOf(url);
	// Anything else is not ours: the bridge only stores its own addresses, and an address pasted from elsewhere isn't
	// loaded (it would tell that site who is reading). The save is refused until the image is uploaded instead.
	if (!id) return Promise.resolve('');
	let pending = resolved.get(id);
	if (!pending) {
		pending = fetchPageFile(slug, id).then((blob) => URL.createObjectURL(blob));
		// A failure is not remembered: the next time the image is drawn, it is asked for again.
		pending.catch(() => resolved.delete(id));
		resolved.set(id, pending);
	}
	return pending;
}
