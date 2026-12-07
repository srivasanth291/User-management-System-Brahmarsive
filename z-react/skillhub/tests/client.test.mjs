import test from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api/client.js";

test("API client surfaces validation, expired sessions and network errors", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({
    detail: [{msg: "Name is required"}]
  }, {status: 422}));
  const previousWindow = globalThis.window;
  globalThis.window = new EventTarget();
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  await assert.rejects(api("/example"), /Name is required/);
  let expired = false;
  window.addEventListener("skillhub-session-expired", () => { expired = true; });
  fetch.mock.mockImplementation(async () => Response.json({detail: "Session expired"}, {status: 401}));
  await assert.rejects(api("/example"), /Session expired/);
  assert.equal(expired, true);
  fetch.mock.mockImplementation(async () => { throw new TypeError("offline"); });
  await assert.rejects(api("/example"), /Cannot connect/);
});
