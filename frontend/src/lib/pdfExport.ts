// Exportação de PDF com timbrado oficial da Beneficente Portuguesa do Pará
// Usa jsPDF + jspdf-autotable

import jsPDF from "jspdf";
// jspdf-autotable v5 exporta como named export
import { applyPlugin } from "jspdf-autotable";
applyPlugin(jsPDF);

// Tipagem para autoTable após aplicar o plugin
type AutoTableOptions = Parameters<typeof import("jspdf-autotable").default>[1];
declare module "jspdf" {
  interface jsPDF {
    autoTable(options: AutoTableOptions): jsPDF;
  }
}

function autoTable(doc: jsPDF, options: AutoTableOptions) {
  (doc as any).autoTable(options);
}

// Logo BP em base64 (PNG com transparência)
const BP_LOGO_B64 = "iVBORw0KGgoAAAANSUhEUgAAArsAAAGJCAIAAAAFW2zuAAAACXBIWXMAAAsSAAALEgHS3X78AAAgAElEQVR42u3dZ5Ac55kn+H+Wry7TVe29b7RBw4OEJUES9KREidJSYyTtzo4mZvYutLc27uIuZvYi5mIvdiP2w93OxN7t3EgjjQxFkaIkgiIgGgCE97YBtPe+u1yXN5n3oQuozkLZRpvq7v8v8AFdJivzzax6n3zN8wJEREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREREa0XYqAemNCjzd+abt5l15XqlXrExDiriE8WAGHaHw55wyBEK2YPBuWBgMhDxRML+MMLr5kAUeYr87fnmDrO+Jk+pWydnR0LYHRbDUng+HJ4Ph12hkCMUmA4EpgMRrxgJrKfyX4rqBux5Bqc/hn2Wv5tEm5NqAx6TAqWvlZa9Wa4p0GySsxiaDwVnAv4Jv6ff6+l1e/o9UlDK2b0tfrmk7CtluhLdxih8SZTC8+HAbCAw4ff0e7wDXk+vRwyKG+0iq21GWRXKaxgxEDFi2CjHY1Q1/MvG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zYkSRESMGB6aW89z/3I0DguLQz8YCk6v43koUkSaPTXDU0lExIghxtvvne9i4/Py1bWiNP6rccc6b7nx9LnnO3lVEBExYoir4d4fE8NsZliewpw6PjXxwTjW83BSURTHfz0uhTkkloiIEUPcDWW3x37BxvP65OHC7KmZ0Z+NrPcDcd10ci0JIiJGDImrupGfjYRcnDTxBPflEXHyd5ODfz8ohdb3rXnEFxn58Qg45JGIiBFDQiFbaPhHw+ybWGK4EBJHfzIy+pN1X9FKojT68xH/BDOBEhEtD9WGPCrb2TlDfV7p62WCQuA5zpx/0j/4dwMbI3XB7OnZ6RPTPKdERIwY0hj7xZi6QFN4sJDnOBNiRLRftA//eDjs2AgdOo5bjuF/GOJpJSJixJBBFRgUB//fAUEpFOwr4GlOQZIk/6R/7Bdj9ks2bIieHFenq/+/9ol+dksRETFiyDBo8IsDf9MviSg8wKAhsbA3PPnRxPSJ6YgnsjGOyH7dPvg3AxvmcIiIGDGsVtAQFAf+7z7fsKf8axVKrZLn+5GgPTh7enby2ERkfoNUrmJInPx4cvy9MS5IRkTEiGEpJFGa+NWEu9td889q86rzNvn5FsOid8g7e2rWdmFuw8QKAHzjvpEfDztvMPUCEREjhiczf3f+/l/dL3uztOSlUrVZvQkDhZA96LjusJ23uXvdGylFQdgTnj05M/HhBNeaIiJixLBMtaY3Mv7e+OzJ2eKjxcUvlqhNGz9uEMOid8DruuN03nJ6+jzrPSNTfKzgDc+enJ06PhmcDvKbTETEiGGZBWeCY++OjX8wbt1nte4rMG4xaiyaDXN0kWAkOBP0j/s9Ax5Pj9vd7d54UwZCrpC7y22/bLNftnNCxGqTOEaEiBHDZvvdC0m2szbbOZsqT6Wt0BoaDLpKvaZYozapFZp1k/QpPB8Ou8MheygwFwzOBAIzgeB0UAyIYkjMqeWjpLDkHfIs+e1iSAq5QsGZoH/C7+lz+8f8EV8EDBVW2VAvisowMcySICIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiigdTwwAAAIBJREFUIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiIiKiVff/A48G+UPnPNFtAAAAAElFTkSuQmCC";

