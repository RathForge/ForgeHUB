// SPDX-License-Identifier: AGPL-3.0-or-later

// What the bridge accepts as a page's content and title, and the plain text and references it derives from the
// content. Ported from the Rath Forge Hub website (lib/hub/blocks.ts), so the website's pages move over unchanged.
// The app's editor is never trusted: whatever JSON arrives is checked here before it is stored, and the searchable
// text is computed here, never taken from the app.
//
// The check is an allow-list, down to the last key and value. A document the editor cannot open is a page nobody can
// read or repair, and the editor throws (or allocates without limit) on things that look harmless: a style it does
// not know, a heading level that is not a number, a table that says it has four billion header rows. So every prop,
// every style and every number in a table must be one the editor's (BlockNote 0.57) own schema has, with a value from
// that schema's domain.
//
// A block, as the editor saves it:
//   { id, type, props: { ... }, content, children: [block, ...] }
// `content` is a list of inline items for text blocks,
//   { type: "text", text, styles }  |  { type: "link", href, content: [text, ...] }
// an object for a table,
//   { type: "tableContent", columnWidths, headerRows, headerCols, rows: [{ cells: [cell, ...] }] }
//   cell: { type: "tableCell", content: [inline, ...], props }
// and absent for an image, a divider or a page reference.
//
// Three things are Forge's own, not the editor's (the app's editor schema defines them):
//   a block      { id, type: "pageLink", props: { pageId }, children }
//   inline items { type: "pageMention", props: { pageId } }  |  { type: "cardMention", props: { cardId } }
// Each is a reference and stores an id and nothing else: no title, no address, no status. What a reader sees is
// looked up when the page is shown, as that reader. Each id must be a UUID in lower case, each `props` must be there
// and hold that one key, and an inline reference has no `content`.

/** The block types a page may contain, by the editor's names. */
export const ALLOWED_BLOCK_TYPES = [
	'paragraph',
	'heading',
	'bulletListItem',
	'numberedListItem',
	'checkListItem',
	'quote',
	'codeBlock',
	'table',
	'image',
	'divider',
	// Forge's own: a subpage, or any page, shown as a row that opens it.
	'pageLink',
] as const;

/** The inline items that are references, and the one prop each must carry (an id). Forge's own, not the editor's. */
export const INLINE_REFERENCES = {pageMention: 'pageId', cardMention: 'cardId'} as const;
type InlineReference = keyof typeof INLINE_REFERENCES;
const isInlineReference = (type: unknown): type is InlineReference =>
	typeof type === 'string' && Object.hasOwn(INLINE_REFERENCES, type);

type BlockType = (typeof ALLOWED_BLOCK_TYPES)[number];

export type CheckedBlocks = {ok: true; blocks: Array<unknown>} | {ok: false; error: string};

const INVALID = 'This page could not be saved: its content is not valid.';
const BAD_LINK = 'Links must start with https://, http:// or mailto:.';
const BAD_IMAGE = 'Images must be uploaded to Forge.';
const TOO_MANY_REFERENCES = 'A page can hold up to 500 links to pages and cards.';
const unsupported = (type: string) =>
	`This page contains a kind of block that is not supported: ${type.length > 40 ? `${type.slice(0, 40)}…` : type}.`;

/** The size of a document as JSON, in UTF-8 bytes: what travels and what is stored. NATS messages stop at 1 MiB. */
const MAX_JSON_BYTES = 800_000;
const MAX_DEPTH = 12;
const MAX_TEXT_LENGTH = 200_000;
const MAX_ID_LENGTH = 100;
const MAX_TABLE_ROWS = 500;
const MAX_TABLE_COLUMNS = 50;
/** The most rows or columns one cell may span. */
const MAX_SPAN = 20;
/** Pixels: a column's width, an image's preview width. */
const MAX_WIDTH = 10_000;
const MAX_COLOUR_LENGTH = 200;
const MAX_LANGUAGE_LENGTH = 100;
/**
 * The most references one document may hold: page rows, page mentions and
 * card mentions together. Each is drawn by a component of its own and looked
 * up for every reader, so a megabyte of them (about thirteen thousand) would
 * be a page that is slow for everyone who opens it.
 */
