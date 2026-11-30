import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Users, Shield, Eye, UserCog, Upload, AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import * as XLSX from "xlsx";

export const Route = createFileRoute("/usuarios")({ component: UsuariosPage });

type Usuario = {
  cd_usuario: string; nome: string;
  perfil: "ADMIN" | "EDITOR" | "VISUALIZADOR";
  ativo: boolean; criado_em?: string; atualizado_em?: string;
};
type ImportRow = { cd_usuario: string; nome: string; perfil: string; status: "ok"|"erro"|"ignorado"; mensagem?: string };

const PERFIL_CFG = {
  ADMIN:        { label: "Administrador", icon: Shield,   color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",       border: "#ef4444", desc: "Acesso total ao sistema" },
  EDITOR:       { label: "Editor",        icon: UserCog,  color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",    border: "#3b82f6", desc: "Pode criar e editar registros" },
  VISUALIZADOR: { label: "Visualizador",  icon: Eye,      color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", border: "#22c55e", desc: "Apenas leitura" },
} as const;

function PerfilBadge({ perfil }: { perfil: string }) {
  const cfg = PERFIL_CFG[perfil as keyof typeof PERFIL_CFG];
  if (!cfg) return <span className="text-xs border rounded px-2 py-0.5">{perfil}</span>;
  const Icon = cfg.icon;
  return <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${cfg.color}`}><Icon className="h-3 w-3"/>{cfg.label}</span>;
}

function normalizarPerfil(raw: string): "ADMIN"|"EDITOR"|"VISUALIZADOR"|null {
  const v = raw.toUpperCase().trim();
  if (["ADMIN","ADMINISTRADOR"].includes(v)) return "ADMIN";
  if (["EDITOR","FARMÁCIA","FARMACIA"].includes(v)) return "EDITOR";
  if (["VISUALIZADOR","VIEWER","VIS"].includes(v)) return "VISUALIZADOR";
  return null;
}

function UsuariosPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [perfilModalOpen, setPerfilModalOpen] = useState(false);
  const [perfilSelecionado, setPerfilSelecionado] = useState<"ADMIN"|"EDITOR"|"VISUALIZADOR"|null>(null);
  const [importRows, setImportRows] = useState<ImportRow[]>([]);
  const [importando, setImportando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: usuarios = [], isLoading } = useQuery({
    queryKey: ["usuarios"],
    queryFn: () => api.get<Usuario[]>("/usuarios-perfis"),
  });

  const alterarPerfil = useMutation({
    mutationFn: ({ cd_usuario, perfil, ativo, nome }: { cd_usuario: string; perfil: string; ativo: boolean; nome?: string }) =>
      api.put(`/usuarios-perfis/${cd_usuario}`, { perfil, ativo, nome }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["usuarios"] }); toast.success("Perfil atualizado"); },
    onError: () => toast.error("Erro ao atualizar perfil"),
  });

  const filtrados = usuarios.filter((u) => {
    const q = busca.toLowerCase();
    return !q || u.cd_usuario.toLowerCase().includes(q) || u.nome.toLowerCase().includes(q);
  });

  const contadores = {
    ADMIN:        usuarios.filter((u) => u.perfil === "ADMIN").length,
    EDITOR:       usuarios.filter((u) => u.perfil === "EDITOR").length,
    VISUALIZADOR: usuarios.filter((u) => u.perfil === "VISUALIZADOR").length,
  };

  function handleArquivo(file: File) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const wb = XLSX.read(new Uint8Array(e.target!.result as ArrayBuffer), { type: "array" });
        const rows = XLSX.utils.sheet_to_json<Record<string,string>>(wb.Sheets[wb.SheetNames[0]], { defval: "" });
        const processados: ImportRow[] = rows.map((row) => {
          const cd   = (row.cd_usuario||row.usuario||row.matricula||row.CD_USUARIO||"").toString().trim().toUpperCase();
          const nome = (row.nome||row.NM_USUARIO||row.NOME||"").toString().trim();
          const raw  = (row.perfil||row.PERFIL||row.nivel||"").toString().trim();
          const perf = normalizarPerfil(raw);
          if (!cd)   return { cd_usuario: cd, nome, perfil: raw, status: "erro" as const, mensagem: "Usuário vazio" };
          if (!perf) return { cd_usuario: cd, nome, perfil: raw, status: "erro" as const, mensagem: `Perfil desconhecido: "${raw}"` };
          const ex = usuarios.find((u) => u.cd_usuario === cd);
          if (ex && ex.perfil === perf) return { cd_usuario: cd, nome: ex.nome, perfil: perf, status: "ignorado" as const, mensagem: "Sem alteração" };
          return { cd_usuario: cd, nome: nome||ex?.nome||cd, perfil: perf, status: "ok" as const };
        });
        setImportRows(processados);
        setImportOpen(true);
      } catch { toast.error("Erro ao ler planilha. Verifique o formato."); }
    };
    reader.readAsArrayBuffer(file);
  }

  async function confirmarImportacao() {
    const lista = importRows.filter((r) => r.status === "ok");
    if (!lista.length) { toast.info("Nenhuma alteração para importar"); return; }
    setImportando(true);
    let ok = 0, erros = 0;
    for (const row of lista) {
      try { await api.put(`/usuarios-perfis/${row.cd_usuario}`, { perfil: row.perfil, ativo: true }); ok++; }
      catch { erros++; }
    }
    setImportando(false); setImportOpen(false);
    qc.invalidateQueries({ queryKey: ["usuarios"] });
    toast.success(`${ok} perfil(is) importado(s)${erros ? ` — ${erros} erro(s)` : ""}`);
  }

  const podeAlterar = user?.perfil === "ADMIN";

  return (
    <>
      <PageHeader title="Usuários" description="Gerencie os perfis de acesso ao sistema." />

      {/* Cards de resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
        {(["ADMIN","EDITOR","VISUALIZADOR"] as const).map((p) => {
          const cfg = PERFIL_CFG[p]; const Icon = cfg.icon;
          return (
            <Card
              key={p}
              className="border-l-4 cursor-pointer hover:shadow-md transition-shadow"
              style={{ borderLeftColor: cfg.border }}
              onClick={() => { setPerfilSelecionado(p); setPerfilModalOpen(true); }}
            >
              <CardHeader className="pb-1 pt-3 px-4">
                <CardTitle className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />{cfg.label}
                </CardTitle>
              </CardHeader>
              <CardContent className="px-4 pb-3">
                <div className="text-2xl font-bold tabular-nums">{contadores[p]}</div>
                <p className="text-[11px] text-muted-foreground">{cfg.desc}</p>
                <p className="text-[10px] text-primary mt-1">Clique para ver usuários →</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Barra de ações */}
      <div className="flex flex-wrap gap-2 mb-4 items-center">
        <Input className="max-w-xs" placeholder="Buscar por usuário ou nome..." value={busca} onChange={(e) => setBusca(e.target.value)} />
        {podeAlterar && (
          <div className="ml-auto">
            <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden"
              onChange={(e) => { if (e.target.files?.[0]) handleArquivo(e.target.files[0]); e.target.value = ""; }} />
            <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
              <Upload className="h-4 w-4 mr-1.5" />Importar planilha
            </Button>
          </div>
        )}
      </div>

      {/* Tabela */}
      <div className="rounded-xl border bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-32">Usuário</TableHead>
              <TableHead>Nome</TableHead>
              <TableHead>Perfil</TableHead>
              <TableHead>Atualizado em</TableHead>
              <TableHead>Situação</TableHead>
              {podeAlterar && <TableHead className="text-right">Nome / Perfil</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Carregando...</TableCell></TableRow>}
            {!isLoading && filtrados.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-10 text-muted-foreground">Nenhum usuário encontrado.</TableCell></TableRow>}
            {filtrados.map((u) => {
              const ehVoce = u.cd_usuario === user?.usuario;
              return (
                <TableRow key={u.cd_usuario} className={ehVoce ? "bg-primary/5" : ""}>
                  <TableCell className="font-mono text-sm font-medium">
                    {u.cd_usuario}
                    {ehVoce && <span className="ml-1.5 text-[10px] bg-primary/15 text-primary px-1.5 py-0.5 rounded-full">Você</span>}
                  </TableCell>
                  <TableCell className="font-medium">{u.nome || "—"}</TableCell>
                  <TableCell><PerfilBadge perfil={u.perfil} /></TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {u.atualizado_em ? new Date(u.atualizado_em).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}) : "—"}
                  </TableCell>
                  <TableCell>
                    {u.ativo
                      ? <span className="inline-flex items-center gap-1 text-xs text-green-600"><span className="h-1.5 w-1.5 rounded-full bg-green-500 inline-block"/>Ativo</span>
                      : <span className="inline-flex items-center gap-1 text-xs text-red-500"><span className="h-1.5 w-1.5 rounded-full bg-red-500 inline-block"/>Inativo</span>}
                  </TableCell>
                  {podeAlterar && (
                    <TableCell className="text-right">
                      <div className="flex flex-col items-end gap-1.5">
                        {/* Nome: bloqueado se já tem nome real (diferente do código); editável se ainda é só o código */}
                        {u.nome && u.nome !== u.cd_usuario ? (
                          <input
                            className="h-8 w-[220px] rounded-md border border-green-300 bg-green-50/60 dark:bg-green-950/20 px-3 py-1 text-xs cursor-not-allowed opacity-80"
                            value={u.nome}
                            readOnly
                            title="Nome vindo do sistema MV — não editável"
                          />
                        ) : (
                          <input
                            className="h-8 w-[220px] rounded-md border border-input bg-transparent px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            defaultValue={u.nome || ""}
                            placeholder="Digite o nome completo"
                            disabled={ehVoce}
                            onBlur={(e) => {
                              const novoNome = e.target.value.trim();
                              if (novoNome && novoNome !== u.nome) {
                                alterarPerfil.mutate({ cd_usuario: u.cd_usuario, perfil: u.perfil, ativo: u.ativo, nome: novoNome });
                              }
                            }}
                          />
                        )}
                        <Select value={u.perfil} disabled={ehVoce} onValueChange={(perfil) => alterarPerfil.mutate({ cd_usuario: u.cd_usuario, perfil, ativo: u.ativo, nome: u.nome })}>
                          <SelectTrigger className="w-[220px] h-8 text-xs"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ADMIN"><span className="flex items-center gap-1.5"><Shield className="h-3 w-3 text-red-500"/>Administrador</span></SelectItem>
                            <SelectItem value="EDITOR"><span className="flex items-center gap-1.5"><UserCog className="h-3 w-3 text-blue-500"/>Editor</span></SelectItem>
                            <SelectItem value="VISUALIZADOR"><span className="flex items-center gap-1.5"><Eye className="h-3 w-3 text-green-500"/>Visualizador</span></SelectItem>
                          </SelectContent>
                        </Select>
                        {ehVoce && <p className="text-[10px] text-muted-foreground mt-0.5 text-right">Seu perfil não pode ser alterado aqui</p>}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-xs text-muted-foreground mt-3">
        <Users className="inline h-3.5 w-3.5 mr-1" />
        {usuarios.length} usuário(s) cadastrado(s) — Criados automaticamente na primeira autenticação via MV.
      </p>

      {/* Modal de usuários por perfil */}
      <Dialog open={perfilModalOpen} onOpenChange={setPerfilModalOpen}>
        <DialogContent className="max-w-lg max-h-[80vh] flex flex-col">
          <DialogHeader>
            {perfilSelecionado && (() => {
              const cfg = PERFIL_CFG[perfilSelecionado];
              const Icon = cfg.icon;
              return (
                <DialogTitle className="flex items-center gap-2">
                  <Icon className="h-5 w-5" />
                  {cfg.label}s ({contadores[perfilSelecionado]})
                </DialogTitle>
              );
            })()}
            <DialogDescription>
              Usuários com este perfil de acesso.
            </DialogDescription>
          </DialogHeader>
          <div className="overflow-auto flex-1 mt-2">
            {perfilSelecionado && (() => {
              const lista = usuarios.filter((u) => u.perfil === perfilSelecionado);
              if (lista.length === 0) return <p className="text-center text-muted-foreground py-8">Nenhum usuário neste perfil.</p>;
              return (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Nome</TableHead>
                      <TableHead>Situação</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lista.map((u) => (
                      <TableRow key={u.cd_usuario}>
                        <TableCell className="font-mono text-sm font-medium">{u.cd_usuario}</TableCell>
                        <TableCell className="font-medium">{u.nome || "—"}</TableCell>
                        <TableCell>
                          {u.ativo
                            ? <span className="inline-flex items-center gap-1 text-xs text-green-600"><span className="h-1.5 w-1.5 rounded-full bg-green-500 inline-block"/>Ativo</span>
                            : <span className="inline-flex items-center gap-1 text-xs text-red-500"><span className="h-1.5 w-1.5 rounded-full bg-red-500 inline-block"/>Inativo</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              );
            })()}
          </div>
        </DialogContent>
      </Dialog>

      {/* Modal de importação */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Upload className="h-5 w-5"/>Importar usuários da planilha</DialogTitle>
            <DialogDescription>Apenas linhas com status <strong>OK</strong> serão aplicadas.</DialogDescription>
          </DialogHeader>
          <div className="overflow-auto flex-1 mt-2">
            <div className="grid grid-cols-3 gap-2 mb-3">
              {[
                { label:"Serão atualizados", count:importRows.filter(r=>r.status==="ok").length,       color:"text-green-600",         Ic:CheckCircle2 },
                { label:"Sem alteração",     count:importRows.filter(r=>r.status==="ignorado").length,  color:"text-muted-foreground",  Ic:AlertTriangle },
                { label:"Com erro",          count:importRows.filter(r=>r.status==="erro").length,      color:"text-red-500",           Ic:XCircle },
              ].map(({ label, count, color, Ic }) => (
                <div key={label} className={`border rounded-lg p-3 flex items-center gap-2 ${color}`}>
                  <Ic className="h-4 w-4 shrink-0" />
                  <div><div className="text-lg font-bold tabular-nums">{count}</div><div className="text-xs">{label}</div></div>
                </div>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Usuário</TableHead><TableHead>Nome</TableHead><TableHead>Perfil</TableHead><TableHead>Status</TableHead><TableHead>Detalhe</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {importRows.map((r, i) => (
                  <TableRow key={i} className={r.status==="erro"?"bg-red-50 dark:bg-red-950/20":r.status==="ignorado"?"opacity-50":""}>
                    <TableCell className="font-mono text-sm">{r.cd_usuario}</TableCell>
                    <TableCell>{r.nome}</TableCell>
                    <TableCell>{r.perfil}</TableCell>
                    <TableCell>
                      {r.status==="ok"       && <span className="text-xs text-green-600 font-semibold flex items-center gap-1"><CheckCircle2 className="h-3 w-3"/>OK</span>}
                      {r.status==="ignorado" && <span className="text-xs text-muted-foreground flex items-center gap-1"><AlertTriangle className="h-3 w-3"/>Ignorado</span>}
                      {r.status==="erro"     && <span className="text-xs text-red-500 font-semibold flex items-center gap-1"><XCircle className="h-3 w-3"/>Erro</span>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.mensagem}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancelar</Button>
            <Button onClick={confirmarImportacao} disabled={importando||importRows.filter(r=>r.status==="ok").length===0}>
              {importando ? "Importando..." : `Confirmar ${importRows.filter(r=>r.status==="ok").length} alteração(ões)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
