import { PlayerConfig } from "../../Config";
import { Laya } from "../../Laya";
import { LayaGL } from "../../laya/layagl/LayaGL";
import { StatElement } from "../../laya/layagl/StatisticsContext";
import { Delegate } from "../../laya/utils/Delegate";
import { Profiler } from "../../laya/utils/Profiler";
import { Stat } from "../../laya/utils/Stat";

interface Chart<T> {
    chartId: string;
    metrics: T[];
}

type SchemaMetric = { key: string, unit: string, type: "gauge" };
type Sample = { key: string, value: number };

function statUnit(element: StatElement): string {
    switch (element) {
        case StatElement.CT_FPS: return "帧/秒";
        case StatElement.T_Frame_Time: return "ms";
        case StatElement.CT_Triangle: return "个/帧";
        case StatElement.CT_UBOBufferUploadMemory: return "MiB/帧";
        case StatElement.C_LoadResourceCount:
        case StatElement.C_LoadRequestCount:
        case StatElement.C_PhysicsEventCount: return "次";
    }
    const key = StatElement[element];
    if (key.startsWith("T_")) return "ms/帧";
    if (key.startsWith("M_")) return "MiB";
    if (key.startsWith("CT_")) return "次/帧";
    return "个";
}

/** @internal Initialize the optional Weperf plugin in the WeChat mini-game domain. */
export function initPerfstream(): void {
    const reporter = GameGlobal.GameDataReporter;
    if (!reporter)
        return;

    // Isolate optional plugin callbacks. Successful registrations remove themselves.
    const tasks = new Delegate();
    const api = wx as any;
    if (typeof reporter.injectCpuProfiler === "function"
        && typeof api.startCPUProfiling === "function" && typeof api.stopCPUProfiling === "function") {
        tasks.add(function registerCpu() {
            reporter.injectCpuProfiler({
                start: () => api.startCPUProfiling(),
                stop: () => api.stopCPUProfiling()
            });
            tasks.remove(registerCpu);
        });
    }
    if (typeof reporter.injectFrameCapture === "function") {
        tasks.add(function registerCapture() {
            reporter.injectFrameCapture({
                enableFrameCapture: (opt: any) => api.enableFrameCapture(opt),
                captureFrame: (opt: any) => api.captureFrame(opt),
                stopFrameCapture: (opt: any) => api.stopFrameCapture(opt),
                getFrameCaptureState: (opt: any) => api.getFrameCaptureState(opt)
            });
            tasks.remove(registerCapture);
        });
    }
    tasks.invoke();

    Laya.addAfterInitCallback(() => {
        if (typeof reporter.reportCustomSchema === "function" && typeof reporter.reportCustomData === "function")
            addStatReporter(reporter, tasks);
        if (tasks.count) {
            const timer = setInterval(() => {
                tasks.invoke();
                if (!tasks.count)
                    clearInterval(timer);
            }, 1000);
        }
    });
}

// Tracy zones include their children, so keep the two levels in separate charts.
function installTracy(schema: Chart<SchemaMetric>[]) {
    const zones: Sample[] = [];
    const indexes = new Map<string, number>();
    function chart(chartId: string, names: string[]): Chart<Sample> {
        const metrics: Sample[] = [];
        for (const key of names) {
            indexes.set(key, zones.length);
            const sample = { key, value: 0 };
            zones.push(sample);
            metrics.push(sample);
        }
        schema.push({ chartId, metrics: names.map(key => ({ key, unit: "ms", type: "gauge" })) });
        return { chartId, metrics };
    }
    const stage = chart("Laya CPU 主循环 (ms/frame)", [
        "stage/call_laters", "stage/start_frame", "stage/run_components", "stage/scene_update",
        "stage/pre_render", "stage/render3d", "stage/render2d", "stage/post_render",
        "stage/update_timers", "stage/stat_render", "stage/end_frame"
    ]);
    const nested = chart("Laya CPU 子阶段 (ms/frame)", [
        "stage/timer_system", "stage/timer_physics", "stage/timer_user", "stage/tween",
        "scene/component_driver", "scene/volume_update", "scene/component_elements_update", "scene/render_update"
    ]);

    const totals = new Float64Array(zones.length);
    const stack: number[] = [];
    const starts: number[] = [];
    let depth = 0;
    function start(name: string) {
        const index = indexes.get(name);
        stack[depth] = index;
        if (index !== undefined)
            starts[depth] = performance.now();
        depth++;
    }
    function end() {
        if (!depth)
            return;
        const index = stack[--depth];
        if (index !== undefined)
            totals[index] += performance.now() - starts[depth];
    }

    // Profiler caches its backend on first use, often before the adapter loads.
    const profiler = Profiler as any;
    const previous = profiler.enabled && profiler._profiler;
    const backend = previous && !previous.perfstreamPending ? {
        ZoneStart(name: string) { previous.ZoneStart(name); start(name); },
        ZoneEnd() { end(); previous.ZoneEnd(); },
        FrameMark() { previous.FrameMark?.(); }
    } : { ZoneStart: start, ZoneEnd: end };
    (window as any).conchProfiler = backend;
    profiler._profiler = backend;

    // Count actual stage frames without wrapping the render loop or Stat counters.
    let lastFrame = Stat.loopCount;
    return (charts: Chart<Sample>[], count: number) => {
        const frame = Stat.loopCount;
        const frames = frame - lastFrame;
        lastFrame = frame;
        if (frames > 0) {
            for (let i = 0; i < zones.length; i++)
                zones[i].value = totals[i] / frames;
            charts[count++] = stage;
            charts[count++] = nested;
        }
        totals.fill(0);
        depth = 0;
        return count;
    };
}