export const MAX_REFERENCES_PER_PAGE = 500;

const ALLOWED = new Set<string>(ALLOWED_BLOCK_TYPES);
/** An id as the database writes one: a UUID in lower case. */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The only address an image may have: one the bridge's own upload route gave out (FILE_URL_PREFIX). */
const IMAGE = /^\/forge\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Thrown inside the walk; its message is the sentence for the user. */
class Refused extends Error {}
function refuse(sentence: string): never {
	throw new Refused(sentence);
}

// How many references the document being checked has shown so far. The check
// is one walk, from start to end, with nothing awaited: checkBlocks sets this
// to nothing before it starts, and nothing else can be checked in between.
let references = 0;
/** One more reference: refused once the document holds more than it may. */
function countReference(): void {
	references += 1;
	if (references > MAX_REFERENCES_PER_PAGE) refuse(TOO_MANY_REFERENCES);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

// Neither a NUL character nor half of a surrogate pair: the website's database could hold neither, no editor writes
// either, and the two sides keep one rule.
// biome-ignore lint/suspicious/noControlCharactersInRegex: the NUL character is what this refuses.
const BAD_TEXT = /\u0000|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
function str(value: unknown): string {
	if (typeof value !== 'string' || BAD_TEXT.test(value)) return refuse(INVALID);
	return value;
}

/** An object with no keys other than `known`. Anything the editor does not write is not stored. */
function shape(value: unknown, known: ReadonlyArray<string>): Json {
	if (!isObject(value)) return refuse(INVALID);
	for (const key of Object.keys(value)) if (!known.includes(key)) refuse(INVALID);
	return value;
}

// --- links ------------------------------------------------------------------------

/** The web or a mail address. */
const WEB_LINK = /^(https?:\/\/|mailto:)/i;
/** A dot, a slash or a backslash written as a percent escape: a path that hides where it goes. */
const ESCAPED_PATH_CHARACTER = /%(2e|2f|5c)/i;
/** Never asked for anything: only something to resolve a path against. */
const NOWHERE = 'https://forge.invalid';

/** A path of the app itself, which a browser will not resolve to anywhere outside /channels. */
function isAppPath(href: string): boolean {
	if (!href.startsWith('/channels/')) return false;
	// A backslash is a slash to a browser, "//" starts a host name or folds away, and an escaped dot is a dot.
	if (href.includes('\\') || href.includes('//', 1) || ESCAPED_PATH_CHARACTER.test(href)) return false;
	let resolved: URL;
	try {
		// As a browser resolves it: "." and ".." applied, tabs and line breaks dropped.
		resolved = new URL(href, NOWHERE);
	} catch {
		return false;
	}
	return resolved.origin === NOWHERE && resolved.pathname.startsWith('/channels/');
}

/**
 * Where a link may point: the web (https://, http://), a mail address
 * (mailto:), or a page of the app itself. An app path counts only when a
 * browser resolves it under /channels/: "/channels/../api/x",
 * "/channels/%2e%2e/x" and "/channels/..//evil.example/" start with
 * /channels/ and lead elsewhere. The app's editor applies the same rule.
 */
export function isAllowedLink(href: unknown): boolean {
	return typeof href === 'string' && (WEB_LINK.test(href) || isAppPath(href));
}

// --- props and styles: the installed editor's own, by name and by value ---------------

/** Whether a value is one a prop or a style may have. */
type Domain = (value: unknown) => boolean;

const yesOrNo: Domain = (value) => typeof value === 'boolean';
const anyText: Domain = (value) => typeof value === 'string' && !BAD_TEXT.test(value);
const oneOf =
	(...values: ReadonlyArray<unknown>): Domain =>
	(value) =>
		values.includes(value);
const wholeNumber =
	(min: number, max: number): Domain =>
	(value) =>
		typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
const anyNumber: Domain = (value) => typeof value === 'number' && Number.isFinite(value);
/** Pixels: more than nothing, and no more than any screen. */
const width: Domain = (value) => anyNumber(value) && (value as number) > 0 && (value as number) <= MAX_WIDTH;
/** A table column's width in pixels. The editor writes 0 for a column of a spanning cell that has no width of its own. */
const columnWidth: Domain = (value) => anyNumber(value) && (value as number) >= 0 && (value as number) <= MAX_WIDTH;

/** One line of text of at most `max` characters, with nothing in it that is not printed. */
const shortText =
	(max: number): Domain =>
	(value) =>
		typeof value === 'string' && value.length <= max && !BAD_TEXT.test(value) && !/\p{Cc}/u.test(value);

// A colour. In the editor's schema this is any text: its menus write the names
// of its palette ("default", "red", ...), and for pasted text it keeps the
// colour as CSS wrote it ("rgb(255, 0, 0)", "var(--x)", ...). So: a short line
// of text, without the characters that would make it more than one value.
const NOT_IN_A_COLOUR = /[<>"'`&;{}\\]/;
const colour: Domain = (value) => shortText(MAX_COLOUR_LENGTH)(value) && !NOT_IN_A_COLOUR.test(value as string);

const alignment = oneOf('left', 'center', 'right', 'justify');
/** A code block's language: a name, as the editor read it from what was pasted. */
const language = shortText(MAX_LANGUAGE_LENGTH);
/**
 * Where a numbered list starts. The editor takes it from what is typed
 * ("2024. " at the start of a line starts a list at 2024) and from pasted
 * lists, with no limit of its own, and writes "not a number" when a pasted
 * list said something else: that arrives here as null, and the editor then
 * counts from 1.
 */
const listStart: Domain = (value) => value === null || anyNumber(value);
/** The id of a page or a card. */
const uuid: Domain = (value) => typeof value === 'string' && UUID.test(value);

const COLOURS = {backgroundColor: colour, textColor: colour};
const TEXT_BLOCK = {...COLOURS, textAlignment: alignment};

/** Every prop of every allowed block type, with the values it may have. A name that is not here is refused. */
const BLOCK_PROPS: Record<BlockType, Record<string, Domain>> = {
	paragraph: TEXT_BLOCK,
	heading: {...TEXT_BLOCK, level: oneOf(1, 2, 3, 4, 5, 6), isToggleable: yesOrNo},
	bulletListItem: TEXT_BLOCK,
	numberedListItem: {...TEXT_BLOCK, start: listStart},
	checkListItem: {...TEXT_BLOCK, checked: yesOrNo},
	quote: COLOURS,
	codeBlock: {language},
	table: {textColor: colour},
	// `url` is checked on its own, first, with its own sentence (checkBlock).
	image: {
		textAlignment: alignment,
		backgroundColor: colour,
		name: anyText,
		url: anyText,
		caption: anyText,
		showPreview: yesOrNo,
		previewWidth: width,
	},
	divider: {},
	pageLink: {pageId: uuid},
};

/** The props a block of a type must carry: a reference without its id refers to nothing. */
const REQUIRED_PROPS: Partial<Record<BlockType, ReadonlyArray<string>>> = {pageLink: ['pageId']};

const CELL_PROPS: Record<string, Domain> = {
	...TEXT_BLOCK,
	colspan: wholeNumber(1, MAX_SPAN),
	rowspan: wholeNumber(1, MAX_SPAN),
};

const STYLES: Record<string, Domain> = {
	bold: yesOrNo,
	italic: yesOrNo,
	underline: yesOrNo,
	strike: yesOrNo,
	code: yesOrNo,
	textColor: colour,
	backgroundColor: colour,
};

/** The names of the props each allowed block type may carry: the installed editor's own, which the tests compare. */
export const ALLOWED_PROPS = Object.fromEntries(
	ALLOWED_BLOCK_TYPES.map((type) => [type, Object.keys(BLOCK_PROPS[type])]),
) as unknown as Record<BlockType, ReadonlyArray<string>>;
/** The names of the styles a piece of text may carry. */
export const ALLOWED_STYLES: ReadonlyArray<string> = Object.keys(STYLES);

/**
 * What each allowed block type holds, in the editor's words: "inline" (text
 * and links), "plain" (text only), "table", or "none". A block of a "none"
 * type with any `content` at all is refused: the editor throws on it.
 */
export const BLOCK_CONTENT: Record<BlockType, 'inline' | 'plain' | 'table' | 'none'> = {
	paragraph: 'inline',
	heading: 'inline',
	bulletListItem: 'inline',
	numberedListItem: 'inline',
	checkListItem: 'inline',
	quote: 'inline',
	codeBlock: 'plain',
	table: 'table',
	image: 'none',
	divider: 'none',
	pageLink: 'none',
};

/** An object whose every key is in `domains` and whose every value is in that key's domain. */
function known(value: unknown, domains: Record<string, Domain>): Json {
	if (!isObject(value)) return refuse(INVALID);
	for (const [key, item] of Object.entries(value)) {
		if (!Object.hasOwn(domains, key) || !domains[key](item)) refuse(INVALID);
	}
	return value;
}

// --- inline content -----------------------------------------------------------------

function checkText(item: unknown, o: {inLink?: boolean} = {}): void {
	if (typeof item === 'string') {
		str(item);
		return;
	}
	const text = shape(item, ['type', 'text', 'styles']);
	if (text.type !== 'text') refuse(INVALID);
	str(text.text);
	if (text.styles === undefined) return;
	const styles = known(text.styles, STYLES);
	// The editor's code style excludes every other style, and a link. Text
	// carrying both is not something it wrote, and it cannot open a document
	// that has it.
	if (styles.code && (o.inLink || Object.keys(styles).some((name) => name !== 'code' && styles[name]))) refuse(INVALID);
}

function checkLink(item: Json): void {
	shape(item, ['type', 'href', 'content']);
	if (!isAllowedLink(str(item.href))) refuse(BAD_LINK);
	if (typeof item.content === 'string') {
		str(item.content);
		return;
	}
	if (!Array.isArray(item.content)) refuse(INVALID);
	for (const text of item.content) checkText(text, {inLink: true});
}

/** A reference in a line of text: its type, and props holding its one id. Nothing else, and no content. */
function checkReference(item: Json, type: InlineReference): void {
	shape(item, ['type', 'props']);
	const prop = INLINE_REFERENCES[type];
	const props = shape(item.props, [prop]);
	if (!uuid(props[prop])) refuse(INVALID);
	countReference();
}

/** Inline content: text, or a list of texts and (unless it is `plain`) links and references. */
function checkInline(content: unknown, kind: 'inline' | 'plain' = 'inline'): void {
	if (typeof content === 'string') {
		str(content);
		return;
	}
	if (!Array.isArray(content)) refuse(INVALID);
	for (const item of content) {
		if (isObject(item) && item.type === 'link') {
			// The editor cannot put a link in a code block, and throws when given one.
			if (kind === 'plain') refuse(INVALID);
			checkLink(item);
		} else if (isObject(item) && isInlineReference(item.type)) {
			// Nor a reference. (Inside a link there is only text: checkLink refuses one there.)
			if (kind === 'plain') refuse(INVALID);
			checkReference(item, item.type);
		} else checkText(item);
	}
}

// --- tables -------------------------------------------------------------------------

function checkTable(content: unknown): void {
	const table = shape(content, ['type', 'columnWidths', 'headerRows', 'headerCols', 'rows']);
	if (table.type !== 'tableContent' || !Array.isArray(table.rows)) refuse(INVALID);
	const rows: Array<unknown> = table.rows;
	if (rows.length < 1 || rows.length > MAX_TABLE_ROWS) refuse(INVALID);

	// How many columns and rows each cell covers, row by row.
	const spans: Array<Array<{columns: number; rows: number}>> = [];
	let columns = 0;
	for (const row of rows) {
		const cells = shape(row, ['cells']).cells;
		if (!Array.isArray(cells) || cells.length < 1 || cells.length > MAX_TABLE_COLUMNS) refuse(INVALID);
		const rowSpans: Array<{columns: number; rows: number}> = [];
		for (const cell of cells) {
			if (!isObject(cell)) {
				// A cell written as its text, or as a list of inline items.
				checkInline(cell);
				rowSpans.push({columns: 1, rows: 1});
				continue;
			}
			shape(cell, ['type', 'content', 'props']);
			// The editor reads a cell's spans only when the cell has content too.
			if (cell.type !== 'tableCell' || cell.content === undefined) refuse(INVALID);
			checkInline(cell.content);
			const props = cell.props === undefined ? {} : known(cell.props, CELL_PROPS);
			rowSpans.push({
				columns: (props.colspan as number | undefined) ?? 1,
				rows: (props.rowspan as number | undefined) ?? 1,
			});
		}
		columns = Math.max(
			columns,
			rowSpans.reduce((sum, span) => sum + span.columns, 0),
		);
		spans.push(rowSpans);
	}
	if (columns > MAX_TABLE_COLUMNS) refuse(INVALID);

	// The editor allocates a list as long as these numbers say, so neither may
	// be more than the table has. (Its menus switch one header row and one
	// header column on and off, but what it writes is a count of the rows and
	// columns whose every cell is a header cell, and that can be more than one:
	// a header row in a table of one row makes every column a header column.)
	if (table.headerRows !== undefined && !wholeNumber(0, rows.length)(table.headerRows)) refuse(INVALID);
	if (table.headerCols !== undefined && !wholeNumber(0, columns)(table.headerCols)) refuse(INVALID);

	// Lay the cells out as the editor does: each goes to the first free place
	// in its row at or after its own index, and covers its spans from there. A
	// cell that finds no place in its row, reaches past the last row or column,
	// or lands on another cell is refused (the editor throws), and so is a
	// table with a place no cell covers (the editor never writes one).
	const taken = spans.map(() => new Array<boolean>(columns).fill(false));
	spans.forEach((rowSpans, row) => {
		rowSpans.forEach((span, index) => {
			let column = index;
			while (column < columns && taken[row][column]) column += 1;
			if (column + span.columns > columns || row + span.rows > spans.length) refuse(INVALID);
			for (let r = row; r < row + span.rows; r++) {
				for (let c = column; c < column + span.columns; c++) {
					if (taken[r][c]) refuse(INVALID);
					taken[r][c] = true;
				}
			}
		});
	});
	if (!taken.every((row) => row.every(Boolean))) refuse(INVALID);

	if (table.columnWidths !== undefined) {
		const widths: unknown = table.columnWidths;
		if (
			!Array.isArray(widths) ||
			widths.length > columns ||
			!widths.every((item) => item === null || columnWidth(item))
		)
			refuse(INVALID);
	}
}

// --- blocks -------------------------------------------------------------------------

function checkBlock(block: unknown, depth: number): void {
	if (depth > MAX_DEPTH || !isObject(block) || typeof block.type !== 'string') refuse(INVALID);
	const name = str(block.type);
	if (!ALLOWED.has(name)) refuse(unsupported(name));
	const type = name as BlockType;
	shape(block, ['id', 'type', 'props', 'content', 'children']);
	if (block.id !== undefined && str(block.id).length > MAX_ID_LENGTH) refuse(INVALID);

	if (block.props !== undefined) {
		if (!isObject(block.props)) refuse(INVALID);
		// An address to load: only an image has one, and only Forge's own. An
		// image that has no file yet has an empty address. Asked before anything
		// else about the props, so that whoever tries gets this sentence.
		const url = block.props.url;
		if ('url' in block.props && url !== '' && !(typeof url === 'string' && IMAGE.test(url))) refuse(BAD_IMAGE);
		known(block.props, BLOCK_PROPS[type]);
	}
	for (const name of REQUIRED_PROPS[type] ?? []) {
		if (!isObject(block.props) || !Object.hasOwn(block.props, name)) refuse(INVALID);
	}
	if (type === 'pageLink') countReference();

	const holds = BLOCK_CONTENT[type];
	if (holds === 'none') {
		if ('content' in block) refuse(INVALID);
	} else if (holds === 'table') {
		// A table without rows is not a table: the editor throws on it.
		checkTable(block.content);
	} else if (block.content !== undefined) {
		checkInline(block.content, holds);
	}

	if (block.children !== undefined) {
		if (!Array.isArray(block.children)) refuse(INVALID);
		for (const child of block.children) checkBlock(child, depth + 1);
	}
}

/**
 * Checks what a browser sent as a page's content. On success `blocks` is a
 * plain copy of it (only what JSON can hold) and is what must be stored; on
 * failure `error` is a sentence for the user and nothing may be stored.
 *
 *   * a list of blocks, at most 800,000 bytes as JSON (UTF-8), nested at
 *     most 12 levels deep, in the shape described at the top of this file;
 *   * only the block types in ALLOWED_BLOCK_TYPES, each with only the props
 *     the editor gives that type, and every value one the editor can hold;
 *   * text styles only by the editor's names, with its kinds of values;
 *   * tables of at most 500 rows and 50 columns, with no more header rows
 *     and header columns than they have rows and columns, whose cells (each
 *     spanning 1 to 20 rows and columns) fill the table exactly;
 *   * no `content` on an image, a divider or a page reference, no link and
 *     no reference in a code block, no reference inside a link;
 *   * every reference (a pageLink block, a pageMention or cardMention in a
 *     line of text) with exactly one prop, the id it refers to, a UUID,
 *     and at most 500 references in the whole document;
 *   * every link to https://, http://, mailto: or a path under /channels/;
 *   * every image address one of the bridge's own (/forge/files/<id>).
 *
 * The same check tells whether a stored document may be handed to the editor
 * (Docs.page asks before it sends one).
 */
export function checkBlocks(input: unknown): CheckedBlocks {
	if (!Array.isArray(input)) return {ok: false, error: INVALID};
	try {
		// Through JSON and back: what is checked and stored is exactly what the
		// database will hold. A value JSON cannot write (a cycle, a BigInt, a
		// structure too deep to walk) throws here.
		const json = JSON.stringify(input);
		// Every character is at least one byte: longer than the cap in characters is over it in bytes, without counting.
		if (
			typeof json !== 'string' ||
			json.length > MAX_JSON_BYTES ||
			new TextEncoder().encode(json).length > MAX_JSON_BYTES
		) {
			return {ok: false, error: INVALID};
		}
		const blocks: unknown = JSON.parse(json);
		if (!Array.isArray(blocks)) return {ok: false, error: INVALID};
		references = 0;
		for (const block of blocks) checkBlock(block, 1);
		return {ok: true, blocks};
	} catch (error) {
		return {ok: false, error: error instanceof Refused ? error.message : INVALID};
	}
}

// --- titles -------------------------------------------------------------------------

const TITLE_MAX_LENGTH = 500;

export type CheckedTitle = {ok: true; title: string} | {ok: false; error: string};

/**
 * A page's title as it will be stored: trimmed, not empty, at most 500
 * characters, and nothing the database cannot hold (a NUL character, half of
 * a surrogate pair: the same rule as for a page's text). Each refusal is a
 * sentence for the user.
 */
export function checkTitle(title: string): CheckedTitle {
	const clean = typeof title === 'string' ? title.trim() : '';
	if (clean === '') return {ok: false, error: 'A page needs a title.'};
	if (BAD_TEXT.test(clean)) return {ok: false, error: 'That title contains characters that cannot be saved.'};
	if (clean.length > TITLE_MAX_LENGTH)
		return {ok: false, error: `A title can be up to ${TITLE_MAX_LENGTH} characters.`};
	return {ok: true, title: clean};
}

// --- plain text -----------------------------------------------------------------

/**
 * The text of inline content of any shape: strings, items with `text`, items with `content`, lists of those.
 *
 * A reference (a page or a card mentioned in the line) has no words of its
 * own: what it shows is looked up for whoever reads the page, and is not this
 * page's text. It counts as the gap between two words, so "see [page] now" is
 * "see now" and "see[page]now" is "see now" too, never "seenow".
 */
function inlineText(value: unknown, depth: number): string {
	if (typeof value === 'string') return value;
	if (depth > 8 || typeof value !== 'object' || value === null) return '';
	if (Array.isArray(value)) {
		let text = '';
		let gap = false;
		for (const item of value) {
			if (isObject(item) && isInlineReference(item.type)) {
				gap = true;
				continue;
			}
			let piece = inlineText(item, depth + 1);
			if (gap && piece !== '') {
				if (/\s$/.test(text)) piece = piece.replace(/^[ \t]+/, '');
				else if (text !== '' && !/^\s/.test(piece)) text += ' ';
				gap = false;
			}
			text += piece;
		}
		// A reference at the end of the line leaves no space behind it.
		return gap ? text.replace(/[ \t]+$/, '') : text;
	}
	const item = value as Json;
	if (typeof item.text === 'string') return item.text;
	return 'content' in item ? inlineText(item.content, depth + 1) : '';
}

/**
 * The text of a document, for search: one line per block in document order
 * (children after their parent), one line per table row with a tab between
 * cells, an image's caption as its line. Blocks without text give no line.
 *
 * It walks whatever it is given and never throws: a shape it does not know
 * contributes nothing. The result is trimmed and at most 200,000 characters.
 */
export function blocksToText(blocks: Array<unknown>): string {
	const lines: Array<string> = [];
	let length = 0;
	const seen = new WeakSet<object>();

	const add = (line: string) => {
		const clean = line.replaceAll('\u0000', '').trim();
		if (clean === '') return;
		lines.push(clean);
		length += clean.length + 1;
	};

	const walk = (list: unknown, depth: number) => {
		if (!Array.isArray(list) || depth > 64) return;
		for (const block of list) {
			if (length > MAX_TEXT_LENGTH) return;
			if (!isObject(block) || seen.has(block)) continue;
			seen.add(block);

			const content = block.content;
			if (isObject(content) && Array.isArray(content.rows)) {
				for (const row of content.rows) {
					if (isObject(row) && Array.isArray(row.cells)) add(row.cells.map((cell) => inlineText(cell, 0)).join('\t'));
				}
			} else {
				add(inlineText(content, 0));
			}
			if (isObject(block.props) && typeof block.props.caption === 'string') add(block.props.caption);
			walk(block.children, depth + 1);
		}
	};

	try {
		walk(blocks, 0);
	} catch {
		// Whatever was collected so far is still text.
	}
	let text = lines.join('\n');
	if (text.length > MAX_TEXT_LENGTH) {
		text = text.slice(0, MAX_TEXT_LENGTH);
		// Not half of a character at the cut.
		if (/[\ud800-\udbff]$/.test(text)) text = text.slice(0, -1);
		text = text.trimEnd();
	}
	return text;
}

// --- references ---------------------------------------------------------------------

/** The ids a document refers to, each once, in the order they first appear. */
export type References = {
	/** Pages it links to: every pageLink block and every pageMention. */
	pageIds: Array<string>;
	/** Cards it mentions. */
	cardIds: Array<string>;
};

/**
 * The pages and cards a document refers to. This is what the bridge builds a
 * page's links from when it saves one ("Linked from"), always from the content
 * it has just checked and never from a list the app sent.
 *
 * Like blocksToText it walks whatever it is given and never throws: a shape it
 * does not know refers to nothing, and so does an id that is not a UUID.
 */
export function referencesOf(blocks: unknown): References {
	const pageIds = new Set<string>();
	const cardIds = new Set<string>();
	const seen = new WeakSet<object>();

	const inline = (value: unknown, depth: number): void => {
		if (depth > 8 || typeof value !== 'object' || value === null) return;
		if (Array.isArray(value)) {
			for (const item of value) inline(item, depth + 1);
			return;
		}
		const item = value as Json;
		if (isInlineReference(item.type)) {
			const id = isObject(item.props) ? item.props[INLINE_REFERENCES[item.type]] : undefined;
			if (uuid(id)) (item.type === 'pageMention' ? pageIds : cardIds).add(id as string);
		} else if ('content' in item) inline(item.content, depth + 1);
	};

	const walk = (list: unknown, depth: number): void => {
		if (!Array.isArray(list) || depth > 64) return;
		for (const block of list) {
			if (!isObject(block) || seen.has(block)) continue;
			seen.add(block);
			if (block.type === 'pageLink' && isObject(block.props) && uuid(block.props.pageId))
				pageIds.add(block.props.pageId as string);
			const content = block.content;
			if (isObject(content) && Array.isArray(content.rows)) {
				for (const row of content.rows) if (isObject(row) && Array.isArray(row.cells)) inline(row.cells, 0);
			} else inline(content, 0);
			walk(block.children, depth + 1);
		}
	};

	try {
		walk(blocks, 0);
	} catch {
		// Whatever was found so far is still referred to.
	}
	return {pageIds: [...pageIds], cardIds: [...cardIds]};
}
