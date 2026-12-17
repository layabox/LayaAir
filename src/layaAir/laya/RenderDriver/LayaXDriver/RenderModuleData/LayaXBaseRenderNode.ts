import { IrradianceMode } from "../../../d3/core/render/BaseRender";
import { RenderContext3D } from "../../../d3/core/render/RenderContext3D";
import { RenderableSprite3D } from "../../../d3/core/RenderableSprite3D";
import { Bounds } from "../../../d3/math/Bounds";
import { Vector2 } from "../../../maths/Vector2";
import { Vector4 } from "../../../maths/Vector4";
import { Material } from "../../../resource/Material";
import { IRenderElement3D } from "../../DriverDesign/3DRenderPass/I3DRenderPass";
import { ShaderData } from "../../DriverDesign/RenderDevice/ShaderData";
import { BaseRenderType, ENodeCustomData, IBaseRenderNode } from "../../RenderModuleData/Design/3D/I3DRenderModuleData";
import { LayaXTransform3D } from "./LayaXTransform3D";
import { LayaXLightmapData } from "./LayaXLightmapData";
import { LayaXReflectionProbe } from "./LayaXReflectionProbe";
import { LayaXVolumetricGI } from "./LayaXVolumetricGI";

/**
 * LayaX BaseRenderNode bridge.
 *
 * Implements `IBaseRenderNode` by delegating all property access to the native
 * `conchLayaXBaseRenderNode` object.  Rendering is driven by the C++ side;
 * this class is a thin data-bridge.
 */
export class LayaXBaseRenderNode implements IBaseRenderNode {

    /** @internal */
    _nativeObj: any;

    private _readbackFlags: Uint32Array | null = null;

    /** @internal */
    renderelements: IRenderElement3D[];

    /** @internal */
    _defaultBaseGeometryBounds: Bounds;

    // ------------------------------------------------------------------
    // Transform
    // ------------------------------------------------------------------

    private _transform: LayaXTransform3D;
    public get transform(): LayaXTransform3D { return this._transform; }
    public set transform(value: LayaXTransform3D) {
        // frontFace / invertFrontFace 由 C++ 在写 WorldMat 时自算（对齐 RT），不再从 JS 推送。
        this._nativeObj.setTransform(value ? value._nativeObj : null);
        this._transform = value;
    }

    // ------------------------------------------------------------------
    // Simple numeric / boolean delegates
    // ------------------------------------------------------------------

    public get distanceForSort(): number { return this._nativeObj.distanceForSort; }
    public set distanceForSort(value: number) { this._nativeObj.distanceForSort = value; }

    public get renderOrder(): number { return this._nativeObj.renderOrder; }
    public set renderOrder(value: number) { this._nativeObj.renderOrder = value; }

    public get sortingFudge(): number { return this._nativeObj.sortingFudge; }
    public set sortingFudge(value: number) { this._nativeObj.sortingFudge = value; }

    public get castShadow(): boolean { return this._nativeObj.castShadow; }
    public set castShadow(value: boolean) { this._nativeObj.castShadow = value; }

    // invertFrontFace / worldParams.x 由 C++ 自算，不再提供 JS setter。

    public get receiveShadow(): boolean { return this._nativeObj.receiveShadow; }
    public set receiveShadow(value: boolean) { this._nativeObj.receiveShadow = value; }

    public get enable(): boolean { return this._nativeObj.enable; }
    public set enable(value: boolean) { this._nativeObj.enable = value; }

    public get renderbitFlag(): number { return this._readbackFlags ? this._readbackFlags[0] : this._nativeObj.renderbitFlag; }
    public set renderbitFlag(value: number) { this._nativeObj.renderbitFlag = value; }

    public get visibalRangeBit(): number { return this._nativeObj.visibalRangeBit; }
    public set visibalRangeBit(value: number) { this._nativeObj.visibalRangeBit = value; }

    public get visibalMin(): number { return this._nativeObj.visibalMin; }
    public set visibalMin(value: number) { this._nativeObj.visibalMin = value; }

    public get visibalMax(): number { return this._nativeObj.visibalMax; }
    public set visibalMax(value: number) { this._nativeObj.visibalMax = value; }

    public get layer(): number { return this._nativeObj.layer; }
    public set layer(value: number) { this._nativeObj.layer = value; }

    public get renderNodeType(): number { return this._nativeObj.renderNodeType; }
    public set renderNodeType(value: number) { this._nativeObj.renderNodeType = value; }

