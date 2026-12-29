import assert from "node:assert/strict";
import { gunzipSync } from "node:zlib";

export function decodeCoach(init) {
  assert.equal(init.headers["Content-Encoding"], "gzip");
  assert.equal(init.headers["Content-Type"], "application/json");
  const body = JSON.parse(gunzipSync(new Uint8Array(init.body)).toString());
  assert.deepEqual(Object.keys(body).sort(), ["date", "edit", ...(body.fast === true ? ["fast"] : []), "input", "live", "model"]);
  return body;
}
