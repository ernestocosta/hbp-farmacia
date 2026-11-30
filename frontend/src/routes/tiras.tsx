import { useMemo, useState } from "react";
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
import { PageHeader } from "@/components/PageHeader";
import { SETORES_TIRAS, formatDate, exportToCSV } from "@/lib/domain";
import { Plus, Pencil, Trash2, Download } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/tiras")({ component: TirasPage });

type Tira = {
  id: string; data: string; setor: string; quantidade: number;
  observacao: string | null; criado_por: string | null; alterado_por: string | null;
};

const today = () => new Date().toISOString().slice(0, 10);
const empty = { data: today(), setor: SETORES_TIRAS[0], quantidade: 0, observacao: "" };

function TirasPage() {
  const qc            = useQueryClient();
  const { user, can } = useAuth();
  const [open,    setOpen]    = useState(false);
  const [editing, setEditing] = useState<Tira | null>(null);
  const [form,    setForm]    = useState(empty);
  const [fDataI,  setFDataI]  = useState("");
  const [fDataF,  setFDataF]  = useState("");
  const [fSetor,  setFSetor]  = useState("todos");

  const { data: registros = [], isLoading } = useQuery({
    queryKey: ["tiras"],
    queryFn:  () => api.get<Tira[]>("/dispensacao-tiras"),
  });

  const filtered = useMemo(() => registros.filter((r) => {
    if (fDataI && r.data < fDataI) return false;
    if (fDataF && r.data > fDataF) return false;
    if (fSetor !== "todos" && r.setor !== fSetor) return false;
    return true;
  }), [registros,fDataI,fDataF,fSetor]);

  const totalQtd = filtered.reduce((acc, r) => acc + Number(r.quantidade), 0);
  const porSetor = useMemo(() => {
    const m = new Map<string, number>();
    filtered.forEach((r) => m.set(r.setor, (m.get(r.setor) ?? 0) + Number(r.quantidade)));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const save = useMutation({
    mutationFn: async () => {
      if (form.quantidade < 0) throw new Error("Quantidade nao pode ser negativa");
      if (!form.setor)          throw new Error("Setor e obrigatorio");
      const payload = {
        ...form,
        observacao: form.observacao || null,
        ...(editing
          ? { alterado_por: user?.usuario }
          : { criado_por: user?.usuario, alterado_por: user?.usuario }),
      };
      if (editing) await api.put(`/dispensacao-tiras/${editing.id}`, payload);
      else         await api.post("/dispensacao-tiras", payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Dispensacao atualizada" : "Dispensacao registrada");
      qc.invalidateQueries({ queryKey: ["tiras"] });
      setOpen(false); setEditing(null); setForm(empty);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/dispensacao-tiras/${id}`),
    onSuccess: () => { toast.success("Registro removido"); qc.invalidateQueries({ queryKey: ["tiras"] }); },
  });

  const openNew  = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (r: Tira) => {
    setEditing(r);
    setForm({ data: r.data, setor: r.setor, quantidade: Number(r.quantidade), observacao: r.observacao ?? "" });
    setOpen(true);
  };

  const exportar = () => exportToCSV(`tiras_reagentes_${today()}`, filtered.map((r) => ({
    Data: formatDate(r.data), Setor: r.setor, Quantidade: r.quantidade,
    Observacao: r.observacao ?? "", Criado_por: r.criado_por, Alterado_por: r.alterado_por,
  })));

  return (
    <>
      <PageHeader
        title="Dispensacao de Tiras Reagentes"
        description="Consumo diario de tiras reagentes por setor/unidade."
        actions={
          <>
            <Button variant="outline" onClick={exportar}><Download className="h-4 w-4 mr-1"/>Exportar CSV</Button>
            {can("cadastrar") && (
              <Dialog open={open} onOpenChange={setOpen}>
                <DialogTrigger asChild><Button onClick={openNew}><Plus className="h-4 w-4 mr-1"/>Nova dispensacao</Button></DialogTrigger>
                <DialogContent className="sm:max-w-md">
                  <DialogHeader><DialogTitle>{editing ? "Editar dispensacao" : "Nova dispensacao"}</DialogTitle></DialogHeader>
                  <div className="grid gap-3 py-2">
                    <div><Label>Data *</Label><Input type="date" value={form.data} onChange={(e) => setForm({...form,data:e.target.value})}/></div>
                    <div>
                      <Label>Setor/Unidade *</Label>
                      <Select value={form.setor} onValueChange={(v) => setForm({...form,setor:v})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>{SETORES_TIRAS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Quantidade dispensada *</Label><Input type="number" min="0" value={form.quantidade} onChange={(e) => setForm({...form,quantidade:Math.max(0,parseInt(e.target.value)||0)})}/></div>
                    <div><Label>Observacao</Label><Textarea rows={2} value={form.observacao} onChange={(e) => setForm({...form,observacao:e.target.value})}/></div>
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

      <div className="rounded-xl border bg-card p-4 mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div><Label className="text-xs">Data inicial</Label><Input type="date" value={fDataI} onChange={(e) => setFDataI(e.target.value)}/></div>
        <div><Label className="text-xs">Data final</Label><Input type="date" value={fDataF} onChange={(e) => setFDataF(e.target.value)}/></div>
        <div>
          <Label className="text-xs">Setor</Label>
          <Select value={fSetor} onValueChange={setFSetor}>
            <SelectTrigger><SelectValue/></SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              {SETORES_TIRAS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl border bg-card overflow-hidden">
          <div className="p-4 border-b flex items-center justify-between">
            <h2 className="font-display font-semibold">Registros</h2>
            <div className="text-sm text-muted-foreground">Total dispensado: <span className="font-semibold text-foreground">{totalQtd}</span></div>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead><TableHead>Setor</TableHead>
                  <TableHead className="text-right">Quantidade</TableHead>
                  <TableHead>Observacao</TableHead><TableHead>Registrado por</TableHead>
                  {(can("editar")||can("excluir")) && <TableHead className="text-right">Acoes</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Carregando...</TableCell></TableRow>}
                {!isLoading && filtered.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Nenhum registro.</TableCell></TableRow>}
                {filtered.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{formatDate(r.data)}</TableCell>
                    <TableCell className="font-medium">{r.setor}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.quantidade}</TableCell>
                    <TableCell className="text-muted-foreground text-sm max-w-xs truncate">{r.observacao ?? "-"}</TableCell>
                    <TableCell><div className="text-xs text-muted-foreground">{r.criado_por || "—"}</div></TableCell>
                    {(can("editar")||can("excluir")) && (
                      <TableCell className="text-right space-x-1">
                        {can("editar")  && <Button size="icon" variant="ghost" onClick={() => openEdit(r)}><Pencil className="h-4 w-4"/></Button>}
                        {can("excluir") && <Button size="icon" variant="ghost" onClick={() => { if(confirm("Excluir registro?")) remove.mutate(r.id); }}><Trash2 className="h-4 w-4 text-destructive"/></Button>}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="rounded-xl border bg-card">
          <div className="p-4 border-b"><h2 className="font-display font-semibold">Consumo por setor</h2><p className="text-xs text-muted-foreground">No periodo filtrado</p></div>
          <div className="p-4 space-y-2">
            {porSetor.length === 0 && <p className="text-sm text-muted-foreground">Sem dados.</p>}
            {porSetor.map(([setor, qtd]) => {
              const max = porSetor[0][1] || 1;
              const pct = (qtd / max) * 100;
              return (
                <div key={setor}>
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className="truncate pr-2">{setor}</span>
                    <span className="font-medium tabular-nums">{qtd}</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary" style={{ width: `${pct}%` }}/>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}
