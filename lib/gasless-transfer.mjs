import { assertRecipient, parseTransferAmount } from "./transaction-safety.mjs";

export const MAX_PILOT_AMOUNT = 100_000_000n;
export const AUTHORIZATION_LIFETIME = 300;
export const MAX_SPONSOR_FEE = 50_000_000_000_000_000n;
export const AUTHORIZATION_TYPES = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" }
  ]
};

export function validateTransfer(from, to, amount) {
  assertRecipient(from);
  assertRecipient(to);
  if (from.toLowerCase() === to.toLowerCase()) throw new Error("Choose a different recipient.");
  const parsed = parseTransferAmount(amount);
  if (parsed.units > MAX_PILOT_AMOUNT) throw new Error("Pilot limit: 100 USDC per transfer.");
  return parsed;
}

export function validateAuthorization(auth, now) {
  if (!auth || typeof auth.value !== "string" || !/^[1-9]\d{0,8}$/.test(auth.value))
    throw new Error("Invalid authorization amount.");
  assertRecipient(auth.from);
  assertRecipient(auth.to);
  if (auth.from.toLowerCase() === auth.to.toLowerCase()) throw new Error("Self-transfer blocked.");
  if (BigInt(auth.value) > MAX_PILOT_AMOUNT) throw new Error("Pilot amount exceeded.");
  if (
    !Number.isSafeInteger(auth.validAfter) ||
    !Number.isSafeInteger(auth.validBefore) ||
    auth.validAfter >= now ||
    auth.validBefore <= now ||
    auth.validBefore - auth.validAfter > AUTHORIZATION_LIFETIME + 30 ||
    auth.validBefore > now + AUTHORIZATION_LIFETIME
  ) {
    throw new Error("Authorization expired or invalid.");
  }
  if (!/^0x[0-9a-f]{64}$/i.test(auth.nonce) || /^0x0{64}$/i.test(auth.nonce))
    throw new Error("Invalid authorization nonce.");
  return auth;
}

export function pilotConfigured(env, chainId) {
  return (
    env.GASLESS_RELAY_ENABLED === "true" &&
    String(chainId) === env.GASLESS_RELAY_CHAIN_ID &&
    /^0x[0-9a-f]{64}$/i.test(env.GASLESS_RELAY_PRIVATE_KEY || "") &&
    Boolean(env.GASLESS_RELAY_ALLOWLIST?.trim())
  );
}

export function eligibleSender(address, allowlist) {
  return (
    typeof address === "string" &&
    /^0x[0-9a-f]{40}$/i.test(address) &&
    String(allowlist || "")
      .split(",")
      .some((item) => item.trim().toLowerCase() === address.toLowerCase())
  );
}

export function assertSponsorFee(gasLimit, maxFeePerGas, balance) {
  const fee = BigInt(gasLimit) * BigInt(maxFeePerGas);
  if (fee <= 0n || fee > MAX_SPONSOR_FEE || fee > BigInt(balance))
    throw new Error("Sponsor fee limit or balance exceeded.");
  return fee;
}
