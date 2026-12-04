import { Config } from "../../../../Config";
import { BufferTargetType, BufferUsage } from "../../../RenderEngine/RenderEnum/BufferTargetType";
import { DrawType } from "../../../RenderEngine/RenderEnum/DrawType";
import { MeshTopology } from "../../../RenderEngine/RenderEnum/RenderPologyMode";
import { ShaderPass } from "../../../RenderEngine/RenderShader/ShaderPass";
import { ShaderProcessInfo } from "../../../webgl/utils/ShaderCompileDefineBase";
import { IBufferState } from "../../DriverDesign/RenderDevice/IBufferState";
import { IIndexBuffer } from "../../DriverDesign/RenderDevice/IIndexBuffer";
import { IRenderDeviceFactory } from "../../DriverDesign/RenderDevice/IRenderDeviceFactory";
import { IRenderGeometryElement } from "../../DriverDesign/RenderDevice/IRenderGeometryElement";
import { IShaderInstance } from "../../DriverDesign/RenderDevice/IShaderInstance";
import { IVertexBuffer } from "../../DriverDesign/RenderDevice/IVertexBuffer";
import { GLESShaderInstance } from "./GLESShaderInstance";
import { GLESBufferState } from "./GLESBufferState";
import { GLESIndexBuffer } from "./GLESIndexBuffer";
import { GLESRenderGeometryElement } from "./GLESRenderGeometryElement";
import { GLESVertexBuffer } from "./GLESVertexBuffer";
import { Resource } from "../../../resource/Resource";
import { ShaderData } from "../../DriverDesign/RenderDevice/ShaderData";
import { GLESShaderData } from "./GLESShaderData";
import { GLESCommandUniformMap } from "./GLESCommandUniformMap";
import { Laya } from "../../../../Laya";
import { LayaGL } from "../../../layagl/LayaGL";
import { GLESEngine, GLESMode } from "./GLESEngine";
import { VertexMesh } from "../../../RenderEngine/RenderShader/VertexMesh";
import { VertexDeclaration } from "../../../RenderEngine/VertexDeclaration";
import { HTMLCanvas } from "../../../resource/HTMLCanvas";
import { Shader3D } from "../../../RenderEngine/RenderShader/Shader3D";
import { ShaderVariantCollection } from "../../../RenderEngine/RenderShader/ShaderVariantCollection";
import { RTStatisContext } from "../../RenderModuleData/RuntimeModuleData/RTStatisticContext";
import { ComputeShaderProcessInfo } from "../../DriverDesign/RenderDevice/ComputeShader/IComputeShader";
import { GLESComputeShaderInstance } from "./compute/GLESComputeShaderInstance";
import { GLESDeviceBuffer } from "./compute/GLESDeviceBuffer";
import { EDeviceBufferUsage, IDeviceBuffer } from "../../DriverDesign/RenderDevice/IDeviceBuffer";
import { GLESComputeContext } from "./compute/GLESComputeContext";
import { GLESGeometryUpdateBatch } from "./GLESGeometryUpdateBatch";

