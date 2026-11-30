import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/PageHeader";
import { APRESENTACOES, formatBRL } from "@/lib/domain";
import { Plus, Pencil, Trash2, Search } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/antibioticos")({ component: AntibioticosPage });

type Antibiotico = {
  id: string; nome: string; apresentacao: string;
  unidade_medida: string; valor_unitario: number; ativo: boolean;
  criado_por: string | null; alterado_por: string | null;
};

const empty: Omit<Antibiotico,"id"|"criado_por"|"alterado_por"> = {
  nome: "", apresentacao: "Frasco", unidade_medida: "frasco", valor_unitario: 0, ativo: true,
};

function AntibioticosPage() {
  const qc            = useQueryClient();
  const { user, can } = useAuth();
  const [search,  setSearch]  = useState("");
  const [open,    setOpen]    = useState(false);
  const [editing, setEditing] = useState<Antibiotico | null>(null);
  const [form,    setForm]    = useState<Omit<Antibiotico,"id"|"criado_por"|"alterado_por">>(empty);

  const { data = [], isLoading } = useQuery({
    queryKey: ["antibioticos"],
    queryFn:  () => api.get<Antibiotico[]>("/antibioticos"),
  });

  const filtered = data.filter((a) => a.nome.toLowerCase().includes(search.toLowerCase()));

  const save = useMutation({
    mutationFn: async () => {
      if (!form.nome.trim())        throw new Error("Nome e obrigatorio");
      if (form.valor_unitario < 0)  throw new Error("Valor nao pode ser negativo");
      const payload = {
        ...form,
        ...(editing
          ? { alterado_por: user?.usuario }
          : { criado_por: user?.usuario, alterado_por: user?.usuario }),
      };
      if (editing) await api.put(`/antibioticos/${editing.id}`, payload);
      else         await api.post("/antibioticos", payload);
    },
    onSuccess: () => {
      toast.success(editing ? "Antibiotico atualizado" : "Antibiotico cadastrado");
      qc.invalidateQueries({ queryKey: ["antibioticos"] });
      setOpen(false); setEditing(null); setForm(empty);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/antibioticos/${id}`),
    onSuccess: () => { toast.success("Antibiotico removido"); qc.invalidateQueries({ queryKey: ["antibioticos"] }); },
    onError: () => toast.error("Nao foi possivel excluir. Verifique se ha registros de uso vinculados."),
  });

  const openNew  = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (a: Antibiotico) => {
    setEditing(a);
    const { id: _id, criado_por: _c, alterado_por: _a, ...rest } = a;
    setForm(rest);
    setOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Cadastro de Antibioticos"
        description="Antibioticos disponiveis e valores unitarios para os lancamentos."
        actions={
          can("cadastrar") ? (
            <Dialog open={open} onOpenChange={setOpen}>
              <DialogTrigger asChild>
                <Button onClick={openNew}><Plus className="h-4 w-4 mr-1"/>Novo antibiotico</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>{editing ? "Editar antibiotico" : "Novo antibiotico"}</DialogTitle>
                </DialogHeader>
                <div className="grid gap-4 py-2">
                  <div><Label>Nome *</Label><Input value={form.nome} onChange={(e) => setForm({...form,nome:e.target.value})} placeholder="Ex: Meropenem 1g"/></div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Apresentacao *</Label>
                      <Select value={form.apresentacao} onValueChange={(v) => setForm({...form,apresentacao:v,unidade_medida:v.toLowerCase()})}>
                        <SelectTrigger><SelectValue/></SelectTrigger>
                        <SelectContent>{APRESENTACOES.map((a) => <SelectItem key={a} value={a}>{a}</SelectItem>)}</SelectContent>
                      </Select>
                    </div>
                    <div><Label>Unidade de medida *</Label><Input value={form.unidade_medida} onChange={(e) => setForm({...form,unidade_medida:e.target.value})}/></div>
                  </div>
                  <div><Label>Valor unitario (R$) *</Label><Input type="number" step="0.01" min="0" value={form.valor_unitario} onChange={(e) => setForm({...form,valor_unitario:Math.max(0,parseFloat(e.target.value)||0)})}/></div>
                  <div className="flex items-center justify-between rounded-md border p-3">
                    <div><Label>Ativo</Label><p className="text-xs text-muted-foreground">Inativos nao aparecem em novos lancamentos.</p></div>
                    <Switch checked={form.ativo} onCheckedChange={(v) => setForm({...form,ativo:v})}/>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
                  <Button onClick={() => save.mutate()} disabled={save.isPending}>Salvar</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : undefined
        }
      />

      <div className="rounded-xl border bg-card">
        <div className="p-4 border-b flex items-center gap-3">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/>
            <Input className="pl-9" placeholder="Pesquisar antibiotico..." value={search} onChange={(e) => setSearch(e.target.value)}/>
          </div>
          <div className="text-xs text-muted-foreground">{filtered.length} de {data.length}</div>
        </div>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Apresentacao</TableHead>
                <TableHead>Unidade</TableHead>
                <TableHead className="text-right">Valor unitario</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Cadastrado por</TableHead>
                {(can("editar")||can("excluir")) && <TableHead className="text-right">Acoes</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Carregando...</TableCell></TableRow>}
              {!isLoading && filtered.length === 0 && <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">Nenhum antibiotico encontrado.</TableCell></TableRow>}
              {filtered.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{a.nome}</TableCell>
                  <TableCell>{a.apresentacao}</TableCell>
                  <TableCell className="text-muted-foreground">{a.unidade_medida}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatBRL(a.valor_unitario)}</TableCell>
                  <TableCell>{a.ativo ? <Badge className="bg-success/15 text-success-foreground border border-success/30">Ativo</Badge> : <Badge variant="secondary">Inativo</Badge>}</TableCell>
                  <TableCell><div className="text-xs text-muted-foreground">{a.criado_por || "—"}</div></TableCell>
                  {(can("editar")||can("excluir")) && (
                    <TableCell className="text-right space-x-1">
                      {can("editar")  && <Button size="icon" variant="ghost" onClick={() => openEdit(a)}><Pencil className="h-4 w-4"/></Button>}
                      {can("excluir") && <Button size="icon" variant="ghost" onClick={() => { if(confirm(`Excluir "${a.nome}"?`)) remove.mutate(a.id); }}><Trash2 className="h-4 w-4 text-destructive"/></Button>}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </>
  );
}
