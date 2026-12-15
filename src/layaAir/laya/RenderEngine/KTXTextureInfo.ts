import { TextureDimension } from "../RenderEngine/RenderEnum/TextureDimension";
import { TextureFormat } from "../RenderEngine/RenderEnum/TextureFormat";

const KTX1FileIdentifier = [
    0xAB, 0x4B, 0x54, 0x58, 0x20, 0x31, 0x31, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A
];

const KTX2FileIdentifier = [
    0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A
];

const IdentifierByteSize = 12;
const HeaderSize = 13;
const KTX1HeaderBytes = IdentifierByteSize + HeaderSize * Uint32Array.BYTES_PER_ELEMENT;

const COMPRESSED_RGBA_BPTC_UNORM_EXT = 0x8E8C;
const COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT = 0x8E8D;

/** etc1 */
const COMPRESSED_RGB_ETC1_WEBGL = 36196;

/** etc2 */
const COMPRESSED_R11_EAC = 37488;
const COMPRESSED_RG11_EAC = 37490;
const COMPRESSED_RGB8_ETC2 = 37492;
const COMPRESSED_RGB8_PUNCHTHROUGH_ALPHA1_ETC2 = 37494;
const COMPRESSED_RGBA8_ETC2_EAC = 37496;
const COMPRESSED_SIGNED_R11_EAC = 37489;
const COMPRESSED_SIGNED_RG11_EAC = 37491;
const COMPRESSED_SRGB8_ALPHA8_ETC2_EAC = 37497;
const COMPRESSED_SRGB8_ETC2 = 37493;
const COMPRESSED_SRGB8_PUNCHTHROUGH_ALPHA1_ETC2 = 37495;

/** astc */
const COMPRESSED_RGBA_ASTC_4x4_KHR = 37808;
const COMPRESSED_RGBA_ASTC_5x4_KHR = 37809;
const COMPRESSED_RGBA_ASTC_5x5_KHR = 37810;
const COMPRESSED_RGBA_ASTC_6x5_KHR = 37811;
const COMPRESSED_RGBA_ASTC_6x6_KHR = 37812;
const COMPRESSED_RGBA_ASTC_8x5_KHR = 37813;
const COMPRESSED_RGBA_ASTC_8x6_KHR = 37814;
const COMPRESSED_RGBA_ASTC_8x8_KHR = 37815;
const COMPRESSED_RGBA_ASTC_10x5_KHR = 37816;
const COMPRESSED_RGBA_ASTC_10x6_KHR = 37817;
const COMPRESSED_RGBA_ASTC_10x8_KHR = 37818;
const COMPRESSED_RGBA_ASTC_10x10_KHR = 37819;
const COMPRESSED_RGBA_ASTC_12x10_KHR = 37820;
const COMPRESSED_RGBA_ASTC_12x12_KHR = 37821;
const COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR = 37840;
const COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR = 37841;
const COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR = 37842;
const COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR = 37843;
const COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR = 37844;
const COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR = 37845;
const COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR = 37846;
const COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR = 37847;
const COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR = 37848;
const COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR = 37849;
const COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR = 37850;
const COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR = 37851;
const COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR = 37852;
const COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR = 37853;

/** pvr */
// todo


/** gl param for unCompressed image data*/
const GL_FORMAT_RGBA = 6408;
const GL_FORMAT_RGB = 6407;
const GL_FORMAT_RGBA32F = 0x8814;
const GL_FORMAT_RGB32F = 0x8815;
const GL_FORMAT_RGBA16F = 0x881A;
const GL_FORMAT_RGB16F = 0x881B;
const GL_FORMAT_SRGB8 = 0x8C41;

const GL_INTERNALFORMAT_RGBA8 = 0x8058;
const GL_INTERNALFORMAT_RGB8 = 0x8051;
const GL_INTERNALFORMAT_SRGB8_ALPHA8 = 0x8C43;
const GL_INTERNALFORMAT_R11F_G11F_B10F = 0x8C3A;

