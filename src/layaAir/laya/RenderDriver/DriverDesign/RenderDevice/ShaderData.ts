import { Color } from "../../../maths/Color";
import { Matrix3x3 } from "../../../maths/Matrix3x3";
import { Matrix4x4 } from "../../../maths/Matrix4x4";
import { Quaternion } from "../../../maths/Quaternion";
import { Vector2 } from "../../../maths/Vector2";
import { Vector3 } from "../../../maths/Vector3";
import { Vector4 } from "../../../maths/Vector4";
import { BaseTexture } from "../../../resource/BaseTexture";
import { Resource } from "../../../resource/Resource";
import { IClone } from "../../../utils/IClone";
import { NotImplementedError } from "../../../utils/Error";
import { IDefineDatas } from "../../RenderModuleData/Design/IDefineDatas";
import { ShaderDefine } from "../../RenderModuleData/Design/ShaderDefine";
import { InternalTexture } from "./InternalTexture";
import { IDeviceBuffer } from "./IDeviceBuffer";
import { InternalRenderTarget } from "./InternalRenderTarget";
import { Shader3D } from "../../../RenderEngine/RenderShader/Shader3D";
import { UniformBufferField } from "./UniformBufferManager/UniformBufferField";
import type { UniformBufferBlock } from "./UniformBufferManager/UniformBufferBlock";

export enum ShaderDataType {
    None,
    Int,
    Bool,
    Float,
    Vector2,
    Vector3,
    Vector4,
    Vector4u,
    Color,
    Matrix4x4,
    Buffer,
    Matrix3x3,
    ReadOnlyDeviceBuffer,
    DeviceBuffer,
    StorageTexture2D,
    Texture2D,
    Texture3D,
    TextureCube,
    Texture2DArray
}

export type ShaderDataItem = number | boolean | Vector2 | Vector3 | Vector4 | Color | Matrix4x4 | BaseTexture | Float32Array | Matrix3x3 | IDeviceBuffer;

export function isUboBufferShaderType(type: ShaderDataType): boolean {
    return !(type === ShaderDataType.ReadOnlyDeviceBuffer ||
        type === ShaderDataType.DeviceBuffer ||
        type === ShaderDataType.StorageTexture2D ||
        type === ShaderDataType.Texture2D ||
        type === ShaderDataType.Texture3D ||
        type === ShaderDataType.TextureCube ||
        type === ShaderDataType.Texture2DArray)
}

export function isBlendProperty(index: number) {
    return index == Shader3D.BLEND ||
        index == Shader3D.BLEND_SRC ||
        index == Shader3D.BLEND_DST ||
        index == Shader3D.BLEND_SRC_RGB ||
        index == Shader3D.BLEND_DST_RGB ||
        index == Shader3D.BLEND_SRC_ALPHA ||
        index == Shader3D.BLEND_DST_ALPHA ||
        index == Shader3D.BLEND_EQUATION ||
        index == Shader3D.BLEND_EQUATION_RGB ||
        index == Shader3D.BLEND_EQUATION_ALPHA;
}

function isDephtProperty(index: number) {
    return index == Shader3D.DEPTH_TEST ||
        index == Shader3D.DEPTH_WRITE ||
        index == Shader3D.DEPTH_BIAS ||
        index == Shader3D.DEPTH_BIAS_CONSTANT ||
        index == Shader3D.DEPTH_BIAS_SLOPESCALE ||
        index == Shader3D.DEPTH_BIAS_CLAMP;
}

function isStencilProperty(index: number) {
    return index == Shader3D.STENCIL_TEST ||
        index == Shader3D.STENCIL_WRITE ||
        index == Shader3D.STENCIL_WRITE_MASK ||
        index == Shader3D.STENCIL_READ_MASK ||
        index == Shader3D.STENCIL_Ref ||
        index == Shader3D.STENCIL_Op;
}

export function isDepthStencilProperty(index: number) {
    return isDephtProperty(index) || isStencilProperty(index);
}

export function isCullProperty(index: number) {
    return index == Shader3D.CULL;
}

export function isRenderStateProperty(index: number) {
    return isBlendProperty(index) || isDepthStencilProperty(index) || isCullProperty(index);
}

