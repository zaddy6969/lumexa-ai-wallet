import test from "node:test";
import assert from "node:assert/strict";
import { splitBill, activityCsv } from "../lib/wallet-tools.mjs";
import { parsePositiveDecimal } from "../lib/wallet-validation.mjs";
test("organizer carries the remainder without overcharging guests", () => {
  assert.deepEqual(splitBill("10", 3), {
    each: "3.333333",
    owner: "3.333334",
    collect: "6.666666"
  });
  for (let n = 2; n <= 100; n++) {
    const s = splitBill("1234.567899", n);
    assert.equal(
      parsePositiveDecimal(s.collect).units + parsePositiveDecimal(s.owner).units,
      1234567899n
    );
    assert.equal(
      parsePositiveDecimal(s.collect).units,
      parsePositiveDecimal(s.each).units * BigInt(n - 1)
    );
  }
});
test("reject ambiguous totals and impossible splits", () => {
  for (const value of ["-1", "1e3", "0.0000001", "0.000001", "1,200", ""])
    assert.ok(splitBill(value, 2).error);
  for (const n of [0, 1, 2.1, 101, Infinity]) assert.ok(splitBill("12", n).error);
});
test("activity export quotes fields and escapes formula prefixes", () => {
  const csv = activityCsv([{ kind: 'A "B", C', amount: "=1+2", txHash: "0xabc" }]);
  assert.ok(csv.includes('"A ""B"", C"'));
  assert.ok(csv.includes("'=1+2"));
  assert.ok(csv.endsWith('"0xabc"'));
});
