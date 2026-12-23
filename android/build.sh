#!/bin/bash
# Kerak: apt install aapt apksigner zipalign dalvik-exchange libandroid-23-java default-jdk
# Ishlatish: KEY=student-hub.jks PASS_FILE=parol.txt ./build.sh
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
SITE=..; PAGE=$SITE/index.html; [ -f "$PAGE" ] || PAGE=$SITE/tiiame_student_hub.html
rm -rf build && mkdir -p build/{assets,classes}
cp $SITE/timetable.js build/assets/
echo '<!DOCTYPE html><meta charset="utf-8"><body style="background:#0a192f"><script>var o="{}";try{o=JSON.stringify(localStorage)}catch(e){}TSHApp.putLegacy(o)</script>' > build/assets/migrate.html
python3 - "$PAGE" $SITE/scripts/fetch-timetable.mjs <<'P'
import sys,re
h=open(sys.argv[1],encoding="utf8").read(); m=open(sys.argv[2],encoding="utf8").read()
fn=m[m.index("export function compact"):m.index("async function call")].replace("export ","",1)
open("build/assets/app.js","w",encoding="utf8").write(open("app.head.js",encoding="utf8").read()+"\n"+fn)
h,n=re.subn(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>\n',"",h); assert n==2
h=h.replace("<script>\n",'<script src="app.js"></script>\n<script>\n',1)
open("build/assets/index.html","w",encoding="utf8").write(h)
P
mkdir -p build/gen && aapt package -f -m -J build/gen -M AndroidManifest.xml -S res -I $JAR
javac -nowarn -encoding UTF-8 --release 8 -cp $JAR -d build/classes $(find java build/gen -name '*.java' -not -path '*/.versions/*') 2>&1 | grep -v -E '^(warning|Picked|[0-9]+ warning)' || true
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
aapt package -f -M AndroidManifest.xml -S res -A build/assets -I $JAR -F build/u.apk
(cd build && aapt add u.apk classes.dex >/dev/null)
zipalign -f -p 4 build/u.apk build/a.apk
apksigner sign --ks "$KEY" --ks-pass "file:$PASS_FILE" --min-sdk-version 24 --out build/student-hub.apk build/a.apk
apksigner verify --verbose --min-sdk-version 24 build/student-hub.apk | head -6
