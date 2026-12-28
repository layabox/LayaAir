import { PlayerConfig } from "../../Config";
import { IWorker, WorkerFactory } from "../platform/WorkerFactory";

/**
 * @en Image loader that uses a Web Worker for asynchronous loading.
 * @zh 使用Web Worker进行异步加载的图像加载器。
 */
export class WorkerLoader {

    /**
     * @en Path to the worker.js file
     * @zh worker.js的路径
     */
    static workerPath: string = "libs/laya.workerloader.js";

    /** @internal Platforms with native images can wrap the worker download. */
    static _loadImage: (url: string, download: () => Promise<string>) => Promise<HTMLImageElement>;

    private static _worker: IWorker;
    private static _enable: boolean = false;
    private static _queue = new Map<string, {
        image: Promise<any>, resolve?: (image: ImageBitmap | string) => void, reject?: (error: string) => void
    }>();

    /**
     * @en Check if worker is supported
     * @returns Whether worker is supported
     * @zh 检查是否支持worker
     * @returns 是否支持worker
     */
    static workerSupported(): boolean {
        return !!WorkerFactory.create;
    }

    /**
     * @en Whether to enable the worker loader.
     * @zh 是否启用worker加载器。
     */
    static get enable(): boolean {
        return WorkerLoader._enable;
    }

    static set enable(value: boolean) {
        if (WorkerLoader._enable != value) {
            if (value) {
                if (!WorkerLoader.workerSupported())
                    return;

                if (!WorkerLoader._worker) {
                    const script = WorkerFactory.scriptPath || PlayerConfig.workerLoaderLib || WorkerLoader.workerPath;
                    try {
                        WorkerLoader._worker = WorkerFactory.create(script, WorkerLoader.workerMessage, WorkerLoader._failed);
                    } catch {
                        return;
                    }
                }
            }
            WorkerLoader._enable = value;
        }
    }

    /**
     * @en Loads an image asynchronously using the worker.
     * @param url The URL of the image to load.
     * @param options Additional options for loading.
     * @return A promise that resolves with the loaded image.
     * @zh 使用worker异步加载图像。
     * @param url 要加载的图像URL。
     * @param options 加载的附加选项。
     * @return 返回解析后的加载图像。
     */
    static load(url: string, options?: ImageBitmapOptions): Promise<any> {
        if (!WorkerLoader._loadImage) {
            // Browser Workers resolve relative URLs against their own script location.
            try { url = new URL(url, document.baseURI).href; } catch { }
        }
        let job = WorkerLoader._queue.get(url);
        if (job) return job.image;
        job = { image: null };
        WorkerLoader._queue.set(url, job);
        const request = () => new Promise<any>((resolve, reject) => {
            job.resolve = resolve;
            job.reject = reject;
            WorkerLoader._worker.postMessage({ url, options });
        });
        const result = WorkerLoader._loadImage ? WorkerLoader._loadImage(url, request) : request();
        job.image = result.finally(() => WorkerLoader._queue.delete(url));
        return job.image;
    }

    private static workerMessage(data: any): void {
        if (data?.type !== "Image") return;
        const job = WorkerLoader._queue.get(data.url);
        if (!job) return;
        const result = data.imageBitmap || data.path;
        if (result) job.resolve(result);
        else job.reject(data.msg);
    }

    private static _failed(): void {
        WorkerLoader._enable = false;
        WorkerLoader._worker?.terminate();
        WorkerLoader._worker = null;
        for (const job of WorkerLoader._queue.values())
            job.reject?.("Image worker unavailable");
    }
}

