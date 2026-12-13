import { parsePositiveDecimal } from "./wallet-validation.mjs";
function formatUsdc(units) {
  const fraction = String(units % 1000000n)
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(2, "0");
  return String(units / 1000000n) + "." + fraction;
}
// Each guest pays the same whole number of micro-USDC. The organizer covers any remainder.
export function splitBill(total, people) {
  const parsed = parsePositiveDecimal(total);
  if (!parsed.valid) return { error: parsed.error };
  if (!Number.isInteger(people) || people < 2 || people > 100)
    return { error: "Choose 2 to 100 people." };
  const count = BigInt(people);
  const share = parsed.units / count;
  if (!share) return { error: "The bill is too small to split between that many people." };
  return {
    each: formatUsdc(share),
    owner: formatUsdc(share + (parsed.units % count)),
    collect: formatUsdc(share * (count - 1n))
  };
}
function csvCell(value) {
  const raw = String(value ?? "");
  const escaped = /^\s*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + escaped.replaceAll('"', '""') + '"';
}
export function activityCsv(items) {
  const rows = [
    ["Date", "Type", "Network", "Amount", "Status", "Sender", "Recipient", "Transaction hash"]
  ];
  for (const item of items)
    rows.push([
      item.createdAt,
      item.type || item.kind,
      item.chain || item.chainId,
      item.amount,
      item.status,
      item.sender || item.from,
      item.receiver || item.to || item.recipient,
      item.txHash
    ]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
