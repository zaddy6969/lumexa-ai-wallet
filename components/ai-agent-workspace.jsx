import WalletAssistantV2 from "./wallet-assistant-v2";

export default function AiAgentWorkspace(props) {
  return (
    <section className="lumexa-agent-page">
      <WalletAssistantV2 {...props} />
    </section>
  );
}
