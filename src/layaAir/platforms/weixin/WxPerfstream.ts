import { Laya } from "../../Laya";
import { LayaGL } from "../../laya/layagl/LayaGL";
import { StatElement } from "../../laya/layagl/StatisticsContext";
import { Profiler } from "../../laya/utils/Profiler";

interface Metric {
    key: string;
    unit: string;
}

interface ChartSchema {
    chartId: string;
    metrics: Array<Metric & { type: "gauge" }>;
}

function schemaChart(chartId: string, metrics: Metric[]): ChartSchema {
    return { chartId, metrics: metrics.map(({ key, unit }) => ({ key, unit, type: "gauge" })) };
}

function dataChart(chart: ChartSchema, getValue: (index: number) => number) {
    const metrics: Array<{ key: string, value: number }> = [];
    chart.metrics.forEach((metric, i) => {
        const value = getValue(i);
        if (Number.isFinite(value))
            metrics.push({ key: metric.key, value });
    });
    return { chartId: chart.chartId, metrics };
}

/** @internal Initialize the optional Weperf plugin in the WeChat mini-game domain. */
export function initPerfstream(): void {
    const reporter = GameGlobal.GameDataReporter;
    if (!reporter)
        return;

    let warned = false;
    function warn(error: unknown) {
        if (!warned) {
            warned = true;
            console.warn("[Perfstream]", error);
        }
    }

    // These debugging APIs are supplied by WeChat's debug base library.
    const api = wx as any;
    let cpuInjected = false;
    let frameCaptureInjected = false;
    function injectControls() {
        if (!cpuInjected && typeof reporter.injectCpuProfiler === "function"
            && typeof api.startCPUProfiling === "function" && typeof api.stopCPUProfiling === "function") {
            try {
                reporter.injectCpuProfiler({
                    start: () => api.startCPUProfiling(),
                    stop: () => api.stopCPUProfiling()
                });
                cpuInjected = true;
            } catch (error) {
                warn(error);
            }
        }
        if (!frameCaptureInjected && typeof reporter.injectFrameCapture === "function") {
            try {
                reporter.injectFrameCapture({
                    enableFrameCapture: (opt: any) => api.enableFrameCapture(opt),
                    captureFrame: (opt: any) => api.captureFrame(opt),
                    stopFrameCapture: (opt: any) => api.stopFrameCapture(opt),
                    getFrameCaptureState: (opt: any) => api.getFrameCaptureState(opt)
                });
                frameCaptureInjected = true;
            } catch (error) {
                warn(error);
            }
        }
    }
    injectControls();
    if (typeof reporter.reportCustomSchema !== "function" || typeof reporter.reportCustomData !== "function") {
        warn(new Error("Weperf custom reporting is unavailable."));
        return;
    }

    // WebGPU can replace the statistics context during initialization.
    Laya.addAfterInitCallback(() => {
        try {
            install();
        } catch (error) {
            warn(error);
        }
    });

    function install() {
        const stat = LayaGL.statAgent;
        const renderMetrics = [
            { key: "drawCallsPeakPerFrame", unit: "次/帧", element: StatElement.CT_DrawCall },
            { key: "trianglesPeakPerFrame", unit: "个/帧", element: StatElement.CT_Triangle },
            { key: "instancedDrawCallsPeakPerFrame", unit: "次/帧", element: StatElement.CT_Instancing_DrawCall }
        ];
        const memoryMetrics = [
            { key: "gfxTextureMiB", unit: "MiB", element: StatElement.M_AllTexture },
            { key: "gfxBufferMiB", unit: "MiB", element: StatElement.M_GPUBuffer }
        ];
        const renderIndexes = new Map(renderMetrics.map((metric, index) => [metric.element, index]));

        // Nested Tracy zones have their own chart because their time is included in the parent zone.
        const stageZones = [
            "stage/call_laters", "stage/start_frame", "stage/run_components",
            "stage/scene_update", "stage/pre_render", "stage/render3d", "stage/render2d",
            "stage/post_render", "stage/update_timers", "stage/stat_render", "stage/end_frame"
        ];
        const nestedZones = [
            "stage/timer_system", "stage/timer_physics", "stage/timer_user", "stage/tween",
            "scene/component_driver", "scene/volume_update", "scene/component_elements_update",
            "scene/render_update"
        ];
        const zoneNames = stageZones.concat(nestedZones);
        const zoneIndexes = new Map(zoneNames.map((name, index) => [name, index]));
        const frameZoneTimes = new Array<number>(zoneNames.length).fill(0);
        const zoneTimes = new Array<number>(zoneNames.length).fill(0);
        const zoneStack: number[] = [];
        const zoneStarts: number[] = [];
        let depth = 0;
        let collecting = false;
        const renderValues = new Array<number>(renderMetrics.length).fill(0);
        const renderPeaks = new Array<number>(renderMetrics.length).fill(0);
        let frameCount = 0;
        let lastFrameTime: number | null = null;
        let intervalCount = 0;
        let intervalTotal = 0;
        let schemaSent = false;

        const renderSchema = schemaChart("Laya渲染", renderMetrics);
        const memorySchema = schemaChart("Laya gfx", memoryMetrics);
        const fpsSchema = schemaChart("Laya 帧率", [{ key: "actualFps", unit: "帧/秒" }]);
        const intervalSchema = schemaChart("Laya 帧间隔", [{ key: "avgFrameIntervalMs", unit: "ms" }]);
        const stageSchema = schemaChart("Laya CPU 主循环 (ms/frame)", stageZones.map(key => ({ key, unit: "ms" })));
        const nestedSchema = schemaChart("Laya CPU 子阶段 (ms/frame)", nestedZones.map(key => ({ key, unit: "ms" })));
        const schema = [renderSchema, memorySchema, fpsSchema, intervalSchema, stageSchema, nestedSchema];

        function report() {
            injectControls();
            try {
                const charts = [];
                if (frameCount > 0) {
                    charts.push(dataChart(renderSchema, i => renderPeaks[i]));
                    charts.push(dataChart(stageSchema, i => zoneTimes[i] / frameCount));
                    charts.push(dataChart(nestedSchema, i => zoneTimes[stageZones.length + i] / frameCount));
                }
                charts.push(dataChart(memorySchema, i => stat.getElementData(memoryMetrics[i].element)));
                if (intervalCount > 0) {
                    charts.push(dataChart(fpsSchema, () => intervalCount * 1000 / intervalTotal));
                    charts.push(dataChart(intervalSchema, () => intervalTotal / intervalCount));
                }
                if (!schemaSent) {
                    reporter.reportCustomSchema({ charts: schema });
                    schemaSent = true;
                }
                const samples = charts.filter(chart => chart.metrics.length > 0);
                if (samples.length > 0)
                    reporter.reportCustomData({ charts: samples });
            } catch (error) {
                warn(error);
            } finally {
                frameCount = 0;
                intervalCount = 0;
                intervalTotal = 0;
                renderPeaks.fill(0);
                zoneTimes.fill(0);
            }
        }

        // Observe existing counter writes to calculate real per-frame peaks, without changing Stat's averages.
        const recordCTData = stat.recordCTData;
        stat.recordCTData = function (element, value) {
            recordCTData.call(this, element, value);
            if (collecting) {
                const index = renderIndexes.get(element);
                if (index !== undefined)
                    renderValues[index] += value;
            }
        };
        const startFrameLogic = stat.startFrameLogic;
        stat.startFrameLogic = function (timestamp) {
            startFrameLogic.call(this, timestamp);
            depth = 0;
            renderValues.fill(0);
            frameZoneTimes.fill(0);
            collecting = true;
        };
        const endFrameLogic = stat.endFrameLogic;
        stat.endFrameLogic = function (timestamp) {
            endFrameLogic.call(this, timestamp);
            collecting = false;
            depth = 0;
            frameCount++;
            for (let i = 0; i < renderValues.length; i++)
                renderPeaks[i] = Math.max(renderPeaks[i], renderValues[i]);
            for (let i = 0; i < zoneTimes.length; i++)
                zoneTimes[i] += frameZoneTimes[i];
            const now = performance.now();
            if (lastFrameTime !== null && now > lastFrameTime) {
                intervalCount++;
                intervalTotal += now - lastFrameTime;
            }
            lastFrameTime = now;
        };

        // Keep any already installed Tracy/native backend connected.
        const profiler = Profiler as any;
        const global = window as any;
        let previous = global.conchProfiler;
        if (!previous || typeof previous.ZoneStart !== "function" || typeof previous.ZoneEnd !== "function"
            || (typeof previous.isEnabled === "function" && !previous.isEnabled()))
            previous = null;
        const backend = {
            isEnabled: () => true,
            ZoneStart(name: string) {
                previous?.ZoneStart(name);
                if (collecting) {
                    const index = zoneIndexes.get(name);
                    zoneStack[depth] = index;
                    if (index !== undefined)
                        zoneStarts[depth] = performance.now();
                    depth++;
                }
            },
            ZoneEnd() {
                previous?.ZoneEnd();
                if (collecting && depth > 0) {
                    const index = zoneStack[--depth];
                    if (index !== undefined)
                        frameZoneTimes[index] += performance.now() - zoneStarts[depth];
                }
            },
            FrameMark() { previous?.FrameMark?.(); }
        };
        global.conchProfiler = backend;
        // The 3.4 Profiler caches its first lookup. Use the same registration path as Tracy.
        if (typeof profiler.setBackend === "function")
            profiler.setBackend(backend);
        else {
            profiler._profiler = backend;
            profiler._inited = true;
        }
        wx.onShow?.(() => { lastFrameTime = null; });
        setInterval(report, 1000);
    }
}
