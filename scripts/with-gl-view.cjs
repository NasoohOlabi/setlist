const fs = require("node:fs");
const path = require("node:path");
const { withDangerousMod } = require("expo/config-plugins");

// Expo reflects on GLView and native code looks up GLContext.flush by name.
module.exports = (config) =>
  withDangerousMod(config, [
    "android",
    async (mod) => {
      const file = path.join(
        mod.modRequest.platformProjectRoot,
        "app",
        "proguard-rules.pro",
      );
      const rule = "-keep class expo.modules.gl.** { *; }";
      if (!fs.readFileSync(file, "utf8").includes(rule))
        fs.appendFileSync(file, "\n" + rule + "\n");
      return mod;
    },
  ]);
