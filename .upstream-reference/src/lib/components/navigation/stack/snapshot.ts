import type { Attachment } from "svelte/attachments";

export type Snapshot = {
	node: HTMLElement;
	path: string;
	restore: () => void;
	showsNavBar?: boolean;
};

type UnseenRows = ReadonlyMap<Element, { blockSize: string }>;

type SnapshotMode = {
	slot: string;
	stripped: readonly string[];
	stillMedia: boolean;
	inheritsVisibility: boolean;
};

const PANE_MODE: SnapshotMode = {
	slot: "page-stack-ghost",
	stripped: ["id", "data-slot"],
	stillMedia: false,
	inheritsVisibility: false,
};

const SCREEN_MODE: SnapshotMode = {
	slot: "screen-ghost",
	stripped: ["id", "data-fixed-header"],
	stillMedia: true,
	inheritsVisibility: true,
};

const FORM_FIELDS = "input, textarea, select";
const OFFSCREEN_SKIPPED = "[data-offscreen-skip]";
const TRANSIENT_LAYERS = [
	"page-stack-ghost",
	"page-stack-dim",
	"live-stack-dim",
	"voice-recording-bar",
];
const LIST_ROWS = ["conversation-row", "message"];
const STACK_PANES = ["page-stack-pane", "live-stack-base", "live-stack-sheet"];
const NAV_BAR = '[data-slot="navbar"]';
const NAV_BAR_COPY = "screen-ghost-navbar";
const COVERED = "[data-covered]";
const OUT_OF_SIGHT = `[inert], ${COVERED}`;
const STILL_VIDEO_ATTRIBUTES = ["src", "autoplay"];
const BLOCK_EDGES = [
	"paddingTop",
	"paddingBottom",
	"borderTopWidth",
	"borderBottomWidth",
] as const;

const scrolledIn = new WeakMap<HTMLElement, Set<Element>>();

export const trackScrolled: Attachment<HTMLElement> = (pane) => {
	const scrolled = new Set<Element>();
	scrolledIn.set(pane, scrolled);
	const remember = ({ target }: Event) => {
		if (!(target instanceof Element) || scrolled.has(target)) return;
		for (const element of scrolled)
			if (!pane.contains(element)) scrolled.delete(element);
		scrolled.add(target);
	};
	pane.addEventListener("scroll", remember, { capture: true, passive: true });
	return () => {
		pane.removeEventListener("scroll", remember, { capture: true });
		scrolledIn.delete(pane);
	};
};

function nearViewport({ top, bottom }: DOMRect): boolean {
	return bottom > -innerHeight && top < innerHeight * 2;
}

export function unseenRows(root: HTMLElement): UnseenRows {
	const unseen = new Map<Element, { blockSize: string }>();
	for (const row of root.querySelectorAll(slotSelector(LIST_ROWS))) {
		if (row.closest(COVERED)) {
			unseen.set(row, { blockSize: "" });
			continue;
		}
		const rect = row.getBoundingClientRect();
		if (!nearViewport(rect))
			unseen.set(row, { blockSize: `${rect.height}px` });
	}
	return unseen;
}

export function countSeenElements({
	root,
	unseen,
}: {
	root: HTMLElement;
	unseen: UnseenRows;
}): number {
	const all = root.getElementsByTagName("*").length;
	return [...unseen.keys()].reduce(
		(seen, row) => seen - row.getElementsByTagName("*").length,
		all,
	);
}

