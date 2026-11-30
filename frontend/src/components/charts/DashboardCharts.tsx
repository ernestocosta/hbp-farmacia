import { useMemo } from "react";
import { EChart, echarts, type EChartOption } from "./EChart";

const INK = "#13241c";
const MUTED = "#5f6b63";
const FONT = "IBM Plex Sans, ui-sans-serif, system-ui, sans-serif";
const MONO = "IBM Plex Mono, ui-monospace, monospace";
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const reduceMotion = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const brl = (v: number) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const brlCurto = (v: number) =>
  v >= 1e6
    ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi`
    : v >= 1e3
      ? `R$ ${Math.round(v / 1e3)} mil`
      : "R$ 0";
const mesCurto = (s: string) => {
  const [y, m] = String(s).split("-");
  return m ? `${MESES[Number(m) - 1]}/${y.slice(2)}` : s;
};

/* ------------------------------------------------------------------ */
/* Evolução mensal: linha com brilho, área em degradê, pico e mês     */
/* atual pulsando. Fica num card verde-tinta.                          */
/* ------------------------------------------------------------------ */
export function EvolucaoChart({ data }: { data: { data: string; valor: number }[] }) {
  const option = useMemo<EChartOption>(() => {
    const rm = reduceMotion();
    const cats = data.map((d) => d.data);
    const vals = data.map((d) => d.valor);
    const iMax = vals.indexOf(Math.max(...vals));
    const iLast = vals.length - 1;
    const pulsos: { value: [string, number]; rotulo: string }[] = [{ value: [cats[iMax], vals[iMax]], rotulo: "pico" }];
    if (iLast !== iMax) pulsos.push({ value: [cats[iLast], vals[iLast]], rotulo: "atual" });

    return {
      animation: !rm,
      animationDuration: 1600,
      animationEasing: "cubicOut",
      animationDurationUpdate: 800,
      textStyle: { fontFamily: FONT },
      grid: { left: 8, right: 78, top: 40, bottom: 8, containLabel: true },
      tooltip: {
        trigger: "axis",
        backgroundColor: "rgba(19,36,28,.96)",
        borderColor: "rgba(155,227,173,.35)",
        borderWidth: 1,
        padding: [8, 12],
        textStyle: { color: "#fff", fontFamily: FONT },
        extraCssText: "border-radius:8px;box-shadow:0 10px 30px -10px rgba(0,0,0,.6)",
        axisPointer: { type: "line", lineStyle: { color: "rgba(155,227,173,.5)", type: "dashed" } },
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          const p = list.find((i: any) => i.seriesType === "line") ?? list[0];
          return `<div style="font-size:11px;color:#9be3ad">${mesCurto(p.name)}</div><div style="font-weight:600;font-family:${MONO}">${brl(p.value)}</div>`;
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: cats,
        axisLabel: { color: "rgba(255,255,255,.62)", formatter: mesCurto },
        axisLine: { lineStyle: { color: "rgba(255,255,255,.15)" } },
        axisTick: { show: false },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: "rgba(255,255,255,.62)", formatter: brlCurto },
        splitLine: { lineStyle: { color: "rgba(255,255,255,.07)" } },
      },
      series: [
        {
          type: "line",
          smooth: 0.4,
          data: vals,
          symbol: "circle",
          symbolSize: 7,
          showSymbol: false,
          lineStyle: {
            width: 3,
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: "#2fbf65" },
              { offset: 1, color: "#b6f5c8" },
            ]),
            shadowColor: "rgba(61,220,132,.65)",
            shadowBlur: 18,
            shadowOffsetY: 6,
          },
          itemStyle: { color: "#b6f5c8", borderColor: INK, borderWidth: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: "rgba(61,220,132,.38)" },
              { offset: 0.7, color: "rgba(61,220,132,.06)" },
              { offset: 1, color: "rgba(61,220,132,0)" },
            ]),
          },
        },
        {
          type: "effectScatter",
          data: pulsos,
          symbolSize: 10,
          rippleEffect: { brushType: "stroke", scale: 3.2, period: 2.6 },
          showEffectOn: rm ? "emphasis" : "render",
          itemStyle: { color: "#b6f5c8" },
          z: 5,
          tooltip: { show: false },
          label: {
            show: true,
            position: "top",
            distance: 12,
            color: "#fff",
            fontFamily: MONO,
            fontSize: 11,
            formatter: (p: any) => `${p.data.rotulo} ${brlCurto(p.value[1])}`,
          },
        },
      ],
    } as EChartOption;
  }, [data]);

  return <EChart option={option} className="h-full w-full" />;
}

/* ------------------------------------------------------------------ */
/* Top 5 antibióticos: barras em cubo 3D sem perspectiva (tamanho     */
/* proporcional ao valor), crescendo uma após a outra.                 */
/* ------------------------------------------------------------------ */
export function TopAntibioticosChart({ data }: { data: { nome: string; valor: number }[] }) {
  const option = useMemo<EChartOption>(() => {
    const rm = reduceMotion();
    const dd = data.slice().reverse();
    const max = Math.max(1, ...dd.map((d) => d.valor));

    const renderCubo = (params: any, api: any) => {
      const v = api.value(0);
      const c = api.value(1);
      const a = api.coord([0, c]);
      const b = api.coord([v, c]);
      const h = api.size([0, 1])[1] * 0.46;
      const d = Math.max(6, h * 0.42);
      const x0 = a[0];
      const x1 = Math.max(b[0], x0 + 2);
      const y = a[1] - d / 3;
      const topo = y - h / 2;
      const base = y + h / 2;
      return {
        type: "group",
        originX: x0,
        originY: y,
        enterFrom: { scaleX: 0 },
        enterAnimation: { duration: rm ? 0 : 1000, delay: rm ? 0 : params.dataIndexInside * 140, easing: "cubicOut" },
        children: [
          { type: "polygon", shape: { points: [[x0, topo], [x1, topo], [x1 + d, topo - d], [x0 + d, topo - d]] }, style: { fill: "#a8e8b8" } },
          { type: "polygon", shape: { points: [[x1, topo], [x1, base], [x1 + d, base - d], [x1 + d, topo - d]] }, style: { fill: "#1c6b2f" } },
          {
            type: "rect",
            shape: { x: x0, y: topo, width: x1 - x0, height: h },
            style: {
              fill: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
                { offset: 0, color: "#6fcf86" },
                { offset: 1, color: "#2a8a3e" },
              ]),
            },
          },
          { type: "text", x: x1 + d + 8, y: y - d / 2, style: { text: brlCurto(v), fill: INK, font: `500 11px ${MONO}`, verticalAlign: "middle" } },
        ],
      };
    };

    return {
      animation: !rm,
      animationDurationUpdate: 700,
      textStyle: { fontFamily: FONT },
      grid: { left: 8, right: 16, top: 18, bottom: 4, containLabel: true },
      tooltip: {
        trigger: "item",
        backgroundColor: "#fff",
        borderColor: "#e3e7e1",
        textStyle: { color: INK, fontFamily: FONT },
        extraCssText: "border-radius:8px;box-shadow:0 8px 24px -8px rgba(0,0,0,.18)",
        formatter: (p: any) =>
          `<div style="font-size:11px;color:${MUTED}">${p.name}</div><div style="font-weight:600;font-family:${MONO}">${brl(p.value[0])}</div>`,
      },
      xAxis: { type: "value", show: false, max: max * 1.5 },
      yAxis: {
        type: "category",
        data: dd.map((d) => d.nome),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: INK, fontSize: 12, width: 120, overflow: "truncate", margin: 12 },
      },
      series: [
        {
          type: "custom",
          renderItem: renderCubo,
          encode: { x: 0, y: 1 },
          data: dd.map((d, i) => ({ name: d.nome, value: [d.valor, i] })),
        },
      ],
    } as EChartOption;
  }, [data]);

  return <EChart option={option} className="h-full w-full" />;
}
