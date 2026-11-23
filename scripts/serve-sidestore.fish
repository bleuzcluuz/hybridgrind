#!/usr/bin/env fish

# Ensure we have our local LAN IP address
set -l LAN_IP (ip -4 route get 1.1.1.1 2>/dev/null | awk '{print $7; exit}')
if test -z "$LAN_IP"
    set LAN_IP (hostname -I 2>/dev/null | awk '{print $1}')
end
if test -z "$LAN_IP"
    set LAN_IP "127.0.0.1"
end

echo "==> Detected LAN IP: $LAN_IP"

# Resolve repo root directory
set -l SCRIPT_DIR (cd (dirname (status filename)); and pwd)
set -l REPO_ROOT (cd "$SCRIPT_DIR/.."; and pwd)
cd "$REPO_ROOT"

set -l REPO "bleuzcluuz/hybrid-grind-ios"
set -l FEED_DIR "/tmp/sidestore-feed"

echo "==> Querying latest GitHub Actions run on main for $REPO..."
set -l RUN_ID (gh run list --repo "$REPO" --branch main --limit 1 --json databaseId -q '.[0].databaseId')

if test -z "$RUN_ID"
    echo "Error: No GitHub Actions runs found for $REPO on main."
    exit 1
end

echo "==> Watching GitHub Actions run #$RUN_ID..."
gh run watch "$RUN_ID" --repo "$REPO"
if test $status -ne 0
    echo "Error: GitHub Actions run #$RUN_ID failed or was cancelled."
    exit 1
end

# Prepare the local feed directory
rm -rf "$FEED_DIR"
mkdir -p "$FEED_DIR"

echo "==> Downloading HybridGrind-unsigned.ipa artifact from run #$RUN_ID..."
gh run download "$RUN_ID" --repo "$REPO" --name HybridGrind-unsigned.ipa --dir "$FEED_DIR"

# Ensure the .ipa is directly inside $FEED_DIR
if test -f "$FEED_DIR/HybridGrind-unsigned.ipa/HybridGrind-unsigned.ipa"
    mv "$FEED_DIR/HybridGrind-unsigned.ipa/HybridGrind-unsigned.ipa" "$FEED_DIR/HybridGrind-unsigned.ipa.tmp"
    rm -rf "$FEED_DIR/HybridGrind-unsigned.ipa"
    mv "$FEED_DIR/HybridGrind-unsigned.ipa.tmp" "$FEED_DIR/HybridGrind-unsigned.ipa"
else if not test -f "$FEED_DIR/HybridGrind-unsigned.ipa"
    set -l FOUND (find "$FEED_DIR" -name "*.ipa" | head -n 1)
    if test -n "$FOUND"
        mv "$FOUND" "$FEED_DIR/HybridGrind-unsigned.ipa"
    else
        echo "Error: HybridGrind-unsigned.ipa not found in $FEED_DIR after download."
        exit 1
    end
end

set -l IPA_FILE "$FEED_DIR/HybridGrind-unsigned.ipa"
set -l IPA_SIZE (wc -c < "$IPA_FILE" | string trim)
set -l ISO_DATE (date -u +"%Y-%m-%d")
set -l VERSION "0.5.4"

# Copy app icon if available for SideStore UI
if test -f "$REPO_ROOT/src-tauri/app-icon.png"
    cp "$REPO_ROOT/src-tauri/app-icon.png" "$FEED_DIR/icon.png"
else if test -f "$REPO_ROOT/src-tauri/icons/128x128@2x.png"
    cp "$REPO_ROOT/src-tauri/icons/128x128@2x.png" "$FEED_DIR/icon.png"
end

echo "==> Generating $FEED_DIR/source.json..."
echo "{
  \"name\": \"GR!ND (Local)\",
  \"identifier\": \"com.personal.hybridgrind.source\",
  \"sourceURL\": \"http://$LAN_IP:8787/source.json\",
  \"apps\": [
    {
      \"name\": \"GR!ND\",
      \"bundleIdentifier\": \"com.personal.hybridgrind\",
      \"developerName\": \"HybridGrind\",
      \"subtitle\": \"Grindr Client with privacy features\",
      \"localizedDescription\": \"GR!ND client for iOS with OpenGrind network core and privacy enhancements.\",
      \"iconURL\": \"http://$LAN_IP:8787/icon.png\",
      \"tintColor\": \"#f5a623\",
      \"version\": \"$VERSION\",
      \"buildVersion\": \"$RUN_ID\",
      \"versionDate\": \"$ISO_DATE\",
      \"versionDescription\": \"Automated build $VERSION (build $RUN_ID)\",
      \"downloadURL\": \"http://$LAN_IP:8787/HybridGrind-unsigned.ipa\",
      \"size\": $IPA_SIZE,
      \"minOSVersion\": \"14.0\",
      \"versions\": [
        {
          \"version\": \"$VERSION\",
          \"buildVersion\": \"$RUN_ID\",
          \"date\": \"$ISO_DATE\",
          \"localizedDescription\": \"Automated build $VERSION (build $RUN_ID)\",
          \"downloadURL\": \"http://$LAN_IP:8787/HybridGrind-unsigned.ipa\",
          \"size\": $IPA_SIZE,
          \"minOSVersion\": \"14.0\"
        }
      ]
    }
  ],
  \"news\": []
}" > "$FEED_DIR/source.json"

echo ""
echo "============================================================"
echo " SideStore / AltStore Local LAN Feed is Ready!"
echo "============================================================"
echo " Source URL: http://$LAN_IP:8787/source.json"
echo " IPA URL:    http://$LAN_IP:8787/HybridGrind-unsigned.ipa"
echo " Bundle ID:  com.personal.hybridgrind"
echo " Version:    $VERSION (build $RUN_ID)"
echo " File Size:  $IPA_SIZE bytes"
echo "============================================================"
echo "Instructions for SideStore / AltStore:"
echo " 1. Ensure your iPhone is connected to the same local Wi-Fi."
echo " 2. Open SideStore -> Sources -> '+'"
echo " 3. Enter URL: http://$LAN_IP:8787/source.json"
echo " 4. Install or refresh Hybrid Grind."
echo "============================================================"
echo "Serving feed at http://$LAN_IP:8787/ (Press Ctrl+C to stop)..."
echo ""

python3 -m http.server 8787 --directory "$FEED_DIR"