function cloneSeen({
	root,
	unseen,
}: {
	root: HTMLElement;
	unseen: UnseenRows;
}): HTMLElement {
	const holdsUnseen = new Set<Node>();
	for (const row of unseen.keys()) {
		let holder: Element | null = row.parentElement;
		while (holder && root.contains(holder) && !holdsUnseen.has(holder)) {
			holdsUnseen.add(holder);
			holder = holder.parentElement;
		}
	}

	const copyOf = (node: Node): Node => {
		const blank = node instanceof Element ? unseen.get(node) : undefined;
		if (blank) {
			const copy = node.cloneNode(false) as HTMLElement;
			copy.style.blockSize = blank.blockSize;
			return copy;
		}
		if (!holdsUnseen.has(node)) return node.cloneNode(true);
		const copy = node.cloneNode(false) as Element;
		copy.append(...[...node.childNodes].map(copyOf));
		return copy;
	};
	return copyOf(root) as HTMLElement;
}

function seenMatches<Match extends Element>({
	pane,
	selector,
	unseen,
}: {
	pane: HTMLElement;
	selector: string;
	unseen: UnseenRows;
}): Match[] {
	const rows = slotSelector(LIST_ROWS);
	return [...pane.querySelectorAll<Match>(selector)].filter((element) => {
		const row = element.parentElement?.closest(rows);
		return !row || !unseen.has(row);
	});
}

function childPath({
	root,
	element,
}: {
	root: Element;
	element: Element;
}): number[] {
	const path: number[] = [];
	let node = element;
	while (node !== root && node.parentElement) {
		path.unshift([...node.parentElement.children].indexOf(node));
		node = node.parentElement;
	}
	return path;
}

function follow({
	root,
	path,
}: {
	root: Element;
	path: number[];
}): Element | undefined {
	return path.reduce<Element | undefined>(
		(node, index) => node?.children[index],
		root,
	);
}

function scrollCarriers({
	pane,
	clone,
}: {
	pane: HTMLElement;
	clone: HTMLElement;
}) {
	const scrolled = scrolledIn.get(pane);
	if (!scrolled) return [];
	return [...scrolled].flatMap((source) => {
		if (!pane.contains(source)) {
			scrolled.delete(source);
			return [];
		}
		const copy = follow({
			root: clone,
			path: childPath({ root: pane, element: source }),
		});
		if (!copy) return [];
		const { scrollTop, scrollLeft } = source;
		return [
			() => {
				copy.scrollTop = scrollTop;
				copy.scrollLeft = scrollLeft;
			},
		];
	});
}

function contentBlockSize(element: HTMLElement): number {
	const style = getComputedStyle(element);
	return BLOCK_EDGES.reduce(
		(size, edge) => size - parseFloat(style[edge]),
		element.getBoundingClientRect().height,
	);
}

function sizePins({
	pane,
	clone,
	unseen,
}: {
	pane: HTMLElement;
	clone: HTMLElement;
	unseen: UnseenRows;
}) {
	const copies = clone.querySelectorAll<HTMLElement>(OFFSCREEN_SKIPPED);
	return seenMatches<HTMLElement>({
		pane,
		selector: OFFSCREEN_SKIPPED,
		unseen,
	}).flatMap((source, index) => {
		const copy = copies[index];
		if (!copy) return [];
		const height = `${contentBlockSize(source)}px`;
		return [
			() => {
				copy.style.containIntrinsicBlockSize = height;
			},
		];
	});
}

function formValue(field: Element) {
	if (field instanceof HTMLInputElement)
		return { value: field.value, checked: field.checked };
	if (field instanceof HTMLTextAreaElement) return { value: field.value };
	if (field instanceof HTMLSelectElement)
		return { selectedIndex: field.selectedIndex };
	return {};
}

function formCarriers({
	pane,
	clone,
	unseen,
}: {
	pane: HTMLElement;
	clone: HTMLElement;
	unseen: UnseenRows;
}) {
	const copies = clone.querySelectorAll(FORM_FIELDS);
	return seenMatches({ pane, selector: FORM_FIELDS, unseen }).flatMap(
		(field, index) => {
			const copy = copies[index];
			if (!copy) return [];
			const value = formValue(field);
			return [() => Object.assign(copy, value)];
		},
	);
}

