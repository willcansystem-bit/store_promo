import { useState } from "react";

const days = [
  ["Seg", "Segunda-feira"],
  ["Ter", "Terça-feira"],
  ["Qua", "Quarta-feira"],
  ["Qui", "Quinta-feira"],
  ["Sex", "Sexta-feira"],
  ["Sáb", "Sábado"],
  ["Dom", "Domingo"],
] as const;

export function StoreOpeningHours({ current }: { current?: string | null }) {
  const saved = current?.match(/^(.+) · ((?:[01]\d|2[0-3]):[0-5]\d) às ((?:[01]\d|2[0-3]):[0-5]\d)$/);
  const savedDays = saved?.[1]?.split(", ") ?? [];
  const [keepOriginal, setKeepOriginal] = useState(
    Boolean(current && (!saved || savedDays.some((day) => !days.some(([short]) => short === day)))),
  );
  const [selected, setSelected] = useState(savedDays);
  const [opens, setOpens] = useState(saved?.[2] ?? "09:00");
  const [closes, setCloses] = useState(saved?.[3] ?? "18:00");
  const chosen = days.filter(([day]) => selected.includes(day));
  const value = keepOriginal
    ? current ?? ""
    : chosen.length && opens && closes
      ? chosen.map(([day]) => day).join(", ") + " · " + opens + " às " + closes
      : "";

  return (
    <fieldset className="!grid w-full gap-2">
      <legend>Horário de atendimento (opcional)</legend>
      <input type="hidden" name="opening_hours" value={value} />
      {keepOriginal ? (
        <>
          <p>{current}</p>
          <button type="button" className="sp-outline w-fit" onClick={() => setKeepOriginal(false)}>
            Definir dias e horários
          </button>
        </>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {days.map(([short, full]) => (
              <label
                key={short}
                className="flex min-h-11 items-center gap-1.5 rounded-xl border border-border px-2"
              >
                <input
                  type="checkbox"
                  aria-label={full}
                  checked={selected.includes(short)}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected((previous) =>
                      checked ? [...previous, short] : previous.filter((day) => day !== short),
                    );
                  }}
                />
                {short}
              </label>
            ))}
          </div>
          {chosen.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              <label className="grid gap-1">
                Abertura
                <input type="time" required value={opens} onChange={(e) => setOpens(e.target.value)} />
              </label>
              <label className="grid gap-1">
                Fechamento
                <input type="time" required value={closes} onChange={(e) => setCloses(e.target.value)} />
              </label>
            </div>
          )}
        </>
      )}
    </fieldset>
  );
}