export class GLESRenderDeviceFactory implements IRenderDeviceFactory {
    beginGeometryUpdateBatch(): (() => void) | null { return GLESGeometryUpdateBatch.begin(); }
    getGeometryUpdateBatchDiagnostics() { return { ...GLESGeometryUpdateBatch.diagnostics }; }
    completeCameraRenderUpdateBatch(nodes: readonly any[], cameraMask: number): boolean {
        return GLESGeometryUpdateBatch.completeCameraRenderUpdateBatch(nodes, cameraMask);
    }
    createShaderData(ownerResource: Resource): ShaderData {
        return new GLESShaderData(ownerResource);
    }
    private globalBlockMap: any = {};
    createGlobalUniformMap(blockName: string): GLESCommandUniformMap {
        let comMap = this.globalBlockMap[blockName];
        if (!comMap)
            comMap = this.globalBlockMap[blockName] = new GLESCommandUniformMap(blockName);;
        return comMap;
    }
    createShaderInstance(shaderProcessInfo: ShaderProcessInfo, shaderPass: ShaderPass): IShaderInstance {
        let shaderIns = new GLESShaderInstance();
        shaderIns._create(shaderProcessInfo, shaderPass);
        if (Shader3D.debugMode) {
            let defineString = shaderProcessInfo.defineString;

            let is2D = shaderProcessInfo.is2D;

            ShaderVariantCollection.active.add(shaderPass, defineString, is2D);
        }
        return shaderIns;
    }
    createIndexBuffer(bufferUsage: BufferUsage): IIndexBuffer {
        return new GLESIndexBuffer(BufferTargetType.ELEMENT_ARRAY_BUFFER, bufferUsage);
    }
    createVertexBuffer(bufferUsageType: BufferUsage): IVertexBuffer {
        return new GLESVertexBuffer(BufferTargetType.ARRAY_BUFFER, bufferUsageType);
    }
    createBufferState(): IBufferState {
        return new GLESBufferState();
    }
    createRenderGeometryElement(mode: MeshTopology, drawType: DrawType): IRenderGeometryElement {
        return new GLESRenderGeometryElement(mode, drawType);
    }
    createComputeContext(): GLESComputeContext {
        return new GLESComputeContext();
    }

    createComputeShader(info: ComputeShaderProcessInfo): GLESComputeShaderInstance {
        let shader = new GLESComputeShaderInstance(info.name);
        shader.compile(info);
        return shader;
    }
    createDeviceBuffer(type: EDeviceBufferUsage): IDeviceBuffer {
        return new GLESDeviceBuffer(type);
    }
    createDeviceVertexBuffer(type: EDeviceBufferUsage): IVertexBuffer {
        return new GLESVertexBuffer(BufferTargetType.ARRAY_BUFFER, BufferUsage.Dynamic, new GLESDeviceBuffer(type));
    }
    createEngine(config: Config, canvas: HTMLCanvas): Promise<void> {
        let engine: GLESEngine;
        let glConfig: any = { stencil: Config.isStencil, alpha: Config.isAlpha, antialias: Config.isAntialias, premultipliedAlpha: Config.premultipliedAlpha, preserveDrawingBuffer: Config.preserveDrawingBuffer, depth: Config.isDepth, failIfMajorPerformanceCaveat: Config.isfailIfMajorPerformanceCaveat, powerPreference: Config.powerPreference };

        //TODO  other engine
        const webglMode: GLESMode = Config.useWebGL2 ? GLESMode.Auto : GLESMode.WebGL1;
        engine = new GLESEngine(glConfig, webglMode);
        engine.initRenderEngine(canvas.source);

        new LayaGL();

        LayaGL.renderEngine = engine;
        LayaGL.textureContext = engine.getTextureContext();


        Laya.addAfterInitCallback(this.afterInit)
        return Promise.resolve();
    }

    afterInit(): void {
        GLESRenderDeviceFactory._setVertexDec(VertexMesh.instanceWorldMatrixDeclaration, "instanceWorldMatrixDeclaration");
        GLESRenderDeviceFactory._setVertexDec(VertexMesh.instanceLightMapScaleOffsetDeclaration, "instanceLightMapScaleOffsetDeclaration");
        GLESRenderDeviceFactory._setVertexDec(VertexMesh.instanceSimpleAnimatorDeclaration, "instanceSimpleAnimatorDeclaration");
    }

    private static _setVertexDec(value: VertexDeclaration, regName: string) {
        let shaderValues = value._shaderValues;
        for (var k in shaderValues) {
            (LayaGL.renderEngine as GLESEngine)._nativeObj.regGlobalVertexDeclaration(regName, parseInt(k), shaderValues[k]);
        }
    }


}


Laya.addBeforeInitCallback(() => {
    if (!LayaGL.renderDeviceFactory) {
        LayaGL.renderDeviceFactory = new GLESRenderDeviceFactory();
        let statisticsContext = new RTStatisContext();
        LayaGL.statAgent?.cloneTo(statisticsContext);
        LayaGL.statAgent = statisticsContext;
    }
})