function slotSelector(slots: string[]): string {
	return slots.map((slot) => `[data-slot="${slot}"]`).join(", ");
}

function selfAndDescendants({
	root,
	selector,
}: {
	root: HTMLElement;
	selector: string;
}): HTMLElement[] {
	const descendants = [...root.querySelectorAll<HTMLElement>(selector)];
	return root.matches(selector) ? [root, ...descendants] : descendants;
}

function sanitize(clone: HTMLElement): void {
	for (const layer of clone.querySelectorAll(slotSelector(TRANSIENT_LAYERS)))
		layer.remove();
	for (const pane of selfAndDescendants({
		root: clone,
		selector: slotSelector(STACK_PANES),
	})) {
		pane.style.removeProperty("transform");
		pane.style.removeProperty("opacity");
		pane.removeAttribute("data-slot");
	}
}

function stripAttributes({
	clone,
	stripped,
}: {
	clone: HTMLElement;
	stripped: readonly string[];
}): void {
	for (const attribute of stripped) {
		clone.removeAttribute(attribute);
		for (const element of clone.querySelectorAll(`[${attribute}]`))
			element.removeAttribute(attribute);
	}
}

function stillVideos(clone: HTMLElement): void {
	for (const video of clone.querySelectorAll("video")) {
		video.autoplay = false;
		for (const attribute of STILL_VIDEO_ATTRIBUTES)
			video.removeAttribute(attribute);
	}
}

function inheritVisibility(clone: HTMLElement): void {
	for (const element of clone.querySelectorAll<HTMLElement>(
		'[style*="visibility"]',
	))
		if (element.style.visibility === "visible")
			element.style.removeProperty("visibility");
}

function snapshot({
	root,
	path,
	mode,
	unseen,
}: {
	root: HTMLElement;
	path: string;
	mode: SnapshotMode;
	unseen: UnseenRows;
}): Snapshot {
	const clone = cloneSeen({ root, unseen });
	const carried = [
		...sizePins({ pane: root, clone, unseen }),
		...scrollCarriers({ pane: root, clone }),
		...formCarriers({ pane: root, clone, unseen }),
	];

	sanitize(clone);
	stripAttributes({ clone, stripped: mode.stripped });
	if (mode.stillMedia) stillVideos(clone);
	if (mode.inheritsVisibility) inheritVisibility(clone);
	clone.inert = true;
	clone.setAttribute("aria-hidden", "true");
	clone.dataset.slot = mode.slot;

	return {
		node: clone,
		path,
		restore: () => carried.forEach((apply) => apply()),
	};
}

export function snapshotPane({
	pane,
	path,
}: {
	pane: HTMLElement;
	path: string;
}): Snapshot {
	return snapshot({ root: pane, path, mode: PANE_MODE, unseen: new Map() });
}

function showsNavBar(root: HTMLElement): boolean {
	const navBars = [...root.querySelectorAll<HTMLElement>(NAV_BAR)];
	return (
		navBars.length === 0 ||
		navBars.some(
			(navBar) => !navBar.hidden && navBar.closest(OUT_OF_SIGHT) === null,
		)
	);
}

function navBarCopy(navBar: HTMLElement): HTMLElement {
	const copy = navBar.cloneNode(true) as HTMLElement;
	stripAttributes({ clone: copy, stripped: SCREEN_MODE.stripped });
	inheritVisibility(copy);
	copy.dataset.slot = NAV_BAR_COPY;
	return copy;
}

export function snapshotScreen({
	root,
	path,
	navBar = null,
	unseen = unseenRows(root),
}: {
	root: HTMLElement;
	path: string;
	navBar?: HTMLElement | null;
	unseen?: UnseenRows;
}): Snapshot {
	const picture = snapshot({ root, path, mode: SCREEN_MODE, unseen });
	if (navBar) picture.node.append(navBarCopy(navBar));
	return { ...picture, showsNavBar: showsNavBar(root) };
}
