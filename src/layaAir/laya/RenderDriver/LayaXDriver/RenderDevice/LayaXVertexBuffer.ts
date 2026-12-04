import { BufferUsage } from "../../../RenderEngine/RenderEnum/BufferTargetType";
import { VertexDeclaration, VertexStateContext } from "../../../RenderEngine/VertexDeclaration";
import { IDeviceBuffer } from "../../DriverDesign/RenderDevice/IDeviceBuffer";
import { IVertexBuffer } from "../../DriverDesign/RenderDevice/IVertexBuffer";
import { LayaXDeviceBuffer } from "./LayaXDeviceBuffer";

export class LayaXVertexBuffer implements IVertexBuffer {
    _instanceBuffer: boolean = false;
    _nativeObj: any;

    constructor(bufferUsageType: BufferUsage, private _storageBuffer?: LayaXDeviceBuffer) {
        const NativeVertexBuffer = (window as any).conchLayaXVertexBuffer;
        this._nativeObj = _storageBuffer
            ? new NativeVertexBuffer(bufferUsageType, _storageBuffer._nativeObj)
            : new NativeVertexBuffer(bufferUsageType);
    }

    private _vertexDeclaration: VertexDeclaration;

    /**@internal */
    _shaderValues: { [key: number]: VertexStateContext };
    /**@internal */
    private _bufferRef: any = null;

    public get vertexDeclaration(): VertexDeclaration {
        return this._vertexDeclaration;
    }

    public set vertexDeclaration(value: VertexDeclaration) {
        this._vertexDeclaration = value;
        this._shaderValues = this._vertexDeclaration._shaderValues;

        this._nativeObj.clearVertexDeclaration();
        for (var k in this._shaderValues) {
            this._nativeObj.setVertexDeclaration(parseInt(k), this._shaderValues[k]);
        }
    }

    public get instanceBuffer(): boolean {
        return this._instanceBuffer;
    }

    public set instanceBuffer(value: boolean) {
        this._instanceBuffer = value;
        this._nativeObj.setInstanceBuffer(value);
    }

    getStorageBuffer(): IDeviceBuffer {
        return this._storageBuffer;
    }

    setData(buffer: ArrayBuffer, bufferOffset: number, dataStartIndex: number, dataCount: number): void {
        this._bufferRef = buffer;
        if (this._storageBuffer)
            this._storageBuffer.setData(buffer, bufferOffset, dataStartIndex, Math.min(dataCount, buffer.byteLength - dataStartIndex));
        else
            this._nativeObj.setData(buffer, bufferOffset, dataStartIndex, dataCount);
    }

    setDataLength(byteLength: number): void {
        if (this._storageBuffer) this._storageBuffer.setDataLength(byteLength);
        else this._nativeObj.setDataLength(byteLength);
    }

    destroy(): void {
        this._storageBuffer?.destroy();
        this._nativeObj.destroy();
        this._bufferRef = null;
    }
}
