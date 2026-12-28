set -e
J=/usr/lib/android-sdk/platforms/android-23/android.jar
mkdir -p gen obj
aapt package -f -m -M AndroidManifest.xml -S res -I $J -J gen -F base.apk
javac -nowarn -encoding utf8 -source 8 -target 8 -bootclasspath $J -d obj src/game/lie/Main.java gen/game/lie/R.java
dalvik-exchange --dex --output=classes.dex obj
aapt add base.apk classes.dex >/dev/null
zipalign -f 4 base.apk aligned.apk
[ -f key.jks ] || keytool -genkeypair -keystore key.jks -storepass android -keypass android -alias k -keyalg RSA -validity 10000 -dname CN=game
apksigner sign --ks key.jks --ks-pass pass:android --out game.apk aligned.apk
