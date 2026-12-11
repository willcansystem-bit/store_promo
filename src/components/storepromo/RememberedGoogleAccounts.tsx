import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { demo } from "@/lib/storepromo";
import {
  googleAccountForUser, readRememberedAccounts, updateRememberedAccounts, type RememberedAccount,
} from "@/lib/storepromo-remembered-accounts";
import { GoogleAccess } from "./AccountAccess";

export function RememberGoogleAccount({ user }: { user: User }) {
  const account = googleAccountForUser(user);
  return account ? <RememberAccountToggle key={account.email} account={account} /> : null;
}

function RememberAccountToggle({ account }: { account: RememberedAccount }) {
  const [remember, setRemember] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setRemember(readRememberedAccounts().some(({ email }) => email === account.email));
  }, [account.email]);

  return (
    <div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={remember} onChange={(event) => {
          const checked = event.currentTarget.checked;
          try {
            updateRememberedAccounts(account, checked);
            setRemember(checked);
            setFailed(false);
          } catch {
            setFailed(true);
          }
        }} />
        lembrar essa conta
      </label>
      {failed && <p role="alert">Não foi possível atualizar a conta lembrada neste navegador.</p>}
    </div>
  );
}

export function RememberedGoogleAccounts() {
  const [accounts, setAccounts] = useState<RememberedAccount[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!demo) setAccounts(readRememberedAccounts());
  }, []);

  if (demo || !accounts.length) return null;
  return (
    <section className="glass-post sp-form-panel rounded-3xl border" aria-label="Contas lembradas">
      <h2>Contas lembradas</h2>
      <GoogleAccess path="/conta" remembered={{
        accounts,
        remove(account) {
          try {
            setAccounts(updateRememberedAccounts(account, false));
            setFailed(false);
          } catch {
            setFailed(true);
          }
        },
      }} />
      {failed && <p role="alert">Não foi possível remover esta conta deste navegador.</p>}
    </section>
  );
}
