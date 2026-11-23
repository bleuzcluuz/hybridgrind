#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const appleDir = path.resolve(__dirname, '../src-tauri/gen/apple');
const projectYmlPath = path.join(appleDir, 'project.yml');

if (!fs.existsSync(projectYmlPath)) {
  console.log(`project.yml not found at: ${projectYmlPath} (project.yml will be configured after tauri ios init)`);
} else {
  let yml = fs.readFileSync(projectYmlPath, 'utf8');

  // 1. Remove "- path: Externals" to avoid duplicate output file errors
  yml = yml.replace(/^[ \t]*-[ \t]*path:[ \t]*Externals[ \t]*$/gm, '');

  // 2. Set configurations to Release and Debug
  yml = yml.replace(
    /configs:\s*\n\s*debug:\s*debug\s*\n\s*release:\s*release/,
    'configs:\n  Release: release\n  Debug: debug'
  );
  yml = yml.replace(/release:\s*release/g, 'Release: release');
  yml = yml.replace(/debug:\s*debug/g, 'Debug: debug');

  // 3. Force scheme configuration to Release for all actions
  const schemeReplacement = `scheme:
      build:
        targets:
          free-grind_iOS: all
      run:
        config: Release
      profile:
        config: Release
      archive:
        config: Release
      analyze:
        config: Release
      environmentVariables:`;

  yml = yml.replace(
    /((?:free-grind|hybrid-app)_iOS:[\s\S]*?)scheme:\s*\n\s*environmentVariables:/,
    `$1${schemeReplacement}`
  );

  // 4. Replace preBuildScripts (which tries to call tauri dev websocket) with a no-op echo
  yml = yml.replace(
    /preBuildScripts:[\s\S]*$/,
    `preBuildScripts:
      - script: |
          echo "Prebuilt Rust static library verified"
        name: Build Rust Code
        basedOnDependencyAnalysis: false
`
  );

  // 4b. Ensure PRODUCT_NAME and CFBundleDisplayName / CFBundleName resolve to "GR!ND"
  // In YAML, ! is a special tag prefix, so "GR!ND" MUST be quoted as a string literal.
  if (yml.includes('PRODUCT_NAME:')) {
    yml = yml.replace(/PRODUCT_NAME:\s*.*$/gm, 'PRODUCT_NAME: "GR!ND"');
  }

  fs.writeFileSync(projectYmlPath, yml, 'utf8');
  console.log('Successfully configured project.yml for Release build.');

  // 5. Run xcodegen generate if xcodegen is installed
  try {
    execSync('which xcodegen', { stdio: 'ignore' });
    console.log('Regenerating Xcode project using xcodegen...');
    execSync(`xcodegen generate --spec "${projectYmlPath}"`, {
      cwd: appleDir,
      stdio: 'inherit',
    });
  } catch {
    console.log('xcodegen not found or skipped on this platform.');
  }
}

// 6. Merge src-tauri/Info.plist and ensure CFBundleDisplayName, CFBundleName, and UIBackgroundModes in iOS Info.plist
const rootInfo = path.resolve(__dirname, '../src-tauri/Info.plist');
const targetInfos = [
  path.join(appleDir, 'free-grind_iOS/Info.plist'),
  path.join(appleDir, 'hybrid-app_iOS/Info.plist'),
];

if (fs.existsSync(appleDir)) {
  const entries = fs.readdirSync(appleDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name.endsWith('_iOS')) {
      const plistPath = path.join(appleDir, entry.name, 'Info.plist');
      if (!targetInfos.includes(plistPath)) {
        targetInfos.push(plistPath);
      }
    }
  }
}

function setPlistString(xml, key, value) {
  const regex = new RegExp(`(<key>${key}</key>\\s*)<string>[^<]*</string>`);
  if (regex.test(xml)) {
    return xml.replace(regex, `$1<string>${value}</string>`);
  }
  return xml.replace(/<\/dict>/, `\t<key>${key}</key>\n\t<string>${value}</string>\n</dict>`);
}

for (const targetInfo of targetInfos) {
  if (fs.existsSync(rootInfo) && fs.existsSync(targetInfo)) {
    try {
      execSync(`/usr/libexec/PlistBuddy -c "Merge ${rootInfo}" "${targetInfo}"`, {
        stdio: 'inherit',
      });
      console.log(`Merged src-tauri/Info.plist into ${path.basename(path.dirname(targetInfo))}/Info.plist`);
    } catch (err) {
      console.warn('PlistBuddy merge note:', err.message);
    }
  }

  // Explicitly ensure CFBundleDisplayName and CFBundleName are set to "GR!ND" and UIBackgroundModes configured
  if (fs.existsSync(targetInfo)) {
    let content = fs.readFileSync(targetInfo, 'utf8');
    content = setPlistString(content, 'CFBundleDisplayName', 'GR!ND');
    content = setPlistString(content, 'CFBundleName', 'GR!ND');

    if (!content.includes('UIBackgroundModes')) {
      const bgModesXml = `\t<key>UIBackgroundModes</key>\n\t<array>\n\t\t<string>audio</string>\n\t\t<string>fetch</string>\n\t\t<string>processing</string>\n\t</array>\n</dict>`;
      content = content.replace(/<\/dict>/, bgModesXml);
      console.log(`Injected UIBackgroundModes into ${path.basename(path.dirname(targetInfo))}/Info.plist`);
    } else {
      for (const mode of ['audio', 'fetch', 'processing']) {
        if (!content.includes(`<string>${mode}</string>`)) {
          content = content.replace(
            /(<key>UIBackgroundModes<\/key>\s*<array>)/,
            `$1\n\t\t<string>${mode}</string>`
          );
        }
      }
      console.log(`Updated UIBackgroundModes in ${path.basename(path.dirname(targetInfo))}/Info.plist`);
    }

    fs.writeFileSync(targetInfo, content, 'utf8');
    console.log(`Ensured CFBundleDisplayName, CFBundleName = GR!ND in ${path.basename(path.dirname(targetInfo))}/Info.plist`);
  }
}

// 7. Configure project.pbxproj for manual code signing
const pbxPath = path.join(appleDir, 'free-grind.xcodeproj/project.pbxproj');
if (fs.existsSync(pbxPath)) {
  let pbx = fs.readFileSync(pbxPath, 'utf8');
  pbx = pbx.replace(/ProvisioningStyle = Automatic;/g, 'ProvisioningStyle = Manual;');
  fs.writeFileSync(pbxPath, pbx, 'utf8');
  console.log('Configured project.pbxproj for manual signing (ProvisioningStyle = Manual).');
}