    // LayaX：culling / AABB 在 C++ 侧自走 transform 同步那一套，native 不消费此 boundsChange flag
    // （与 ismoved 同理）。骨骼动画每帧由 AnimatorApplier 改写 rootBone local TRS、派发
    // TRANSFORM_CHANGED，驱动 BaseRender._onWorldMatNeedChange 每帧 `boundsChange = true`——
    // 若此处写 native 就是每帧每对象一次纯冗余 FFI（被误判成"对象移动"）。改为纯 TS 字段后该 setter
    // 零跨界；native _calculateBoundingBox 仅在 JS 端真正读 bounds 时按需触发一次（见 bounds getter）。
    private _boundsChange: boolean = false;
    public get boundsChange(): boolean { return this._boundsChange; }
    public set boundsChange(value: boolean) { this._boundsChange = value; }

    public get staticMask(): number { return this._nativeObj.staticMask; }
    public set staticMask(value: number) { this._nativeObj.staticMask = value; }

    public get lightmapIndex(): number { return this._nativeObj.lightmapIndex; }
    public set lightmapIndex(value: number) { this._nativeObj.lightmapIndex = value; }

    private _reflectionMode: number = 0;
    public get reflectionMode(): number { return this._reflectionMode; }
    public set reflectionMode(value: number) {
        if (this._reflectionMode === value)
            return;
        this._reflectionMode = value;
        this._nativeObj.reflectionMode = value;
    }

    public get lightProbUpdateMark(): number { return this._nativeObj.lightProbUpdateMark; }
    public set lightProbUpdateMark(value: number) { this._nativeObj.lightProbUpdateMark = value; }

    public get perCameraUpdate(): boolean { return this._readbackFlags ? this._readbackFlags[1] !== 0 : this._nativeObj.perCameraUpdate; }
    public set perCameraUpdate(value: boolean) { this._nativeObj.perCameraUpdate = value; }

    // ------------------------------------------------------------------
    // Bounds
    // ------------------------------------------------------------------

    private _bounds: Bounds;
    public get bounds(): Bounds {
        if (this.boundsChange) {
            // 已退订 native 回调的 renderer（bounds 下沉 ECS）直接走本地 JS 计算，
            // 避免 C++ fallback 用 base×worldMat 覆盖（UI3D 自维护矩阵等场景会算错）
            if (this._nativeBoundsCallbackDisabled && this._caculateBoundingBoxbindFun)
                this._caculateBoundingBoxbindFun();
            else
                this._nativeObj._calculateBoundingBox();
            this.boundsChange = false;
        }
        return this._bounds as Bounds;
    }
    public set bounds(value: Bounds) {
        this._bounds = value;
        // The module factory supplies LayaXBounds through Bounds._imp.
        this._nativeObj._bounds = (value._imp as any)._nativeObj;
    }

    private _baseGeometryBounds: Bounds;
    public get baseGeometryBounds(): Bounds { return this._baseGeometryBounds; }
    public set baseGeometryBounds(value: Bounds) {
        // Clearing customBounds must also replace the copy held by the native culler.
        if (!value && this.renderNodeType === BaseRenderType.ParticleRender)
            value = this._defaultBaseGeometryBounds;
        this._baseGeometryBounds = value;
        value && this._nativeObj.setBaseGeometryBounds((value._imp as any)._nativeObj);
    }

    // ------------------------------------------------------------------
    // Bounds 下沉 ECS（模式 + 世界空间 pad），见 IBaseRenderNode 可选接口
    // ------------------------------------------------------------------

    // Match GLES particle culling. Shuriken checks this optional hook before
    // publishing simulation bounds. Keep the local origin or explicit customBounds.
    get setBoundsMode(): ((mode: number) => void) | undefined {
        return this.renderNodeType === BaseRenderType.ParticleRender ? undefined : this._setBoundsMode;
    }

    private _setBoundsMode(mode: number): void {
        this._nativeObj.setBoundsMode(mode);
    }

    setBoundsWorldPad(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): void {
        this._nativeObj.setBoundsWorldPad(minX, minY, minZ, maxX, maxY, maxZ);
    }

    setWorldBounds(minX: number, minY: number, minZ: number, maxX: number, maxY: number, maxZ: number): void {
        this._nativeObj.setWorldBounds(minX, minY, minZ, maxX, maxY, maxZ);
    }

    private _nativeBoundsCallbackDisabled: boolean = false;
    disableNativeBoundsCallback(): void {
        this._nativeBoundsCallbackDisabled = true;
        this._nativeObj.disableNativeBoundsCallback();
    }

    // ------------------------------------------------------------------
    // ShaderData
    // ------------------------------------------------------------------

