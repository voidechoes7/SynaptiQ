"""Build shell only. No private content or device credentials."""
from pathlib import Path
import subprocess, json, sys, shutil, os, secrets, tempfile
out=Path("out")
out.mkdir(exist_ok=True)
target=sys.argv[1]
def run(*args,cwd="."):
    subprocess.run(args,cwd=cwd,check=True)
if target=="pwa":
    shutil.make_archive(str(out/"SynaptiQ-PWA"),"zip","www")
elif target=="windows":
    work=Path("desktop")
    work.mkdir(exist_ok=True)
    shutil.copytree("www",work/"www",dirs_exist_ok=True)
    shutil.copy("tools/desktop.cjs",work)
    pkg={"name":"synaptiq","productName":"SynaptiQ","version":"0.2.0","main":"desktop.cjs","description":"Offline study","author":"SynaptiQ","build":{"appId":"app.synaptiq.study","win":{"target":"portable","signAndEditExecutable":False},"artifactName":"SynaptiQ.exe"}}
    (work/"package.json").write_text(json.dumps(pkg))
    run("npm.cmd","install","--save-dev","electron@42","electron-builder@26",cwd=work)
    run("npx.cmd","electron-builder","--win","portable","--x64",cwd=work)
    shutil.copy(work/"dist/SynaptiQ.exe",out)
elif target in ("android","ios"):
    run("npm","install","--no-audit","--no-fund")
    if not Path(target).exists(): run("npx","cap","add",target)
    run("npx","cap","sync",target)
    if target=="android":
        root=Path("android/app/src/main")
        manifest=root/"AndroidManifest.xml"
        manifest.write_text(manifest.read_text().replace('android:allowBackup="true"','android:allowBackup="false"').replace('<uses-permission android:name="android.permission.INTERNET" />',''))
        for f in (root/"res").glob("mipmap-*/ic_launcher*.png"):
            shutil.copy("www/icon192.png",f)
        os.chmod("android/gradlew",0o755)
        gradle=Path("android/app/build.gradle")
        gradle.write_text(gradle.read_text().replace("versionCode 1","versionCode 2").replace('versionName "1.0"', 'versionName "0.2.0"'))
        run("./gradlew",":app:assembleRelease",cwd="android")
        sdk=Path(os.environ.get('ANDROID_HOME') or os.environ['ANDROID_SDK_ROOT'])
        util=sorted(sdk.glob("build-tools/*/apksigner"))[-1].parent
        unsigned="android/app/build/outputs/apk/release/app-release-unsigned.apk"
        with tempfile.TemporaryDirectory() as tmp:
            apk=str(Path(tmp)/"aligned.apk")
            run(str(util/"zipalign"),"-f","4",unsigned,apk)
            # Supply a personal signing key only in a local, trusted build.
            if not os.environ.get("SYNAPTIQ_KEYSTORE"):
                os.environ["SYNAPTIQ_KEYSTORE"]=str(Path(tmp)/"preview.jks")
                os.environ["SYNAPTIQ_PASSWORD"]=secrets.token_hex(32)
                run("keytool","-genkeypair","-keystore",os.environ["SYNAPTIQ_KEYSTORE"],"-storepass:env","SYNAPTIQ_PASSWORD","-keypass:env","SYNAPTIQ_PASSWORD","-alias","synaptiq","-keyalg","RSA","-keysize","3072","-validity","10000","-dname","CN=SynaptiQ Personal Preview")
            signed=str(out/"SynaptiQ.apk")
            signer=str(util/"apksigner")
            run(signer,"sign","--ks",os.environ["SYNAPTIQ_KEYSTORE"],"--ks-pass","env:SYNAPTIQ_PASSWORD","--out",signed,apk)
            run(signer,"verify","--verbose",signed)
            Path(signed+".idsig").unlink(missing_ok=True)
    else:
        for f in Path("ios/App/App/Assets.xcassets/AppIcon.appiconset").glob("*.png"):
            shutil.copy("tools/icon1024.png",f)
        run("xcodebuild","-workspace","ios/App/App.xcworkspace","-scheme","App","-configuration","Release","-sdk","iphoneos","-destination","generic/platform=iOS","-derivedDataPath","Derived","CODE_SIGNING_ALLOWED=NO","CODE_SIGNING_REQUIRED=NO","build")
        shutil.copytree("Derived/Build/Products/Release-iphoneos/App.app","Payload/App.app",symlinks=True)
        run("zip","-qry","out/SynaptiQ-unsigned.ipa","Payload")
else:
    raise ValueError(target)
