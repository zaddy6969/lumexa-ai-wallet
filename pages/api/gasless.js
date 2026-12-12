import {
  Contract,
  JsonRpcProvider,
  Signature,
  TypedDataEncoder,
  Wallet,
  hexlify,
  randomBytes,
  verifyTypedData
} from "ethers";
import { ARC_USDC_ERC20_ADDRESS, arcActiveChain } from "../../lib/arc-chain";
import {
  AUTHORIZATION_LIFETIME,
  AUTHORIZATION_TYPES,
  assertSponsorFee,
  eligibleSender,
  pilotConfigured,
  validateAuthorization,
  validateTransfer
} from "../../lib/gasless-transfer.mjs";
import { arcFeeEstimate } from "../../lib/transaction-safety.mjs";
import {
  enforceRateLimit,
  hasOversizedJsonBody,
  rejectCrossSiteRequest,
  setNoStore
} from "../../lib/api-security";

const ABI = [
  "function name() view returns (string)",
  "function decimals() view returns (uint8)",
  "function DOMAIN_SEPARATOR() view returns (bytes32)",
  "function balanceOf(address) view returns (uint256)",
  "function authorizationState(address,bytes32) view returns (bool)",
  "function transferWithAuthorization(address,address,uint256,uint256,uint256,bytes32,uint8,bytes32,bytes32)"
];

async function readDomain(token) {
  const [name, separator, decimals] = await Promise.all([
    token.name(),
    token.DOMAIN_SEPARATOR(),
    token.decimals()
  ]);
  if (Number(decimals) !== 6) throw new Error("Unexpected token decimals.");
  const domain = {
    name,
    version: "2",
    chainId: arcActiveChain.id,
    verifyingContract: ARC_USDC_ERC20_ADDRESS
  };
  if (TypedDataEncoder.hashDomain(domain).toLowerCase() !== separator.toLowerCase())
    throw new Error("Token signature domain could not be verified.");
  return domain;
}

export const config = { api: { bodyParser: { sizeLimit: "8kb" } } };

export default async function handler(req, res) {
  setNoStore(res);
  const enabled = pilotConfigured(process.env, arcActiveChain.id);
  if (req.method === "GET") {
    return res.status(200).json({ enabled, chainId: arcActiveChain.id, pilot: true });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed." });
  }
  if (!enforceRateLimit(req, res, { scope: "gasless-pilot", limit: 8 })) return;
  if (rejectCrossSiteRequest(req, res)) return;
  if (hasOversizedJsonBody(req, 8000))
    return res.status(413).json({ error: "Request is too large." });
  if (!enabled) return res.status(503).json({ error: "Gas sponsorship is not configured." });
  const body = req.body || {};
  const sender = body.action === "quote" ? body.from : body.authorization?.from;
  if (!eligibleSender(sender, process.env.GASLESS_RELAY_ALLOWLIST))
    return res
      .status(403)
      .json({ error: "This wallet is not eligible for the sponsorship pilot." });

  let provider;
  try {
    if (Number(body.chainId) !== arcActiveChain.id) throw new Error("Wrong chain.");
    const now = Math.floor(Date.now() / 1000);
    provider = new JsonRpcProvider(arcActiveChain.rpcUrls.default.http[0]);
    if (Number((await provider.getNetwork()).chainId) !== arcActiveChain.id)
      throw new Error("Unexpected RPC network.");
    const sponsor = new Wallet(process.env.GASLESS_RELAY_PRIVATE_KEY, provider);
    if (sponsor.address.toLowerCase() === sender.toLowerCase())
      throw new Error("Sponsor cannot be the sender.");
    const token = new Contract(ARC_USDC_ERC20_ADDRESS, ABI, sponsor);
    const domain = await readDomain(token);
    const balance = await provider.getBalance(sponsor.address);
    if (balance <= 0n) throw new Error("Sponsor balance unavailable.");

    if (body.action === "quote") {
      const parsed = validateTransfer(body.from, body.to, body.amount);
      if ((await token.balanceOf(body.from)) < parsed.units)
        return res.status(400).json({ error: "Not enough USDC for the transfer." });
      return res.status(200).json({
        domain,
        authorization: {
          from: body.from,
          to: body.to,
          value: parsed.units.toString(),
          validAfter: now - 30,
          validBefore: now + AUTHORIZATION_LIFETIME,
          nonce: hexlify(randomBytes(32))
        }
      });
    }

    if (body.action !== "submit")
      return res.status(400).json({ error: "Unknown gasless request." });
    const auth = validateAuthorization(body.authorization, now);
    if (
      verifyTypedData(domain, AUTHORIZATION_TYPES, auth, body.signature).toLowerCase() !==
      auth.from.toLowerCase()
    )
      return res.status(400).json({ error: "Authorization signature does not match the sender." });
    if (await token.authorizationState(auth.from, auth.nonce))
      return res.status(409).json({ error: "Authorization already used. Check wallet activity." });
    const sig = Signature.from(body.signature);
    const args = [
      auth.from,
      auth.to,
      auth.value,
      auth.validAfter,
      auth.validBefore,
      auth.nonce,
      sig.v,
      sig.r,
      sig.s
    ];
    await token.transferWithAuthorization.staticCall(...args);
    const gas = await token.transferWithAuthorization.estimateGas(...args);
    const fees = await provider.getFeeData();
    const estimate = arcFeeEstimate(gas, fees.gasPrice || fees.maxFeePerGas);
    assertSponsorFee(estimate.gasLimit, estimate.maxFeePerGas, balance);
    const tx = await token.transferWithAuthorization(...args, {
      gasLimit: estimate.gasLimit,
      maxFeePerGas: estimate.maxFeePerGas,
      maxPriorityFeePerGas: 0n
    });
    return res.status(202).json({ hash: tx.hash });
  } catch {
    return res.status(503).json({
      error:
        "Sponsorship could not be completed. Check Activity before requesting another transfer."
    });
  } finally {
    provider?.destroy();
  }
}
