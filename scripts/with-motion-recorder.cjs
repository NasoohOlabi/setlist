const { withMainApplication, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

module.exports = config => {
  withMainApplication(config, mod => {
    const anchor = "PackageList(this).packages.apply {";
    const registration = "add(setlist.motion.MotionPackage())";
    const source = mod.modResults.contents;
    if (!source.includes(anchor)) throw new Error("Missing Android package list");
    if (!source.includes(registration))
      mod.modResults.contents = source.replace(anchor, anchor + "\n          " + registration);
    return mod;
  });
  return withDangerousMod(config, ["android", async mod => {
    const dir = path.join(mod.modRequest.platformProjectRoot, "app/src/main/java/setlist/motion");
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(path.join(__dirname, "MotionRecorder.kt"), path.join(dir, "MotionRecorder.kt"));
    return mod;
  }]);
};
