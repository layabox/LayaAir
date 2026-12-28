import { IRenderContext2D } from "../RenderDriver/DriverDesign/2DRenderPass/IRenderContext2D";
import { IRenderElement2D } from "../RenderDriver/DriverDesign/2DRenderPass/IRenderElement2D";
import { IRenderGeometryElement } from "../RenderDriver/DriverDesign/RenderDevice/IRenderGeometryElement";
import { BufferUsage } from "../RenderEngine/RenderEnum/BufferTargetType";
import { DrawType } from "../RenderEngine/RenderEnum/DrawType";
import { IndexFormat } from "../RenderEngine/RenderEnum/IndexFormat";
import { MeshTopology } from "../RenderEngine/RenderEnum/RenderPologyMode";
import { VertexDeclaration } from "../RenderEngine/VertexDeclaration";
import { LayaGL } from "../layagl/LayaGL";
import { Color } from "../maths/Color";
import { Material } from "../resource/Material";
import { RenderTexture2D } from "../resource/RenderTexture2D";
import { Stat } from "../utils/Stat";
import { Value2D } from "../webgl/shader/d2/value/Value2D";
import { MeshQuadTexture } from "../webgl/utils/MeshQuadTexture";
import { RenderState2D } from "../webgl/utils/RenderState2D";

export interface ISprite2DGeometry {
    readonly vertexDeclarition: VertexDeclaration;
    vbBuffer: ArrayBuffer;
    ibBuffer: ArrayBuffer;
}

export abstract class Render2D {

    protected _renderTexture: RenderTexture2D = null;
    //外部设置渲染结果。默认为null,null则渲染到canvas上
    constructor(out: RenderTexture2D = null) {
        this._renderTexture = out;
    }
    setRenderTarget(rt: RenderTexture2D) { };//临时
    abstract clone(out: RenderTexture2D): Render2D;
    //可以随时设置rt
    // set out(out: RenderTexture2D) {
    //     this._renderTexture = out;
    // }
    get out() {
        return this._renderTexture;
    }
    //output:RenderTexture2D;
    abstract renderStart(clear: boolean, clearColor: Color): void;
    // 有vb是外部提供的，因此，顶点描述也要由外部提供
    //abstract setVertexDecl(decl:VertexDeclaration):void;
    //shaderdata放到mtl中。之所以传内存buffer是为了给后面合并subdata机会，以便提高效率
    abstract draw(mesh: ISprite2DGeometry, vboff: number, vblen: number, iboff: number, iblen: number, mtl: Value2D, customMaterial: Material): void;
    abstract drawMesh(mesh: IRenderGeometryElement, mtl: Material): void;
    abstract drawElement(ele: IRenderElement2D): void;

    abstract renderEnd(): void;
}

/**
 * 直接渲染，不攒submit
 */
export class Render2DSimple extends Render2D {
    static rendercontext2D: IRenderContext2D;
    /**
     * @en C1a: Upload 2D dynamic VB via single gl.bufferData (setDataWithResize) while keeping ARRAY_BUFFER bind cache.
     * Set false to fall back to B4 two-step upload (setDataLength + setData) for A/B testing.
     * @zh C1a：2D 动态 VB 使用单次 gl.bufferData（setDataWithResize）并保留 ARRAY_BUFFER 绑定缓存。
     * 设为 false 可实时回退到 B4 两段式上传（setDataLength + setData）便于真机对照。
     */
    static useSingleVBUpload: boolean = true;
    /**
     * @en C1b: Upload 2D dynamic IB via single gl.bufferData (_setIndexDataWithResize) on every draw (always dynamically orphaned, never static-shared).
     * Set false to fall back to B4 two-step dynamic IB upload (_setIndexDataLength + _setIndexData) for A/B testing.
     * @zh C1b：2D 动态 IB 每次 draw 仍动态孤儿化重传（绝不跨 draw 静态复用），合并为单次 gl.bufferData（_setIndexDataWithResize）。
     * 设为 false 可实时回退到 B4 两段式动态 IB 上传便于真机对照。
     */
    static useSingleDynamicIBUpload: boolean = true;
    /**
     * @en C1c: Reuse cached Uint16Array subarray views of MeshQuadTexture._fixib for common quad counts (1..64) to avoid per-draw view allocation.
     * @zh C1c：复用 MeshQuadTexture._fixib 常见四边数（1..64）的 Uint16Array 子视图，减少每 draw 临时视图分配。
     */
    static useQuadIBViewCache: boolean = true;
    //private geo: IRenderGeometryElement;
    private _renderElement: IRenderElement2D;
    private static _geoMap:{[key:number]:IRenderGeometryElement}={}

    constructor(out: RenderTexture2D = null) {
        super(out);
        if (!Render2DSimple.rendercontext2D) {
            Render2DSimple.rendercontext2D = LayaGL.render2DRenderPassFactory.createRenderContext2D();
        }
        this._renderElement = LayaGL.render2DRenderPassFactory.createRenderElement2D();
    }

    clone(out: RenderTexture2D): Render2D {
        return new Render2DSimple(out);
    }

