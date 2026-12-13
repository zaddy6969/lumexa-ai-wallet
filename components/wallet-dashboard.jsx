import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { arcActiveChain, WALLET_CONNECTION_CHAINS } from "../lib/arc-chain";
import { Connect } from "./app-nav";
import AddressBook from "./address-book";
import { FeatureIcon as Icon } from "./wallet-sidebar";

const tools = [
  ["portfolio", "Lumexa Pay", "Create a payment link or QR code", "/pay"],
  ["split", "Split a bill", "Calculate and request equal shares", "/pay?split=1"],
  ["gasless", "Gasless transfer", "Check sponsorship availability", "/gasless"],
  ["contacts", "Address book", "Save and reuse wallet addresses"]
];
const actions = [
  ["send", "Send"],
  ["receive", "Receive"],
  ["swap", "Swap"],
  ["bridge", "Bridge"]
];
function Waves() {
  return (
    <svg
      className="lx-waves"
      viewBox="0 0 720 300"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="flow">
          <stop stopColor="#7354ff" stopOpacity="0" />
          <stop offset=".36" stopColor="#8460ff" />
          <stop offset=".63" stopColor="#edc8ff" />
          <stop offset=".82" stopColor="#ad99ff" />
          <stop offset="1" stopColor="#71cfff" />
        </linearGradient>
        <filter id="halo" x="-30%" width="160%" y="-100%" height="300%">
          <feGaussianBlur stdDeviation="13" />
        </filter>
      </defs>
      <path
        d="M150 180C400 20 397 290 558 132S655 77 760 40"
        stroke="#9b55ff"
        strokeWidth="56"
        opacity=".52"
        filter="url(#halo)"
      />
      {Array.from({ length: 85 }, (_, i) => {
        const t = i / 84;
        return (
          <path
            key={i}
            stroke="url(#flow)"
            strokeWidth={i % 6 === 0 ? 1.3 : 0.75}
            opacity={0.22 + 0.53 * (1 - t)}
            d={`M105 ${202 + t * 65} C300 ${-50 + t * 385} 400 ${330 - t * 215} 541 ${139 - t * 6} S675 ${-50 + t * 300} 800 ${68 + t * 26}`}
          />
        );
      })}
      {Array.from({ length: 46 }, (_, i) => (
        <path
          key={i}
          opacity=".29"
          stroke="url(#flow)"
          strokeWidth=".75"
          d={`M182 ${230 + i} Q354 ${202 - i * 5} 515 ${155 + i * 1.2}T790 ${-87 + i * 4}`}
        />
      ))}
    </svg>
  );
}

function Balance({ wallet, hidden, toggle, onSelectView, onReceive }) {
  const [copy, setCopy] = useState("");
  const connected = wallet.isSignedIn;
  const chain = wallet.activeChain || arcActiveChain;
  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(wallet.address);
      setCopy("Copied");
    } catch {
      setCopy(wallet.address);
    }
    setTimeout(() => setCopy(""), 3000);
  }
  return (
    <section className="lx-balance">
      <Waves />
      <div className="lx-summary">
        <div>
          Available balance{" "}
          {connected && (
            <button
              type="button"
              aria-label={hidden ? "Show balances" : "Hide balances"}
              onClick={toggle}
            >
              <Icon name={hidden ? "hidden" : "eye"} />
            </button>
          )}
        </div>
        <strong>
          {!connected || hidden ? (
            <span className="lx-mask" aria-label="Balance hidden">
              ••••••
            </span>
          ) : (
            wallet.usdcBalance?.replace(/ USDC$/, "") || "—"
          )}{" "}
          <small>USDC</small>
        </strong>
        {connected ? (
          <button className="lx-copy" onClick={copyAddress} aria-label="Copy wallet address">
            <span aria-live="polite">
              {copy || wallet.address.slice(0, 8) + "…" + wallet.address.slice(-6)}
            </span>
            <Icon name="copy" />
          </button>
        ) : (
          <Connect className="lx-reveal">
            Connect to view your balance <Icon name="send" />
          </Connect>
        )}
      </div>
      <div className="lx-actions">
        {actions.map(([id, label]) => (
          <button key={id} onClick={() => (id === "receive" ? onReceive() : onSelectView(id))}>
            <Icon name={id} />
            {label}
          </button>
        ))}
      </div>
      {chain.testnet && <small>Testnet assets have no real-world value.</small>}
    </section>
  );
}

