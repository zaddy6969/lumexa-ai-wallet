import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createPublicClient, http, parseEventLogs, erc20Abi } from "viem";
import AppShell from "../components/app-shell";
import WalletSidebar from "../components/wallet-sidebar";
import SendPanel from "../components/send-panel";
import { useArcWalletSnapshot } from "../lib/use-arc-wallet-snapshot";
import { useWalletAppState } from "../lib/use-wallet-app-state";
import { ARC_USDC_ERC20_ADDRESS, arcActiveChain } from "../lib/arc-chain";
import { assertRecipient, parseTransferAmount } from "../lib/transaction-safety.mjs";

function PaymentRequest({ wallet, router, request }) {
  const { saveLocalActivity, updateLocalActivityByHash } = useWalletAppState(wallet);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [link, setLink] = useState("");
  const [hash, setHash] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [verified, setVerified] = useState("");
  const create = (event) => {
    event.preventDefault();
    try {
      assertRecipient(wallet.address);
      const value = parseTransferAmount(amount).normalized;
      const url = new URL("/pay", window.location.origin);
      url.search = new URLSearchParams({
        to: wallet.address,
        amount: value,
        chain: String(arcActiveChain.id),
        ref: crypto.randomUUID(),
        note: note.trim().slice(0, 120)
      }).toString();
      setLink(url.toString());
      setMessage("");
    } catch (error) {
      setMessage(error.message);
    }
  };
  const verify = async () => {
    setBusy(true);
    setVerified("");
    setMessage("");
    try {
      if (!/^0x[0-9a-f]{64}$/i.test(hash)) throw new Error("Enter a valid transaction hash.");
      const client = createPublicClient({
        chain: arcActiveChain,
        transport: http(arcActiveChain.rpcUrls.default.http[0], { timeout: 10000 })
      });
      const receipt = await client.getTransactionReceipt({ hash });
      const logs = parseEventLogs({
        abi: erc20Abi,
        eventName: "Transfer",
        logs: receipt.logs.filter(
          (log) => log.address.toLowerCase() === ARC_USDC_ERC20_ADDRESS.toLowerCase()
        )
      });
      const expected = parseTransferAmount(request.amount).units;
      const matched = logs.some(
        (log) =>
          log.args.to.toLowerCase() === request.to.toLowerCase() &&
          log.args.value === expected &&
          log.args.from.toLowerCase() !== request.to.toLowerCase()
      );
      if (receipt.status !== "success" || !matched) {
        throw new Error("No matching successful USDC transfer found.");
      }
      setVerified(hash);
      setMessage("Matching USDC transfer verified. This does not prove a unique invoice was paid.");
    } catch (error) {
      setMessage(error.message || "Unable to verify transfer.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card send-panel">
      <div className="send-panel-head">
        <div>
          <span className="send-eyebrow">Stablecoin payments · Beta</span>
          <h2>Lumexa Pay</h2>
          <p>Request and receive USDC directly into your wallet.</p>
        </div>
        <span className="send-network-pill">{arcActiveChain.name}</span>
      </div>
      {request ? (
        <>
          <div className="send-panel-section">
            <h3>{request.amount} USDC</h3>
            <p>{request.note || "Payment request"}</p>
            <p>
              Recipient: <span style={{ overflowWrap: "anywhere" }}>{request.to}</span>
            </p>
            <p>Reference: {request.ref}</p>
            <p>Verify the recipient independently. Payment links are unsigned and can be edited.</p>
            <button className="button button-primary" type="button" onClick={() => setReview(true)}>
              Review payment
            </button>
            <Link
              href={{ pathname: "/gasless", query: { to: request.to, amount: request.amount } }}
              className="button button-secondary"
            >
              Check sponsored payment
            </Link>
          </div>
          {review && (
            <SendPanel
              walletSnapshot={wallet}
              copilotAction={{
                id: request.ref,
                tool: "prepare_send",
                args: { recipient: request.to, amount: request.amount }
              }}
              onActivitySaved={(record) => {
                saveLocalActivity(record);
                if (record?.txHash) setHash(record.txHash);
                setVerified("");
                setMessage("");
              }}
              onActivityUpdated={(txHash, patch) => {
                updateLocalActivityByHash(txHash, patch);
                if (patch?.txHash) {
                  setHash(patch.txHash);
                  setVerified("");
                  setMessage("");
                }
              }}
            />
          )}
          <div className="send-panel-section">
            <h3>Verify a payment</h3>
            <label className="send-address-field">
              <input
                aria-label="Transaction hash"
                value={hash}
                onChange={(e) => {
                  setHash(e.target.value.trim());
                  setVerified("");
                  setMessage("");
                }}
                disabled={busy}
                placeholder="0x transaction hash"
              />
            </label>
            <button
              type="button"
              className="button button-primary"
              disabled={busy}
              onClick={verify}
            >
              {busy ? "Checking…" : "Verify onchain"}
            </button>
            {verified && (
              <a
                href={arcActiveChain.blockExplorers.default.url + "/tx/" + verified}
                target="_blank"
                rel="noreferrer"
              >
                View verified transfer
              </a>
            )}
          </div>
          <button className="button" type="button" onClick={() => void router.push("/pay")}>
            Create your own request
          </button>
        </>
      ) : (
        <form onSubmit={create} className="send-panel-section">
          <h3>Create payment request</h3>
          {!wallet.isSignedIn && <p>Connect your wallet to create a request.</p>}
          <label>Amount (USDC)</label>
          <label className="send-amount-field">
            <input
              aria-label="Amount in USDC"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setLink("");
              }}
            />
          </label>
          <label>Description (optional, public in link)</label>
          <label className="send-address-field">
            <input
              aria-label="Payment description"
              maxLength={120}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setLink("");
              }}
            />
          </label>
          <button className="button button-primary" disabled={!wallet.isSignedIn} type="submit">
            Generate payment link
          </button>
          {link && (
            <div className="send-panel-section">
              <div style={{ background: "white", padding: 12, width: "fit-content" }}>
                <QRCodeSVG value={link} size={180} />
              </div>
              <label className="send-address-field">
                <input aria-label="Payment link" readOnly value={link} />
              </label>
              <button
                type="button"
                className="button button-primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setMessage("Payment link copied.");
                  } catch {
                    setMessage("Select and copy the link manually.");
                  }
                }}
              >
                Copy link
              </button>
              <a href={link}>Open payment request</a>
            </div>
          )}
        </form>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}

