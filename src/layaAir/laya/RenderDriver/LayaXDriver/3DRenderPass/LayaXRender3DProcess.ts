import { BaseCamera } from "../../../d3/core/BaseCamera";
import { Camera, CameraClearFlags, CameraEventFlags, DecalMode } from "../../../d3/core/Camera";
import { ShadowMode } from "../../../d3/core/light/ShadowMode";
import { ShadowMapFormat, ShadowUtils } from "../../../d3/core/light/ShadowUtils";
import { CommandBuffer } from "../../../d3/core/render/command/CommandBuffer";
import { RenderContext3D } from "../../../d3/core/render/RenderContext3D";
import { Scene3D } from "../../../d3/core/scene/Scene3D";
import { DepthPass } from "../../../d3/depthMap/DepthPass";
import { ShadowCasterPass } from "../../../d3/shadowMap/ShadowCasterPass";
import { LayaGL } from "../../../layagl/LayaGL";
import { Vector4 } from "../../../maths/Vector4";
import { Viewport } from "../../../maths/Viewport";
import { RenderClearFlag } from "../../../RenderEngine/RenderEnum/RenderClearFlag";
import { RenderTargetFormat } from "../../../RenderEngine/RenderEnum/RenderTargetFormat";
import { DepthTextureMode, RenderTexture } from "../../../resource/RenderTexture";
import { Texture2D } from "../../../resource/Texture2D";
import { Stat } from "../../../utils/Stat";
import { IRender3DProcess, IRenderContext3D } from "../../DriverDesign/3DRenderPass/I3DRenderPass";
import { ISceneRenderManager } from "../../DriverDesign/3DRenderPass/ISceneRenderManager";
import type { DecalManagerImpl } from "../../RenderModuleData/Shared/3D/DecalManagerImpl";
import { DecalRenderPass } from "../../RenderModuleData/Shared/3D/DecalRenderPass";
import { LayaXCameraNodeData } from "../RenderModuleData/LayaXCameraNodeData";
import { LayaXDirectLight } from "../RenderModuleData/LayaXDirectLight";
import { LayaXSpotLight } from "../RenderModuleData/LayaXSpotLight";
import { LayaXReflectionProbe } from "../RenderModuleData/LayaXReflectionProbe";
import { LayaXVolumetricGI } from "../RenderModuleData/LayaXVolumetricGI";
import { LayaXForwardAddRP } from "./LayaXForwardAddRP";

const viewport = new Viewport(0, 0, 0, 0);
const offsetScale = new Vector4();

export class LayaXRender3DProcess implements IRender3DProcess {
    private _nativeObj: any;

    private _renderPass: LayaXForwardAddRP = new LayaXForwardAddRP();
    private _decalRenderPass: DecalRenderPass;
    private _blitOpaqueBuffer: CommandBuffer;

    protected _defaultDepthTex: RenderTexture;
    protected _defaultShadowMap: RenderTexture;

    constructor() {
        this._nativeObj = new (window as any).conchLayaXRT3DRenderProcess();
        this._defaultDepthTex = RenderTexture.createFromPool(1, 1, RenderTargetFormat.DEPTH_32, RenderTargetFormat.None, false, 1);
        this._defaultShadowMap = ShadowUtils.getTemporaryShadowTexture(1, 1, ShadowMapFormat.bit16);
        this._nativeObj.setDefaultShadowMap((this._defaultShadowMap._renderTarget as any)._nativeObj);
        let shadowMap = LayaGL.renderDeviceFactory.createGlobalUniformMap("Shadow");
        shadowMap.setDefaultTextureData(ShadowCasterPass.SHADOW_MAP, this._defaultShadowMap);
        shadowMap.setDefaultTextureData(ShadowCasterPass.SHADOW_SPOTMAP, this._defaultShadowMap);
    }

    private _render3DManager: ISceneRenderManager;
    public get render3DManager(): ISceneRenderManager {
        return this._render3DManager;
    }
    public set render3DManager(value: ISceneRenderManager) {
        this._render3DManager = value;
        this._nativeObj.renderManager = (value as any)._nativeObj;
    }

