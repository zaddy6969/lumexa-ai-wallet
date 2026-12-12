# Gasless USDC pilot

This is a self-custodial EIP-3009 transfer relay for Arc USDC only. It is disabled by default. The user signs the exact recipient, value, network, token, expiry and random nonce. A dedicated sponsor submits the authorization, with onchain nonce protection, simulation, fee bounds and a sender allowlist.

Configure the following server-only Vercel environment variables only after testnet validation:

- `GASLESS_RELAY_ENABLED=true`
- `GASLESS_RELAY_CHAIN_ID`: the exact deployed Arc chain ID
- `GASLESS_RELAY_PRIVATE_KEY`: a dedicated, limited-balance sponsor key (never a user wallet key or a NEXT_PUBLIC variable)
- `GASLESS_RELAY_ALLOWLIST`: comma-separated approved pilot sender addresses

The sponsor must be funded with native USDC. The pilot limits transfers to 100 USDC and caps maximum network fee at 0.05 USDC per attempt. Use a separate low-balance relayer and never automatically replenish it. In-memory IP throttling is not a durable spending limit; before unrestricted launch, add distributed rate limits, durable nonce/submission coordination, per-wallet and aggregate budget enforcement, monitoring and independent security review. Test domain verification, successful transfer receipts, authorization replay, insufficient funds, reverted transfers, expiry and concurrent requests on Arc Testnet before enabling any production sponsorship. No swaps or bridges are sponsored. No automatic fallback to paid sends.