    private _shaderData: ShaderData;
    public get shaderData(): ShaderData { return this._shaderData; }
    public set shaderData(value: ShaderData) {
        this._shaderData = value;
        this._nativeObj.setShaderData(value ? (value as any)._nativeObj : null);
    }

    private _additionShaderData: Map<string, ShaderData> = new Map();
    public get additionShaderData(): Map<string, ShaderData> { return this._additionShaderData; }
    public set additionShaderData(value: Map<string, ShaderData>) {
        this._additionShaderData = value;
        const node = this._nativeObj;
        // The Map is mutable. Always submit its current contents for comparison
        // with the live render node, even if the Map itself was reused.
        if (node.setAdditionalData) {
            if (value.size === 1 && node.setSingleAdditionalData) {
                for (const [name, data] of value) {
                    node.setSingleAdditionalData(name, (data as any)._nativeObj);
                }
                return;
            }
            const names: string[] = [];
            const blocks: any[] = [];
            for (const [name, data] of value) {
                names.push(name);
                blocks.push((data as any)._nativeObj);
            }
            node.setAdditionalData(names, blocks);
            return;
        }
        // Compatibility with runtimes predating bulk replacement.
        node.clearAdditionalMap();
        for (const [name, data] of value) {
            node.addOneAddiionalData(name, (data as any)._nativeObj);
        }
    }

    // ------------------------------------------------------------------
    // Lightmap / Probes
    // ------------------------------------------------------------------

    lightmapScaleOffset: Vector4 = new Vector4(1, 1, 0, 0);
    lightmapDirtyFlag: number = -1;

    private _lightmap: LayaXLightmapData;
    public get lightmap(): LayaXLightmapData { return this._lightmap; }
    public set lightmap(value: LayaXLightmapData) {
        this._lightmap = value;
        this._nativeObj.setLightmap(value ? value._nativeObj : null);
    }

    private _probeReflection: LayaXReflectionProbe;
    public get probeReflection(): LayaXReflectionProbe { return this._probeReflection; }
    public set probeReflection(value: LayaXReflectionProbe) {
        this._probeReflection = value;
        this._nativeObj.setProbeReflection(value ? value._nativeObj : null);
    }

    private _volumetricGI: LayaXVolumetricGI;
    public get volumetricGI(): LayaXVolumetricGI { return this._volumetricGI; }
    public set volumetricGI(value: LayaXVolumetricGI) {
        this._volumetricGI = value;
        this._nativeObj.setVolumetricGI(value ? value._nativeObj : null);
    }

    private _irradientMode: IrradianceMode;
    public get irradientMode(): IrradianceMode { return this._irradientMode; }
    public set irradientMode(value: IrradianceMode) {
        this._irradientMode = value;
        this._nativeObj.irradianceMode = value;
    }

    // ------------------------------------------------------------------
    // ismoved
    // ------------------------------------------------------------------

    private _ismoved: Vector2 = new Vector2();
    public get ismoved(): Vector2 {
        return this._ismoved;
    }
    public set ismoved(value: Vector2) {
        this._ismoved.setValue(value.x, value.y);
    }

    // ------------------------------------------------------------------
    // Callbacks
    // ------------------------------------------------------------------

    private _caculateBoundingBoxbindFun: any;
    private _renderUpdatePrebindFun: any;
    private _renderUpdatePreOwner: any;
    private _renderUpdatePreFunction: any;

    set_renderUpdatePreCall(call: any, fun: any): void {
        this._renderUpdatePreOwner = call;
        this._renderUpdatePreFunction = fun;
        this._renderUpdatePrebindFun = fun.bind(call, RenderContext3D._instance._contextOBJ);
        this._nativeObj.setRenderUpdatePre(this._renderUpdatePrebindFun);
    }

    isRenderUpdatePreCall(call: any, fun: any): boolean {
        return this._renderUpdatePreOwner === call && this._renderUpdatePreFunction === fun;
    }

    set_caculateBoundingBox(call: any, fun: any): void {
        this._caculateBoundingBoxbindFun = fun.bind(call);
        this._nativeObj.setCalculateBoundingBox(this._caculateBoundingBoxbindFun);
    }

    // ------------------------------------------------------------------
    // Lifecycle
    // ------------------------------------------------------------------

    protected _getNativeObj(): void {
        this._nativeObj = new (window as any).conchLayaXBaseRenderNode();
    }

