import dynamic from "next/dynamic";
import Head from "next/head";
import { useRouter } from "next/router";
import { useCallback, useEffect, useState } from "react";
import { useAccount, useSwitchChain } from "wagmi";
import { ARC_NETWORK_MODE, MULTICHAIN_WALLET_CHAINS, arcTestnet } from "../lib/arc-chain";
import { useArcWalletSnapshot } from "../lib/use-arc-wallet-snapshot";
import { useWalletAppState } from "../lib/use-wallet-app-state";
import { switchWalletNetwork } from "../lib/wallet-network";
import { Connect } from "./app-nav";
import { FeatureIcon as Icon } from "./wallet-sidebar";
import AppShell from "./app-shell";
import { usePreparedWalletAction } from "./prepared-wallet-action-provider";
import TransactionNotice from "./transaction-notice";

function PanelLoading() {
  return (
    <section className="panel panel-loading" role="status" aria-live="polite">
      <span className="loading-spinner" aria-hidden="true" />
      <div>
        <strong>Loading wallet</strong>
        <p>Syncing the latest data…</p>
      </div>
    </section>
  );
}

const WalletDashboard = dynamic(() => import("./wallet-dashboard"), { loading: PanelLoading });
const BridgePanel = dynamic(() => import("./bridge-panel"), { loading: PanelLoading });
const SendPanel = dynamic(() => import("./send-panel"), { loading: PanelLoading });
const SwapPanel = dynamic(() => import("./swap-panel"), { loading: PanelLoading });
const TransactionActivity = dynamic(() => import("./transaction-activity"), {
  loading: PanelLoading
});
const AiAgentWorkspace = dynamic(() => import("./ai-agent-workspace"), {
  ssr: false,
  loading: PanelLoading
});
const ReceiveModal = dynamic(() => import("./wallet/ReceiveModal"), { ssr: false });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://lumexa-aiwallet.vercel.app";
const VIEW_ROUTES = {
  dashboard: "/",
  send: "/send",
  pay: "/pay",
  gasless: "/gasless",
  swap: "/swap",
  bridge: "/bridge",
  activity: "/activity",
  agent: "/assistant"
};
const ROUTE_VIEWS = new Set(Object.keys(VIEW_ROUTES));
const PAGE_META = {
  dashboard: ["Lumexa AI Wallet", "A self-custodial USDC wallet built for Arc."],
  send: ["Send USDC | Lumexa", "Review and send USDC on Arc from your connected wallet."],
  swap: ["Swap | Lumexa", "Get a live Arc swap quote and approve it from your wallet."],
  bridge: ["Bridge USDC | Lumexa", "Bridge USDC between supported networks and Arc."],
  activity: ["Activity | Lumexa", "Review your recent Arc wallet activity."],
  agent: ["Ask Lumexa | Lumexa", "Get local-first explanations and optional AI wallet assistance."]
};

function normalizeWalletView(view) {
  if (view === "receive" || view === "request") return "receive";
  if (view === "portfolio" || view === "unified" || view === "community") return "dashboard";
  return ROUTE_VIEWS.has(view) ? view : "dashboard";
}

function copilotNetworkChainId(value) {
  const normalized = String(value || "").toLowerCase();
  if (normalized === "arc") return arcTestnet.id;
  if (ARC_NETWORK_MODE === "mainnet") {
    if (normalized === "ethereum" || normalized === "ethereum-mainnet") return 1;
    if (normalized === "base" || normalized === "base-mainnet") return 8453;
    return null;
  }
  if (normalized === "ethereum-sepolia") return 11155111;
  if (normalized === "base-sepolia") return 84532;
  return null;
}

