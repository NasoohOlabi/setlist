const { withAndroidManifest, withMainApplication, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

module.exports = config => {
  withAndroidManifest(config, mod => {
    // Incremental prebuild may retain the old blockedPermissions directive.
    for (const permission of mod.modResults.manifest["uses-permission"] ?? [])
      if (permission.$["android:name"] === "android.permission.SYSTEM_ALERT_WINDOW")
        delete permission.$["tools:node"];
    const app = mod.modResults.manifest.application[0];
    const name = "setlist.overlay.TimerService";
    app.service = (app.service ?? []).filter(s => s.$["android:name"] !== name);
    app.service.push({
      $: {
        "android:name": name,
        "android:exported": "false",
        "android:stopWithTask": "true",
        "android:foregroundServiceType": "specialUse",
      },
      property: [{ $: {
        "android:name": "android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE",
        "android:value": "User-enabled floating countdown showing live workout intervals and rest cues over other apps during a running timer",
      } }],
    });
    return mod;
  });
  withMainApplication(config, mod => {
    const anchor = "PackageList(this).packages.apply {";
    const registration = "add(setlist.overlay.TimerPackage())";
    const source = mod.modResults.contents;
    if (!source.includes(anchor)) throw new Error("Missing Android package list");
    if (!source.includes(registration))
      mod.modResults.contents = source.replace(anchor, anchor + "\n          " + registration);
    return mod;
  });
  return withDangerousMod(config, ["android", async mod => {
    const dir = path.join(mod.modRequest.platformProjectRoot, "app/src/main/java/setlist/overlay");
    fs.mkdirSync(dir, { recursive: true });
    const { color, size, radius, target } = require("../ui/tokens.json");
    fs.writeFileSync(path.join(dir, "OneUI.kt"), `package setlist.overlay

internal object OneUI {
    val primary = android.graphics.Color.parseColor("${color.primary}")
    val surface = android.graphics.Color.parseColor("${color.surface}")
    val live = android.graphics.Color.parseColor("${color.live}")
    const val radius = ${radius.group}
    const val target = ${target}
    const val label = ${size.label}
    const val heading = ${size.heading}
}
`);
    fs.copyFileSync(path.join(__dirname, "TimerService.kt"), path.join(dir, "TimerService.kt"));
    return mod;
  }]);
};
