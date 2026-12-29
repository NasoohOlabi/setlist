const { withAndroidStyles, withDangerousMod } = require("expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");
const { color, radius, size, target, space } = require("../ui/tokens.json");

// React Native uses AppCompat for Alert.alert and inflates the accessible title
// with the activity context. Style both contexts without replacing native alerts.
module.exports = config => {
  withAndroidStyles(config, mod => {
    const styles = mod.modResults.resources.style;
    const app = styles.find(style => style.$.name === "AppTheme");
    const items = entries => Object.entries(entries).map(([name, value]) => ({ $: { name }, _: value }));
    const theme = {
      colorPrimary: color.primary,
      colorAccent: color.primary,
      alertDialogTheme: "@style/SetlistAlert",
      "android:windowTitleStyle": "@style/SetlistAlertTitle",
    };
    app.item = [...app.item.filter(item => !(item.$.name in theme)), ...items(theme)];
    const add = (name, parent, entries) => {
      const style = { $: { name, parent }, item: items(entries) };
      const index = styles.findIndex(s => s.$.name === name);
      if (index >= 0) styles[index] = style;
      else styles.push(style);
    };
    add("SetlistAlert", "Theme.AppCompat.Light.Dialog.Alert", {
      colorAccent: color.primary,
      "android:windowBackground": "@drawable/setlist_alert",
      "android:textColorPrimary": color.ink,
      "android:textColorSecondary": color.muted,
      buttonBarButtonStyle: "@style/SetlistAlertButton",
    });
    add("SetlistAlertTitle", "TextAppearance.AppCompat.Title", {
      "android:textColor": color.ink,
      "android:textSize": `${size.heading}sp`,
      "android:textStyle": "bold",
    });
    add("SetlistAlertButton", "Widget.AppCompat.Button.ButtonBar.AlertDialog", {
      "android:textColor": color.primary,
      "android:textSize": `${size.body}sp`,
      "android:textAllCaps": "false",
      "android:minHeight": `${target}dp`,
    });
    return mod;
  });

  return withDangerousMod(config, ["android", async mod => {
    const dir = path.join(mod.modRequest.platformProjectRoot, "app/src/main/res/drawable");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "setlist_alert.xml"), `<inset xmlns:android="http://schemas.android.com/apk/res/android" android:inset="${space.md}dp">
  <shape android:shape="rectangle">
    <solid android:color="${color.surface}" />
    <corners android:radius="${radius.group}dp" />
  </shape>
</inset>
`);
    return mod;
  }]);
};
