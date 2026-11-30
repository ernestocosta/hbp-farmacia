// PDF de validação farmacêutica do Uso de Antimicrobianos.
// A4 paisagem: cabeçalho verde BP, filtros aplicados, resumo, pontos para
// conferência (valor fora do padrão, possível duplicidade, data suspeita),
// tabela com coluna de conferência e bloco de validação com assinatura.
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

export type UsoPDF = {
  atendimento: string | null;
  paciente: string | null;
  convenio: string | null;
  antibiotico_nome: string | null;
  intervalo_horas: number | null;
  leito: string | null;
  enfermaria: string | null;
  data_inicio: string | null;
  data_termino: string | null;
  periodo_dias: number | null;
  quantidade_utilizada: number | string | null;
  valor_total: number | string | null;
  status: string | null;
  farmaceutico: string | null;
};

export type FiltrosPDF = {
  busca?: string;
  ano?: string;
  dataI?: string;
  dataF?: string;
  status?: string;
  unidade?: string;
  usuario?: string;
};

/** Registros acima deste valor entram em "Pontos para conferência". */
const LIMITE_VALOR = 50000;

type RGB = [number, number, number];
const VERDE: RGB = [42, 138, 62];
const TINTA: RGB = [19, 36, 28];
const CINZA: RGB = [95, 107, 99];
const LINHA: RGB = [227, 231, 225];
const AMBAR: RGB = [255, 244, 214];
const AMBAR_TXT: RGB = [146, 94, 0];

const d10 = (s: string | null | undefined) => (s ? String(s).slice(0, 10) : "");
const dataBR = (s: string | null | undefined) => {
  const d = d10(s);
  return d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—";
};
const brl = (v: unknown) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const num = (v: unknown) => {
  const n = Number(v) || 0;
  return n % 1 === 0 ? n.toLocaleString("pt-BR") : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
};

async function carregarLogo(): Promise<{ src: string; w: number; h: number } | null> {
  try {
    const blob = await (await fetch("/logo-bp3.png")).blob();
    const src = await new Promise<string>((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = reject;
      fr.readAsDataURL(blob);
    });
    const img = new Image();
    img.src = src;
    await img.decode();
    return { src, w: img.naturalWidth, h: img.naturalHeight };
  } catch {
    return null;
  }
}