    private _createMesh(decl: VertexDeclaration) {
        let geo = LayaGL.renderDeviceFactory.createRenderGeometryElement(MeshTopology.Triangles, DrawType.DrawElement);
        let mesh = LayaGL.renderDeviceFactory.createBufferState();
        geo.bufferState = mesh;
        let vb = LayaGL.renderDeviceFactory.createVertexBuffer(BufferUsage.Dynamic);
        vb.vertexDeclaration = decl;
        let ib = LayaGL.renderDeviceFactory.createIndexBuffer(BufferUsage.Dynamic);
        mesh.applyState([vb], ib)
        geo.indexFormat = IndexFormat.UInt16;
        return geo;
    }

    private getGeo(decl: VertexDeclaration){
        let geo = Render2DSimple._geoMap[decl.id];
        if(geo==undefined){
            geo = this._createMesh(decl);
            Render2DSimple._geoMap[decl.id]=geo;
        }
        return geo;
    }

    renderStart(clear: boolean, clearColor: Color): void {
        //分层
        // if (this._renderTexture) {
        //     this._renderTexture.start();
        //     this._renderTexture.clear(0, 0, 0, 0);
        // }
        if (this._renderTexture) {
            Render2DSimple.rendercontext2D.invertY = this._renderTexture._invertY;
            Render2DSimple.rendercontext2D.setRenderTarget(this._renderTexture._renderTarget, clear, clearColor);
        } else {
            Render2DSimple.rendercontext2D.invertY = false;
            Render2DSimple.rendercontext2D.setOffscreenView(RenderState2D.width, RenderState2D.height);
            Render2DSimple.rendercontext2D.setRenderTarget(null, clear, clearColor);
        }
        RenderTexture2D._clear = false;
    }

    //临时。恢复rt用，以后要做到没有rt的嵌套
    override setRenderTarget(rt: RenderTexture2D) {
        Render2DSimple.rendercontext2D.setRenderTarget(rt?._renderTarget, false, RenderTexture2D._clearColor);
    }

    drawMesh(geo: IRenderGeometryElement, mtl: Material) {
        Stat.draw2D++;
        //Material??
        this._renderElement.geometry = geo;
        //this._renderElement.material = mtl;
        this._renderElement.value2DShaderData = mtl.shaderData;
        this._renderElement.subShader = mtl._shader.getSubShaderAt(0);
        this._renderElement.materialShaderData = mtl.shaderData;
        //blendState TODO
        Render2DSimple.rendercontext2D.drawRenderElementOne(this._renderElement);
    }

    drawElement(ele: IRenderElement2D) {
        Render2DSimple.rendercontext2D.drawRenderElementOne(ele);
    }

    draw(mesh2d: ISprite2DGeometry, vboff: number, vblen: number, iboff: number, iblen: number, mtl: Value2D, customMaterial: Material): void {
        if (vblen <= 0 || iblen <= 0) {
            return;
        }
        Stat.draw2D++;
        let geo = this.getGeo(mesh2d.vertexDeclarition);
        let mesh = geo.bufferState;
        let vb = mesh._vertexBuffers[0];
        let ib = mesh._bindedIndexBuffer;
        if (Render2DSimple.useSingleVBUpload && vboff === 0 && typeof vb.setDataWithResize === "function") {
            vb.setDataWithResize(mesh2d.vbBuffer, 0, vblen);
        }
        else {
            vb.setDataLength(vblen);
            vb.setData(mesh2d.vbBuffer, vboff, 0, vblen);
        }

        let indexCount = iblen >> 1;
        let ibView: Uint16Array = null;
        if (Render2DSimple.useQuadIBViewCache && iboff === 0 && MeshQuadTexture._fixib && mesh2d.ibBuffer === MeshQuadTexture._fixib.buffer) {
            ibView = MeshQuadTexture.getFixIBSlice(indexCount);
        }
        if (!ibView) {
            ibView = new Uint16Array(mesh2d.ibBuffer, iboff, indexCount);
        }

        if (Render2DSimple.useSingleDynamicIBUpload && typeof ib._setIndexDataWithResize === "function") {
            ib._setIndexDataWithResize(ibView, 0, indexCount);
        }
        else {
            ib._setIndexDataLength(iblen);
            ib._setIndexData(ibView, 0);
        }
        geo.clearRenderParams();
        geo.setDrawElemenParams(indexCount, 0);

        //Material??
        let mat: Material = customMaterial;
        this._renderElement.geometry = geo;
        //this._renderElement.material = mtl;
        this._renderElement.value2DShaderData = mtl.shaderData;
        if (mat)//有Material Shader是Material的shader  没有是默认的Shader
        {
            this._renderElement.subShader = mat._shader.getSubShaderAt(0);
            this._renderElement.materialShaderData = mat.shaderData;
        } else {
            this._renderElement.subShader = mtl._defaultShader.getSubShaderAt(0);
            this._renderElement.materialShaderData = null;
        }
        //blendState TODO
        Render2DSimple.rendercontext2D.drawRenderElementOne(this._renderElement);
    }

    renderEnd(): void {
        //分层
        // if (this._renderTexture) {
        //     this._renderTexture.end();
        //     this._renderTexture.restore();
        // }
    }

}
