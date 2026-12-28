import { IndexFormat } from "../../../RenderEngine/RenderEnum/IndexFormat";

export interface IIndexBuffer {
    destroy(): void;
    _setIndexDataLength(data: number): void;
    _setIndexData(data: Uint32Array | Uint16Array | Uint8Array, bufferOffset: number): void;
    _setIndexDataWithResize?(data: Uint32Array | Uint16Array | Uint8Array, elemOffset?: number, elemCount?: number): void;
    indexType: IndexFormat;
    indexCount: number;
}