    destroy(): void {
        this._blitOpaqueBuffer?.clear();
        this._decalRenderPass?.destroy();
        this._decalRenderPass = null;
        this._renderPass = null;
    }

    initRenderpass(camera: Camera, context: IRenderContext3D) {
        // Sync camera projection params (fov/near/far/aspect) to C++ ECS for culling
        (<LayaXCameraNodeData>camera._renderDataModule).syncProjection();

        let renderpass = this._renderPass.mainRenderpass;
        let renderRT = camera._getRenderTexture();
        // clear
        let clearConst = 0;
        let clearFlag = camera.clearFlag;

        if (clearFlag == CameraClearFlags.Sky && !camera.scene.skyRenderer._isAvailable()) {
            clearFlag = CameraClearFlags.SolidColor;
        }

        let hasStencil = renderRT.depthStencilFormat == RenderTargetFormat.DEPTHSTENCIL_24_8;
        let stencilFlag = hasStencil ? RenderClearFlag.Stencil : 0;

        switch (clearFlag) {
            case CameraClearFlags.DepthOnly:
            case CameraClearFlags.Sky:
                clearConst = RenderClearFlag.Depth | stencilFlag;
                break;
            case CameraClearFlags.Nothing:
                clearConst = 0;
                break;
            case CameraClearFlags.ColorOnly:
                clearConst = RenderClearFlag.Color;
                break;
            case CameraClearFlags.SolidColor:
            default:
                clearConst = RenderClearFlag.Color | RenderClearFlag.Depth | stencilFlag;
                break;
        }

        let clearValue = camera._linearClearColor;
        clearValue = renderRT.gammaCorrection != 1 ? camera.clearColor : camera._linearClearColor;

        renderpass.camera = <LayaXCameraNodeData>camera._renderDataModule;

        renderpass.destTarget = renderRT._getRenderTarget(!!camera.effectiveOpaqueMRT);
        renderpass.clearFlag = clearConst;
        renderpass.clearColor = clearValue;
        renderpass.opaqueMRTTarget = camera.effectiveOpaqueMRT ? renderRT._getRenderTarget() : null;
        renderpass.opaqueMRTClearColors = camera._getOpaqueMRTClearColors(
            (clearConst & RenderClearFlag.Color) ? clearValue : null);

        let needInternalRT = camera._needInternalRenderTexture();

        renderpass.setCameraCullInfo(camera, this.render3DManager);

        if (needInternalRT) {
            viewport.set(0, 0, renderRT.width, renderRT.height);
        }
        else {
            camera.viewport.cloneTo(viewport);
        }

        renderpass.setViewPort(viewport);
        let scissor = Vector4.TEMP;
        scissor.setValue(viewport.x, viewport.y, viewport.width, viewport.height);
        renderpass.setScissor(scissor);

        renderpass.enableOpaque = Stat.enableOpaque;
        renderpass.enableTransparent = Stat.enableTransparent;
        renderpass.enableCMD = Stat.enableCameraCMD;
        renderpass.setBeforeForwardCmds(this._getCameraCommands(camera, CameraEventFlags.BeforeForwardOpaque));
        renderpass.setBeforeSkyboxCmds(this._getCameraCommands(camera, CameraEventFlags.BeforeSkyBox));
        let beforeTransparent = camera._cameraEventCommandBuffer[CameraEventFlags.BeforeTransparent];
        this._blitOpaqueBuffer?.clear();
        if (camera.opaquePass && camera._opaqueTexture) {
            const blit = this._blitOpaqueBuffer || (this._blitOpaqueBuffer = new CommandBuffer());
            const cameraData = context.cameraData;
            // The camera bind group must not sample the destination while the blit writes it.
            blit.setShaderDataTexture(cameraData, BaseCamera.OPAQUETEXTURE, Texture2D.blackTexture);
            blit.blitScreenQuad(renderRT, camera._opaqueTexture);
            blit.setShaderDataTexture(cameraData, BaseCamera.OPAQUETEXTURE, cameraData.getTexture(BaseCamera.OPAQUETEXTURE));
            beforeTransparent = [blit, ...(beforeTransparent || [])];
        }
        renderpass.setBeforeTransparentCmds(beforeTransparent);

        // Skybox render node
        if (clearFlag == CameraClearFlags.Sky) {
            renderpass.setSkyRenderNode(camera.scene.skyRenderer._baseRenderNode);
        } else {
            renderpass.setSkyRenderNode(null);
        }
        this._renderPass.setBeforeImageEffect(camera._cameraEventCommandBuffer[CameraEventFlags.BeforeImageEffect]);
        this._renderPass.setAfterEventCmd(camera._cameraEventCommandBuffer[CameraEventFlags.AfterEveryThing]);

        renderpass.pipelineMode = RenderContext3D._instance.configPipeLineMode;

        let enableShadow = Scene3D._updateMark % camera.scene._ShadowMapupdateFrequency == 0 && Stat.enableShadow;
        this._renderPass.shadowCastPass = enableShadow;
        (window as any).conchLayaXRT3DRenderProcess._addPreDrawUniformMap("Scene3D", (context as any)._nativeObj);
        (window as any).conchLayaXRT3DRenderProcess._addPreDrawUniformMap("Global", (context as any)._nativeObj);
        context.preDrawUniformMaps = context.preDrawUniformMaps;
        if (enableShadow) {
            // direction light shadow
            let mainDirectionLight = camera.scene._mainDirectionLight;
            let needDirectionShadow = mainDirectionLight && mainDirectionLight.shadowMode != ShadowMode.None;

            this._renderPass.enableDirectLightShadow = needDirectionShadow;
            if (needDirectionShadow) {
                let dirLight = <LayaXDirectLight>mainDirectionLight._dataModule;
                let camData = <LayaXCameraNodeData>camera._renderDataModule;
                dirLight.syncShadow();
                this._renderPass.dirShadowRenderPass.setRPData(dirLight, camData, context);
                this._renderPass.dirShadowRenderPass.setCameraCullInfo(this._render3DManager);
            }

            // spot light shadow
            let mainSpotLight = camera.scene._mainSpotLight;
            let needSpotShadow = mainSpotLight && mainSpotLight.shadowMode != ShadowMode.None;
            this._renderPass.enableSpotLightShadowPass = needSpotShadow;
            if (needSpotShadow) {
                let spotLight = <LayaXSpotLight>mainSpotLight._dataModule;
                spotLight.syncShadow();
                this._renderPass.spotShadowRenderPass.setRPData(spotLight, context);
                this._renderPass.spotShadowRenderPass.setCameraCullInfo(this.render3DManager);
            }
            if (needDirectionShadow || needSpotShadow) {
                (window as any).conchLayaXRT3DRenderProcess._addPreDrawUniformMap("Shadow", (context as any)._nativeObj);
            }
        } else {
            (window as any).conchLayaXRT3DRenderProcess._removePreDrawUniformMap("Shadow", (context as any)._nativeObj);
        }
        context.preDrawUniformMaps = context.preDrawUniformMaps;

        if (Stat.enablePostprocess && camera.postProcess && camera.postProcess.enable && camera.postProcess.effects.length > 0) {
            this._renderPass.enablePostProcess = camera.postProcess.enable;
            camera.postProcess._render(camera);
            this._renderPass.postProcess = camera.postProcess._context.command;
        } else {
            this._renderPass.enablePostProcess = false;
        }

        this._renderPass.finalize.clear();
        this._renderPass.finalize._camera = camera;
        if (!this._renderPass.enablePostProcess && needInternalRT && camera._offScreenRenderTexture) {
            let dst = camera._offScreenRenderTexture;
            if (LayaGL.renderEngine._screenInvertY) {
                offsetScale.setValue(camera.normalizedViewport.x, camera.normalizedViewport.y, renderRT.width / dst.width, renderRT.height / dst.height);
            } else {
                offsetScale.setValue(camera.normalizedViewport.x, 1.0 - camera.normalizedViewport.y, renderRT.width / dst.width, -renderRT.height / dst.height);
            }
            this._renderPass.finalize.blitScreenQuad(renderRT, camera._offScreenRenderTexture, offsetScale);
        }
        this._renderPass.finalize = this._renderPass.finalize; // update
    }

