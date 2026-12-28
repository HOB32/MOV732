# Android phone and TV client

The small Android WebView client opens https://hob32.github.io/MOV732/ and needs internet access and a current Android System WebView. It has a standard launcher and a Leanback launcher. It requests only Internet access. It does not bundle a browser, title database, video files or API keys.

Version 1.9.4 enables Video Shield for movies and episodes. Only the exact WeeMovies player page is added to the native frame policy. The app accepts playback signals from that sandbox only when the sender is the current movie or episode frame. Device permissions are unchanged.

The app keeps the screen awake in foreground fullscreen video and during reported inline playback. Backgrounding or entering picture-in-picture restores normal screen timeout. The client forwards player document failures to the app and checks that the embedded player responds after loading. With automatic fallback enabled, the next server opens on the same movie or episode. Otherwise the viewer gets retry controls. Errors loading unrelated assets do not switch servers.

On supported Android 8+ phones and tablets, start playback and go Home or switch apps. **Auto on Home** is on by default and saved on this device. **Mini player** opens the floating window manually, including for players that do not report playback. Tap the Android window to expand it or drag it to another corner. The TV client keeps full-screen playback and its existing lifecycle.

Version 1.9.9 handles both Android's automatic entry and explicit picture-in-picture requests. If Android has disabled picture-in-picture, tap **Mini player** in the player settings to open Android settings, allow picture-in-picture for WeeMovies, then return and press Play. The app pauses managed video when the activity stops without a visible window, including streams that finish buffering in the background.

Use Android SDK platform 35 and build tools 35 or compatible tools with JDK 17. Run the following from this directory in a POSIX shell with ANDROID_HOME set and build-tools on PATH. For updates increase versionCode and sign with the original release key. Do not commit signing credentials.

```sh
mkdir -p build/classes build/dex build/assets
curl -fLo build/webkit.aar https://dl.google.com/dl/android/maven2/androidx/webkit/webkit/1.12.1/webkit-1.12.1.aar
unzip -p build/webkit.aar classes.jar > build/webkit.jar
cp ../blocker/manifest.json ../blocker/status.js ../blocker/guard.js ../blocker/rules.json AndroidX-LICENSE.txt pip.js build/assets/
aapt2 compile --dir res -o build/res.zip
aapt2 link -I "$ANDROID_HOME/platforms/android-35/android.jar" --manifest AndroidManifest.xml -o build/base.apk build/res.zip
javac --release 8 -cp "$ANDROID_HOME/platforms/android-35/android.jar:build/webkit.jar" -d build/classes Main.java
jar cf build/classes.jar -C build/classes .
d8 --min-api 24 --lib "$ANDROID_HOME/platforms/android-35/android.jar" --output build/dex build/classes.jar build/webkit.jar
jar uf build/base.apk -C build/dex classes.dex -C build assets
zipalign -f 4 build/base.apk build/aligned.apk
apksigner sign --ks "$WM_KEYSTORE" --out build/WeeMovies.apk build/aligned.apk
apksigner verify --verbose build/WeeMovies.apk
```
