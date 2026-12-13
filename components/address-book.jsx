import { useEffect, useRef, useState } from "react";
import { getAddress, isAddress } from "viem";
import { arcActiveChain } from "../lib/arc-chain";
import { isZeroEvmAddress } from "../lib/wallet-validation.mjs";
import { FeatureIcon as Icon } from "./wallet-sidebar";

function valid(address) {
  return typeof address === "string" && isAddress(address) && !isZeroEvmAddress(address);
}
function read(key) {
  const list = JSON.parse(localStorage.getItem(key) || "[]");
  if (
    !Array.isArray(list) ||
    !list.every((item) => item && typeof item.name === "string" && valid(item.address))
  )
    throw new Error("Invalid address book");
  return list;
}
export default function AddressBook({ owner, onPick, onClose, initial = "" }) {
  const modal = useRef(null);
  const key = "lumexa:contacts:" + arcActiveChain.id + ":" + owner.toLowerCase();
  const [name, setName] = useState("");
  const [address, setAddress] = useState(valid(initial) ? initial : "");
  const [contacts, setContacts] = useState([]);
  const [error, setError] = useState("");
  const [remove, setRemove] = useState("");
  useEffect(() => {
    const node = modal.current;
    node.showModal();
    function refresh() {
      if (!owner) return;
      try {
        setContacts(read(key));
      } catch {
        setError("Unable to read saved contacts on this device.");
      }
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      node.close();
    };
  }, [owner, key]);
  function update(deleted) {
    try {
      const current = read(key);
      if (!deleted) {
        if (!name.trim() || !valid(address))
          return setError("Enter a name and a valid, non-zero address.");
        if (
          current.some(
            (c) =>
              c.name.toLowerCase() === name.trim().toLowerCase() ||
              c.address.toLowerCase() === address.toLowerCase()
          )
        )
          return setError("That name or address is already saved.");
      }
      const next = deleted
        ? current.filter((c) => c.address !== deleted)
        : [{ name: name.trim(), address: getAddress(address) }, ...current];
      localStorage.setItem(key, JSON.stringify(next));
      setContacts(next);
      setError("");
      setRemove("");
      if (!deleted) {
        setName("");
        setAddress("");
      }
    } catch {
      setError("Unable to update contacts. Check browser storage and try again.");
    }
  }
  return (
    <dialog className="lx-book" ref={modal} aria-labelledby="book-heading" onCancel={onClose}>
      <header>
        <h2 id="book-heading">Address book</h2>
        <button aria-label="Close address book" onClick={onClose}>
          <Icon name="close" />
        </button>
      </header>
      <p>
        Contacts for {arcActiveChain.name} are saved in this browser for your wallet. Always check
        the full address before sending.
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          update();
        }}
      >
        <input
          aria-label="Contact name"
          maxLength={40}
          value={name}
          placeholder="Contact name"
          required
          onChange={(e) => setName(e.target.value)}
        />
        <input
          aria-label="Contact address"
          value={address}
          placeholder="Wallet address (0x…)"
          spellCheck="false"
          required
          onChange={(e) => setAddress(e.target.value.trim())}
        />
        <button className="button button-primary">Save contact</button>
      </form>
      {error && <p role="alert">{error}</p>}
      {contacts.map((c) => (
        <article key={c.address}>
          <strong>{c.name}</strong>
          <code>{c.address}</code>
          <div>
            <button onClick={() => onPick(c.address)}>
              Use for send <Icon name="send" />
            </button>
            {remove === c.address ? (
              <>
                <button onClick={() => setRemove("")}>Cancel</button>
                <button onClick={() => update(c.address)}>Confirm removal</button>
              </>
            ) : (
              <button onClick={() => setRemove(c.address)}>Remove</button>
            )}
          </div>
        </article>
      ))}
    </dialog>
  );
}