export async function exportarValidacaoPDF(registros: UsoPDF[], filtros: FiltrosPDF = {}) {
  const rows = [...registros].sort((a, b) => d10(b.data_inicio).localeCompare(d10(a.data_inicio)));

  // ---- pontos para conferência ----
  const anoAtual = new Date().getFullYear();
  const chave = (r: UsoPDF) => `${r.atendimento}|${String(r.antibiotico_nome ?? "").toLowerCase()}|${d10(r.data_inicio)}`;
  const contagem = new Map<string, number>();
  rows.forEach((r) => contagem.set(chave(r), (contagem.get(chave(r)) ?? 0) + 1));

  let nData = 0;
  let nDup = 0;
  let nValor = 0;
  const alertas = rows.map((r) => {
    const a: string[] = [];
    const yi = Number(d10(r.data_inicio).slice(0, 4));
    const yt = Number(d10(r.data_termino).slice(0, 4));
    if (yi < 2020 || yi > anoAtual + 1 || yt > anoAtual + 1 || (r.data_termino && d10(r.data_termino) < d10(r.data_inicio))) {
      a.push("Data");
      nData++;
    }
    if ((contagem.get(chave(r)) ?? 0) > 1) {
      a.push("Duplic.");
      nDup++;
    }
    if ((Number(r.valor_total) || 0) > LIMITE_VALOR) {
      a.push("Valor");
      nValor++;
    }
    return a;
  });

  const total = rows.reduce((s, r) => s + (Number(r.valor_total) || 0), 0);
  const semForaPadrao = rows.filter((_, i) => !alertas[i].includes("Valor"));
  const totalOk = semForaPadrao.reduce((s, r) => s + (Number(r.valor_total) || 0), 0);
  const pacientes = new Set(rows.map((r) => r.paciente)).size;
  const duracaoMedia = rows.length ? rows.reduce((s, r) => s + (Number(r.periodo_dias) || 0), 0) / rows.length : 0;

  const logo = await carregarLogo();
  const agora = new Date();
  const gerado = `${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4", compress: true });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 32;
  const AW = W - 2 * M;

  const cabecalho = () => {
    doc.setFillColor(...VERDE);
    doc.rect(0, 0, W, 58, "F");
    if (logo) {
      const lh = 30;
      doc.addImage(logo.src, "PNG", M, 14, (logo.w / logo.h) * lh, lh, "bp-logo", "FAST");
    }
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.text("Uso de Antimicrobianos", W - M, 26, { align: "right" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Relatório para validação farmacêutica", W - M, 40, { align: "right" });
  };

  const textoAjustado = (t: string, x: number, y: number, maxW: number, size: number) => {
    let s = size;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(s);
    while (doc.getTextWidth(t) > maxW && s > 8) {
      s -= 0.5;
      doc.setFontSize(s);
    }
    doc.text(t, x, y);
  };

  // ---- página 1: filtros + resumo + alertas ----
  cabecalho();
  let y = 78;
  doc.setTextColor(...CINZA);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("FILTROS APLICADOS", M, y);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(...TINTA);
  doc.setFontSize(9);
  const periodo =
    filtros.dataI || filtros.dataF
      ? `${filtros.dataI ? dataBR(filtros.dataI) : "início"} a ${filtros.dataF ? dataBR(filtros.dataF) : "hoje"}`
      : "todos";
  doc.text(
    [
      `Busca: ${filtros.busca ? `"${filtros.busca}"` : "nenhuma"}`,
      `Ano: ${filtros.ano || "Todos os anos"}`,
      `Período: ${periodo}`,
      `Status: ${filtros.status || "Todos"}`,
      `Unidade: ${filtros.unidade || "todas"}`,
    ].join("   ·   "),
    M,
    y + 14,
  );

  y += 28;
  const kpis: [string, string, string][] = [
    ["REGISTROS", rows.length.toLocaleString("pt-BR"), ""],
    ["PACIENTES", pacientes.toLocaleString("pt-BR"), ""],
    ["CUSTO TOTAL", brl(total), nValor ? `sem valores fora do padrão: ${brl(totalOk)}` : ""],
    ["CUSTO MÉDIO / REGISTRO", brl(semForaPadrao.length ? totalOk / semForaPadrao.length : 0), nValor ? "desconsiderando valores fora do padrão" : ""],
    ["DURAÇÃO MÉDIA", `${duracaoMedia.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} dias`, ""],
  ];
  const cw = AW / kpis.length;
  kpis.forEach(([rotulo, valor, nota], i) => {
    const x = M + i * cw;
    if (i === 0) {
      doc.setFillColor(...TINTA);
      doc.rect(x, y, cw, 52, "F");
    } else {
      doc.setDrawColor(...LINHA);
      doc.setLineWidth(0.6);
      doc.rect(x, y, cw, 52);
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7);
    doc.setTextColor(...((i === 0 ? [190, 210, 198] : CINZA) as RGB));
    doc.text(rotulo, x + 10, y + 14);
    doc.setTextColor(...((i === 0 ? [255, 255, 255] : TINTA) as RGB));
    textoAjustado(valor, x + 10, y + 33, cw - 20, 15);
    if (nota) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(...CINZA);
      doc.text(nota, x + 10, y + 45);
    }
  });

  y += 62;
  if (nData || nDup || nValor) {
    doc.setFillColor(...AMBAR);
    doc.roundedRect(M, y, AW, 24, 3, 3, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...AMBAR_TXT);
    doc.text("PONTOS PARA CONFERÊNCIA", M + 10, y + 15);
    doc.setFont("helvetica", "normal");
    doc.text(
      `${nValor} com valor acima de ${brl(LIMITE_VALOR)}   ·   ${nDup} em possível duplicidade (mesmo atendimento, antimicrobiano e início)   ·   ${nData} com data fora do esperado`,
      M + 150,
      y + 15,
    );
    y += 32;
  }

  // ---- tabela ----
  const corpo = rows.map((r, i) => [
    String(i + 1),
    String(r.atendimento ?? ""),
    `${r.paciente ?? ""}\n${r.convenio ?? ""}`,
    `${r.antibiotico_nome ?? ""}${r.intervalo_horas ? `\na cada ${r.intervalo_horas}h` : ""}`,
    `${r.leito ? `${r.leito} / ` : ""}${r.enfermaria ?? ""}`,
    dataBR(r.data_inicio),
    dataBR(r.data_termino),
    String(r.periodo_dias ?? ""),
    num(r.quantidade_utilizada),
    brl(r.valor_total),
    String(r.status ?? ""),
    String(r.farmaceutico ?? ""),
    alertas[i].join("\n"),
    "",
  ]);

  autoTable(doc, {
    startY: y,
    margin: { top: 72, left: M, right: M, bottom: 40 },
    tableWidth: AW,
    rowPageBreak: "avoid",
    head: [["#", "Atend.", "Paciente / Convênio", "Antimicrobiano", "Leito / Unidade", "Início", "Término", "Dias", "Qtd", "Custo", "Status", "Farmacêutico", "Atenção", "Conf."]],
    body: corpo,
    foot: [["", "", "", "", "", "", "", "", "Total", brl(total), "", "", "", ""]],
    showFoot: "lastPage",
    styles: {
      font: "helvetica",
      fontSize: 7.2,
      cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
      textColor: TINTA,
      lineColor: LINHA,
      lineWidth: 0.4,
      valign: "middle",
      overflow: "linebreak",
    },
    headStyles: { fillColor: TINTA, textColor: 255, fontStyle: "bold", fontSize: 7 },
    footStyles: { fillColor: [240, 246, 241], textColor: TINTA, fontStyle: "bold", fontSize: 7, overflow: "visible" },
    alternateRowStyles: { fillColor: [249, 250, 248] },
    columnStyles: {
      0: { halign: "right", cellWidth: 24, textColor: CINZA },
      1: { cellWidth: 42 },
      2: { cellWidth: 112 },
      3: { cellWidth: 80 },
      4: { cellWidth: 80 },
      5: { cellWidth: 46 },
      6: { cellWidth: 46 },
      7: { halign: "right", cellWidth: 24 },
      8: { halign: "right", cellWidth: 30 },
      9: { halign: "right", cellWidth: 76 },
      10: { cellWidth: 56 },
      11: { cellWidth: "auto" },
      12: { cellWidth: 44, fontStyle: "bold", textColor: AMBAR_TXT },
      13: { cellWidth: 28 },
    },
    didParseCell: (h) => {
      if (h.section !== "body") return;
      const a = alertas[h.row.index] ?? [];
      if (a.length) h.cell.styles.fillColor = AMBAR;
      if (h.column.index === 10) {
        const s = String(h.cell.raw).toLowerCase();
        h.cell.styles.textColor = s.includes("uso") ? VERDE : CINZA;
        h.cell.styles.fontStyle = "bold";
      }
      if (h.column.index === 9 && a.includes("Valor")) {
        h.cell.styles.textColor = [176, 60, 20];
        h.cell.styles.fontStyle = "bold";
      }
    },
    didDrawCell: (h) => {
      if (h.section === "body" && h.column.index === 13) {
        doc.setDrawColor(...CINZA);
        doc.setLineWidth(0.7);
        doc.rect(h.cell.x + h.cell.width / 2 - 5, h.cell.y + h.cell.height / 2 - 5, 10, 10);
      }
    },
    didDrawPage: () => cabecalho(),
  });

  // ---- bloco de validação ----
  let fy = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 26;
  if (fy > H - 200) {
    doc.addPage();
    cabecalho();
    fy = 86;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...TINTA);
  doc.text("Validação farmacêutica", M, fy);
  doc.setDrawColor(...VERDE);
  doc.setLineWidth(1.5);
  doc.line(M, fy + 6, M + 40, fy + 6);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  const oy = fy + 28;
  ["Validado sem ressalvas", "Validado com ressalvas (descrever abaixo)", "Não validado"].forEach((o, i) => {
    const x = M + i * 220;
    doc.setDrawColor(...CINZA);
    doc.setLineWidth(0.8);
    doc.rect(x, oy - 8, 10, 10);
    doc.setTextColor(...TINTA);
    doc.text(o, x + 16, oy);
  });

  doc.setFontSize(7.5);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(...CINZA);
  doc.text("OBSERVAÇÕES", M, oy + 28);
  doc.setDrawColor(...LINHA);
  doc.setLineWidth(0.6);
  for (let l = 0; l < 3; l++) doc.line(M, oy + 48 + l * 20, W - M, oy + 48 + l * 20);

  const sy = oy + 130;
  const campos: [string, number][] = [
    ["Farmacêutico(a) responsável", 250],
    ["CRF-PA", 120],
    ["Data", 100],
    ["Assinatura", AW - 250 - 120 - 100 - 60],
  ];
  let x = M;
  doc.setFont("helvetica", "normal");
  campos.forEach(([rotulo, largura]) => {
    doc.setDrawColor(...TINTA);
    doc.setLineWidth(0.7);
    doc.line(x, sy, x + largura, sy);
    doc.setFontSize(8);
    doc.setTextColor(...CINZA);
    doc.text(rotulo, x, sy + 12);
    x += largura + 20;
  });

  // ---- rodapé em todas as páginas ----
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINHA);
    doc.setLineWidth(0.6);
    doc.line(M, H - 28, W - M, H - 28);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...CINZA);
    doc.text(
      `Farmácia Hospitalar — HBP · Gerado em ${gerado}${filtros.usuario ? ` por ${filtros.usuario}` : ""} · Documento interno: contém dados de pacientes`,
      M,
      H - 16,
    );
    doc.text(`Página ${i} de ${n}`, W - M, H - 16, { align: "right" });
  }

  doc.save(`validacao_antimicrobianos_${agora.toISOString().slice(0, 10)}.pdf`);
  return { registros: rows.length, paginas: n, alertas: { valor: nValor, duplicidade: nDup, data: nData } };
}