const BP_INFO = {
  nome:     "Benemérita Sociedade Portuguesa Beneficente do Pará",
  hospital: "Hospital Dom Luiz I - Hospital Amigo da Criança - C.G.C 04.928.479/0001-81",
  endereco: "Av. Generalíssimo Deodoro, 868 - Umarizal - Belém - PA - CEP 66055-240",
  contato:  "Fone: (91) 3215-4444  |  E-mail: diretoria@exemplo.org.br",
};

// Cores institucionais
const COR_VERDE  = [34, 153, 73]  as [number, number, number]; // verde BP
const COR_AZUL   = [13, 90, 130]  as [number, number, number]; // azul BP
const COR_CINZA  = [120, 120, 120] as [number, number, number];
const COR_LINHA  = [220, 220, 220] as [number, number, number];

function criarDocumento() {
  return new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
}

function desenharCabecalho(doc: jsPDF, titulo: string, subtitulo?: string) {
  const W = doc.internal.pageSize.getWidth();

  // Faixa verde topo
  doc.setFillColor(...COR_VERDE);
  doc.rect(0, 0, W, 2, "F");

  // Logo
  try {
    doc.addImage(BP_LOGO_B64, "PNG", 10, 5, 52, 18);
  } catch {
    // fallback texto se a logo falhar
    doc.setFontSize(14);
    doc.setTextColor(...COR_VERDE);
    doc.setFont("helvetica", "bold");
    doc.text("BP", 10, 16);
  }

  // Dados institucionais à direita
  doc.setFontSize(6.5);
  doc.setTextColor(...COR_CINZA);
  doc.setFont("helvetica", "normal");
  const xDir = W - 10;
  doc.text(BP_INFO.nome,     xDir, 8,  { align: "right" });
  doc.text(BP_INFO.hospital,  xDir, 12, { align: "right" });
  doc.text(BP_INFO.endereco,  xDir, 15.5, { align: "right" });
  doc.text(BP_INFO.contato,   xDir, 19,   { align: "right" });

  // Linha divisória
  doc.setDrawColor(...COR_LINHA);
  doc.setLineWidth(0.3);
  doc.line(10, 25, W - 10, 25);

  // Título do relatório
  doc.setFontSize(13);
  doc.setTextColor(...COR_AZUL);
  doc.setFont("helvetica", "bold");
  doc.text(titulo, 10, 32);

  if (subtitulo) {
    doc.setFontSize(8);
    doc.setTextColor(...COR_CINZA);
    doc.setFont("helvetica", "normal");
    doc.text(subtitulo, 10, 37);
  }

  // Data de geração
  const agora = new Date().toLocaleString("pt-BR");
  doc.setFontSize(7);
  doc.setTextColor(...COR_CINZA);
  doc.text(`Gerado em: ${agora}`, W - 10, 32, { align: "right" });

  return subtitulo ? 42 : 38;
}

function desenharRodape(doc: jsPDF) {
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const total = (doc as any).internal.getNumberOfPages();

  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COR_LINHA);
    doc.setLineWidth(0.2);
    doc.line(10, H - 10, W - 10, H - 10);

    doc.setFontSize(6.5);
    doc.setTextColor(...COR_CINZA);
    doc.text("Farmácia Hospitalar — Controle de Antimicrobianos", 10, H - 6);
    doc.text(`Página ${i} de ${total}`, W - 10, H - 6, { align: "right" });

    // Faixa verde rodapé
    doc.setFillColor(...COR_VERDE);
    doc.rect(0, H - 2, W, 2, "F");
  }
}

