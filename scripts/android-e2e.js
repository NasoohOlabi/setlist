// Emulator-only entry. The host provides responses through app-private files.
// No real credential or external network access is needed for the fixture suite.
import { File, Paths } from "expo-file-system";
import { configureSession, coachUrl } from "../kestrel";
import "../index";

const file = name => new File(Paths.document, "e2e-" + name);
if (file("enabled").exists) {
  configureSession(() => "android-fixture", () => {});
  global.fetch = async (url, init) => {
    if (url !== coachUrl || init.headers.Authorization !== "Bearer android-fixture")
      throw Error("Unexpected E2E request");
    file("request").write(new Uint8Array(init.body));
    const reply = file("reply");
    while (!reply.exists) {
      if (init.signal.aborted) throw Error("Cancelled");
      await new Promise(resolve => setTimeout(resolve, 150));
    }
    const body = reply.textSync();
    reply.delete();
    return new Response(body, { status: 200 });
  };
}
