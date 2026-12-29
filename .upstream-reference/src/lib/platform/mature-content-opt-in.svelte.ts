let shown = $state(false);

export function matureContentShown(): boolean {
	return shown;
}

export function setMatureContentShown(value: boolean): void {
	shown = value;
}
