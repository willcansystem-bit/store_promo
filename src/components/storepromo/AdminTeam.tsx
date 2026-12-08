import { useState } from "react";
import type { FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { roleLabels } from "@/lib/storepromo-admin";
import type { AdminMember, AdminRole } from "@/lib/storepromo-admin";
import { storepromoClient } from "@/lib/storepromo";

function RoleOptions() {
  return (
    <>
      {Object.entries(roleLabels).map(([value, label]) => (
        <option key={value} value={value}>
          {label}
        </option>
      ))}
    </>
  );
}

export function AdminTeam({ userId }: { userId: string }) {
  const cache = useQueryClient();
  const key = ["storepromo", "admin-team"];
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const team = useQuery({
    queryKey: key,
    gcTime: 0,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_admin_team");
      if (error) throw error;
      return data;
    },
  });

  async function change(email: string, role: AdminRole | null, expected: AdminRole | null) {
    setMessage(null);
    setBusy(true);
    try {
      const { error } = await storepromoClient().rpc("storepromo_admin_set_role", {
        p_email: email,
        p_role: role,
        p_expected_role: expected,
      });
      if (error) {
        const text =
          error.code === "P0002"
            ? "Peça à pessoa para entrar no StorePromo com este e-mail do Google. Depois, cadastre a permissão novamente."
            : error.code === "40001"
              ? "A função mudou em outra sessão. Confira a lista atualizada."
              : "Não foi possível alterar a permissão.";
        setMessage({ text, error: true });
        return;
      }
      setMessage({
        text: role ? "Permissão salva." : "Acesso administrativo removido.",
        error: false,
      });
    } catch {
      setMessage({ text: "Não foi possível alterar a permissão.", error: true });
    } finally {
      await cache.invalidateQueries({ queryKey: key });
      setBusy(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    void change(String(fields.get("email")).trim(), fields.get("role") as AdminRole, null);
  }

  return (
    <section className="space-y-3" aria-label="Equipe e permissões">
      <h2>Equipe e permissões</h2>
      <ul className="grid gap-1 text-sm text-muted-foreground">
        <li>
          <strong>{roleLabels.owner}</strong> gerencia equipe, regras de comissão, lojas e métricas.
        </li>
        <li>
          <strong>{roleLabels.operations}</strong> aprova, suspende e reativa lojas.
        </li>
        <li>
          <strong>{roleLabels.analyst}</strong> consulta os indicadores do marketplace.
        </li>
      </ul>
      {team.isPending ? (
        <p role="status">Carregando equipe…</p>
      ) : team.isError ? (
        <p role="alert">
          Não foi possível carregar a equipe.{" "}
          <button type="button" onClick={() => void team.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <>
          <form className="sp-form border-t border-border pt-3" onSubmit={add}>
            <h3 className="font-semibold">Dar acesso à equipe</h3>
            <p className="text-sm text-muted-foreground">
              A pessoa precisa entrar com Google antes de receber uma permissão. Este formulário
              apenas atribui funções a contas existentes.
            </p>
            <label>
              E-mail da conta Google
              <input type="email" name="email" autoComplete="off" required />
            </label>
            <label>
              Função
              <select
                name="role"
                defaultValue="operations"
                className="rounded-xl border border-border bg-background p-2"
              >
                <RoleOptions />
              </select>
            </label>
            <button className="sp-button" disabled={busy}>
              Cadastrar permissão
            </button>
          </form>
          <ul className="sp-product-list">
            {team.data.map((member) => (
              <MemberRow
                key={member.user_id + member.role}
                member={member}
                ownAccount={member.user_id === userId}
                disabled={busy}
                onChange={change}
              />
            ))}
          </ul>
        </>
      )}
      {message && (
        <p className="sp-message" role={message.error ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </section>
  );
}

function MemberRow({
  member,
  ownAccount,
  disabled,
  onChange,
}: {
  member: AdminMember;
  ownAccount: boolean;
  disabled: boolean;
  onChange: (email: string, role: AdminRole | null, expected: AdminRole) => Promise<void>;
}) {
  const [role, setRole] = useState<AdminRole>(member.role);
  const [confirmRemoval, setConfirmRemoval] = useState(false);
  return (
    <li>
      <div className="break-all">
        <strong>{member.email}</strong>
        <br />
        <span>
          {roleLabels[member.role]}
          {ownAccount ? " · Sua conta" : ""}
        </span>
      </div>
      {!ownAccount && (
        <div className="sp-form-actions">
          {confirmRemoval ? (
            <>
              <button
                className="sp-outline"
                type="button"
                disabled={disabled}
                onClick={() => {
                  setConfirmRemoval(false);
                  void onChange(member.email, null, member.role);
                }}
              >
                Confirmar remoção
              </button>
              <button className="sp-outline" type="button" onClick={() => setConfirmRemoval(false)}>
                Cancelar
              </button>
            </>
          ) : (
            <>
              <select
                aria-label={"Função de " + member.email}
                value={role}
                onChange={(event) => setRole(event.target.value as AdminRole)}
                className="rounded-xl border border-border bg-background p-2"
              >
                <RoleOptions />
              </select>
              <button
                className="sp-outline"
                type="button"
                disabled={disabled || role === member.role}
                onClick={() => void onChange(member.email, role, member.role)}
              >
                Salvar função
              </button>
              <button
                className="sp-outline"
                type="button"
                disabled={disabled}
                onClick={() => setConfirmRemoval(true)}
              >
                Remover acesso
              </button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
