import { Loader } from "../../laya/net/Loader";
import { WorkerLoader } from "../../laya/net/WorkerLoader";
import { PAL } from "../../laya/platform/PlatformAdapters";
import { WorkerFactory } from "../../laya/platform/WorkerFactory";
import { Browser } from "../../laya/utils/Browser";
import { MgBrowserAdapter } from "../minigame/MgBrowserAdapter";
import type { MgDownloader } from "../minigame/MgDownloader";
import { WxVideoTexture } from "./WxVideoTexture";
import { initPerfstream } from "./WxPerfstream";

declare module "../../laya/platform/PlatformAdapters" {
    interface IPlatformGlobalType extends WechatMinigame.Wx { }
}

MgBrowserAdapter.beforeInit = function () {
    Browser.onWXMiniGame = true;
    Browser.onMiniGame = true;
    Browser.isIOSHighPerformanceMode = GameGlobal.isIOSHighPerformanceMode;
    Browser.isIOSHighPerformanceModePlus = GameGlobal.isIOSHighPerformanceModePlus;
    PAL.g = (window as any).wx;
    PAL.g.willGenerateUndefinedAPIs = true;
    initWxWorker();
    initPerfstream();
};

MgBrowserAdapter.afterInit = function () {
    if (!Browser.onDevTools)
        PAL.media.videoTextureClass = WxVideoTexture;
};

function initWxWorker(): void {
    if (!WorkerFactory) return; // Older engine plugins have no worker factory.
    const env = PAL.g.env as { isSupportStandardWorker?: boolean };
    if (env?.isSupportStandardWorker !== true || !PAL.hasAPI("createWorker")) {
        WorkerFactory.create = null;
        return;
    }
    WorkerFactory.scriptPath = "workers/laya/laya.adapter-weixin.worker.js";
    WorkerFactory.create = (script, receive, failed) => {
        const worker = PAL.g.createWorker(String(script));
        worker.onMessage(receive);
        (worker as any).onError?.(failed);
        worker.onProcessKilled?.(failed);
        return {
            postMessage: data => worker.postMessage(data),
            terminate() {
                // A killed process may have already released its handle.
                try { worker.terminate(); } catch { }
            }
        };
    };
    WorkerLoader._loadImage = loadImage;
}

// Only download remote cache misses in the worker. Native images stay on the main thread.
async function loadImage(url: string, download: () => Promise<string>): Promise<HTMLImageElement> {
    const downloader = Loader.downloader as MgDownloader;
    const image = (path: string) => new Promise<HTMLImageElement>((resolve, reject) => {
        downloader.image({}, path, url, null, (data, error) => data ? resolve(data) : reject(error));
    });
    if (!/^https?:\/\//.test(url))
        return image(url);
    const cache = downloader.cacheManager;
    const hit = await cache?.getFile(url);
    if (hit)
        return image(hit);
    try {
        const path = await download();
        const result = await image(path);
        if (cache && !url.includes("?v="))
            cache.addFile(url, path);
        return result;
    } catch {
        return image(url);
    }
}