function ConnectedWalletExperience({ initialView, initialReceiveOpen, walletSnapshot }) {
  const router = useRouter();
  const {
    mergedActivity,
    liveActivityStatus,
    liveActivityError,
    saveLocalActivity,
    refreshActivity,
    updateLocalActivityByHash
  } = useWalletAppState(walletSnapshot);
  const { connector } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { preparedAction, prepareAction, clearPreparedAction, draft, setDraft } =
    usePreparedWalletAction();
  const [receiveOpen, setReceiveOpen] = useState(Boolean(initialReceiveOpen));
  const [initialDraft] = useState(draft);
  useEffect(() => {
    if (initialDraft) setDraft(null);
  }, [initialDraft, setDraft]);
  const [assistantPrompt, setAssistantPrompt] = useState(
    initialDraft?.kind === "agent" ? initialDraft : null
  );

  useEffect(() => {
    const legacyView = String(window.location.hash || "").replace(/^#/, "");
    if (!legacyView || legacyView === "wallet-content") return;
    const normalized = normalizeWalletView(legacyView);
    void router
      .replace(normalized === "receive" ? "/receive" : VIEW_ROUTES[normalized])
      .then(() => {
        if (normalized === "receive") setReceiveOpen(true);
      });
  }, [router]);

  const selectView = useCallback(
    (requestedView) => {
      const view = normalizeWalletView(requestedView);
      clearPreparedAction();
      if (view === "receive") {
        if (!walletSnapshot.isSignedIn) return void router.push("/receive");
        setReceiveOpen(true);
        return;
      }
      void router.push(VIEW_ROUTES[view]);
    },
    [clearPreparedAction, router, walletSnapshot.isSignedIn]
  );

  const openPreparedView = useCallback(
    (requestedView, action) => {
      const view = normalizeWalletView(requestedView);
      if (view === "receive") {
        if (!walletSnapshot.isSignedIn) return void router.push("/receive");
        setReceiveOpen(true);
        return;
      }
      // Keep the complete AI action in the provider while Next changes routes. Each route
      // remounts ConnectedWalletExperience, so copying it into one component's local state
      // loses the amount/token/recipient before the destination panel can consume it.
      prepareAction(action);
      void router.push(VIEW_ROUTES[view]);
    },
    [prepareAction, router, walletSnapshot.isSignedIn]
  );

  const handleCopilotAction = useCallback(
    async (action) => {
      if (!action?.tool) return;
      if (action.tool === "prepare_send") return openPreparedView("send", action);
      if (action.tool === "prepare_swap") return openPreparedView("swap", action);
      if (action.tool === "prepare_bridge") return openPreparedView("bridge", action);
      if (action.tool === "open_wallet_view") return selectView(action?.args?.view);
      if (action.tool === "switch_network") {
        const chainId = copilotNetworkChainId(action?.args?.network);
        const chain = MULTICHAIN_WALLET_CHAINS.find((item) => item.id === Number(chainId));
        if (!chain || !connector) return;
        try {
          await switchWalletNetwork({ connector, chain, switchChainAsync });
        } catch {
          setAssistantPrompt({
            id: `${Date.now()}-switch-error`,
            text: "My wallet did not complete the network switch. What should I check?"
          });
          void router.push(VIEW_ROUTES.agent);
        }
      }
    },
    [connector, openPreparedView, router, selectView, switchChainAsync]
  );

  const activeView = normalizeWalletView(initialView);
  const actionForView =
    activeView === "swap" && preparedAction?.tool === "prepare_swap"
      ? preparedAction
      : activeView === "bridge" && preparedAction?.tool === "prepare_bridge"
        ? preparedAction
        : activeView === "send" && preparedAction?.tool === "prepare_send"
          ? preparedAction
          : null;

  const gated = initialReceiveOpen ? "receive" : activeView;
  if (!walletSnapshot.isSignedIn && ["receive", "send", "swap", "bridge"].includes(gated)) {
    const [title, detail] = {
      send: ["Send USDC", "Choose a recipient and review the network fee before signing."],
      receive: [
        "Receive on " + arcTestnet.name,
        "Connect to show your address, share a QR code or request a specific amount."
      ],
      swap: ["Swap tokens", "Connect to get a quote and check the minimum amount you’ll receive."],
      bridge: [
        "Bridge USDC",
        "Connect to choose the source and destination networks and review fees."
      ]
    }[gated];
    return (
      <AppShell walletSnapshot={walletSnapshot}>
        <section className="lx-gate">
          <Icon name={gated} />
          <h1>{title}</h1>
          <p>{detail}</p>
          <Connect />
          <small>Never enter your seed phrase or private key.</small>
        </section>
      </AppShell>
    );
  }
  return (
    <AppShell walletSnapshot={walletSnapshot}>
      {activeView === "dashboard" ? (
        <WalletDashboard
          walletSnapshot={walletSnapshot}
          activityItems={mergedActivity}
          activityStatus={liveActivityStatus}
          onDraft={(kind, text) => {
            setDraft({
              kind,
              text,
              owner: walletSnapshot.rawAddress || undefined,
              id: String(Date.now())
            });
            selectView(kind);
          }}
          onSelectView={selectView}
          onReceive={() =>
            walletSnapshot.isSignedIn ? setReceiveOpen(true) : void router.push("/receive")
          }
        />
      ) : activeView === "agent" ? (
        <AiAgentWorkspace
          walletSnapshot={walletSnapshot}
          activityItems={mergedActivity}
          activityStatus={liveActivityStatus}
          initialPrompt={assistantPrompt}
          onWalletAction={handleCopilotAction}
          onActivitySaved={saveLocalActivity}
          onActivityUpdated={updateLocalActivityByHash}
        />
      ) : activeView === "activity" ? (
        <TransactionActivity
          walletSnapshot={walletSnapshot}
          items={mergedActivity}
          liveStatus={liveActivityStatus}
          liveError={liveActivityError}
          onRefresh={refreshActivity}
        />
      ) : activeView === "swap" ? (
        <>
          <TransactionNotice mode="swap" walletSnapshot={walletSnapshot} />
          <SwapPanel
            key={actionForView?.id || "swap"}
            walletSnapshot={walletSnapshot}
            onActivitySaved={saveLocalActivity}
            copilotAction={actionForView}
          />
        </>
      ) : activeView === "bridge" ? (
        <>
          <TransactionNotice mode="bridge" walletSnapshot={walletSnapshot} />
          <BridgePanel
            key={actionForView?.id || "bridge"}
            walletSnapshot={walletSnapshot}
            onActivitySaved={saveLocalActivity}
            copilotAction={actionForView}
          />
        </>
      ) : (
        <>
          <TransactionNotice mode="send" walletSnapshot={walletSnapshot} />
          <SendPanel
            key={actionForView?.id || "send"}
            initialRecipient={initialDraft?.kind === "send" ? initialDraft.text : ""}
            walletSnapshot={walletSnapshot}
            onActivitySaved={saveLocalActivity}
            onActivityUpdated={updateLocalActivityByHash}
            copilotAction={actionForView}
          />
        </>
      )}
      <ReceiveModal
        open={receiveOpen && walletSnapshot.isSignedIn}
        onClose={() => {
          setReceiveOpen(false);
          if (router.pathname === "/receive") void router.replace("/");
        }}
        address={walletSnapshot.address}
        networkLabel={arcTestnet.name}
      />
    </AppShell>
  );
}

export default function WalletRoute({ initialView = "dashboard", initialReceiveOpen = false }) {
  const walletSnapshot = useArcWalletSnapshot();
  const view = normalizeWalletView(initialView);
  const [title, description] = PAGE_META[view] || PAGE_META.dashboard;
  const canonicalPath = view === "dashboard" ? "" : VIEW_ROUTES[view];
  return (
    <>
      <Head>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#08070c" />
        <link rel="canonical" href={`${SITE_URL}${canonicalPath}`} />
      </Head>

      <ConnectedWalletExperience
        key={walletSnapshot.address}
        initialView={view}
        initialReceiveOpen={initialReceiveOpen}
        walletSnapshot={walletSnapshot}
      />
    </>
  );
}
