import { useQuery } from "@tanstack/react-query";
import { isMissingAdminSchema } from "@/lib/storepromo-admin";
import { brl, storepromoClient } from "@/lib/storepromo";
import { loyaltyPoints } from "@/lib/storepromo-loyalty";

export function LoyaltyWallet({ buyerId }: { buyerId: string }) {
  const balances = useQuery({
    queryKey: ["storepromo", "loyalty-balances", buyerId],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await storepromoClient().rpc("storepromo_my_loyalty");
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <section aria-label="Clube de Fidelidade" className="grid gap-3 border-t pt-3">
      <h2>Clube de Fidelidade</h2>
      {balances.isPending ? (
        <p role="status">Consultando seus pontos…</p>
      ) : balances.isError ? (
        <p role="status">
          {isMissingAdminSchema(balances.error)
            ? "O Clube de Fidelidade ainda não está disponível neste ambiente."
            : "Não foi possível consultar seus pontos."}{" "}
          <button type="button" onClick={() => void balances.refetch()}>
            Tentar novamente
          </button>
        </p>
      ) : (
        <>
          <div className="sp-form">
            <label>
              Seu código de fidelidade
              <input value={buyerId} readOnly onFocus={(event) => event.currentTarget.select()} />
            </label>
          </div>
          <p>
            Informe o código na compra. Cada 100 pontos valem R$ 1,00 de desconto na loja que os
            gerou.
          </p>
          {balances.data.length ? (
            <ul className="sp-product-list" aria-label="Pontos por loja">
              {balances.data.map((balance) => (
                <li key={balance.store_id}>
                  <strong>{balance.store_name}</strong>
                  <span>
                    {loyaltyPoints.format(balance.points)} pontos ·{" "}
                    {brl.format(balance.points / 100)}
                    {balance.can_redeem ? " em desconto" : " · Resgate indisponível"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p>Você ainda não tem pontos.</p>
          )}
        </>
      )}
    </section>
  );
}
