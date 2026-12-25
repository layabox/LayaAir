
import { BufferTargetType, BufferUsage } from "../../../RenderEngine/RenderEnum/BufferTargetType";
import { IndexFormat } from "../../../RenderEngine/RenderEnum/IndexFormat";
import { GPUEngineStatisticsInfo } from "../../../RenderEngine/RenderEnum/RenderStatInfo";
import { IIndexBuffer } from "../../DriverDesign/RenderDevice/IIndexBuffer";
import { WebGLBufferState } from "./WebGLBufferState";
import { WebGLEngine } from "./WebGLEngine";
import { GLBuffer } from "./WebGLEngine/GLBuffer";

export class WebGLIndexBuffer implements IIndexBuffer {
    _glBuffer: GLBuffer;
    indexType: IndexFormat;
    indexCount: number;

    constructor(targetType: BufferTargetType, bufferUsageType: BufferUsage) {
        this._glBuffer = this._glBuffer = WebGLEngine.instance.createBuffer(targetType, bufferUsageType) as GLBuffer;
        WebGLEngine.instance._addStatisticsInfo(GPUEngineStatisticsInfo.RC_IndexBuffer, 1);
    }

    private _changeMemory(bytelength: number) {
        WebGLEngine.instance._addStatisticsInfo(GPUEngineStatisticsInfo.M_IndexBuffer, -this._glBuffer._byteLength + bytelength);
    }
    
    _setIndexDataLength(data: number): void {
        this._changeMemory(data);
        var curBufSta = WebGLBufferState._curBindedBufferState;
        if (curBufSta && WebGLEngine.instance._GLBindVertexArray === curBufSta._glVertexState) {
            if (curBufSta._bindedIndexBuffer === this) {
                this._glBuffer.setDataLengthBound(data);
                return;
            }
            curBufSta.unBind();//避免影响VAO
            this._glBuffer.setDataLength(data);
            curBufSta.bind();
        } else {
            this._glBuffer.setDataLength(data);
        }
    }

    _setIndexData(data: Uint32Array | Uint16Array | Uint8Array, bufferOffset: number): void {
        var curBufSta = WebGLBufferState._curBindedBufferState;
        if (curBufSta && WebGLEngine.instance._GLBindVertexArray === curBufSta._glVertexState) {
            if (curBufSta._bindedIndexBuffer === this) {
                this._glBuffer.setDataBound(data, bufferOffset);
                return;
            }
            curBufSta.unBind();//避免影响VAO
            this._glBuffer.setData(data, bufferOffset);
            curBufSta.bind();
        } else {
            this._glBuffer.setData(data, bufferOffset);
        }
    }

    _setIndexDataWithResize(data: Uint32Array | Uint16Array | Uint8Array, elemOffset: number = 0, elemCount: number = data.length - elemOffset): void {
        let byteLength = elemCount * data.BYTES_PER_ELEMENT;
        this._changeMemory(byteLength);
        let isFull = elemOffset === 0 && elemCount === data.length;
        let uploadView: Uint32Array | Uint16Array | Uint8Array = isFull
            ? data
            : data.subarray(elemOffset, elemOffset + elemCount);

        var curBufSta = WebGLBufferState._curBindedBufferState;
        if (curBufSta && WebGLEngine.instance._GLBindVertexArray === curBufSta._glVertexState) {
            if (curBufSta._bindedIndexBuffer === this) {
                this._glBuffer.setDataWithResizeBound(uploadView);
                return;
            }
            curBufSta.unBind();//避免影响VAO
            this._glBuffer.setDataWithResize(uploadView, true);
            curBufSta.bind();
        }
        else {
            this._glBuffer.setDataWithResize(uploadView, true);
        }
    }

    destroy(): void {
        this._changeMemory(0);
        this._glBuffer.destroy();
        WebGLEngine.instance._addStatisticsInfo(GPUEngineStatisticsInfo.RC_IndexBuffer, -1);
    }
}