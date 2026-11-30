// Constantes do domínio hospitalar.
export const SETORES_TIRAS = [
  "Camões",
  "Fidalgo",
  "Gilberto Moreira",
  "Adriano Guimarães",
  "Day Clinic",
  "UCA A",
  "UCA B",
  "UTI Fátima",
  "UTI Clínico I",
  "UTI Clínico II",
  "UTI São Francisco",
  "UTI NEO",
  "9º Andar",
] as const;

export const STATUS_USO = [
  "Em uso",
  "Finalizado",
  "Suspenso",
  "Troca de antibiótico",
] as const;

export const APRESENTACOES = [
  "Frasco",
  "Ampola",
  "Bolsa",
  "Comprimido",
  "Outro",
] as const;

export type StatusUso = (typeof STATUS_USO)[number];

export const formatBRL = (n: number | null | undefined) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(n ?? 0),
  );

export const formatNumber = (n: number | null | undefined, frac = 2) =>
  new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: frac,
    maximumFractionDigits: frac,
  }).format(Number(n ?? 0));

export const formatDate = (d: string | null | undefined) => {
  if (!d) return "-";
  const dt = new Date(d + (d.length <= 10 ? "T00:00:00" : ""));
  return dt.toLocaleDateString("pt-BR");
};

export const diffDays = (start: string, end: string) => {
  if (!start || !end) return 0;
  const a = new Date(start + "T00:00:00").getTime();
  const b = new Date(end + "T00:00:00").getTime();
  return Math.max(0, Math.round((b - a) / 86400000) + 1);
};

export const exportToCSV = (filename: string, rows: Record<string, unknown>[]) => {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s = v == null ? "" : String(v);
    if (s.includes(";") || s.includes('"') || s.includes("\n"))
      return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [
    headers.join(";"),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(";")),
  ].join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
