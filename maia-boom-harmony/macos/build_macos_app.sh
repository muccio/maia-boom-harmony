#!/bin/bash
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ROOT_DIR="$(cd "$PROJECT_DIR/.." && pwd)"
APP_NAME="Maia Boom Harmony 22"
APP_BUNDLE="$ROOT_DIR/${APP_NAME}.app"
BUILD_TMP="$PROJECT_DIR/macos/build"

echo "==> 1/5 Building web production bundle..."
cd "$PROJECT_DIR"
npm run build

echo "==> 2/5 Generating macOS AppIcon.icns..."
rm -rf "$BUILD_TMP"
mkdir -p "$BUILD_TMP/AppIcon.iconset"
swift "$PROJECT_DIR/macos/make_icon.swift" "$BUILD_TMP/icon_1024.png"

for sz in 16 32 128 256 512; do
  sips -z $sz $sz "$BUILD_TMP/icon_1024.png" --out "$BUILD_TMP/AppIcon.iconset/icon_${sz}x${sz}.png" >/dev/null
  dbl=$((sz * 2))
  sips -z $dbl $dbl "$BUILD_TMP/icon_1024.png" --out "$BUILD_TMP/AppIcon.iconset/icon_${sz}x${sz}@2x.png" >/dev/null
done
iconutil -c icns "$BUILD_TMP/AppIcon.iconset" -o "$BUILD_TMP/AppIcon.icns"

echo "==> 3/5 Compiling native Swift macOS binary..."
mkdir -p "$APP_BUNDLE/Contents/MacOS" "$APP_BUNDLE/Contents/Resources/web"
swiftc -O \
  -framework Cocoa \
  -framework WebKit \
  "$PROJECT_DIR/macos/main.swift" \
  -o "$APP_BUNDLE/Contents/MacOS/MaiaBoomHarmony22"

echo "==> 4/5 Bundling resources & Info.plist..."
rm -rf "$APP_BUNDLE/Contents/Resources/web"
cp -R "$PROJECT_DIR/dist" "$APP_BUNDLE/Contents/Resources/web"
cp "$BUILD_TMP/AppIcon.icns" "$APP_BUNDLE/Contents/Resources/AppIcon.icns"

cat > "$APP_BUNDLE/Contents/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Maia Boom Harmony 22</string>
  <key>CFBundleDisplayName</key>
  <string>Maia Boom Harmony 22</string>
  <key>CFBundleIdentifier</key>
  <string>com.maiaboom.harmony22</string>
  <key>CFBundleVersion</key>
  <string>1.0.0</string>
  <key>CFBundleShortVersionString</key>
  <string>22.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>MaiaBoomHarmony22</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsLocalNetworking</key>
    <true/>
  </dict>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>Maia Boom Harmony Project</string>
      <key>CFBundleTypeExtensions</key>
      <array>
        <string>mbh</string>
      </array>
      <key>CFBundleTypeRole</key>
      <string>Editor</string>
    </dict>
  </array>
</dict>
</plist>
EOF

echo "==> 5/5 Ad-hoc codesigning .app bundle..."
codesign --force --deep --sign - "$APP_BUNDLE"

echo ""
echo "DONE! Standalone macOS app created at:"
echo "  $APP_BUNDLE"
du -sh "$APP_BUNDLE"
