import { expect, it } from "vitest";

import { appleVersion } from "./apple-version";

const releases = [
	{ version: "0.1.0-rc.2.1", code: 12010, apple: "0.1.12010" },
	{ version: "0.1.0-rc.3", code: 13000, apple: "0.1.13000" },
	{ version: "0.1.0", code: 100000, apple: "0.1.100000" },
	{ version: "0.1.1", code: 101000, apple: "0.1.101000" },
	{ version: "0.2.0-rc.1", code: 199010, apple: "0.1.199010" },
	{ version: "0.2.0", code: 200000, apple: "0.2.0" },
	{ version: "1.0.0", code: 10000000, apple: "1.0.0" },
];

it.each(releases)("ships $version as $apple", ({ version, code, apple }) => {
	expect(appleVersion({ version, code })).toBe(apple);
});

it("raises the version with every release", () => {
	const shipped = releases.map(appleVersion);
	const ascending = shipped.toSorted((a, b) =>
		a.localeCompare(b, "en", { numeric: true }),
	);
	expect(shipped).toEqual(ascending);
	expect(new Set(shipped).size).toBe(shipped.length);
});

it("keeps the number for main's -dev version", () => {
	expect(appleVersion({ version: "0.1.0-rc.3-dev", code: 13000 })).toBe(
		"0.1.13000",
	);
});
