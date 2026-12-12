import test from "node:test";
import assert from "node:assert/strict";
import {
  assertSponsorFee,
  eligibleSender,
  pilotConfigured,
  validateAuthorization,
  validateTransfer
} from "../lib/gasless-transfer.mjs";

const from = "0x1111111111111111111111111111111111111111";
const to = "0x2222222222222222222222222222222222222222";
const now = 1000;
const authorization = {
  from,
  to,
  value: "1000000",
  validAfter: now - 30,
  validBefore: now + 300,
  nonce: "0x" + "a".repeat(64)
};

test("pilot is disabled unless explicitly configured for the current chain", () => {
  const env = {
    GASLESS_RELAY_ENABLED: "true",
    GASLESS_RELAY_CHAIN_ID: "5042",
    GASLESS_RELAY_PRIVATE_KEY: "0x" + "1".repeat(64),
    GASLESS_RELAY_ALLOWLIST: from
  };
  assert.equal(pilotConfigured({}, 5042), false);
  assert.equal(pilotConfigured(env, 5042), true);
  assert.equal(pilotConfigured(env, 5042002), false);
  assert.equal(eligibleSender(to, from), false);
  assert.equal(eligibleSender(from, from), true);
});

test("transfer amounts and recipient are bounded", () => {
  assert.equal(validateTransfer(from, to, "1").units, 1000000n);
  assert.throws(() => validateTransfer(from, from, "1"));
  assert.throws(() => validateTransfer(from, to, "101"));
  assert.throws(() => validateTransfer(from, to, "0"));
});

test("authorization rejects expiry, excessive amounts, and malformed nonces", () => {
  assert.equal(validateAuthorization(authorization, now), authorization);
  assert.throws(() => validateAuthorization({ ...authorization, validBefore: now }, now));
  assert.throws(() => validateAuthorization({ ...authorization, value: "100000001" }, now));
  assert.throws(() => validateAuthorization({ ...authorization, nonce: "0x" }, now));
  assert.throws(() => validateAuthorization({ ...authorization, from: to }, now));
});

test("fee cap uses native 18-decimal units and checks sponsor balance", () => {
  assert.equal(assertSponsorFee(100000n, 20000000000n, 100000000000000000n), 2000000000000000n);
  assert.throws(() => assertSponsorFee(1000000n, 100000000000n, 1000000000000000000n));
  assert.throws(() => assertSponsorFee(100000n, 20000000000n, 1n));
});
