import assert from "node:assert/strict";
import { Box, newSecret, roomId } from "./crypto.js";

const secret = newSecret();
const box = await Box.fromSecret(secret);
const other = await Box.fromSecret(newSecret());

const sealed = await box.seal({ type: "run", commandId: "build" }, "to-laptop");
assert.deepEqual(await box.open(sealed, "to-laptop"), { type: "run", commandId: "build" });
assert.equal(await box.open(sealed, "to-phone"), null, "direction is bound");
assert.equal(await other.open(sealed, "to-laptop"), null, "wrong key fails");
const tampered = sealed.slice(0, -2) + (sealed.endsWith("A") ? "BB" : "AA");
assert.equal(await box.open(tampered, "to-laptop"), null, "tampering fails");
assert.notEqual(await box.seal("x", "to-phone"), await box.seal("x", "to-phone"), "fresh IV each time");
assert.equal(await roomId(secret), await roomId(secret));
assert.ok(!(await roomId(secret)).includes(secret.slice(0, 8)));
console.log("crypto: round-trip, direction binding, wrong key, tamper, fresh IV, room id ok");
