import { expect, it } from "vitest";
import { metricsCsv, type Metrics } from "@/lib/metrics-export";

it("exporta as métricas e o filtro em CSV, mantendo números e protegendo textos", () => {
  const data: Metrics = {
    total: 20,
    new_users: 3,
    active: 2,
    history_since: "2026-11-01T00:00:00Z",
    followers: [{ id: "canal-1", name: "Saúde", followers: 6, growth: -1 }],
    evolution: [{ day: "2026-12-01", channel_id: "canal-1", net_change: -1 }],
    posts: [{ id: "post-1", title: '  =Teste("A;B")', likes: 4, comments: 0, saves: 1 }],
    cities: [{ label: 'São Paulo; "Centro"', total: 6 }],
    states: [{ label: "SP", total: 6 }],
    interests: [{ label: "\t+Trânsito", total: 2 }],
    overview: {
      grain: "day",
      activity_since: "2026-12-01",
      active: 2,
      returning: 1,
      previous_active: null,
      published: 2,
      trend: [{ day: "2026-12-01", active: 2, signups: null }],
      interactions: { likes: 4, comments: 0, saves: 1 },
      posts: [],
      occurrences: { received: 1, reviewed: 1, pending: 0, overdue: 0, median_hours: 1.5 },
    },
  };

  const csv = metricsCsv(data, { from: "2026-12-01", to: "2026-12-02", channel: "Saúde" });

  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain('"Filtros";"Início do período";"";"2026-12-01";;;;;\r\n');
  expect(csv).toContain('"Filtros";"Canal selecionado";"Saúde";;;;;;\r\n');
  expect(csv).toContain('"Usuários";"Usuários ativos no período";"";"";2;;;;\r\n');
  expect(csv).toContain('"Seguidores";"Evolução diária";"Saúde";"2026-12-01";;-1;;;\r\n');
  expect(csv).toContain(`"Publicações";"'  =Teste(""A;B"")";"";"";;;4;0;1\r\n`);
  expect(csv).toContain('"Cidades";"São Paulo; ""Centro""";"";"";6;;;;\r\n');
  expect(csv).toContain('"Ocorrências";"Mediana até avaliação (horas)";"";"";1,5;;;;\r\n');
  expect(csv).toContain('"Série temporal";"Usuários ativos (dia)";"";"2026-12-01";2;;;;\r\n');
  expect(csv).toContain(`"Interesses informados";"'\t+Trânsito";"";"";2;;;;\r\n`);
});
