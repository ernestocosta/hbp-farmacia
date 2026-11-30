import { useEffect, useMemo, useState, useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/PageHeader";
import { STATUS_USO, StatusUso, diffDays, formatBRL, formatDate, exportToCSV } from "@/lib/domain";
import { exportarValidacaoPDF } from "@/lib/pdfValidacao";
import { Plus, Pencil, Trash2, Search, Download, Loader2, FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/uso")({ component: UsoPage });

type Uso = {
  id: string; data_registro: string; farmaceutico: string; atendimento: string;
  paciente: string; antibiotico_id: string | null; antibiotico_nome: string;
  intervalo_horas: number; data_inicio: string; data_termino: string;
  convenio: string | null; diagnostico: string | null; enfermaria: string | null;
  leito: string | null; periodo_dias: number; quantidade_utilizada: number;
  valor_unitario: number; valor_total: number; status: string;
  criado_por: string | null; alterado_por: string | null; criado_em: string | null; atualizado_em: string | null;
};

type PagedResponse = {
  data: Uso[]; total: number; page: number; pageSize: number; totalPages: number;
};

type Antibiotico = { id: string; nome: string; valor_unitario: number; ativo: boolean };

const today = () => new Date().toISOString().slice(0, 10);
const PAGE_SIZE = 50;

// Debounce hook
function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function UsoPage() {
  const qc          = useQueryClient();
  const { user, can } = useAuth();
  const [open,    setOpen]    = useState(false);
  const [editing, setEditing] = useState<Uso | null>(null);

  const emptyForm = () => ({
    data_registro: today(), farmaceutico: user?.nome || user?.usuario || "",
    atendimento: "", paciente: "", antibiotico_id: null as string | null,
    antibiotico_nome: "", intervalo_horas: 24, data_inicio: today(),
    data_termino: today(), convenio: "", diagnostico: "", enfermaria: "",
    leito: "", periodo_dias: 1, quantidade_utilizada: 0, valor_unitario: 0, status: "Em uso",
  });

  const [form, setForm] = useState(emptyForm());
  const [buscandoAtend, setBuscandoAtend] = useState(false);
  const [atendEncontrado, setAtendEncontrado] = useState<boolean | null>(null);

  // Filtros — inicia sem filtro de data para mostrar todos os registros
  const anoAtual = new Date().getFullYear().toString();
  const [fDataI,     setFDataI]     = useState("");
  const [fDataF,     setFDataF]     = useState("");
  const [fSearch,    setFSearch]    = useState("");
  const [fStatus,    setFStatus]    = useState("todos");
  const [fEnfermaria,setFEnfermaria]= useState("");
  const [fAno,       setFAno]       = useState("todos_anos");
  const [page,       setPage]       = useState(1);

  // Quando muda o ano, atualiza as datas
  const handleAno = (ano: string) => {
    setFAno(ano);
    if (ano === "todos_anos") { setFDataI(""); setFDataF(""); }
    else { setFDataI(`${ano}-01-01`); setFDataF(`${ano}-12-31`); }
    setPage(1);
  };

  // Debounce nos campos de texto para não disparar a query a cada tecla
  const dSearch     = useDebounce(fSearch,     500);
  const dEnfermaria = useDebounce(fEnfermaria, 500);

  // Resetar para página 1 quando filtros mudam
  const resetPage = useCallback(() => setPage(1), []);
  useEffect(() => { resetPage(); }, [fDataI, fDataF, fStatus, dSearch, dEnfermaria, resetPage]);

  // Busca server-side paginada
  const { data: paged, isLoading, isError, error } = useQuery({
    queryKey: ["uso", page, fDataI, fDataF, fStatus, dSearch, dEnfermaria],
    queryFn:  () => {
      const params = new URLSearchParams({
        page:      String(page),
        limit:     String(PAGE_SIZE),
        ...(fDataI       && { data_i: fDataI }),
        ...(fDataF       && { data_f: fDataF }),
        ...(fStatus !== "todos" && { status: fStatus }),
        ...(dSearch      && { search: dSearch }),
        ...(dEnfermaria  && { enfermaria: dEnfermaria }),
      });
      return api.get<PagedResponse>(`/uso-antibiotico?${params}`);
    },
    placeholderData: (prev) => prev,
  });

  const registros   = paged?.data       ?? [];
  const totalPages  = paged?.totalPages ?? 1;
  const totalCount  = paged?.total      ?? 0;

  // Helper para montar query string dos filtros atuais
  const buildFilterParams = () => new URLSearchParams({
    ...(fDataI       && { data_i: fDataI }),
    ...(fDataF       && { data_f: fDataF }),
    ...(fStatus !== "todos" && { status: fStatus }),
    ...(dSearch      && { search: dSearch }),
    ...(dEnfermaria  && { enfermaria: dEnfermaria }),
  });

  // A API devolve no maximo 100 registros por pagina: busca todas as paginas do filtro atual.
  const buscarTodos = async (): Promise<Uso[]> => {
    const base = buildFilterParams().toString();
    const url = (p: number) => `/uso-antibiotico?limit=100&page=${p}${base ? `&${base}` : ""}`;
    const primeira = await api.get<PagedResponse>(url(1));
    let todos: Uso[] = [...primeira.data];
    const restantes = Array.from({ length: Math.max(0, primeira.totalPages - 1) }, (_, i) => i + 2);
    for (let i = 0; i < restantes.length; i += 6) {
      const lote = await Promise.all(restantes.slice(i, i + 6).map((p) => api.get<PagedResponse>(url(p))));
      lote.forEach((r) => { todos = todos.concat(r.data); });
    }
    return todos;
  };

  // Para exportar CSV/PDF, buscar todos (sem paginação) apenas quando solicitado
  const exportarTodos = async () => {
    toast.info("Preparando exportação...");
    try {
      const todos = { data: await buscarTodos() };
      exportToCSV(`uso_antibioticos_${today()}`, todos.data.map((r) => ({
        Data: formatDate(r.data_registro), Farmaceutico: r.farmaceutico, Atendimento: r.atendimento,
        Paciente: r.paciente, Antibiotico: r.antibiotico_nome, Intervalo_horas: r.intervalo_horas,
        Inicio: formatDate(r.data_inicio), Termino: formatDate(r.data_termino),
        Periodo_dias: r.periodo_dias, Convenio: r.convenio, Diagnostico: r.diagnostico,
        Enfermaria: r.enfermaria, Leito: r.leito, Qtd: r.quantidade_utilizada,
        Valor_unitario: r.valor_unitario, Valor_total: r.valor_total, Status: r.status,
        Criado_por: r.criado_por, Alterado_por: r.alterado_por,
      })));
    } catch { toast.error("Erro ao exportar"); }
  };

  const exportarPDF = async () => {
    toast.info("Gerando PDF...");
    try {
      const todos = { data: await buscarTodos() };
      const r = await exportarValidacaoPDF(todos.data, {
        busca: dSearch,
        ano: fAno === "todos_anos" ? "Todos os anos" : fAno,
        dataI: fDataI,
        dataF: fDataF,
        status: fStatus === "todos" ? "Todos" : fStatus,
        unidade: dEnfermaria,
        usuario: user?.nome || user?.usuario || "",
      });
      toast.success(`PDF gerado: ${r.registros.toLocaleString("pt-BR")} registros em ${r.paginas} paginas`);
    } catch { toast.error("Erro ao gerar PDF"); }
  };

  // Busca dados do atendimento no Oracle MV
  const buscarAtendimento = async (nr: string) => {
    const limpo = nr.replace(/\D/g, "");
    if (!limpo || limpo.length < 3) { setAtendEncontrado(null); return; }
    setBuscandoAtend(true); setAtendEncontrado(null);
    try {
      const dados = await api.get<{ atendimento: string; paciente: string; leito: string; enfermaria: string; convenio: string; diagnostico: string; }>(`/atendimento/${limpo}`);
      setForm((f) => ({ ...f, atendimento: dados.atendimento, paciente: dados.paciente, leito: dados.leito, enfermaria: dados.enfermaria, convenio: dados.convenio, diagnostico: dados.diagnostico }));
      setAtendEncontrado(true);
      toast.success(`Paciente encontrado: ${dados.paciente}`);
    } catch {
      setAtendEncontrado(false);
      toast.error("Atendimento nao encontrado no MV. Preencha manualmente.");
    } finally { setBuscandoAtend(false); }
  };

  const { data: antibioticos = [] } = useQuery({
    queryKey: ["antibioticos"],
    queryFn:  () => api.get<Antibiotico[]>("/antibioticos"),
  });

  const valorTotal = useMemo(() => Number((form.quantidade_utilizada * form.valor_unitario).toFixed(2)), [form.quantidade_utilizada, form.valor_unitario]);

  // Quando datas mudam, atualiza periodo_dias automaticamente (limitado a 0-7 dias)
  useEffect(() => {
    const dias = diffDays(form.data_inicio, form.data_termino);
    if (dias > 7) {
      toast.error("Periodo maximo e de 7 dias. Procure a responsavel pela farmacia para prosseguir.");
    }
    setForm((f) => ({ ...f, periodo_dias: Math.min(7, Math.max(0, dias)) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.data_inicio, form.data_termino]);

  // Calcula quantidade automaticamente quando intervalo ou periodo_dias mudam
  // qtd = arredondar_cima( 24 / intervalo_horas * periodo_dias )
  // Ex.: 5 dias a cada 48h => ceil(24/48 * 5) = ceil(2.5) = 3 doses
  useEffect(() => {
    if (form.periodo_dias > 0 && form.intervalo_horas > 0) {
      const dosesPorDia = 24 / form.intervalo_horas;
      const qtd = Math.ceil(dosesPorDia * form.periodo_dias);
      setForm((f) => ({ ...f, quantidade_utilizada: qtd }));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.intervalo_horas, form.periodo_dias]);

  useEffect(() => {
    if (!form.antibiotico_id) return;
    const a = antibioticos.find((x) => x.id === form.antibiotico_id);
    if (a) setForm((f) => ({ ...f, antibiotico_nome: a.nome, valor_unitario: editing ? f.valor_unitario : Number(a.valor_unitario) }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.antibiotico_id]);

  const totais = useMemo(() => ({
    total: registros.reduce((acc,r) => acc+Number(r.valor_total),0),
    count: totalCount,
  }), [registros, totalCount]);

  const save = useMutation({
    mutationFn: async () => {
      if (!form.paciente.trim())    throw new Error("Paciente e obrigatorio");
      if (!form.atendimento.trim()) throw new Error("Atendimento e obrigatorio");
      if (!form.farmaceutico.trim())throw new Error("Farmaceutico e obrigatorio");
      if (!form.antibiotico_id)     throw new Error("Selecione o antibiotico");
      if (!form.diagnostico || !form.diagnostico.trim()) throw new Error("Diagnostico e obrigatorio");
      if (form.data_termino < form.data_inicio) throw new Error("Data de termino menor que inicio");
      if (form.periodo_dias < 0) throw new Error("Periodo nao pode ser negativo");
      if (form.periodo_dias > 7) throw new Error("Periodo maximo permitido e de 7 dias. Procure a responsavel pela farmacia para prosseguir.");

      const payload = {
        ...form,
        convenio:    form.convenio    || null,
        diagnostico: form.diagnostico || null,
        enfermaria:  form.enfermaria  || null,
        leito:       form.leito       || null,
        periodo_dias: form.periodo_dias,
        valor_total:  valorTotal,
        ...(editing
          ? { alterado_por: user?.usuario }
          : { criado_por: user?.usuario, alterado_por: user?.usuario }),
      };

      if (editing) await api.put(`/uso-antibiotico/${editing.id}`, payload);
      else         await api.post("/uso-antibiotico", payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Registro atualizado" : "Registro cadastrado");
      qc.invalidateQueries({ queryKey: ["uso"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
      setOpen(false); setEditing(null); setForm(emptyForm());
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/uso-antibiotico/${id}`),
    onSuccess: () => {
      toast.success("Registro removido");
      qc.invalidateQueries({ queryKey: ["uso"] });
      qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const openNew  = () => { setEditing(null); setForm(emptyForm()); setAtendEncontrado(null); setOpen(true); };
  // Normaliza qualquer formato de data para YYYY-MM-DD
  const toYMD = (d: string | null | undefined): string => {
    if (!d) return today();
    // Já está no formato correto
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    // ISO timestamp: 2026-05-05T00:00:00.000Z
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return today();
    return dt.toISOString().slice(0, 10);
  };

  const openEdit = (r: Uso) => {
    setEditing(r);
    // Se já tem paciente salvo, tratar como "dados carregados" para bloquear campos do MV
    setAtendEncontrado(r.paciente ? true : null);
    setForm({
      data_registro:        toYMD(r.data_registro),
      farmaceutico:         r.farmaceutico,
      atendimento:          r.atendimento,
      paciente:             r.paciente,
      antibiotico_id:       r.antibiotico_id,
      antibiotico_nome:     r.antibiotico_nome,
      intervalo_horas:      r.intervalo_horas,
      periodo_dias:         r.periodo_dias,
      data_inicio:          toYMD(r.data_inicio),
      data_termino:         toYMD(r.data_termino),
      convenio:             r.convenio ?? "",
      diagnostico:          r.diagnostico ?? "",
      enfermaria:           r.enfermaria ?? "",
      leito:                r.leito ?? "",
      quantidade_utilizada: Number(r.quantidade_utilizada),
      valor_unitario:       Number(r.valor_unitario),
      status:               r.status,
    });
    setOpen(true);
  };

  const ativos = antibioticos.filter((a) => a.ativo || (editing && a.id === editing.antibiotico_id));

  const statusBadge = (s: string) => {
    const map: Record<string, string> = {
      "Em uso":               "bg-info/15 text-info border border-info/30",
      "Finalizado":           "bg-success/15 text-success border border-success/30",
      "Suspenso":             "bg-destructive/10 text-destructive border border-destructive/30",
      "Troca de antibiotico": "bg-warning/20 text-warning-foreground border border-warning/40",
    };
    return <Badge className={map[s] ?? "bg-muted text-muted-foreground"}>{s}</Badge>;
  };

  return (
    <>
      <PageHeader
        title="Uso de Antibioticos"
        description="Registros de tratamento por paciente, com calculo automatico de periodo e custo."
        actions={
          <>
            <Button variant="outline" onClick={exportarTodos}><Download className="h-4 w-4 mr-1"/>CSV</Button>
            <Button variant="outline" onClick={exportarPDF}><FileText className="h-4 w-4 mr-1"/>PDF</Button>
            {can("cadastrar") && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild>
                  <Button onClick={openNew}><Plus className="h-4 w-4 mr-1"/>Novo registro</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>{editing ? "Editar registro" : "Novo registro de uso"}</DialogTitle>
                  </DialogHeader>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 py-2">
                    <div><Label>Data do registro</Label><Input type="date" value={form.data_registro} onChange={(e) => setForm({...form,data_registro:e.target.value})}/></div>
                    <div><Label>Farmaceutico *</Label><Input value={form.farmaceutico} onChange={(e) => setForm({...form,farmaceutico:e.target.value})}/></div>
                    <div>
                      <Label>Nr Atendimento *</Label>
                      <div className="flex gap-1.5">
                        <Input
                          value={form.atendimento}
                          onChange={(e) => setForm({...form,atendimento:e.target.value})}
                          placeholder="Digite e clique em Buscar"
                          className={atendEncontrado === true ? "border-green-500 bg-green-50 dark:bg-green-950/20" : atendEncontrado === false ? "border-red-400 bg-red-50 dark:bg-red-950/20" : ""}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); buscarAtendimento(form.atendimento); } }}
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="shrink-0 px-3"
                          disabled={buscandoAtend || !form.atendimento.trim()}
                          onClick={() => buscarAtendimento(form.atendimento)}
                        >
                          {buscandoAtend ? <Loader2 className="h-4 w-4 animate-spin"/> : <Search className="h-4 w-4"/>}
                        </Button>
                      </div>
                      {atendEncontrado === true && <p className="text-[11px] text-green-600 mt-0.5">Dados carregados do MV</p>}
                      {atendEncontrado === false && <p className="text-[11px] text-red-500 mt-0.5">Nao encontrado — preencha manualmente</p>}
                    </div>
                    <div className="lg:col-span-2"><Label>Paciente *</Label><Input value={form.paciente} onChange={(e) => { if (atendEncontrado !== true) setForm({...form,paciente:e.target.value}); }} readOnly={atendEncontrado === true} className={atendEncontrado === true ? "border-green-500/50 bg-green-50/50 dark:bg-green-950/10 cursor-not-allowed opacity-80" : ""}/></div>
                    <div><Label>Convenio</Label><Input value={form.convenio??""} onChange={(e) => { if (!(atendEncontrado === true && form.convenio)) setForm({...form,convenio:e.target.value}); }} readOnly={atendEncontrado === true && !!form.convenio} className={atendEncontrado === true && form.convenio ? "border-green-500/50 bg-green-50/50 dark:bg-green-950/10 cursor-not-allowed opacity-80" : ""}/></div>
                    <div className="lg:col-span-2">
                      <Label>Antibiotico *</Label>
                      <Select value={form.antibiotico_id??""} onValueChange={(v) => setForm({...form,antibiotico_id:v})}>
                        <SelectTrigger><SelectValue placeholder="Selecione..."/></SelectTrigger>
                        <SelectContent>{ativos.map((a) => <SelectItem key={a.id} value={a.id}>{a.nome}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Intervalo *</Label>
                      <Select value={String(form.intervalo_horas)} onValueChange={(v) => setForm({...form, intervalo_horas: parseInt(v)})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="4">A cada 4 horas (6x/dia)</SelectItem>
                          <SelectItem value="6">A cada 6 horas (4x/dia)</SelectItem>
                          <SelectItem value="8">A cada 8 horas (3x/dia)</SelectItem>
                          <SelectItem value="12">A cada 12 horas (2x/dia)</SelectItem>
                          <SelectItem value="24">A cada 24 horas (1x/dia)</SelectItem>
                          <SelectItem value="48">A cada 48 horas</SelectItem>
                          <SelectItem value="72">A cada 72 horas</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Data de inicio *</Label><Input type="date" value={form.data_inicio} onChange={(e) => setForm({...form,data_inicio:e.target.value})}/></div>
                    <div><Label>Data de termino *</Label><Input type="date" value={form.data_termino} onChange={(e) => setForm({...form,data_termino:e.target.value})}/></div>
                    <div>
                      <Label>Periodo (dias)</Label>
                      <Input type="number" min="0" max="7" value={form.periodo_dias} onChange={(e) => {
                        const val = parseInt(e.target.value) || 0;
                        if (val > 7) {
                          toast.error("Periodo maximo e de 7 dias. Procure a responsavel pela farmacia para prosseguir.");
                        }
                        setForm({...form, periodo_dias: Math.min(7, Math.max(0, val))});
                      }}/>
                    </div>
                    <div><Label>Unid. Internacao</Label><Input value={form.enfermaria??""} onChange={(e) => { if (!(atendEncontrado === true && form.enfermaria)) setForm({...form,enfermaria:e.target.value}); }} readOnly={atendEncontrado === true && !!form.enfermaria} className={atendEncontrado === true && form.enfermaria ? "border-green-500/50 bg-green-50/50 dark:bg-green-950/10 cursor-not-allowed opacity-80" : ""}/></div>
                    <div><Label>Leito</Label><Input value={form.leito??""} onChange={(e) => { if (!(atendEncontrado === true && form.leito)) setForm({...form,leito:e.target.value}); }} readOnly={atendEncontrado === true && !!form.leito} className={atendEncontrado === true && form.leito ? "border-green-500/50 bg-green-50/50 dark:bg-green-950/10 cursor-not-allowed opacity-80" : ""}/></div>
                    <div>
                      <Label>Status *</Label>
                      <Select value={form.status} onValueChange={(v) => setForm({...form,status:v as StatusUso})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>{STATUS_USO.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Quantidade utilizada *</Label><Input type="number" min="0" step="0.01" value={form.quantidade_utilizada} onChange={(e) => setForm({...form,quantidade_utilizada:Math.max(0,parseFloat(e.target.value)||0)})}/></div>
                    <div><Label>Valor unitario (R$)</Label><Input type="number" min="0" step="0.01" value={form.valor_unitario} onChange={(e) => setForm({...form,valor_unitario:Math.max(0,parseFloat(e.target.value)||0)})}/></div>
                    <div><Label>Valor total</Label><Input value={formatBRL(valorTotal)} disabled className="font-medium"/></div>
                    <div className="sm:col-span-2 lg:col-span-3"><Label>Diagnostico *</Label><Textarea rows={2} value={form.diagnostico??""} onChange={(e) => setForm({...form,diagnostico:e.target.value})} placeholder="Informe o diagnostico do paciente (obrigatorio)"/></div>
                  </div>
                  <DialogFooter>
                    <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                    <Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </>
        }
      />

      <div className="rounded-xl border bg-card p-4 mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div>
          <Label className="text-xs">Ano</Label>
          <Select value={fAno} onValueChange={handleAno}>
            <SelectTrigger>
              <SelectValue placeholder="Todos os anos"/>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos_anos">Todos os anos</SelectItem>
              {Array.from({length: 6}, (_, i) => (new Date().getFullYear() - i).toString()).map((a) => (
                <SelectItem key={a} value={a}>{a}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Data inicial</Label>
          <input
            type="date"
            value={fDataI}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onChange={(e) => { setFDataI(e.target.value); setFAno("todos_anos"); }}
          />
        </div>
        <div>
          <Label className="text-xs">Data final</Label>
          <input
            type="date"
            value={fDataF}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            onChange={(e) => { setFDataF(e.target.value); setFAno("todos_anos"); }}
          />
        </div>
        <div>
          <Label className="text-xs">Status</Label>
          <Select value={fStatus} onValueChange={setFStatus}>
            <SelectTrigger><SelectValue/></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {STATUS_USO.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div><Label className="text-xs">Unid. Internacao</Label><Input value={fEnfermaria} onChange={(e) => setFEnfermaria(e.target.value)} placeholder="Ex: UTI"/></div>
        <div><Label className="text-xs">Buscar</Label><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/><Input className="pl-9" value={fSearch} onChange={(e) => setFSearch(e.target.value)} placeholder="Paciente, antibiotico..."/></div></div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4 text-sm">
        <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Registros filtrados</div><div className="text-xl font-display font-semibold">{totais.count}</div></div>
        <div className="rounded-lg border bg-card p-3"><div className="text-xs text-muted-foreground">Custo total filtrado</div><div className="text-xl font-display font-semibold text-primary">{formatBRL(totais.total)}</div></div>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Paciente</TableHead>
                <TableHead>Atend.</TableHead>
                <TableHead>Antibiotico</TableHead>
                <TableHead>Unid. Int./Leito</TableHead>
                <TableHead>Periodo</TableHead>
                <TableHead className="text-right">Qtd</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Auditoria</TableHead>
                {(can("editar") || can("excluir")) && <TableHead className="text-right">Acoes</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>}
              {!isLoading && isError && <TableRow><TableCell colSpan={10} className="text-center py-8 text-destructive">Erro ao carregar registros: {(error as Error)?.message || "Erro desconhecido"}</TableCell></TableRow>}
              {!isLoading && !isError && registros.length === 0 && <TableRow><TableCell colSpan={10} className="text-center py-10 text-muted-foreground">Nenhum registro.</TableCell></TableRow>}
              {registros.map((r) => (
                <TableRow key={r.id}>
                  <TableCell><div className="font-medium">{r.paciente}</div><div className="text-xs text-muted-foreground">{r.convenio ?? "Sem convenio"}</div></TableCell>
                  <TableCell className="text-muted-foreground">{r.atendimento}</TableCell>
                  <TableCell><div>{r.antibiotico_nome}</div><div className="text-xs text-muted-foreground">A cada {r.intervalo_horas}h</div></TableCell>
                  <TableCell><div>{r.enfermaria ?? "-"}</div><div className="text-xs text-muted-foreground">Leito {r.leito ?? "-"}</div></TableCell>
                  <TableCell><div className="text-xs">{formatDate(r.data_inicio)} → {formatDate(r.data_termino)}</div><div className="text-xs text-muted-foreground">{r.periodo_dias} dias</div></TableCell>
                  <TableCell className="text-right tabular-nums">{Number(r.quantidade_utilizada)}</TableCell>
                  <TableCell className="text-right tabular-nums font-medium">{formatBRL(r.valor_total)}</TableCell>
                  <TableCell>{statusBadge(r.status)}</TableCell>
                  <TableCell>
                    <div className="text-xs space-y-0.5">
                      {r.criado_por && (
                        <div className="text-muted-foreground">
                          <span className="font-medium text-foreground">Criado por:</span> {r.criado_por}
                          {r.criado_em && (
                            <div className="text-[10px]">
                              {new Date(r.criado_em).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })}
                            </div>
                          )}
                        </div>
                      )}
                      {r.alterado_por && r.alterado_por !== r.criado_por && (
                        <div className="text-amber-600 dark:text-amber-400">
                          <span className="font-medium">Editado por:</span> {r.alterado_por}
                          {r.atualizado_em && (
                            <div className="text-[10px]">
                              {new Date(r.atualizado_em).toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  {(can("editar") || can("excluir")) && (
                    <TableCell className="text-right space-x-1">
                      {can("editar") && <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-4 w-4"/></Button>}
                      {can("excluir") && <Button size="icon" variant="ghost" onClick={() => { if(confirm(`Excluir registro de "${r.paciente}"?`)) remove.mutate(r.id); }}><Trash2 className="h-4 w-4 text-destructive"/></Button>}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Paginação */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t">
            <p className="text-xs text-muted-foreground">
              Página {page} de {totalPages} — {totalCount.toLocaleString("pt-BR")} registros no total
            </p>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(1)}>«</Button>
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4"/>
              </Button>
              <span className="px-3 text-sm font-medium">{page}</span>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4"/>
              </Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(totalPages)}>»</Button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}