    constructor() {
        this._getNativeObj();
        if (this._nativeObj.bindReadbackFlags) {
            const flags = new Uint32Array(2);
            if (this._nativeObj.bindReadbackFlags(flags.buffer)) this._readbackFlags = flags;
        }
        this._defaultBaseGeometryBounds = new Bounds();
        this.baseGeometryBounds = this._defaultBaseGeometryBounds;
        this.renderelements = [];
        this._nativeObj.worldParams = this._worldParams;
    }

    // ------------------------------------------------------------------
    // Custom data
    // ------------------------------------------------------------------

    private _worldParams: Vector4 = new Vector4(1, 0, 0, 0);
    setNodeCustomData(dataSlot: ENodeCustomData, data: number): void {
        switch (dataSlot) {
            case 0:
                this._worldParams.y = data;
                break;
            case 1:
                this._worldParams.z = data;
                break;
            case 2:
                this._worldParams.w = data;
                break;
        }
        this._nativeObj.worldParams = this._worldParams;
    }

    // ------------------------------------------------------------------
    // Render elements
    // ------------------------------------------------------------------

    setRenderelements(value: IRenderElement3D[]): void {
        // The C++ bridge extracts persistent render-element handles from these native wrappers.
        let tempArray: any[] = [];
        this.renderelements.length = 0;
        for (let i = 0; i < value.length; i++) {
            this.renderelements.push(value[i]);
            value[i].owner = this;
            value[i].sortIndex = i;
            tempArray.push((value[i] as any)._nativeObj);
        }
        this._nativeObj.setRenderElements(tempArray);
    }

    setLightmapScaleOffset(value: Vector4): void {
        value && value.cloneTo(this.lightmapScaleOffset);
        this._nativeObj.setLightmapScaleOffset(value);
        if (this._shaderData) {
            this._shaderData.setVector(RenderableSprite3D.LIGHTMAPSCALEOFFSET, this.lightmapScaleOffset);
        }
    }

    /**
     * @internal
     * 将 lightmap 纹理和 define 设置到 per-object shaderData 上，
     * C++ 侧通过 ShaderDataBlock 自动拾取。
     */
    _applyLightMapParams(): void {
        let shaderValues = this._shaderData;
        if (!shaderValues) return;
        if (this._lightmap && this._lightmap.lightmapColor) {
            let lightMap = this._lightmap;
            shaderValues.setVector(RenderableSprite3D.LIGHTMAPSCALEOFFSET, this.lightmapScaleOffset);
            // LayaX: lightmapColor/Direction 是 InternalTexture（TS 包装器），
            // _setInternalTexture 需要 native 对象，通过 _nativeObj 提取
            shaderValues._setInternalTexture(RenderableSprite3D.LIGHTMAP, (lightMap.lightmapColor as any)._nativeObj);
            shaderValues.addDefine(RenderableSprite3D.SAHDERDEFINE_LIGHTMAP);
            if (lightMap.lightmapDirection) {
                shaderValues._setInternalTexture(RenderableSprite3D.LIGHTMAP_DIRECTION, (lightMap.lightmapDirection as any)._nativeObj);
                shaderValues.addDefine(RenderableSprite3D.SHADERDEFINE_LIGHTMAP_DIRECTIONAL);
            } else {
                shaderValues.removeDefine(RenderableSprite3D.SHADERDEFINE_LIGHTMAP_DIRECTIONAL);
            }
        } else {
            shaderValues.removeDefine(RenderableSprite3D.SAHDERDEFINE_LIGHTMAP);
            shaderValues.removeDefine(RenderableSprite3D.SHADERDEFINE_LIGHTMAP_DIRECTIONAL);
        }
    }

    setCommonUniformMap(value: string[]): void {
        this._nativeObj.setCommonUniformMap(value);
    }

    setOneMaterial(index: number, mat: Material): void {
        if (!this.renderelements[index])
            return;
        this.renderelements[index].materialShaderData = mat.shaderData;
        this.renderelements[index].materialRenderQueue = mat.renderQueue;
        this.renderelements[index].subShader = mat.shader.getSubShaderAt(0);
    }

    _applyLightProb(): void {
        // LayaX: 由 LayaXProbeApplyHelper.flushDirty() 在帧渲染前统一处理
    }

    _applyReflection(): void {
        // LayaX: 由 LayaXProbeApplyHelper.flushDirty() 在帧渲染前统一处理
    }

    destroy(): void {
        this._nativeObj.destroy();
        for (let i = 0, n = this.renderelements.length; i < n; i++) {
            this.renderelements[i].destroy();
        }
        this.renderelements.length = 0;
        this._baseGeometryBounds = null;
        this.transform = null;
        this._shaderData && this._shaderData.destroy();
    }
}
