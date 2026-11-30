import { useMemo, useState } from "react";import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatBRL, exportToCSV, formatDate } from "@/lib/domain";
import { exportarRankingPDF } from "@/lib/pdfExport";
import { Download, FileText, Eye } from "lucide-react";

export const Route = createFileRoute("/relatorios")({ component: RelatoriosPage });

type Uso = {
  data_inicio: string; paciente: string; antibiotico_nome: string;
  enfermaria: string | null; convenio: string | null; diagnostico: string | null;
  quantidade_utilizada: number; valor_total: number;
};

type Tira = { data: string; setor: string; quantidade: number };

function RelatoriosPage() {
  const [fDataI, setFDataI] = useState("");
  const [fDataF, setFDataF] = useState("");

  const { data: uso = [] } = useQuery({
    queryKey: ["rel-uso"],
    queryFn:  () => api.get<Uso[]>("/uso-antibiotico?fields=relatorio"),
  });
  const { data: tiras = [] } = useQuery({
    queryKey: ["rel-tiras"],
    queryFn:  () => api.get<Tira[]>("/dispensacao-tiras?fields=relatorio"),
  });

  const filteredUso   = useMemo(() => uso.filter((r) => {
    if (fDataI && r.data_inicio < fDataI) return false;
    if (fDataF && r.data_inicio > fDataF) return false;
    return true;
  }), [uso,fDataI,fDataF]);

  const filteredTiras = useMemo(() => tiras.filter((r) => {
    if (fDataI && r.data < fDataI) return false;
    if (fDataF && r.data > fDataF) return false;
    return true;
  }), [tiras,fDataI,fDataF]);

  const groupBy = (arr: Uso[], key: keyof Uso) => {
    const m = new Map<string, { qtd: number; total: number; count: number }>();
    arr.forEach((r) => {
      const k = (r[key] as string) || "Nao informado";
      const cur = m.get(k) ?? { qtd: 0, total: 0, count: 0 };
      cur.qtd   += Number(r.quantidade_utilizada);
      cur.total += Number(r.valor_total);
      cur.count += 1;
      m.set(k, cur);
    });
    return Array.from(m.entries()).map(([nome, v]) => ({ nome, ...v })).sort((a, b) => b.total - a.total);
  };

  const porPaciente = groupBy(filteredUso, "paciente");
  const porAntib    = groupBy(filteredUso, "antibiotico_nome");
  const porSetor    = groupBy(filteredUso, "enfermaria");
  const porConvenio = groupBy(filteredUso, "convenio");
  const porDiag     = groupBy(filteredUso, "diagnostico");

  const porMes = useMemo(() => {
    const m = new Map<string, number>();
    filteredUso.forEach((r) => {
      const k = r.data_inicio.slice(0, 7);
      m.set(k, (m.get(k) ?? 0) + Number(r.valor_total));
    });
    return Array.from(m.entries()).sort().map(([mes, total]) => ({ mes, total }));
  }, [filteredUso]);

  const tirasSetor = useMemo(() => {
    const m = new Map<string, number>();
    filteredTiras.forEach((r) => m.set(r.setor, (m.get(r.setor) ?? 0) + Number(r.quantidade)));
    return Array.from(m.entries()).map(([setor, qtd]) => ({ setor, qtd })).sort((a, b) => b.qtd - a.qtd);
  }, [filteredTiras]);

  const exportRanking = (nome: string, rows: { nome: string; qtd: number; total: number; count: number }[]) =>
    exportToCSV(`relatorio_${nome}`, rows.map((r) => ({ Item: r.nome, Registros: r.count, Quantidade: r.qtd, Custo_total: r.total.toFixed(2) })));

  return (
    <>
      <PageHeader title="Relatorios" description="Analise consolidada de consumo e custos. Exporte como CSV para abrir no Excel." />

      <div className="rounded-xl border bg-card p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><Label className="text-xs">Data inicial</Label><Input type="date" value={fDataI} onChange={(e) => setFDataI(e.target.value)}/></div>
        <div><Label className="text-xs">Data final</Label><Input type="date" value={fDataF} onChange={(e) => setFDataF(e.target.value)}/></div>
        <div className="flex items-end text-sm text-muted-foreground">
          {filteredUso.length} prescricoes · {formatBRL(filteredUso.reduce((a, r) => a+Number(r.valor_total),0))}
        </div>
      </div>

      <Tabs defaultValue="paciente" className="w-full">
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="paciente">Por paciente</TabsTrigger>
          <TabsTrigger value="antibiotico">Por antibiotico</TabsTrigger>
          <TabsTrigger value="setor">Por setor</TabsTrigger>
          <TabsTrigger value="convenio">Por convenio</TabsTrigger>
          <TabsTrigger value="diagnostico">Por diagnostico</TabsTrigger>
          <TabsTrigger value="mensal">Comparativo mensal</TabsTrigger>
          <TabsTrigger value="tiras">Tiras por setor</TabsTrigger>
        </TabsList>

        <RankingTab value="paciente"    title="Custo por paciente"            colunaItem="Paciente"    rows={porPaciente} onExport={() => exportRanking("custo_paciente",    porPaciente)} />
        <RankingTab value="antibiotico" title="Custo por antimicrobiano"       colunaItem="Antibiótico" rows={porAntib}    onExport={() => exportRanking("custo_antibiotico", porAntib)} />
        <RankingTab value="setor"       title="Custo por unidade/setor"        colunaItem="Unidade"     rows={porSetor}    onExport={() => exportRanking("custo_setor",        porSetor)} />
        <RankingTab value="convenio"    title="Custo por convênio"             colunaItem="Convênio"    rows={porConvenio} onExport={() => exportRanking("custo_convenio",     porConvenio)} />
        <RankingTab value="diagnostico" title="Custo por diagnóstico"          colunaItem="Diagnóstico" rows={porDiag}     onExport={() => exportRanking("custo_diagnostico",  porDiag)} />

        <TabsContent value="mensal" className="mt-4">
          <ReportCard title="Comparativo mensal de custo" onExport={() => exportToCSV("comparativo_mensal", porMes.map((r) => ({ Mes: r.mes, Custo_total: r.total.toFixed(2) })))}>
            <Table>
              <TableHeader><TableRow><TableHead>Mes</TableHead><TableHead className="text-right">Custo total</TableHead></TableRow></TableHeader>
              <TableBody>
                {porMes.length === 0 && <TableRow><TableCell colSpan={2} className="text-center py-8 text-muted-foreground">Sem dados.</TableCell></TableRow>}
                {porMes.map((r) => (
                  <TableRow key={r.mes}>
                    <TableCell className="font-medium">{new Date(r.mes+"-01T00:00:00").toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{formatBRL(r.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ReportCard>
        </TabsContent>

        <TabsContent value="tiras" className="mt-4">
          <ReportCard title="Dispensacao de tiras reagentes por setor" onExport={() => exportToCSV("tiras_por_setor", tirasSetor.map((r) => ({ Setor: r.setor, Quantidade: r.qtd })))}>
            <Table>
              <TableHeader><TableRow><TableHead>Setor</TableHead><TableHead className="text-right">Quantidade dispensada</TableHead></TableRow></TableHeader>
              <TableBody>
                {tirasSetor.length === 0 && <TableRow><TableCell colSpan={2} className="text-center py-8 text-muted-foreground">Sem dados.</TableCell></TableRow>}
                {tirasSetor.map((r) => (
                  <TableRow key={r.setor}>
                    <TableCell className="font-medium">{r.setor}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.qtd}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ReportCard>
        </TabsContent>
      </Tabs>
    </>
  );
}

function ReportCard({ title, onExport, onExportPDF, onPreview, preview, children }: { title: string; onExport: () => void; onExportPDF?: () => void; onPreview?: () => void; preview?: boolean; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="p-4 border-b flex items-center justify-between">
        <h3 className="font-display font-semibold">{title}</h3>
        <div className="flex gap-2">
          {onPreview && (
            <Button variant={preview ? "default" : "outline"} size="sm" onClick={onPreview}>
              <Eye className="h-4 w-4 mr-1"/>{preview ? "Ver todos" : "Top 10"}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={onExport}><Download className="h-4 w-4 mr-1"/>CSV</Button>
          {onExportPDF && (
            <Button variant="outline" size="sm" onClick={onExportPDF}><FileText className="h-4 w-4 mr-1"/>PDF</Button>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

function RankingTab({ value, title, colunaItem, rows, onExport }: { value: string; title: string; colunaItem: string; rows: { nome: string; qtd: number; total: number; count: number }[]; onExport: () => void }) {
  const [preview, setPreview] = useState(false);
  const exibidos = preview ? rows.slice(0, 10) : rows;

  return (
    <TabsContent value={value} className="mt-4">
      <ReportCard
        title={title}
        onExport={onExport}
        onExportPDF={() => exportarRankingPDF(title, colunaItem, rows)}
        onPreview={() => setPreview((p) => !p)}
        preview={preview}
      >
        <Table>
          <TableHeader><TableRow><TableHead className="w-12">#</TableHead><TableHead>Item</TableHead><TableHead className="text-right">Registros</TableHead><TableHead className="text-right">Quantidade</TableHead><TableHead className="text-right">Custo total</TableHead></TableRow></TableHeader>
          <TableBody>
            {rows.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-8 text-muted-foreground">Sem dados no periodo.</TableCell></TableRow>}
            {exibidos.map((r, i) => (
              <TableRow key={r.nome}>
                <TableCell className="text-muted-foreground tabular-nums">{String(i+1).padStart(2,"0")}</TableCell>
                <TableCell className="font-medium">{r.nome}</TableCell>
                <TableCell className="text-right tabular-nums">{r.count}</TableCell>
                <TableCell className="text-right tabular-nums">{r.qtd.toLocaleString("pt-BR")}</TableCell>
                <TableCell className="text-right tabular-nums font-medium">{formatBRL(r.total)}</TableCell>
              </TableRow>
            ))}
            {preview && rows.length > 10 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-2">
                  Mostrando top 10 de {rows.length} itens. Clique em "Ver todos" para expandir.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </ReportCard>
    </TabsContent>
  );
}

// mantido para compatibilidade de importacao
void formatDate;
