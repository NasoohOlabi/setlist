const { withAndroidManifest, withMainApplication, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

module.exports = config => {
  withAndroidManifest(config, mod => {
    const app = mod.modResults.manifest.application[0];
    const name = "setlist.chat.CoachProvider";
    app.provider = (app.provider ?? []).filter(p => p.$["android:name"] !== name);
    app.provider.push({ $: {
      "android:name": name,
      "android:authorities": config.android.package + ".coach",
      "android:exported": "true",
      "android:permission": "android.permission.DUMP",
    } });
    return mod;
  });
  withMainApplication(config, mod => {
    const anchor = "PackageList(this).packages.apply {";
    const registration = "add(setlist.chat.CoachPackage())";
    const source = mod.modResults.contents;
    if (!source.includes(anchor)) throw new Error("Missing Android package list");
    if (!source.includes(registration))
      mod.modResults.contents = source.replace(anchor, anchor + "\n          " + registration);
    return mod;
  });
  return withDangerousMod(config, ["android", async mod => {
    const dir = path.join(mod.modRequest.platformProjectRoot, "app/src/main/java/setlist/chat");
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(__dirname, "CoachProvider.kt"), path.join(dir, "CoachProvider.kt"));
    return mod;
  }]);
};
