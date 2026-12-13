import { useReadyQuery } from "../lib/use-ready-query";
import { splitBill } from "../lib/wallet-tools.mjs";
import { Connect } from "../components/app-nav";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { createPublicClient, http, parseEventLogs, erc20Abi } from "viem";
import AppShell from "../components/app-shell";
import SendPanel from "../components/send-panel";
import { useArcWalletSnapshot } from "../lib/use-arc-wallet-snapshot";
import { useWalletAppState } from "../lib/use-wallet-app-state";
import { ARC_USDC_ERC20_ADDRESS, arcActiveChain } from "../lib/arc-chain";
import { assertRecipient, parseTransferAmount } from "../lib/transaction-safety.mjs";

function PaymentRequest({ wallet, router, request, split }) {
  const { saveLocalActivity, updateLocalActivityByHash } = useWalletAppState(wallet);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [people, setPeople] = useState(2);
  const bill = splitBill(amount, people);
  const [created, setLink] = useState(null);
  const link = created?.owner === wallet.address ? created?.url : "";
  const [hash, setHash] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(false);
  const [verified, setVerified] = useState("");
  const create = (event) => {
    event.preventDefault();
    try {
      assertRecipient(wallet.address);
      if (split && bill.error) throw new Error(bill.error);
      const value = parseTransferAmount(split ? bill.each : amount).normalized;
      const url = new URL("/pay", window.location.origin);
      url.search = new URLSearchParams({
        to: wallet.address,
        amount: value,
        chain: String(arcActiveChain.id),
        ref: crypto.randomUUID(),
        note: note.trim().slice(0, 120)
      }).toString();
      setLink({ url: url.toString(), owner: wallet.address });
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
          <span className="send-eyebrow">USDC payments</span>
          <h2>{split ? "Split a bill" : "Lumexa Pay"}</h2>
          <p>
            {split
              ? "Include yourself in the count. Share the same request with each guest."
              : "Create a payment link or QR code to receive USDC."}
          </p>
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
            {wallet.isSignedIn ? (
              <button
                className="button button-primary"
                type="button"
                onClick={() => setReview(true)}
              >
                Review payment
              </button>
            ) : (
              <Connect>Connect to review payment</Connect>
            )}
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
          <div className="lx-tabs">
            <Link href="/pay" aria-current={!split ? "page" : undefined}>
              Request payment
            </Link>
            <Link href="/pay?split=1" aria-current={split ? "page" : undefined}>
              Split a bill
            </Link>
          </div>
          <label htmlFor="bill-amount">{split ? "Bill total" : "Amount"} (USDC)</label>
          <label className="send-amount-field">
            <input
              id="bill-amount"
              placeholder="0.00"
              aria-label="Amount in USDC"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setLink(null);
                setMessage("");
              }}
            />
          </label>
          {split && (
            <>
              <div className="lx-people">
                <strong>People, including you</strong>
                <div>
                  {[-1, 1].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      aria-label={delta === 1 ? "Add person" : "Remove person"}
                      disabled={delta === 1 ? people >= 100 : people <= 2}
                      onClick={() => {
                        setPeople(people + delta);
                        setLink(null);
                        setMessage("");
                      }}
                    >
                      {delta === 1 ? "+" : "−"}
                    </button>
                  ))}
                  <output>{people}</output>
                </div>
              </div>
              {amount &&
                (bill.error ? (
                  <p role="alert">{bill.error}</p>
                ) : (
                  <div className="lx-bill" aria-live="polite">
                    <div>
                      Each guest pays <strong>{bill.each} USDC</strong>
                    </div>
                    <div>
                      Your share <strong>{bill.owner} USDC</strong>
                    </div>
                    <div>
                      Total to collect <strong>{bill.collect} USDC</strong>
                    </div>
                    {bill.owner !== bill.each && (
                      <small>Your share includes the rounding difference.</small>
                    )}
                  </div>
                ))}
            </>
          )}
          <label htmlFor="payment-note">Description (optional, public in link)</label>
          <label className="send-address-field">
            <input
              id="payment-note"
              placeholder="e.g. Dinner"
              aria-label="Payment description"
              maxLength={120}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setLink(null);
                setMessage("");
              }}
            />
          </label>
          {wallet.isSignedIn ? (
            <button
              className="button button-primary"
              disabled={split && Boolean(bill.error)}
              type="submit"
            >
              {split ? "Generate guest link" : "Generate payment link"}
            </button>
          ) : (
            <Connect>Connect to create a link</Connect>
          )}
          {link && (
            <div className="send-panel-section">
              {split && (
                <small>
                  Request {bill.each} USDC from each of {people - 1} guests. Check each payment
                  using its own transaction hash.
                </small>
              )}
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
  const ready = useReadyQuery(router);
  const query = router.query;
  let request = null;
  let invalid = false;
  const split = query.split === "1" && Object.keys(query).length === 1;
  if (ready && !split && Object.keys(query).length) {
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
      <AppShell walletSnapshot={wallet}>
        {!ready ? (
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
            split={split}
            key={JSON.stringify([split, request ? wallet.address : null, request])}
            wallet={wallet}
            router={router}
            request={request}
          />
        )}
      </AppShell>
    </>
  );
}