export function checkShaderDataValueLegal(value: any, shaderType: ShaderDataType) {
    let legal = false;
    switch (shaderType) {
        case ShaderDataType.Int:
        case ShaderDataType.Float:
            legal = typeof value == "number";
            break;
        case ShaderDataType.Bool:
            legal = typeof value == "boolean";
            break;
        case ShaderDataType.Vector2:
            legal = value instanceof Vector2;
            break;
        case ShaderDataType.Vector3:
            legal = value instanceof Vector3;
            break;
        case ShaderDataType.Vector4:
            legal = value instanceof Vector4;
            break;
        case ShaderDataType.Color:
            legal = value instanceof Color;
            break;
        case ShaderDataType.Matrix4x4:
            legal = value instanceof Matrix4x4;
            break;
        case ShaderDataType.Texture2D:
            legal = value instanceof BaseTexture;
            break;
        case ShaderDataType.TextureCube:
            legal = value instanceof BaseTexture;
            break;
        case ShaderDataType.Buffer:
            legal = value instanceof ArrayBuffer;
            break;
        case ShaderDataType.Matrix3x3:
            legal = value instanceof Matrix3x3;
            break;
        default:
            legal = false;
            break
    }
    if (!legal)
        console.warn("The setting value and Shader type do not match");
    return legal;
}


export function ShaderDataDefaultValue(type: ShaderDataType) {
    switch (type) {
        case ShaderDataType.Int:
            return 0;
        case ShaderDataType.Bool:
            return false;
        case ShaderDataType.Float:
            return 0;
        case ShaderDataType.Vector2:
            return Vector2.ZERO;
        case ShaderDataType.Vector3:
            return Vector3.ZERO;
        case ShaderDataType.Vector4:
            return Vector4.ZERO;
        case ShaderDataType.Color:
            return Color.BLACK;
        case ShaderDataType.Matrix4x4:
            return Matrix4x4.DEFAULT;
        case ShaderDataType.Matrix3x3:
            return Matrix3x3.DEFAULT;
    }
    return null;
}

/**
 * 着色器数据类。
 */
export class ShaderData implements IClone {
    /**@internal */
    readonly _ownerResource: Resource;

    /**
     * @internal	
     */
    constructor(ownerResource: Resource = null) {
        this._ownerResource = ownerResource;
    }

    getDefineData(): IDefineDatas {
        throw new NotImplementedError();
    }

    /**
     * @internal
     */
    getData(): any {
        throw new NotImplementedError();
    }

    /**
     * 增加Shader宏定义。
     * @param define 宏定义。
     */
    addDefine(define: ShaderDefine): void {
        throw new NotImplementedError();
    }

    addDefines(define: IDefineDatas): void {
        throw new NotImplementedError();
    }

    /**
     * 移除Shader宏定义。
     * @param define 宏定义。
     */
    removeDefine(define: ShaderDefine): void {
        throw new NotImplementedError();
    }

    /**
     * 是否包含Shader宏定义。
     * @param define 宏定义。
     */
    hasDefine(define: ShaderDefine): boolean {
        throw new NotImplementedError();
    }

    /**
     * 清空宏定义。
     */
    clearDefine(): void {
        throw new NotImplementedError();
    }

    /**
     * 清空数据 与 宏定义
     */
    clearData(): void {
        throw new NotImplementedError();
    }

    /**
     * @internal
     * UBO 布局版本号:_uniformBuffersPropertyMap 变动(建块 / clearData)即 +1,供 UniformBufferField 廉价过期校验。
     */
    _uboLayoutVersion: number = 0;

    /**
     * @internal
     * 取持有属性 index 的池化 cluster 块;独立 UBO 或不存在返回 null。仅供 UniformBufferField 重解析。
     */
    _getUniformBlockByProperty(index: number): UniformBufferBlock {
        return null;
    }