export default function PayPage() {
  const router = useRouter();
  const wallet = useArcWalletSnapshot();
  const query = router.query;
  let request = null;
  let invalid = false;
  if (router.isReady && Object.keys(query).length) {
    try {
      if (
        typeof query.to !== "string" ||
        typeof query.amount !== "string" ||
        typeof query.ref !== "string" ||
        !/^[a-f0-9-]{36}$/i.test(query.ref) ||
        query.chain !== String(arcActiveChain.id)
      )
        throw new Error("Invalid request.");
      assertRecipient(query.to);
      request = {
        to: query.to,
        amount: parseTransferAmount(query.amount).normalized,
        ref: query.ref,
        note: typeof query.note === "string" ? query.note.slice(0, 120) : ""
      };
    } catch {
      invalid = true;
    }
  }
  return (
    <>
      <Head>
        <title>Lumexa Pay | USDC payments</title>
      </Head>
      <AppShell walletSnapshot={wallet} onOpenAssistant={() => void router.push("/assistant")}>
        <div className="wallet-workspace">
          <WalletSidebar
            activeView="pay"
            onSelect={(view) => void router.push(view === "dashboard" ? "/" : "/" + view)}
            onReceive={() => void router.push("/receive")}
          />
          <div className="wallet-main" id="wallet-content">
            {!router.isReady ? (
              <p>Loading payment request…</p>
            ) : invalid ? (
              <section className="card send-panel">
                <h2>Invalid payment request</h2>
                <p>The recipient, amount or network is invalid.</p>
                <button type="button" className="button" onClick={() => void router.push("/pay")}>
                  Create request
                </button>
              </section>
            ) : (
              <PaymentRequest
                key={JSON.stringify([wallet.address, request?.ref, request?.to, request?.amount])}
                wallet={wallet}
                router={router}
                request={request}
              />
            )}
          </div>
        </div>
      </AppShell>
    </>
  );
}