// gl data type
const GL_DATATYPE_BYTE = 0x1400;
const GL_DATATYPE_UNSIGNED_BYTE = 0x1401;
const GL_DATATYPE_SHORT = 0x1402;
const GL_DATATYPE_UNSIGNED_SHORT = 0x1403;
const GL_DATATYPE_INT = 0x1404;
const GL_DATATYPE_UNSIGNED_INT = 0x1405;
const GL_DATATYPE_FLOAT = 0x1406;
const GL_DATATYPE_HALF_FLOAT = 0x140b;

/**
 * https://www.khronos.org/registry/KTX/specs/1.0/ktxspec_v1.html
 * https://www.khronos.org/registry/KTX/specs/2.0/ktxspec_v2.html
 * @blueprintIgnore
 */
export class KTXTextureInfo {

    /** @internal KTX1 payload baked by the Texture2DArray importer. */
    static parseBCArray(source: ArrayBuffer) {
        if (!source || source.byteLength < KTX1HeaderBytes)
            throw new Error("Missing or truncated BC7 texture array");
        const info = KTXTextureInfo.getKTXTextureInfo(source);
        if (info.format !== TextureFormat.BC7 || info.dimension !== TextureDimension.Texture2DArray)
            throw new Error("Invalid BC7 texture array header");

        const { width, height, layers, mipmapCount, headerOffset, bytesOfKeyValueData } = info;
        const view = new DataView(source);
        const end = headerOffset + bytesOfKeyValueData;
        if (bytesOfKeyValueData % 4 || end > source.byteLength)
            throw new Error("Invalid KTX metadata");
        let sampler: { wrapModeU?: number, wrapModeV?: number, filterMode?: number, anisoLevel?: number };
        for (let pos = headerOffset; pos < end;) {
            const length = view.getUint32(pos, true);
            pos += 4;
            if (pos + length > end)
                throw new Error("Truncated KTX metadata entry");
            const entry = new TextDecoder().decode(new Uint8Array(source, pos, length));
            const key = "laya.sampler\0";
            if (entry.startsWith(key))
                sampler = JSON.parse(entry.slice(key.length).replace(/\0+$/, ""));
            pos += Math.ceil(length / 4) * 4;
        }

        // Each KTX1 mip contains all layers. BC7 uses 16 bytes per 4x4 block, even for the last 1x1 mip.
        let offset = end;
        for (let level = 0; level < mipmapCount; level++) {
            const cols = Math.ceil(Math.max(1, width >>> level) / 4);
            const rows = Math.ceil(Math.max(1, height >>> level) / 4);
            const size = cols * rows * 16 * layers;
            if (offset + 4 + size > source.byteLength || view.getUint32(offset, true) !== size)
                throw new Error("Invalid BC7 texture array mip " + level);
            offset += 4 + size;
        }

        if (offset !== source.byteLength)
            throw new Error("Unexpected data after BC7 texture array mips");
        return { info, layers, sampler };
    }

