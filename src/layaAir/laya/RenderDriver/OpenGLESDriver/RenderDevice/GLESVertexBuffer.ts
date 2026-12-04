import { BufferTargetType, BufferUsage } from "../../../RenderEngine/RenderEnum/BufferTargetType";
import { VertexDeclaration, VertexStateContext } from "../../../RenderEngine/VertexDeclaration";
import { IDeviceBuffer } from "../../DriverDesign/RenderDevice/IDeviceBuffer";
import { IVertexBuffer } from "../../DriverDesign/RenderDevice/IVertexBuffer";
import { GLESGeometryUpdateBatch } from "./GLESGeometryUpdateBatch";
import { GLESDeviceBuffer } from "./compute/GLESDeviceBuffer";

export class GLESVertexBuffer implements IVertexBuffer {
    _instanceBuffer: boolean;
    _nativeObj: any;
    constructor(targetType: BufferTargetType, bufferUsageType: BufferUsage, private _storageBuffer?: GLESDeviceBuffer) {
        const NativeVertexBuffer = (window as any).conchGLESVertexBuffer;
        this._nativeObj = _storageBuffer ? new NativeVertexBuffer(_storageBuffer._nativeObj) : new NativeVertexBuffer(targetType, bufferUsageType);
    }
    private _vertexDeclaration: VertexDeclaration;

    /**@internal */
    _shaderValues: { [key: number]: VertexStateContext };
    /**@internal */
    private _attributeMapTemp: Map<number, VertexStateContext> = new Map();
    /**@internal */
    private _bufferRef: any = null;
    public get vertexDeclaration(): VertexDeclaration {
        return this._vertexDeclaration;
    }

    public set vertexDeclaration(value: VertexDeclaration) {
        this._vertexDeclaration = value;
        this._shaderValues = this._vertexDeclaration._shaderValues;

        //this._attributeMapTemp.clear();
        this._nativeObj.clearVertexDeclaration();
        for (var k in this._shaderValues) {
            //this._attributeMapTemp.set(parseInt(k), this._shaderValues[k]);
            this._nativeObj.setVertexDeclaration(parseInt(k), this._shaderValues[k]);
        }

        //this._nativeObj.setVertexDeclaration(this._attributeMapTemp);
    }
    public get instanceBuffer(): boolean {
        return this._nativeObj._instanceBuffer;
    }

    public set instanceBuffer(value: boolean) {
        this._nativeObj._instanceBuffer = value;
    }

    getStorageBuffer(): IDeviceBuffer {
        return this._storageBuffer;
    }

    setData(buffer: ArrayBuffer, bufferOffset: number, dataStartIndex: number, dataCount: number): void {
        this._bufferRef = buffer;
        if (GLESGeometryUpdateBatch.active) {
            GLESGeometryUpdateBatch.active.upload(this._nativeObj, buffer, bufferOffset, dataStartIndex, dataCount);
            return;
        }
        this._nativeObj.setData(buffer, bufferOffset, dataStartIndex, dataCount);
    }
    setDataLength(byteLength: number): void {
        GLESGeometryUpdateBatch.active?.flush();
        if (this._storageBuffer)
            this._storageBuffer.setDataLength(byteLength);
        else
            this._nativeObj.setDataLength(byteLength);
    }
    destroy(): void {
        GLESGeometryUpdateBatch.active?.flush();
        this._nativeObj.destroy();
        this._storageBuffer?.destroy();
        this._bufferRef = null;
    }

}
