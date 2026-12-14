import { pickupDetailsSchema, type PickupDetails } from "@/lib/storepromo-order";

export function validatePickup(value: PickupDetails, store: string, simulation: boolean) {
  const parsed = pickupDetailsSchema.safeParse(value);
  if (!parsed.success) {
    return { error: "Informe quem vai retirar, a data e o horário de retirada em " + store + "." };
  }
  const now = new Date();
  const scheduled = parsed.data.date + "T" + parsed.data.time;
  const brasilia = now.toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).replace(" ", "T");
  if (simulation ? new Date(scheduled) <= now : scheduled <= brasilia) {
    return { error: "Escolha uma data e um horário futuros para a retirada em " + store + "." };
  }
  return { data: parsed.data };
}

export function PickupFields({ store, value, onChange, simulation, disabled }: {
  store: string;
  value: PickupDetails;
  onChange: (details: PickupDetails) => void;
  simulation: boolean;
  disabled: boolean;
}) {
  return (
    <fieldset className="sp-checkout-payment" disabled={disabled}>
      <legend>Retirada em {store}</legend>
      <p className="sp-cart-note">
        {simulation
          ? "Use dados fictícios e sugira um horário de retirada."
          : "Informe o horário de Brasília. Confirme a retirada com a loja."}
      </p>
      <label>
        Quem vai retirar
        <input required maxLength={120} autoComplete="name" value={value.name}
          onChange={(event) => onChange({ ...value, name: event.currentTarget.value })} />
      </label>
      <label>
        Data de retirada
        <input type="date" required value={value.date}
          onChange={(event) => onChange({ ...value, date: event.currentTarget.value })} />
      </label>
      <label>
        Horário de retirada
        <input type="time" required value={value.time}
          onChange={(event) => onChange({ ...value, time: event.currentTarget.value })} />
      </label>
    </fieldset>
  );
}
