import { useMemo, useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { KpiStrip, KpiCell, CountUp } from "@/components/Kpi";
import { EvolucaoChart, TopAntibioticosChart } from "@/components/charts/DashboardCharts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { STATUS_USO, formatBRL, formatDate } from "@/lib/domain";
import { DollarSign, Users, ClipboardList, Pill, Building2, ShieldCheck, TrendingUp, Search, Loader2 } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const Route = createFileRoute("/")({ component: Dashboard });

type Uso = {
  id: string; data_inicio: string; data_termino: string | null; paciente: string; atendimento: string;
  antibiotico_nome: string; farmaceutico: string; convenio: string | null;
  enfermaria: string | null; leito: string | null; valor_total: number; valor_unitario: number | null;
  status: string; periodo_dias: number | null; diagnostico: string | null;
  quantidade_utilizada: number | null;
};

type AtendInfo = {
  atendimento: string; paciente: string; leito: string;
  enfermaria: string; convenio: string; medico: string;
  dt_nascimento: string | null; idade: number | null;
};

function useDebounce<T>(value: T, delay: number): T {
  const [d, setD] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setD(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return d;
}

/* Período do Dashboard: começa em 01/01 do ano atual e é lembrado na sessão. */
const PERIODO_KEY = "farmacia_dashboard_periodo";
function periodoInicial(): { ini: string; fim: string } {
  const hoje = new Date().toISOString().slice(0, 10);
  const padrao = { ini: `${new Date().getFullYear()}-01-01`, fim: hoje };
  try {
    const salvo = JSON.parse(sessionStorage.getItem(PERIODO_KEY) || "null");
    if (salvo && typeof salvo.ini === "string" && typeof salvo.fim === "string") return salvo;
  } catch {
    /* sessionStorage indisponível: usa o padrão */
  }
  return padrao;
}

const formatInt = (n: number) => Math.round(n).toLocaleString("pt-BR");

function Dashboard() {
  const [periodo] = useState(periodoInicial);
  const [fDataI, setFDataI] = useState(periodo.ini);
  const [fDataF, setFDataF] = useState(periodo.fim);
  const [fPaciente, setFPaciente] = useState("");
  const [fAtendimento, setFAtendimento] = useState("");
  const [fAntibiotico, setFAntibiotico] = useState("");
  const [fFarmaceutico, setFFarmaceutico] = useState("");
  const [fConvenio, setFConvenio] = useState("");
  const [fEnfermaria, setFEnfermaria] = useState("");
  const [fStatus, setFStatus] = useState("todos");
  const [fConvenioSel, setFConvenioSel] = useState("todos");

  useEffect(() => {
    try {
      sessionStorage.setItem(PERIODO_KEY, JSON.stringify({ ini: fDataI, fim: fDataF }));
    } catch {
      /* ignora */
    }
  }, [fDataI, fDataF]);

  const [buscandoAtend, setBuscandoAtend] = useState(false);
  const [atendInfo, setAtendInfo] = useState<AtendInfo | null>(null);
  const dAtend = useDebounce(fAtendimento, 800);

  useEffect(() => {
    const nr = dAtend.replace(/\D/g, "");
    if (!nr || nr.length < 4) {
      setAtendInfo(null);
      return;
    }

    setBuscandoAtend(true);
    api.get<AtendInfo>(`/atendimento/${nr}`)
      .then((d) => setAtendInfo(d))
      .catch(() => setAtendInfo(null))
      .finally(() => setBuscandoAtend(false));
  }, [dAtend]);

  const { data: uso = [], isLoading } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => api.get<Uso[]>("/uso-antibiotico?fields=dashboard"),
  });

  const conveniosUnicos = useMemo(() => {
    const set = new Set<string>();
    uso.forEach((r) => {
      if (r.convenio) set.add(r.convenio);
    });
    return Array.from(set).sort();
  }, [uso]);

  const filtered = useMemo(() => {
    const has = (a: string | null, b: string) =>
      !b || (a ?? "").toLowerCase().includes(b.toLowerCase());

    return uso.filter((r) => {
      if (fDataI && r.data_inicio < fDataI) return false;
      if (fDataF && r.data_inicio > fDataF) return false;
      if (!has(r.paciente, fPaciente)) return false;
      if (!has(r.atendimento, fAtendimento)) return false;
      if (!has(r.antibiotico_nome, fAntibiotico)) return false;
      if (!has(r.farmaceutico, fFarmaceutico)) return false;
      if (!has(r.convenio, fConvenio)) return false;
      if (!has(r.enfermaria, fEnfermaria)) return false;
      if (fStatus !== "todos" && r.status !== fStatus) return false;

      if (fConvenioSel === "convenio") {
        const convenio = (r.convenio ?? "").trim().toUpperCase();

        if (!convenio || convenio.includes("SUS")) {
          return false;
        }
      } else if (
        fConvenioSel !== "todos" &&
        (r.convenio ?? "") !== fConvenioSel
      ) {
        return false;
      }

      return true;
    });
  }, [uso, fDataI, fDataF, fPaciente, fAtendimento, fAntibiotico, fFarmaceutico, fConvenio, fEnfermaria, fStatus, fConvenioSel]);

  const indicadores = useMemo(() => {
    const total = filtered.reduce((a, r) => a + Number(r.valor_total), 0);
    const pacientesAtivos = new Set(filtered.filter((r) => r.status === "Em uso").map((r) => r.paciente)).size;
    const totalPacientes = new Set(filtered.map((r) => r.paciente)).size;
    const prescr = filtered.length;

    const byKey = (key: keyof Uso) => {
      const m = new Map<string, number>();
      filtered.forEach((r) => {
        const k = (r[key] as string) || "—";
        m.set(k, (m.get(k) ?? 0) + Number(r.valor_total));
      });
      return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
    };

    const porAntib = byKey("antibiotico_nome");
    const porSetor = byKey("enfermaria");
    const porConvenio = byKey("convenio");
    const custoMedio = totalPacientes ? total / totalPacientes : 0;

    const mes = new Map<string, number>();
    filtered.forEach((r) => {
      const k = (r.data_inicio || "").slice(0, 7);
      if (k) mes.set(k, (mes.get(k) ?? 0) + Number(r.valor_total));
    });

    const evolucao = Array.from(mes.entries())
      .sort()
      .map(([data, valor]) => ({ data, valor: Number(valor.toFixed(2)) }));

    const periodos = filtered.map((r) => Number(r.periodo_dias)).filter((d) => d > 0);
    const periodoMedio = periodos.length ? periodos.reduce((a, b) => a + b, 0) / periodos.length : 0;
    const custoMedioTrat = prescr ? total / prescr : 0;

    return { total, pacientesAtivos, totalPacientes, prescr, porAntib, porSetor, porConvenio, custoMedio, evolucao, periodoMedio, custoMedioTrat };
  }, [filtered]);

  const top5 = useMemo(
    () => indicadores.porAntib.slice(0, 5).map(([nome, valor]) => ({ nome, valor: Number(valor.toFixed(2)) })),
    [indicadores.porAntib],
  );

  const registrosAtend = useMemo(() => {
    if (!fAtendimento) return [];
    return filtered.filter((r) => r.atendimento === fAtendimento.trim());
  }, [filtered, fAtendimento]);

  const statusAtend = useMemo(() => {
    if (!registrosAtend.length) return null;
    const emUso = registrosAtend.some((r) => r.status === "Em uso");
    const datas = registrosAtend.map((r) => r.data_inicio).filter(Boolean).sort();
    return { emUso, inicio: datas[0] ?? null, fim: datas[datas.length - 1] ?? null };
  }, [registrosAtend]);

  const fmtData = (d: string | null | undefined) => {
    if (!d) return null;
    try {
      const s = d.length > 10 ? d : d + "T12:00:00";
      const dt = new Date(s);
      if (isNaN(dt.getTime())) return null;
      return dt.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
    } catch {
      return null;
    }
  };

  return (
    <>
      <PageHeader title="Dashboard" description="Visao consolidada de custos e consumo de antibioticos." />

      <div className="rounded-xl border bg-card px-5 py-4 mb-4 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-3.5">
        {[
          { label: "Data inicial", type: "date", val: fDataI, set: setFDataI },
          { label: "Data final", type: "date", val: fDataF, set: setFDataF },
          { label: "Paciente", type: "text", val: fPaciente, set: setFPaciente },
          { label: "Antibiotico", type: "text", val: fAntibiotico, set: setFAntibiotico },
          { label: "Farmaceutico", type: "text", val: fFarmaceutico, set: setFFarmaceutico },
          { label: "Convenio", type: "text", val: fConvenio, set: setFConvenio },
          { label: "Unid. Internacao", type: "text", val: fEnfermaria, set: setFEnfermaria },
        ].map(({ label, type, val, set }) => (
          <div key={label}>
            <Label className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground">{label}</Label>
            <Input type={type} value={val} onChange={(e) => set(e.target.value)} className="mt-1" />
          </div>
        ))}

        <div className="lg:col-span-1">
          <Label className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground">Atendimento</Label>
          <div className="relative mt-1">
            <Input
              value={fAtendimento}
              onChange={(e) => {
                setFAtendimento(e.target.value);
                setAtendInfo(null);
              }}
              placeholder="Nº atendimento"
              className={atendInfo ? "border-green-500 pr-8" : "pr-8"}
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2">
              {buscandoAtend ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
              ) : (
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </div>
          </div>
        </div>

        <div>
          <Label className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground">Status</Label>
          <Select value={fStatus} onValueChange={setFStatus}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {STATUS_USO.map((s) => (
                <SelectItem key={s} value={s}>{s}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground">Tipo Convenio</Label>
          <Select value={fConvenioSel} onValueChange={setFConvenioSel}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="convenio">Convênio</SelectItem>
              {conveniosUnicos.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {atendInfo && (
        <div className="rounded-xl border bg-card p-4 mb-4">
          <div className="flex items-start justify-between mb-3">
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">Dados do MV — Atendimento {atendInfo.atendimento}</p>
              <p className="font-bold text-base">{atendInfo.paciente}</p>
              {atendInfo.idade != null && <p className="text-xs text-muted-foreground">{atendInfo.idade} anos</p>}
            </div>
            <div className="flex gap-2">
              <button
                className="text-xs px-3 py-1.5 rounded-md border bg-primary text-primary-foreground hover:bg-primary/90 transition-colors"
                onClick={() => setFPaciente(atendInfo.paciente)}
              >
                Filtrar por paciente
              </button>
              <button
                className="text-xs px-3 py-1.5 rounded-md border hover:bg-muted transition-colors"
                onClick={() => {
                  setFPaciente("");
                  setFAtendimento("");
                  setAtendInfo(null);
                }}
              >
                Limpar
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Leito</p>
              <p className="font-medium text-sm">{atendInfo.leito || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Unidade de Internação</p>
              <p className="font-medium text-sm">{atendInfo.enfermaria || "—"}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Convênio</p>
              <p className="font-medium text-sm">{atendInfo.convenio || "—"}</p>
            </div>

            {statusAtend ? (
              <div>
                <p className="text-xs text-muted-foreground">Situação no sistema</p>
                <Badge className={statusAtend.emUso ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700"}>
                  {statusAtend.emUso ? "Em uso" : "Finalizado"}
                </Badge>
                <p className="text-xs text-muted-foreground mt-1">
                  {fmtData(statusAtend.inicio) ? `Início: ${fmtData(statusAtend.inicio)}` : ""}
                  {statusAtend.fim && statusAtend.fim !== statusAtend.inicio && fmtData(statusAtend.fim)
                    ? ` · Fim: ${fmtData(statusAtend.fim)}`
                    : ""}
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-muted-foreground">Situação no sistema</p>
                <p className="text-xs text-amber-600">Sem registros de antibiótico neste sistema</p>
              </div>
            )}
          </div>
        </div>
      )}

      <KpiStrip className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
        <KpiCell
          anchor
          label="Custo total"
          value={<CountUp value={indicadores.total} format={formatBRL} />}
          icon={<DollarSign />}
          hint="No periodo filtrado"
        />
        <KpiCell
          label="Pacientes em uso"
          value={<CountUp value={indicadores.pacientesAtivos} format={formatInt} />}
          icon={<Users />}
          hint={`${indicadores.totalPacientes.toLocaleString("pt-BR")} pacientes unicos`}
        />
        <KpiCell
          label="Prescricoes"
          value={<CountUp value={indicadores.prescr} format={formatInt} />}
          icon={<ClipboardList />}
        />
        <KpiCell
          label="Custo medio/paciente"
          value={<CountUp value={indicadores.custoMedio} format={formatBRL} />}
          icon={<TrendingUp />}
        />
      </KpiStrip>

      <KpiStrip className="grid-cols-1 sm:grid-cols-3">
        <KpiCell textValue label="Antibiotico mais utilizado" value={indicadores.porAntib[0]?.[0] ?? "—"} icon={<Pill />} hint={indicadores.porAntib[0] ? formatBRL(indicadores.porAntib[0][1]) : "Sem dados"} />
        <KpiCell textValue label="Setor com maior custo" value={indicadores.porSetor[0]?.[0] ?? "—"} icon={<Building2 />} hint={indicadores.porSetor[0] ? formatBRL(indicadores.porSetor[0][1]) : "Sem dados"} />
        <KpiCell textValue label="Convenio com maior custo" value={indicadores.porConvenio[0]?.[0] ?? "—"} icon={<ShieldCheck />} hint={indicadores.porConvenio[0] ? formatBRL(indicadores.porConvenio[0][1]) : "Sem dados"} />
      </KpiStrip>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <div className="lg:col-span-2 rounded-xl bg-ink text-ink-foreground p-5">
          <h3 className="font-display font-semibold mb-1">Evolucao mensal do custo</h3>
          <p className="text-xs text-ink-foreground/75 mb-2">Custo total por mes de inicio do tratamento</p>
          <div className="h-72">
            {indicadores.evolucao.length === 0 ? (
              <div className="h-full grid place-items-center text-sm text-ink-foreground/75">
                {isLoading ? "Carregando..." : "Sem dados no periodo."}
              </div>
            ) : (
              <EvolucaoChart data={indicadores.evolucao} />
            )}
          </div>
        </div>

        <div className="rounded-xl border bg-card p-5">
          <h3 className="font-display font-semibold mb-1">Top 5 antibioticos (custo)</h3>
          <p className="text-xs text-muted-foreground mb-2">Ranking por valor total</p>
          <div className="h-72">
            {top5.length === 0 ? (
              <div className="h-full grid place-items-center text-sm text-muted-foreground">
                {isLoading ? "Carregando..." : "Sem dados no periodo."}
              </div>
            ) : (
              <TopAntibioticosChart data={top5} />
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <RankingCard title="Ranking de setores por consumo" data={indicadores.porSetor} />
        <RankingCard title="Ranking de convenios por custo" data={indicadores.porConvenio} />
      </div>

      <div className="rounded-xl border bg-card overflow-hidden mt-6">
        <div className="p-4 border-b">
          <h3 className="font-display font-semibold">Detalhamento por paciente</h3>
          <p className="text-xs text-muted-foreground">
            {fConvenioSel === "convenio"
              ? "Convênio: Todos exceto SUS"
              : fConvenioSel !== "todos"
                ? `Convênio: ${fConvenioSel}`
                : "Todos os convênios"}
            {fDataI && fDataF ? ` · Período: ${formatDate(fDataI)} a ${formatDate(fDataF)}` : ""}
            {` · ${filtered.length} registros`}
          </p>
        </div>

        <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
          <Table>
            <TableHeader className="sticky top-0 z-[1] bg-muted">
              <TableRow>
                <TableHead className="w-10 text-[11px] uppercase tracking-[0.06em]">#</TableHead>
                <TableHead className="text-[11px] uppercase tracking-[0.06em]">Paciente</TableHead>
                <TableHead className="text-[11px] uppercase tracking-[0.06em]">Enfermaria</TableHead>
                <TableHead className="text-[11px] uppercase tracking-[0.06em]">Diagnostico</TableHead>
                <TableHead className="text-[11px] uppercase tracking-[0.06em]">Convenio</TableHead>
                <TableHead className="text-[11px] uppercase tracking-[0.06em]">Antibiotico</TableHead>
                <TableHead className="text-center text-[11px] uppercase tracking-[0.06em]">Periodo (dias)</TableHead>
                <TableHead className="text-right text-[11px] uppercase tracking-[0.06em]">Valor total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                    {isLoading ? "Carregando..." : "Nenhum registro no periodo."}
                  </TableCell>
                </TableRow>
              )}

              {filtered.slice(0, 200).map((r, i) => (
                <TableRow key={r.id} className="hover:bg-accent/60">
                  <TableCell className="text-muted-foreground tabular-nums text-xs">{i + 1}</TableCell>
                  <TableCell className="font-medium text-sm">{r.paciente}</TableCell>
                  <TableCell className="text-sm">{r.enfermaria || "—"}</TableCell>
                  <TableCell className="text-sm">{r.diagnostico || "—"}</TableCell>
                  <TableCell className="text-sm">{r.convenio || "—"}</TableCell>
                  <TableCell className="text-sm">{r.antibiotico_nome}</TableCell>
                  <TableCell className="text-center tabular-nums text-sm">{r.periodo_dias ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium text-sm">{r.valor_total ? formatBRL(Number(r.valor_total)) : "—"}</TableCell>
                </TableRow>
              ))}

              {filtered.length > 200 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-xs text-muted-foreground py-2">
                    Mostrando 200 de {filtered.length} registros. Use os filtros para refinar.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>

        <div className="border-t grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x">
          <div className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground mb-1">Custo Medio do Tratamento</p>
            <p className="text-xl font-mono font-medium tabular-nums">{formatBRL(indicadores.custoMedioTrat)}</p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground mb-1">Custo Total do Tratamento</p>
            <p className="text-xl font-mono font-medium tabular-nums text-primary">{formatBRL(indicadores.total)}</p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] uppercase tracking-[0.06em] font-semibold text-muted-foreground mb-1">Periodo Medio de Tratamento (dias)</p>
            <p className="text-xl font-mono font-medium tabular-nums">{indicadores.periodoMedio.toFixed(2)}</p>
          </div>
        </div>
      </div>
    </>
  );
}

function RankingCard({ title, data }: { title: string; data: [string, number][] }) {
  const top = data.slice(0, 8);
  const max = top[0]?.[1] ?? 1;

  return (
    <div className="rounded-xl border bg-card p-5">
      <h3 className="font-display font-semibold mb-4">{title}</h3>
      {top.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem dados.</p>
      ) : (
        <div className="space-y-3">
          {top.map(([nome, valor], i) => (
            <div key={nome}>
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="truncate pr-2">
                  <span className="text-muted-foreground tabular-nums mr-2">{String(i + 1).padStart(2, "0")}</span>
                  {nome}
                </span>
                <span className="font-medium tabular-nums">{formatBRL(valor)}</span>
              </div>
              <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                <div
                  key={`${nome}-${valor}`}
                  className="h-full rounded-full bg-gradient-to-r from-[#9be3ad] to-primary farm-grow-x"
                  style={{ width: `${(valor / max) * 100}%`, animationDelay: `${i * 60}ms` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