    static getLayaFormat(glFormat: number, glInternalFormat: number, glType: number, glTypeSize: number): { format: TextureFormat, sRGB: boolean } {

        if (glFormat == 0) {
            switch (glInternalFormat) {
                case COMPRESSED_RGBA_BPTC_UNORM_EXT:
                    return { format: TextureFormat.BC7, sRGB: false };
                case COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:
                    return { format: TextureFormat.BC7, sRGB: true };
                /** etc1 */
                case COMPRESSED_RGB_ETC1_WEBGL:
                    return { format: TextureFormat.ETC1RGB, sRGB: false };
                /** etc2 */
                // todo etc2 其他格式
                case COMPRESSED_RGBA8_ETC2_EAC:
                    return { format: TextureFormat.ETC2RGBA, sRGB: false };
                case COMPRESSED_RGB8_ETC2:
                    return { format: TextureFormat.ETC2RGB, sRGB: false };
                case COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:
                    return { format: TextureFormat.ETC2SRGB_Alpha8, sRGB: true };
                case COMPRESSED_SRGB8_ETC2:
                    return { format: TextureFormat.ETC2SRGB, sRGB: true };
                case COMPRESSED_RGB8_PUNCHTHROUGH_ALPHA1_ETC2:
                    return { format: TextureFormat.ETC2RGB_Alpha1, sRGB: false };
                case COMPRESSED_SRGB8_PUNCHTHROUGH_ALPHA1_ETC2:
                    return { format: TextureFormat.ETC2SRGB_Alpha1, sRGB: true };

                /** astc */
                // todo astc 其他格式
                case COMPRESSED_RGBA_ASTC_4x4_KHR:
                    return { format: TextureFormat.ASTC4x4, sRGB: false };
                case COMPRESSED_RGBA_ASTC_6x6_KHR:
                    return { format: TextureFormat.ASTC6x6, sRGB: false };
                case COMPRESSED_RGBA_ASTC_8x8_KHR:
                    return { format: TextureFormat.ASTC8x8, sRGB: false };
                case COMPRESSED_RGBA_ASTC_10x10_KHR:
                    return { format: TextureFormat.ASTC10x10, sRGB: false };
                case COMPRESSED_RGBA_ASTC_12x12_KHR:
                    return { format: TextureFormat.ASTC12x12, sRGB: false };
                case COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:
                    return { format: TextureFormat.ASTC4x4SRGB, sRGB: true };
                case COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:
                    return { format: TextureFormat.ASTC6x6SRGB, sRGB: true };
                case COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:
                    return { format: TextureFormat.ASTC8x8SRGB, sRGB: true };
                case COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:
                    return { format: TextureFormat.ASTC10x10SRGB, sRGB: true };
                case COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:
                    return { format: TextureFormat.ASTC12x12SRGB, sRGB: true };
                default:
                    throw "KTX: UnSupported Compressed format.";
            }
        }
        else {
            if (glFormat == GL_FORMAT_RGBA && glInternalFormat == GL_INTERNALFORMAT_RGBA8 && glType == GL_DATATYPE_UNSIGNED_BYTE) {
                return { format: TextureFormat.R8G8B8A8, sRGB: false };
            }
            else if (glFormat == GL_FORMAT_RGBA && glInternalFormat == GL_INTERNALFORMAT_SRGB8_ALPHA8 && glType == GL_DATATYPE_UNSIGNED_BYTE) {
                return { format: TextureFormat.R8G8B8A8, sRGB: true };
            }
            else if (glFormat == GL_FORMAT_RGBA && glInternalFormat == GL_FORMAT_RGBA32F && glType == GL_DATATYPE_FLOAT) {
                return { format: TextureFormat.R32G32B32A32, sRGB: false };
            }
            else if (glFormat == GL_FORMAT_RGBA && glInternalFormat == GL_FORMAT_RGBA16F && glType == GL_DATATYPE_HALF_FLOAT) {
                return { format: TextureFormat.R16G16B16A16, sRGB: false };
            }
            else if (glFormat == GL_FORMAT_RGB && glInternalFormat == GL_FORMAT_RGB32F && glType == GL_DATATYPE_FLOAT) {
                return { format: TextureFormat.R32G32B32, sRGB: false };
            }
            else if (glFormat == GL_FORMAT_RGB && glInternalFormat == GL_FORMAT_RGB16F && glType == GL_DATATYPE_HALF_FLOAT) {
                return { format: TextureFormat.R16G16B16, sRGB: false };
            }
            else if (glFormat == GL_FORMAT_RGB && glInternalFormat == GL_FORMAT_SRGB8 && glType == GL_DATATYPE_UNSIGNED_BYTE) {
                return { format: TextureFormat.R8G8B8, sRGB: true };
            }
            else if (glFormat == GL_FORMAT_RGB && glInternalFormat == GL_INTERNALFORMAT_RGB8 && glType == GL_DATATYPE_UNSIGNED_BYTE) {
                return { format: TextureFormat.R8G8B8, sRGB: false };
            }
            else {
                throw "ktx: Unsupported UnCompressed image data.";
            }
        }
    }

