import { useRouter } from "next/router";
import Link from "next/link";
import AppNav from "./app-nav";
import SiteFooter from "./site-footer";
import { useTheme } from "./theme-provider";
import { FeatureIcon as Icon } from "./wallet-sidebar";
export default function AppShell({ children, walletSnapshot }) {
  const { theme } = useTheme();
  const { pathname } = useRouter();
  const home = ["/", "/receive"].includes(pathname);
  return (
    <div className="lx-shell" data-wallet-theme={theme}>
      <a className="skip-link" href="#wallet-content">
        Skip to wallet content
      </a>
      <AppNav walletSnapshot={walletSnapshot} />
      <main id="wallet-content" className="lx-main" data-route={pathname}>
        {!home && (
          <Link className="lx-back" href="/">
            <Icon name="back" />
            Wallet overview
          </Link>
        )}
        {children}
      </main>
      <SiteFooter compact />
    </div>
  );
}
