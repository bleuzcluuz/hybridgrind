import { requireVersion } from "./semver";

const FIRST_SEMVER_CODE = 200_000;

export function appleVersion({
	version,
	code,
}: {
	version: string;
	code: number;
}): string {
	if (code < FIRST_SEMVER_CODE) return `0.1.${code}`;
	const { major, minor, patch } = requireVersion(version);
	return `${major}.${minor}.${patch}`;
}
