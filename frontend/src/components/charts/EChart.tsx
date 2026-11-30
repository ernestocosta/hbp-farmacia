import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { LineChart, CustomChart, EffectScatterChart } from "echarts/charts";
import { GridComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";

echarts.use([LineChart, CustomChart, EffectScatterChart, GridComponent, TooltipComponent, SVGRenderer]);

export { echarts };
export type EChartOption = echarts.EChartsCoreOption;

/** Wrapper mínimo do ECharts: cria, redimensiona e atualiza com transição. */
export function EChart({ option, className }: { option: EChartOption; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const inst = echarts.init(ref.current, undefined, { renderer: "svg" });
    chart.current = inst;
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() => inst.resize());
      ro.observe(ref.current);
    }
    const onResize = () => inst.resize();
    window.addEventListener("resize", onResize);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", onResize);
      inst.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    // notMerge: true → troca as séries inteiras; o ECharts anima a transição.
    chart.current?.setOption(option, true);
  }, [option]);

  return <div ref={ref} className={className} />;
}
