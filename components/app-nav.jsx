import { ConnectButton } from "@rainbow-me/rainbowkit";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/router";
import { ThemeToggle } from "./theme-provider";
import NetworkSwitcher from "./network-switcher";
import { FeatureIcon as Icon } from "./wallet-sidebar";
import { usePreparedWalletAction } from "./prepared-wallet-action-provider";

const navigation = [
  ["/", "wallet", "Wallet"],
  ["/pay", "portfolio", "Lumexa Pay"],
  ["/activity", "activity", "Activity"],
  ["/assistant", "ai", "AI Assistant"]
];

export function Connect({ children = "Connect wallet", className = "button button-primary" }) {
  return (
    <ConnectButton.Custom>
      {({ mounted, openConnectModal }) => (
        <button
          type="button"
          className={className}
          disabled={!mounted || !openConnectModal}
          onClick={openConnectModal}
        >
          {children}
        </button>
      )}
    </ConnectButton.Custom>
  );
}

export default function AppNav({ walletSnapshot: wallet }) {
  const { pathname } = useRouter();
  const { clearPreparedAction } = usePreparedWalletAction();
  const clear = () => clearPreparedAction();
  return (
    <header className="lx-header">
      <div className="lx-bar">
        <Link href="/" onClick={clear} className="lx-brand" aria-label="Lumexa wallet home">
          <Image src="/lumexa-wallet-mark.png" alt="" width={38} height={38} priority unoptimized />
          Lumexa
        </Link>
        <nav aria-label="Wallet navigation" className="lx-nav">
          {navigation.map(([href, icon, name]) => (
            <Link
              key={href}
              href={href}
              onClick={clear}
              aria-current={
                pathname === href ||
                (href === "/" && !navigation.some(([route]) => route === pathname))
                  ? "page"
                  : undefined
              }
            >
              <Icon name={icon} />
              {name}
            </Link>
          ))}
        </nav>
        <div className="lx-controls">
          <NetworkSwitcher compact />
          <ThemeToggle />
          {wallet.isSignedIn ? (
            <div className="lx-account">
              <ConnectButton.Custom>
                {({ openAccountModal }) => (
                  <button type="button" onClick={openAccountModal} aria-label="Wallet account">
                    {wallet.address.slice(0, 5)}…{wallet.address.slice(-4)}
                  </button>
                )}
              </ConnectButton.Custom>
              <button
                type="button"
                aria-label="Disconnect wallet"
                title="Disconnect wallet"
                onClick={() => {
                  clear();
                  wallet.disconnectWallet();
                }}
              >
                <Icon name="exit" />
              </button>
            </div>
          ) : (
            <Connect className="lx-connect">
              <Icon name="wallet" />
              Connect wallet
            </Connect>
          )}
        </div>
      </div>
    </header>
  );
}
