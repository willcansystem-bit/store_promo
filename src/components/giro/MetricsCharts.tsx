import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { Metrics, MetricsOverview } from "@/lib/metrics-export";

const audienceConfig = {
  active: { label: "Usuários ativos", color: "var(--primary)" },
  signups: { label: "Novos cadastros", color: "var(--chart-2)" },
};
const growthConfig = {
  growth: { label: "Saldo de seguidores", color: "var(--primary)" },
};
const scope = { day: "por dia", week: "por semana", month: "por mês" } as const;
const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "UTC",
});

function shortDate(day: string) {
  return dateFormat.format(new Date(day + "T00:00:00Z"));
}

export function AudienceTrend({
  overview,
  filtered,
}: {
  overview: MetricsOverview;
  filtered: boolean;
}) {
  const { activity_since: since, trend, grain } = overview;
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-4">
      <div>
        <h2 className="font-bold">Atividade ao longo do período</h2>
        <p className="text-xs text-muted-foreground">
          Usuários únicos {scope[grain]}
          {filtered ? " entre os seguidores atuais do canal" : ""}.
          {since
            ? ` Coleta de atividade desde ${shortDate(since)}.`
            : " A atividade ainda não foi registrada."}
        </p>
      </div>
      {trend.some((point) => point.active !== null || (point.signups ?? 0) > 0) ? (
        <>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-primary" />
              Usuários ativos
            </span>
            {!filtered && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-chart-2" />
                Novos cadastros
              </span>
            )}
          </div>
          <ChartContainer
            config={audienceConfig}
            className="h-52 w-full sm:h-64"
            aria-label="Gráfico de atividade"
          >
            <LineChart data={trend} margin={{ left: -12, right: 10, top: 6, bottom: 4 }}>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="day"
                tickFormatter={shortDate}
                minTickGap={28}
                tickLine={false}
                axisLine={false}
              />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={45} />
              <ChartTooltip
                content={<ChartTooltipContent labelFormatter={(day) => shortDate(String(day))} />}
              />
              <Line
                dataKey="active"
                stroke="var(--color-active)"
                strokeWidth={2.5}
                dot={trend.length === 1}
                isAnimationActive={false}
              />
              {!filtered && (
                <Line
                  dataKey="signups"
                  stroke="var(--color-signups)"
                  strokeWidth={2}
                  strokeDasharray="4 3"
                  dot={trend.length === 1}
                  isAnimationActive={false}
                />
              )}
            </LineChart>
          </ChartContainer>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Consultar valores do gráfico
            </summary>
            <table className="mt-2 w-full text-left text-xs">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Ativos</th>
                  {!filtered && <th>Cadastros</th>}
                </tr>
              </thead>
              <tbody>
                {trend.map((point) => (
                  <tr key={point.day} className="border-t">
                    <td className="py-1">{point.day}</td>
                    <td>{point.active ?? "—"}</td>
                    {!filtered && <td>{point.signups ?? "—"}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Sem registros para o período selecionado.</p>
      )}
    </section>
  );
}

export function ChannelGrowth({ followers }: { followers: Metrics["followers"] }) {
  const series = followers
    .filter(({ growth }) => growth !== 0)
    .sort((a, b) => Math.abs(b.growth) - Math.abs(a.growth))
    .slice(0, 6);
  if (!series.length)
    return (
      <p className="text-sm text-muted-foreground">
        Sem variação líquida de seguidores no período.
      </p>
    );
  return (
    <ChartContainer
      config={growthConfig}
      className="h-48 w-full sm:h-56"
      aria-label="Saldo de seguidores por canal"
    >
      <BarChart data={series} layout="vertical" margin={{ right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
        <YAxis
          type="category"
          dataKey="name"
          width={90}
          tickLine={false}
          axisLine={false}
          tickFormatter={(name: string) => (name.length > 13 ? name.slice(0, 12) + "…" : name)}
        />
        <ReferenceLine x={0} stroke="var(--muted-foreground)" />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Bar
          dataKey="growth"
          fill="var(--color-growth)"
          radius={4}
          maxBarSize={22}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}