    /**
     * 取属性 index 的直写句柄(最优路径):跳过 _data 与逐属性 map 查找,直写块 view + 标脏。
     * 句柄由调用方缓存复用,生命期跟绑定走;setXxx 返回 false 表示该属性当前未池化成 cluster 块
     * (如 WebGL 节点变换、独立 UBO)或句柄失效,调用方据此回退 setXxx。
     *
     * 注意:通过返回的 field 写入不会同步 ShaderData 内部数据。之后调用 getXxx、getShaderData
     * 或 clone 取得的仍是上一次普通 ShaderData setter 写入的值,可能已经过期或尚未初始化。
     * field 仅适用于无需从 ShaderData 回读、并由调用方持续重推的属性。
     */
    getUniformField(index: number): UniformBufferField {
        const field = new UniformBufferField();
        field._owner = this;
        field._index = index;
        return field;
    }


    /**
     * 获取布尔。
     * @param index shader索引。
     * @return  布尔。
     */
    getBool(index: number): boolean {
        throw new NotImplementedError();
    }

    /**
     * 设置布尔。
     * @param index shader索引。
     * @param value 布尔。
     */
    setBool(index: number, value: boolean): void {
        throw new NotImplementedError();
    }

    /**
     * 获取整形。
     * @param index shader索引。
     * @return  整形。
     */
    getInt(index: number): number {
        throw new NotImplementedError();
    }

    /**
     * 设置整型。
     * @param index shader索引。
     * @param value 整形。
     */
    setInt(index: number, value: number): void {
        throw new NotImplementedError();
    }

    /**
     * 获取浮点。
     * @param index shader索引。
     * @return	浮点。
     */
    getNumber(index: number): number {
        throw new NotImplementedError();
    }

    /**
     * 设置浮点。
     * @param index shader索引。
     * @param value 浮点。
     */
    setNumber(index: number, value: number): void {
        throw new NotImplementedError();
    }

    /**
     * 获取Vector2向量。
     * @param index shader索引。
     * @return Vector2向量。
     */
    getVector2(index: number): Vector2 {
        throw new NotImplementedError();
    }

    /**
     * 设置Vector2向量。
     * @param index shader索引。
     * @param value Vector2向量。
     */
    setVector2(index: number, value: Vector2): void {
        throw new NotImplementedError();
    }

    /**
     * 获取Vector3向量。
     * @param index shader索引。
     * @return Vector3向量。
     */
    getVector3(index: number): Vector3 {
        throw new NotImplementedError();
    }

    /**
     * 设置Vector3向量。
     * @param index shader索引。
     * @param value Vector3向量。
     */
    setVector3(index: number, value: Vector3): void {
        throw new NotImplementedError();
    }

    /**
     * 获取颜色。
     * @param index shader索引。
     * @return  向量。
     */
    getVector(index: number): Vector4 {
        throw new NotImplementedError();
    }

    /**
     * 设置向量。
     * @param index shader索引。
     * @param value 向量。
     */
    setVector(index: number, value: Vector4): void {
        throw new NotImplementedError();
    }

    /**
     * 获取颜色
     * @param index 索引
     * @returns 颜色
     */
    getColor(index: number): Color {
        throw new NotImplementedError();
    }

    /**
     * 设置颜色
     * @param index 索引
     * @param value 颜色值
     */
    setColor(index: number, value: Color): void {
        throw new NotImplementedError();
    }

    /**
     * 获取矩阵。
     * @param index shader索引。
     * @return  矩阵。
     */
    getMatrix4x4(index: number): Matrix4x4 {
        throw new NotImplementedError();
    }

    /**
     * 设置矩阵。
     * @param index shader索引。
     * @param value  矩阵。
     */
    setMatrix4x4(index: number, value: Matrix4x4): void {
        throw new NotImplementedError();
    }

    /**
     * 获取矩阵
     * @param index 
     * @returns 
     */
    getMatrix3x3(index: number): Matrix3x3 {
        throw new NotImplementedError();
    }

    /**
     * 设置矩阵。
     * @param index 
     * @param value 
     */
    setMatrix3x3(index: number, value: Matrix3x3): void {
        throw new NotImplementedError();
    }

    /**
     * 获取Buffer。
     * @param index shader索引。
     * @return
     */
    getBuffer(index: number): Float32Array {
        throw new NotImplementedError();
    }

