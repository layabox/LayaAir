import { I2DRenderPassFactory } from "../RenderDriver/DriverDesign/2DRenderPass/I2DRenderPassFactory";
import { IRenderDeviceFactory } from "../RenderDriver/DriverDesign/RenderDevice/IRenderDeviceFactory";
import { IRenderEngine } from "../RenderDriver/DriverDesign/RenderDevice/IRenderEngine";
import { ITextureContext } from "../RenderDriver/DriverDesign/RenderDevice/ITextureContext";
import { IUnitRenderModuleDataFactory } from "../RenderDriver/RenderModuleData/Design/IUnitRenderModuleDataFactory";
import { Delegate } from "../utils/Delegate";
import { DefaultStaticsContext, IStaticsContext } from "./StatisticsContext";

type RenderResourceReleaseListener = (afterRelease: (callback: () => void) => void) => void;

interface RenderResourceReleaseEvent extends Delegate {
    add(callback: RenderResourceReleaseListener, target?: any, args?: any[]): void;
    once(callback: RenderResourceReleaseListener, target?: any, args?: any[]): void;
    remove(callback: RenderResourceReleaseListener, target?: any): void;
}

/**
 * @en Package GL commands
 * @zh 封装GL命令
 */
export class LayaGL {
    /**
     * @en Fired by Laya.releaseUnusedRenderResources(). Release idle resources in the listener.
     * Use afterRelease(callback) for caches whose entries can be invalidated by other listeners.
     * @zh 调用 Laya.releaseUnusedRenderResources() 时派发。模块可在监听函数中释放闲置资源。
     * 缓存如果依赖其他模块释放的资源，可用 afterRelease(callback) 在所有监听函数执行后清理。
     */
    static readonly onReleaseUnusedRenderResources: RenderResourceReleaseEvent = new Delegate();

    static textureContext: ITextureContext;
    static renderEngine: IRenderEngine;
    static render2DRenderPassFactory: I2DRenderPassFactory;
    static renderDeviceFactory: IRenderDeviceFactory;
    static unitRenderModuleDataFactory: IUnitRenderModuleDataFactory;
    static statAgent: IStaticsContext = new DefaultStaticsContext();
}