import { useReadyQuery } from "../lib/use-ready-query";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useQuery } from "@tanstack/react-query";
import { BrowserProvider } from "ethers";
import { useRef, useState } from "react";
import { useAccount } from "wagmi";
import { createPublicClient, erc20Abi, http, parseEventLogs } from "viem";
import AppShell from "../components/app-shell";
import { arcActiveChain, ARC_USDC_ERC20_ADDRESS } from "../lib/arc-chain";
import {
  AUTHORIZATION_TYPES,
  validateAuthorization,
  validateTransfer
} from "../lib/gasless-transfer.mjs";
import { assertWalletIdentity, guardedWalletProvider } from "../lib/transaction-safety.mjs";
import { createWalletActionRecord } from "../lib/local-activity";
import { useArcWalletSnapshot } from "../lib/use-arc-wallet-snapshot";
import { useWalletAppState } from "../lib/use-wallet-app-state";

async function requestGasless(body) {
  const response = await fetch("/api/gasless", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, chainId: arcActiveChain.id })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Sponsorship unavailable.");
  return data;
}

function GaslessTransfer({ wallet, initialTo, initialAmount }) {
  const { connector } = useAccount();
  const { saveLocalActivity, updateLocalActivityByHash } = useWalletAppState(wallet);
  const [to, setTo] = useState(initialTo);
  const [amount, setAmount] = useState(initialAmount);
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [hash, setHash] = useState("");
  const [attempted, setAttempted] = useState(false);
  const lock = useRef(false);
  const status = useQuery({
    queryKey: ["gasless-availability"],
    queryFn: async () => {
      const response = await fetch("/api/gasless", { cache: "no-store" });
      if (!response.ok) throw new Error("Status unavailable.");
      return response.json();
    },
    staleTime: 15000,
    refetchInterval: 30000
  });
  const enabled =
    !status.isError && status.data?.enabled === true && status.data?.chainId === arcActiveChain.id;
  const connected = wallet.isSignedIn && wallet.chainId === arcActiveChain.id;

  async function prepare(event) {
    event.preventDefault();
    if (lock.current || !enabled || !connected || attempted) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    setReview(null);
    try {
      const parsed = validateTransfer(wallet.address, to.trim(), amount);
      const data = await requestGasless({
        action: "quote",
        from: wallet.address,
        to: to.trim(),
        amount: parsed.normalized
      });
      const auth = validateAuthorization(data.authorization, Math.floor(Date.now() / 1000));
      if (
        data.domain.chainId !== arcActiveChain.id ||
        data.domain.verifyingContract.toLowerCase() !== ARC_USDC_ERC20_ADDRESS.toLowerCase() ||
        auth.from.toLowerCase() !== wallet.address.toLowerCase() ||
        auth.to.toLowerCase() !== to.trim().toLowerCase() ||
        auth.value !== parsed.units.toString()
      )
        throw new Error("The authorization does not match your reviewed transfer.");
      setReview(data);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  async function submit() {
    if (lock.current || !review || attempted || !enabled || !connected || !connector) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    let signed = false;
    try {
      const auth = validateAuthorization(review.authorization, Math.floor(Date.now() / 1000));
      const provider = await connector.getProvider();
      await assertWalletIdentity(provider, auth.from, arcActiveChain.id);
      const browser = new BrowserProvider(
        guardedWalletProvider(provider, auth.from, [arcActiveChain.id])
      );
      const signer = await browser.getSigner(auth.from);
      const signature = await signer.signTypedData(review.domain, AUTHORIZATION_TYPES, auth);
      signed = true;
      setAttempted(true);
      await assertWalletIdentity(provider, auth.from, arcActiveChain.id);
      const result = await requestGasless({ action: "submit", authorization: auth, signature });
      if (!/^0x[0-9a-f]{64}$/i.test(result.hash)) throw new Error("Invalid relay receipt.");
      setHash(result.hash);
      saveLocalActivity(
        createWalletActionRecord({
          walletAddress: auth.from,
          type: "Sponsored USDC transfer",
          kind: "sent",
          amount: amount + " USDC",
          chain: arcActiveChain.name,
          chainId: arcActiveChain.id,
          sender: auth.from,
          recipient: auth.to,
          status: "Pending",
          txHash: result.hash,
          explorerUrl: arcActiveChain.blockExplorers.default.url + "/tx/" + result.hash,
          metadata: { sponsored: true }
        })
      );
      setMessage("Submitted by the sponsor. Check the onchain receipt before sending again.");
    } catch (error) {
      setMessage(signed ? "Authorization signed. Check Activity before retrying." : error.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  async function checkReceipt() {
    if (lock.current || !hash || !review) return;
    lock.current = true;
    setBusy(true);
    try {
      const client = createPublicClient({
        chain: arcActiveChain,
        transport: http(arcActiveChain.rpcUrls.default.http[0], { timeout: 10000 })
      });
      const receipt = await client.getTransactionReceipt({ hash });
      const auth = review.authorization;
      const logs = parseEventLogs({
        abi: erc20Abi,
        eventName: "Transfer",
        logs: receipt.logs.filter(
          (log) => log.address.toLowerCase() === ARC_USDC_ERC20_ADDRESS.toLowerCase()
        )
      });
      const matched = logs.some(
        (log) =>
          log.args.from.toLowerCase() === auth.from.toLowerCase() &&
          log.args.to.toLowerCase() === auth.to.toLowerCase() &&
          log.args.value === BigInt(auth.value)
      );
      if (receipt.status === "success" && matched) {
        updateLocalActivityByHash(hash, { status: "Confirmed" });
        setMessage("Sponsored USDC transfer confirmed onchain.");
      } else if (receipt.status === "reverted") {
        updateLocalActivityByHash(hash, { status: "Failed" });
        setMessage("Transfer reverted. Check the explorer.");
      } else {
        setMessage("Receipt does not contain the reviewed transfer. Check the explorer.");
      }
    } catch {
      setMessage("Receipt not available yet. Check the explorer before sending again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <section className="card send-panel">
      <div className="send-panel-head">
        <div>
          <span className="send-eyebrow">Sponsored transfers · Limited pilot</span>
          <h2>Gasless transactions</h2>
          <p>Authorize a USDC transfer. An eligible sponsor pays the network fee.</p>
        </div>
        <span className="send-network-pill">{arcActiveChain.name}</span>
      </div>
      <div className="send-panel-section lx-sponsor" role="status">
        {status.isPending ? (
          <strong>Checking sponsorship…</strong>
        ) : status.isError ? (
          <>
            <strong>Unable to check sponsorship</strong>
            <button
              type="button"
              className="button button-secondary"
              disabled={status.isFetching}
              onClick={() => status.refetch()}
            >
              Check again
            </button>
          </>
        ) : enabled ? (
          <>
            <strong>Limited sponsorship pilot</strong>
            <p>Approved wallets can request up to 100 USDC per transfer.</p>
            {!connected && (
              <p>Connect your wallet and select {arcActiveChain.name} to request sponsorship.</p>
            )}
          </>
        ) : (
          <>
            <strong>Sponsorship is currently off</strong>
            <p>
              Gasless transfers are unavailable on {arcActiveChain.name}. You can still review a
              regular transfer with its network fee.
            </p>
          </>
        )}
        <p>Lumexa never switches to a fee-paying transfer automatically.</p>
      </div>
      {enabled && (
        <form className="send-panel-section" onSubmit={prepare}>
          <label className="send-address-field">
            <input
              aria-label="Recipient address"
              placeholder="Recipient address (0x...)"
              value={to}
              disabled={busy || attempted || Boolean(review)}
              onChange={(e) => setTo(e.target.value)}
              required
            />
          </label>
          <label className="send-amount-field">
            <input
              aria-label="Amount in USDC"
              placeholder="Amount in USDC"
              inputMode="decimal"
              value={amount}
              disabled={busy || attempted || Boolean(review)}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          {!review && (
            <button className="button button-primary" disabled={!enabled || !connected || busy}>
              Review sponsored transfer
            </button>
          )}
        </form>
      )}
      {review && (
        <div className="send-panel-section">
          <h3>Review authorization</h3>
          <p>Send {amount} USDC</p>
          <p style={{ overflowWrap: "anywhere" }}>To: {review.authorization.to}</p>
          <p>Network fee paid by sponsor if accepted. Authorization expires in five minutes.</p>
          <button
            className="button button-primary"
            type="button"
            disabled={busy || attempted || !enabled || !connected}
            onClick={submit}
          >
            Sign and request sponsorship
          </button>
          {!attempted && (
            <button
              className="button button-secondary"
              type="button"
              disabled={busy}
              onClick={() => setReview(null)}
            >
              Edit
            </button>
          )}
        </div>
      )}
      {hash && (
        <div className="send-panel-section">
          <a
            href={arcActiveChain.blockExplorers.default.url + "/tx/" + hash}
            target="_blank"
            rel="noreferrer"
          >
            View transaction on explorer
          </a>
          <button className="button button-secondary" disabled={busy} onClick={checkReceipt}>
            Check receipt
          </button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      <Link href="/send" className="button button-secondary">
        Regular send · Network fee applies
      </Link>
    </section>
  );
}

export default function GaslessPage() {
  const router = useRouter();
  const wallet = useArcWalletSnapshot();
  const ready = useReadyQuery(router);
  return (
    <>
      <Head>
        <title>Gasless transactions | Lumexa</title>
      </Head>
      <AppShell walletSnapshot={wallet}>
        {ready && (
          <GaslessTransfer
            key={JSON.stringify([wallet.address, router.query.to, router.query.amount])}
            wallet={wallet}
            initialTo={typeof router.query.to === "string" ? router.query.to : ""}
            initialAmount={typeof router.query.amount === "string" ? router.query.amount : ""}
          />
        )}
      </AppShell>
    </>
  );
}