function Assistant({ onDraft }) {
  const [text, setText] = useState("");
  return (
    <section className="lx-card lx-ai">
      <header>
        <span className="lx-orb" aria-hidden="true" />
        <h2>Ask Lumexa</h2>
        <Link href="/assistant" aria-label="Open AI assistant">
          <Icon name="send" />
        </Link>
      </header>
      <div className="lx-suggestions">
        {["How do I bridge USDC to Arc?", "Explain my recent activity"].map((s) => (
          <button key={s} onClick={() => onDraft("agent", s)}>
            <Icon name="ai" />
            {s}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onDraft("agent", text.trim());
        }}
      >
        <input
          value={text}
          aria-label="Draft a question for Lumexa"
          maxLength={2000}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask about your wallet…"
        />
        <button aria-label="Continue in AI assistant">
          <Icon name="up" />
        </button>
      </form>
    </section>
  );
}
function Token({ symbol }) {
  const mark = { USDC: "$", EURC: "€", cirBTC: "₿", ETH: "Ξ" }[symbol] || symbol[0];
  return (
    <span aria-hidden="true" className={"lx-token lx-" + symbol}>
      <svg viewBox="0 0 36 36" width="36" height="36">
        {symbol !== "ETH" && (
          <path
            fill="none"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            d="M13 6.8a12.3 12.3 0 0 0 0 22.4m10 0a12.3 12.3 0 0 0 0-22.4"
          />
        )}
        <text x="18" y="24.5" textAnchor="middle" fill="white" fontSize="19" fontWeight="600">
          {mark}
        </text>
      </svg>
    </span>
  );
}
function Holdings({ wallet, activityItems, activityStatus, hidden }) {
  const [tab, setTab] = useState("Assets");
  const { address, assets, isSignedIn, activeChain } = wallet;
  const balances = useQuery({
    queryKey: ["wallet-balances", address],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/wallet-balances?address=" + encodeURIComponent(address), {
        signal
      });
      if (!response.ok) throw new Error("Unable to load balances");
      return response.json();
    },
    enabled: isSignedIn && tab === "Networks",
    staleTime: 45000,
    refetchInterval: 60000,
    refetchIntervalInBackground: false
  });
  return (
    <section className="lx-card lx-holdings">
      <header className="lx-tabs">
        {["Assets", "Networks", "Activity"].map((name) => (
          <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
            {name}
          </button>
        ))}
        {tab === "Networks" && isSignedIn ? (
          <button
            className="lx-end"
            disabled={balances.isFetching}
            aria-label="Refresh network balances"
            onClick={() => balances.refetch()}
          >
            <Icon name="refresh" />
          </button>
        ) : tab === "Activity" ? (
          <Link className="lx-end" href="/activity">
            View all
          </Link>
        ) : null}
      </header>
      {tab === "Assets" ? (
        <>
          <div className="lx-asset lx-label">
            <span>Asset</span>
            <span>Network</span>
            <span>Balance</span>
          </div>
          {assets.map((asset) => (
            <div className="lx-asset" key={asset.symbol}>
              <div>
                <Token symbol={asset.symbol} />
                <span>
                  <strong>{asset.symbol}</strong>
                  <small>{asset.name}</small>
                </span>
              </div>
              <span>{activeChain?.name}</span>
              <strong>
                {!isSignedIn
                  ? "—"
                  : hidden
                    ? "••••"
                    : asset.status === "ready"
                      ? asset.balance.split(" ")[0]
                      : asset.status === "error"
                        ? "Unavailable"
                        : "…"}
              </strong>
            </div>
          ))}
          {wallet.balanceError && <p role="alert">{wallet.balanceError}</p>}
        </>
      ) : tab === "Networks" ? (
        <>
          {WALLET_CONNECTION_CHAINS.map((chain) => {
            const result = balances.data?.networks?.find((n) => n.chainId === chain.id);
            return (
              <div className="lx-data" key={chain.id}>
                <strong>{chain.name}</strong>
                <span>
                  {!isSignedIn
                    ? "—"
                    : hidden
                      ? "••••"
                      : balances.isError
                        ? "Sync unavailable"
                        : !result
                          ? "Syncing…"
                          : result.status !== "ready"
                            ? "Unavailable"
                            : result.assetSummary}
                </span>
              </div>
            );
          })}
        </>
      ) : !isSignedIn ? (
        <div className="lx-empty">
          <Icon name="activity" />
          <Connect>Connect to view activity</Connect>
        </div>
      ) : hidden ? (
        <div className="lx-empty">Amounts are hidden</div>
      ) : (
        <>
          {activityItems.slice(0, 4).map((item) => (
            <Link className="lx-data" href="/activity" key={item.id || item.txHash}>
              <strong>
                {item.type || item.kind || "Transaction"}
                <small>{item.status}</small>
              </strong>
              <span>{item.amount || item.timeLabel}</span>
            </Link>
          ))}
          {activityStatus === "error" ? (
            <p>Live activity unavailable. Only saved records are shown.</p>
          ) : (
            !activityItems.length && (
              <div className="lx-empty">
                {activityStatus === "loading" ? "Loading…" : "No recent transactions"}
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}
export default function WalletDashboard({ walletSnapshot: wallet, onDraft, ...props }) {
  const [hidden, setHidden] = useState(false);
  const [book, setBook] = useState(false);
  return (
    <>
      <div className="lx-title">
        <h1>Wallet overview</h1>
        <span data-connected={wallet.isSignedIn}>
          {wallet.isSignedIn ? "Connected" : "Not connected"}
        </span>
      </div>
      {wallet.isSignedIn && (!wallet.supportedNetwork || !wallet.onArc) && (
        <div className="lx-warning">
          {wallet.supportedNetwork
            ? "Balances reflect " + wallet.activeChainName + "."
            : "Unsupported network."}{" "}
          Send and receive use {arcActiveChain.name}. Check the network before continuing.
        </div>
      )}
      <div className="lx-grid">
        <Balance wallet={wallet} hidden={hidden} toggle={() => setHidden(!hidden)} {...props} />
        <Assistant onDraft={onDraft} />
        <Holdings wallet={wallet} hidden={hidden} {...props} />
        <section className="lx-card lx-tools">
          <h2>Payment tools</h2>
          {tools.map(([icon, label, detail, href]) => {
            const content = (
              <>
                <span className={"lx-tile lx-" + icon}>
                  <Icon name={icon} />
                </span>
                <span>
                  <strong>{label}</strong>
                  <small>{detail}</small>
                </span>
                <Icon name="next" />
              </>
            );
            return href ? (
              <Link key={icon} href={href}>
                {content}
              </Link>
            ) : !wallet.isSignedIn ? (
              <Connect key={icon} className="lx-open-contacts">
                {content}
              </Connect>
            ) : (
              <button key={icon} onClick={() => setBook(true)}>
                {content}
              </button>
            );
          })}
        </section>
      </div>
      {book && (
        <AddressBook
          owner={wallet.address}
          onClose={() => setBook(false)}
          onPick={(address) => onDraft("send", address)}
        />
      )}
    </>
  );
}
