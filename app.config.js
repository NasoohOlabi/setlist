export default ({ config }) => {
  if (process.env.SETLIST_RELEASE !== "1") {
    return { ...config, name: "Setlist Dev" };
  }
  const [major, minor, patch] = config.version.split(".").map(Number);
  return {
    ...config,
    android: {
      ...config.android,
      package: "com.nasooholabi.setlist.stable",
      versionCode: major * 1000000 + minor * 1000 + patch,
    },
  };
};