// ── EXPORTAÇÃO DE USO DE ANTIBIÓTICOS ──────────────────────────────
export function exportarUsoAntibioticoPDF(
  dados: Array<Record<string, unknown>>,
  filtros?: { dataI?: string; dataF?: string }
) {
  const doc = criarDocumento();

  let subtitulo = "Todos os registros";
  if (filtros?.dataI || filtros?.dataF) {
    const di = filtros.dataI ? new Date(filtros.dataI+"T00:00:00").toLocaleDateString("pt-BR") : "";
    const df = filtros.dataF ? new Date(filtros.dataF+"T00:00:00").toLocaleDateString("pt-BR") : "";
    subtitulo = di && df ? `Período: ${di} a ${df}` : di ? `A partir de: ${di}` : `Até: ${df}`;
  }

  const startY = desenharCabecalho(doc, "Relatório de Uso de Antimicrobianos", subtitulo);

  const totalCusto = dados.reduce((acc, r) => acc + Number(r.valor_total ?? 0), 0);

  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    head: [[
      "Atendimento", "Paciente", "Antimicrobiano",
      "Leito / Unid.", "Início", "Término", "Dias",
      "Qtd", "Custo Total", "Status", "Farmacêutico"
    ]],
    body: dados.map((r) => [
      r.atendimento ?? "",
      r.paciente ?? "",
      r.antibiotico_nome ?? "",
      [r.leito, r.enfermaria].filter(Boolean).join(" / ") || "-",
      formatarData(r.data_inicio as string),
      formatarData(r.data_termino as string),
      r.periodo_dias ?? "",
      r.quantidade_utilizada ?? "",
      formatarBRL(Number(r.valor_total ?? 0)),
      r.status ?? "",
      r.farmaceutico ?? "",
    ]),
    foot: [[
      "", "", "", "", "", "", "",
      "",
      formatarBRL(totalCusto),
      "", ""
    ]],
    headStyles: {
      fillColor: COR_AZUL,
      textColor: [255, 255, 255],
      fontSize: 7,
      fontStyle: "bold",
      halign: "center",
    },
    bodyStyles: { fontSize: 6.5, textColor: [40, 40, 40] },
    footStyles: {
      fillColor: [240, 247, 244],
      textColor: COR_AZUL,
      fontSize: 7.5,
      fontStyle: "bold",
    },
    alternateRowStyles: { fillColor: [248, 252, 250] },
    columnStyles: {
      0: { halign: "center", cellWidth: 20 },
      4: { halign: "center" },
      5: { halign: "center" },
      6: { halign: "center", cellWidth: 12 },
      7: { halign: "right",  cellWidth: 12 },
      8: { halign: "right",  cellWidth: 22 },
      9: { halign: "center", cellWidth: 18 },
    },
    didDrawPage: () => {},
  });

  desenharRodape(doc);
  doc.save(`uso_antimicrobianos_${dataArquivo()}.pdf`);
}

// ── EXPORTAÇÃO DE RANKING ───────────────────────────────────────────
export function exportarRankingPDF(
  titulo: string,
  colunaItem: string,
  rows: Array<{ nome: string; count: number; qtd: number; total: number }>
) {
  const doc = criarDocumento();
  const startY = desenharCabecalho(doc, titulo);

  autoTable(doc, {
    startY,
    margin: { left: 10, right: 10 },
    head: [["#", colunaItem, "Registros", "Quantidade", "Custo Total"]],
    body: rows.map((r, i) => [
      String(i + 1).padStart(2, "0"),
      r.nome || "Não informado",
      r.count,
      r.qtd.toLocaleString("pt-BR"),
      formatarBRL(r.total),
    ]),
    foot: [[
      "", "TOTAL",
      rows.reduce((a, r) => a + r.count, 0),
      rows.reduce((a, r) => a + r.qtd, 0).toLocaleString("pt-BR"),
      formatarBRL(rows.reduce((a, r) => a + r.total, 0)),
    ]],
    headStyles: { fillColor: COR_AZUL, textColor: [255,255,255], fontSize: 8, fontStyle: "bold" },
    bodyStyles: { fontSize: 7.5 },
    footStyles: { fillColor: [240,247,244], textColor: COR_AZUL, fontStyle: "bold", fontSize: 8 },
    alternateRowStyles: { fillColor: [248, 252, 250] },
    columnStyles: {
      0: { halign: "center", cellWidth: 12 },
      2: { halign: "right" },
      3: { halign: "right" },
      4: { halign: "right", cellWidth: 35 },
    },
  });

  desenharRodape(doc);
  doc.save(`${slugify(titulo)}_${dataArquivo()}.pdf`);
}

// ── HELPERS ─────────────────────────────────────────────────────────
function formatarData(d: string | null | undefined) {
  if (!d) return "";
  try { return new Date(d+"T00:00:00").toLocaleDateString("pt-BR"); } catch { return d; }
}

function formatarBRL(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dataArquivo() {
  return new Date().toISOString().slice(0, 10);
}

function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, "_").slice(0, 40);
}
