export default ({ config }) => {
  if (process.env.SETLIST_RELEASE !== "1") {
    return { ...config, scheme: "app.setlist.dev", name: "Setlist Dev" };
  }
  const [major, minor, patch] = config.version.split(".").map(Number);
  return {
    ...config,
    scheme: "app.setlist",
    android: {
      ...config.android,
      package: "com.nasooholabi.setlist.stable",
      versionCode: major * 1000000 + minor * 1000 + patch,
    },
  };
};