    private _getCameraCommands(camera: Camera, event: CameraEventFlags): CommandBuffer[] {
        const commands = camera._cameraEventCommandBuffer[event];
        const decal = this._decalRenderPass?.getCommands(event);
        return decal ? [decal, ...(commands || [])] : commands;
    }

    renderDepth(camera: Camera) {
        this._renderPass.mainRenderpass.depthTarget = null;
        this._renderPass.mainRenderpass.depthNormalTarget = null;
        let depthMode = camera.depthTextureMode;
        const decalPrepass = this._decalRenderPass?.requiresDepthPrepass;
        if (decalPrepass) depthMode |= DepthTextureMode.Depth;
        if (camera.postProcess && camera.postProcess.enable) {
            depthMode |= camera.postProcess.cameraDepthTextureMode;
        }
        if ((depthMode & DepthTextureMode.Depth) != 0) {
            Camera.depthPass.getTarget(camera, DepthTextureMode.Depth, camera.depthTextureFormat, !decalPrepass);
            const useCachedDepth = camera.canblitDepth && camera.depthTexture === camera._cacheDepthTexture.depthStencilTexture;
            if (useCachedDepth)
                depthMode &= ~DepthTextureMode.Depth;
            else
                this._renderPass.mainRenderpass.depthTarget = (<RenderTexture>camera.depthTexture)._getRenderTarget();
            Camera.depthPass._setupDepthModeShaderValue(DepthTextureMode.Depth, camera);
        }
        if ((depthMode & DepthTextureMode.DepthNormals) != 0) {
            Camera.depthPass.getTarget(camera, DepthTextureMode.DepthNormals, camera.depthTextureFormat);
            this._renderPass.mainRenderpass.depthNormalTarget = (<RenderTexture>camera.depthNormalTexture)._renderTarget;
            camera._shaderValues.setTexture(DepthPass.DEPTHNORMALSTEXTURE, camera.depthNormalTexture);
            Camera.depthPass._setupDepthModeShaderValue(DepthTextureMode.DepthNormals, camera);
        }
        this._renderPass.mainRenderpass.depthTextureMode = depthMode;
    }

