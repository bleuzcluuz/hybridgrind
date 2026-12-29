import { appleVersion } from "./apple-version";

export type Occurrence = { file: string; literal: string };

export function versionOccurrences({
	version,
	code,
}: {
	version: string;
	code: number;
}): Occurrence[] {
	const shortVersion = appleVersion({ version, code });
	return [
		{ file: "package.json", literal: `"version": "${version}"` },
		{ file: "src-tauri/Cargo.toml", literal: `\nversion = "${version}"\n` },
		{
			file: "src-tauri/tauri.conf.json",
			literal: `"version": "${version}"`,
		},
		{
			file: "src-tauri/tauri.conf.json",
			literal: `"versionCode": ${code}`,
		},
		{
			file: "src-tauri/tauri.ios.conf.json",
			literal: `"bundleVersion": "${code}"`,
		},
		{
			file: "src-tauri/Info.ios.plist",
			literal: `<key>CFBundleShortVersionString</key>\n\t<string>${shortVersion}</string>`,
		},
		{
			file: "src-tauri/gen/apple/project.yml",
			literal: `CFBundleShortVersionString: &shortVersion ${shortVersion}\n`,
		},
		{
			file: "src-tauri/gen/apple/project.yml",
			literal: `CFBundleVersion: &bundleVersion "${code}"\n`,
		},
		{
			file: "src-tauri/gen/apple/open-grind_iOS/Info.plist",
			literal: `<key>CFBundleShortVersionString</key>\n\t<string>${shortVersion}</string>`,
		},
		{
			file: "src-tauri/gen/apple/open-grind_iOS/Info.plist",
			literal: `<key>CFBundleVersion</key>\n\t<string>${code}</string>`,
		},
		{
			file: "src-tauri/gen/apple/NotificationService/Info.plist",
			literal: `<key>CFBundleShortVersionString</key>\n\t<string>${shortVersion}</string>`,
		},
		{
			file: "src-tauri/gen/apple/NotificationService/Info.plist",
			literal: `<key>CFBundleVersion</key>\n\t<string>${code}</string>`,
		},
		{
			file: "src-tauri/Cargo.lock",
			literal: `name = "open-grind"\nversion = "${version}"`,
		},
	];
}