    /**
     * 设置Buffer。
     * @param index shader索引。
     * @param value  buffer数据。
     */
    setBuffer(index: number, value: Float32Array): void {
        throw new NotImplementedError();
    }

    setDeviceBuffer(index: number, value: IDeviceBuffer): void {
        throw new NotImplementedError();
    }

    getStorageBuffer(index: number): IDeviceBuffer {
        throw new NotImplementedError();
    }

    /**
     * 设置纹理。
     * @param index shader索引。
     * @param value 纹理。
     */
    setTexture(index: number, value: BaseTexture): void {
        throw new NotImplementedError();
    }

    /**
     * 获取纹理。
     * @param index shader索引。
     * @return  纹理。
     */
    getTexture(index: number): BaseTexture {
        throw new NotImplementedError();
    }

    setShaderData(uniformIndex: number, type: ShaderDataType, value: ShaderDataItem | Quaternion) {
        switch (type) {
            case ShaderDataType.Int:
                this.setInt(uniformIndex, <number>value);
                break;
            case ShaderDataType.Bool:
                this.setBool(uniformIndex, <boolean>value);
                break;
            case ShaderDataType.Float:
                this.setNumber(uniformIndex, <number>value);
                break;
            case ShaderDataType.Vector2:
                this.setVector2(uniformIndex, <Vector2>value);
                break;
            case ShaderDataType.Vector3:
                this.setVector3(uniformIndex, <Vector3>value);
                break;
            case ShaderDataType.Vector4:
                this.setVector(uniformIndex, <Vector4>value);
                break;
            case ShaderDataType.Color:
                this.setColor(uniformIndex, <Color>value);
                break;
            case ShaderDataType.Matrix4x4:
                this.setMatrix4x4(uniformIndex, <Matrix4x4>value);
                break;
            case ShaderDataType.Matrix3x3:
                this.setMatrix3x3(uniformIndex, <Matrix3x3>value);
                break;
            case ShaderDataType.Texture2D:
            case ShaderDataType.TextureCube:
            case ShaderDataType.Texture2DArray:
                this.setTexture(uniformIndex, <BaseTexture>value);
                break;
            case ShaderDataType.Buffer:
                this.setBuffer(uniformIndex, <Float32Array>value);
                break;
            default:
                throw new Error(`unknown shader data type: ${type}`);
        }
    }

    getShaderData(uniformIndex: number, type: ShaderDataType): ShaderDataItem {
        switch (type) {
            case ShaderDataType.Int:
                return this.getInt(uniformIndex);
            case ShaderDataType.Bool:
                return this.getBool(uniformIndex);
            case ShaderDataType.Float:
                return this.getNumber(uniformIndex);
            case ShaderDataType.Vector2:
                return this.getVector2(uniformIndex);
            case ShaderDataType.Vector3:
                return this.getVector3(uniformIndex);
            case ShaderDataType.Vector4:
                return this.getVector(uniformIndex);
            case ShaderDataType.Color:
                return this.getColor(uniformIndex);
            case ShaderDataType.Texture2D:
            case ShaderDataType.TextureCube:
            case ShaderDataType.Texture2DArray:
                return this.getTexture(uniformIndex);
            case ShaderDataType.Buffer:
                return this.getBuffer(uniformIndex);
            case ShaderDataType.Matrix3x3:
                return this.getMatrix3x3(uniformIndex);
            case ShaderDataType.Matrix4x4:
                return this.getMatrix4x4(uniformIndex);
            default:
                throw "unknown shader data type.";
        }
    }

    /**
     * @private
     */
    _setInternalTexture(index: number, value: InternalTexture | InternalRenderTarget): void {
        throw new NotImplementedError();
    }

    /**
     * @private
     */
    update(name: string) {
        throw new NotImplementedError();
    }

    /**
     * 克隆。
     * @param destObject 克隆源。
     */
    cloneTo(destObject: ShaderData): void {
        throw new NotImplementedError();
    }

    /**
     * 克隆。
     * @return	 克隆副本。
     */
    clone(): ShaderData {
        throw new NotImplementedError();
    }

    destroy(): void {
        throw new NotImplementedError();
    }
}

