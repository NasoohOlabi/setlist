const { withAppBuildGradle } = require("expo/config-plugins");

// RN tracks JS/TS sources by default. A binary-only change (for example
// replacing a demo clip) must invalidate the bundle on an incremental build.
const bundleInputs = `// Setlist bundle inputs
tasks.matching { it.name == 'createBundleReleaseJsAndAssets' }.configureEach {
    sources.exclude('.private/**', '.expo/**')
    inputs.files(fileTree(projectRoot) {
        include 'assets/**', '*.wav', '*.png', 'app.json', 'metro.config.cjs', 'package.json', 'package-lock.json'
    }).withPropertyName('setlistAssets').withPathSensitivity(PathSensitivity.RELATIVE)
    inputs.property('setlistRelease', providers.environmentVariable('SETLIST_RELEASE').orElse('0'))

    // Metro copies over existing outputs. A renamed or removed demo would
    // otherwise still ship in the APK. Only clean this task's generated
    // resources, and only when Gradle actually runs the bundler.
    def expected = new File(new File(projectRoot).canonicalFile, 'android/app/build/generated/res/react/release')
    doFirst { bundle ->
        def output = bundle.resourcesDir.get().asFile
        if (output.canonicalFile != expected) throw new GradleException("Unexpected Metro resource directory")
        if (output.exists() && !output.deleteDir()) throw new GradleException("Failed to refresh Metro resources")
    }
}
// End Setlist bundle inputs`;

// Expo resolves its entry point and tool paths with Groovy's execute().
// Gradle needs these command results as configuration inputs to reuse the
// task graph safely. Keep the arguments and working directory from Expo.
module.exports = config => withAppBuildGradle(config, mod => {
  const gradle = mod.modResults;
  gradle.contents = gradle.contents.replace(
    /(\["node", [^\r\n]+?\])\.execute\(null, rootDir\)\.text\.trim\(\)/g,
    "providers.exec { workingDir(rootDir); commandLine($1) }.standardOutput.asText.get().trim()",
  );
  // --no-clean can apply a plugin more than once to the same Gradle file.
  gradle.contents = gradle.contents.replace(/\r?\n*\/\/ Setlist bundle inputs[\s\S]*?\/\/ End Setlist bundle inputs\r?\n?/, "\n");
  gradle.contents = gradle.contents.trimEnd() + "\n\n" + bundleInputs + "\n";
  return mod;
});