function addStatReporter(reporter: any, tasks: Delegate) {
    // The IDE supplies statEnum even when the on-screen overlay is disabled.
    const selection = PlayerConfig.statEnum ?? {
        CT_FPS: true, T_Frame_Time: true, CT_DrawCall: true, CT_Triangle: true,
        CT_Instancing_DrawCall: true, M_AllTexture: true, M_GPUBuffer: true
    };
    const schema: Chart<SchemaMetric>[] = [];
    const groups: { elements: StatElement[], samples: Sample[], chart: Chart<Sample> }[] = [];

    function group(chartId: string, first: StatElement, last: StatElement) {
        const elements: StatElement[] = [];
        const samples: Sample[] = [];
        const metrics: SchemaMetric[] = [];
        for (let element = first; element <= last; element++) {
            const key = StatElement[element];
            if (selection[key] !== true)
                continue;
            elements.push(element);
            metrics.push({ key, unit: statUnit(element), type: "gauge" });
            samples.push({ key, value: 0 });
        }
        if (elements.length) {
            schema.push({ chartId, metrics });
            groups.push({ elements, samples, chart: { chartId, metrics: [] } });
        }
    }

    group("Laya FPS", StatElement.CT_FPS, StatElement.CT_FPS);
    group("Laya Module Time", StatElement.T_Frame_Time, StatElement.T_ScriptLateUpdateTime);
    group("Laya Draw Call", StatElement.CT_OpaqueDrawCall, StatElement.CT_Instancing_DrawCall);
    group("Laya GPU Buffer", StatElement.M_GPUBuffer, StatElement.C_DeviceBuffer);
    group("Laya GPU Texture", StatElement.M_AllTexture, StatElement.C_RenderTexture);
    group("Laya GPU Misc", StatElement.M_GPUMemory, StatElement.CT_UBOBufferUploadMemory);
    group("Laya Other Game Count/Time", StatElement.C_Sprite2DCount, StatElement.T_ShurikenUpdate);
    group("Laya Physics 3D", StatElement.T_Physics_Simulation, StatElement.C_PhysicsJoint);
    group("Laya Loader", StatElement.T_LoadResourceTime, StatElement.T_LoadRequestTime);
    const collectTracy = installTracy(schema);

    // Stat has already aggregated each frame. Reuse the charts and samples across ticks.
    const data: { charts: Chart<Sample>[] } = { charts: [] };
    let schemaSent = false;
    tasks.add(() => {
        if (!schemaSent) {
            reporter.reportCustomSchema({ charts: schema });
            schemaSent = true;
        }

        const stat = LayaGL.statAgent;
        let count = 0;
        for (let i = 0; i < groups.length; i++) {
            const { elements, samples, chart } = groups[i];
            let n = 0;
            for (let j = 0; j < elements.length; j++) {
                const value = stat.getElementData(elements[j]);
                if (Number.isFinite(value)) {
                    samples[j].value = value;
                    chart.metrics[n++] = samples[j];
                }
            }
            chart.metrics.length = n;
            if (n)
                data.charts[count++] = chart;
        }
        count = collectTracy(data.charts, count);
        data.charts.length = count;
        if (count)
            reporter.reportCustomData(data);
    });
}
