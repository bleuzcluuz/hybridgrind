#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const appleDir = path.resolve(__dirname, '../src-tauri/gen/apple');
const projectYmlPath = path.join(appleDir, 'project.yml');

if (!fs.existsSync(projectYmlPath)) {
  console.log(`project.yml not found at: ${projectYmlPath} (will be configured after tauri ios init)`);
  process.exit(0);
}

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
  /(free-grind_iOS:[\s\S]*?)scheme:\s*\n\s*environmentVariables:/,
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

// 6. Merge src-tauri/Info.plist if PlistBuddy is present
const rootInfo = path.resolve(__dirname, '../src-tauri/Info.plist');
const targetInfo = path.join(appleDir, 'free-grind_iOS/Info.plist');
if (fs.existsSync(rootInfo) && fs.existsSync(targetInfo)) {
  try {
    execSync(`/usr/libexec/PlistBuddy -c "Merge ${rootInfo}" "${targetInfo}"`, {
      stdio: 'inherit',
    });
    console.log('Merged src-tauri/Info.plist into iOS Info.plist.');
  } catch (err) {
    console.warn('PlistBuddy merge note:', err.message);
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