    fowardRender(context: IRenderContext3D, camera: Camera): void {
        // 帧渲染前统一 flush 本帧变化的 probe 数据到 ShaderData
        LayaXRender3DProcess._flushDirtyProbes();

        Camera.depthPass.cleanUp(camera);
        if (!this._decalRenderPass && camera.decalMode !== DecalMode.Off)
            this._decalRenderPass = new DecalRenderPass(camera);
        this._decalRenderPass?.collect(RenderContext3D._instance.scene?.sceneRenderableManager._decalManager as DecalManagerImpl);
        context.cameraData.setTexture(DepthPass.DEPTHTEXTURE, this._defaultDepthTex);
        this.renderDepth(camera);
        this._decalRenderPass?.prepare(this._renderPass.mainRenderpass.depthTarget ? camera.depthTexture : null);
        try {
            this.initRenderpass(camera, context);
            this.renderFowarAddCameraPass(context, this._renderPass);
        } finally {
            this._renderPass.mainRenderpass.opaqueMRTTarget = null;
            this._renderPass.mainRenderpass.opaqueMRTClearColors = null;
        }
    }

    /** @internal Bridge3DRenderProcess 也需在 fowardRender 开头调用，把 dirty ReflectionProbe/VolumetricGI 数据 flush 到 ShaderData */
    static _flushDirtyProbes(): void {
        // ReflectionProbe
        let rpDirty = LayaXReflectionProbe._dirtySet;
        if (rpDirty.size > 0) {
            rpDirty.forEach(probe => probe.applyRenderData());
            rpDirty.clear();
        }
        // VolumetricGI
        let giDirty = LayaXVolumetricGI._dirtySet;
        if (giDirty.size > 0) {
            giDirty.forEach(gi => gi.applyRenderData());
            giDirty.clear();
        }
    }

    renderFowarAddCameraPass(context: IRenderContext3D, renderpass: LayaXForwardAddRP): void {
        this._nativeObj.renderForwardAddCameraPass((context as any)._nativeObj, renderpass._nativeObj);
    }
}