    static getKTXTextureInfo(source: ArrayBuffer): KTXTextureInfo {
        const id = new Uint8Array(source, 0, IdentifierByteSize);
        if (KTX1FileIdentifier.every((b, i) => id[i] === b))
            return KTXTextureInfo.createKTX1Info(source);
        if (KTX2FileIdentifier.every((b, i) => id[i] === b))
            throw "ktx2 !";
        throw "ktx data wrong, not ktx1 or ktx2 buffer!";
    }

    static createKTX1Info(source: ArrayBuffer): KTXTextureInfo {

        let dataSize = Uint32Array.BYTES_PER_ELEMENT;

        let headerDataView = new DataView(source, IdentifierByteSize, dataSize * HeaderSize);

        let endianness = headerDataView.getUint32(0, true);
        let littleEndian = endianness == 0x04030201;

        // header
        let glType = headerDataView.getUint32(1 * dataSize, littleEndian);
        let glTypeSize = headerDataView.getUint32(2 * dataSize, littleEndian);
        let glFormat = headerDataView.getUint32(3 * dataSize, littleEndian);
        let glInternalFormat = headerDataView.getUint32(4 * dataSize, littleEndian);
        let glBaseInternalFormat = headerDataView.getUint32(5 * dataSize, littleEndian);
        let pixelWidth = headerDataView.getUint32(6 * dataSize, littleEndian);
        let pixelHeight = headerDataView.getUint32(7 * dataSize, littleEndian);
        let pixelDepth = headerDataView.getUint32(8 * dataSize, littleEndian);
        let numberOfArrayElements = headerDataView.getUint32(9 * dataSize, littleEndian);
        let numberOfFaces = headerDataView.getUint32(10 * dataSize, littleEndian);
        let numberOfMipmapLevels = headerDataView.getUint32(11 * dataSize, littleEndian);
        let bytesOfKeyValueData = headerDataView.getUint32(12 * dataSize, littleEndian);
        const { format, sRGB } = KTXTextureInfo.getLayaFormat(glFormat, glInternalFormat, glType, glTypeSize);

        let dimension = TextureDimension.Tex2D;
        if (format === TextureFormat.BC7) {
            // BC7 烘焙资源允许单层数组，文件中必须明确给出 mip 数量。
            if (!littleEndian || glType !== 0 || glTypeSize !== 1 || glBaseInternalFormat !== GL_FORMAT_RGBA ||
                pixelDepth !== 0 || !numberOfArrayElements || numberOfFaces !== 1 ||
                !pixelWidth || !pixelHeight || pixelWidth % 4 || pixelHeight % 4 ||
                !numberOfMipmapLevels || numberOfMipmapLevels > 1 + Math.floor(Math.log2(Math.max(pixelWidth, pixelHeight))))
                throw new Error("Invalid BC7 texture array header");
            dimension = TextureDimension.Texture2DArray;
        } else if (numberOfFaces > 1) {
            dimension = numberOfArrayElements > 1 ? TextureDimension.CubeArray : TextureDimension.Cube;
        } else if (numberOfArrayElements > 1) {
            dimension = TextureDimension.Texture2DArray;
        }

        return new KTXTextureInfo(source, glFormat == 0, sRGB, dimension, pixelWidth, pixelHeight, format,
            numberOfMipmapLevels || 1, bytesOfKeyValueData, KTX1HeaderBytes, numberOfArrayElements);
    }

    constructor(public source: ArrayBuffer, public compress: boolean, public sRGB: boolean, public dimension: TextureDimension,
        public width: number, public height: number, public format: TextureFormat, public mipmapCount: number,
        public bytesOfKeyValueData: number, public headerOffset: number, public layers: number = 0) {
    }

}
