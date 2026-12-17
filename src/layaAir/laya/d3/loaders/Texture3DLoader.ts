import { RenderCapable } from "../../RenderEngine/RenderEnum/RenderCapable";
import { LayaGL } from "../../layagl/LayaGL";
import { ILoadTask, IResourceLoader, Loader } from "../../net/Loader";
import { URL } from "../../net/URL";
import { KTXTextureInfo } from "../../RenderEngine/KTXTextureInfo";
import { FilterMode } from "../../RenderEngine/RenderEnum/FilterMode";
import { AssetDb } from "../../resource/AssetDb";
import { Texture2DArray } from "../../resource/Texture2DArray";
import { Byte } from "../../utils/Byte";
import { Utils } from "../../utils/Utils";

var internalResources: Record<string, any> = {};

/**
 * @ignore
 * @en Used for loading 2D texture array resources(.tex2darray).
 * @zh 用于加载纹理数组资源（.tex2darray）。
 */
export class Texture2DArrayLoader implements IResourceLoader {

    constructor() {
        if (!internalResources) {
            internalResources = {
                "default": Texture2DArray.defaultTexture
            };
        }
    }

    /**
     * @en Load a 2D texture array from the specified URL.
     * @param task The load task that contains the URL and other loading options.
     * @returns A promise that resolves with the loaded texture array or null if loading fails.
     * @zh 加载指定的纹理数组资源。
     * @param task 包含 URL 和其他加载选项的加载任务。
     * @returns 一个Promise，加载成功时解析为加载的纹理数组，加载失败时为 null。
     */
    load(task: ILoadTask) {
        // todo internal resources
        if (task.url.indexOf("internal/") != -1) {
            const tex = internalResources[Utils.getBaseName(task.url)];
            if (tex) {
                return Promise.resolve(tex);
            }
        }

        return task.loader.fetch(task.url, "arraybuffer", task.progress.createCallback(), task.options).then((payload) => {
            if (!payload)
                return null;

            // Published BC7 arrays contain KTX bytes. In the editor the JSON points to a baked subasset.
            if (payload instanceof ArrayBuffer && new Uint8Array(payload)[0] === 0xAB)
                return this.loadBC7(payload);
            const data = payload instanceof ArrayBuffer ? JSON.parse(new Byte(payload).readUTFBytes().replace(/^\uFEFF/, "")) : payload;
            if (!data)
                return null;
            if (data.bc7Compression) {
                const url = AssetDb.inst.getSubAssetURL(task.url, task.uuid, "0", "ktx");
                return task.loader.fetch(url, "arraybuffer", task.progress.createCallback(), task.options).then(buffer => this.loadBC7(buffer));
            }

            let width = data.width;
            let height = data.height;
            let depth = data.depth;
            let format = data.format;
            let mipmap = data.mipmap;
            let sRGB = data.sRGB;
            let premultiplyAlpha = !!data.premultiplyAlpha;
            let invertY = !!data.invertY;

            let textures: Array<string> = data.textures;

            let urls = [];
            let basePath: string = URL.getPath(task.url);
            for (let i = textures.length - 1; i >= 0; i--) {
                urls.unshift(URL.join(basePath, task.uuid ? URL.getResURLByUUID(textures[i]) : textures[i]));
            }            
            let options = task.options;
            return Promise.all(urls.map((url) => {
                if (url) {
                    return task.loader.fetch(url, "image", task.progress.createCallback(), task.options).then(image => {
                        if (LayaGL.textureContext.needBitmap) {
                            if (image instanceof ImageBitmap) {
                                return image;
                            }
                            else {
                                return createImageBitmap(image, options.workerLoaderOptions || { premultiplyAlpha: premultiplyAlpha ? "premultiply" : "none" })
                            }
                        }
                        else {
                            return image;
                        }
                    });
                }
                else {
                    return Promise.resolve(null);
                }
            })).then(images => {

                if (LayaGL.renderEngine.getCapable(RenderCapable.Texture3D)) {
                    const tex = new Texture2DArray(width, height, depth, format, mipmap, false, sRGB);
                    tex.setImageData(images, premultiplyAlpha, invertY);
                    this.applySampler(tex, data.sampler);
                    return tex;
                }
                else {
                    return null;
                }
            });
        });
    }

    private loadBC7(buffer: ArrayBuffer): Texture2DArray {
        if (!LayaGL.renderEngine.getCapable(RenderCapable.Texture3D))
            return null;
        const { info, layers, sampler } = KTXTextureInfo.parseBCArray(buffer);
        const texture = new Texture2DArray(info.width, info.height, layers, info.format, info.mipmapCount > 1, false, info.sRGB);
        try {
            LayaGL.textureContext.setTextureKTXData(texture._texture, info);
            if (sampler?.filterMode == null)
                texture.filterMode = texture.mipmap ? FilterMode.Trilinear : FilterMode.Bilinear;
            this.applySampler(texture, sampler);
            return texture;
        } catch (error) {
            texture.destroy();
            throw error;
        }
    }

    private applySampler(texture: Texture2DArray, sampler?: { wrapModeU?: number, wrapModeV?: number, filterMode?: number, anisoLevel?: number }) {
        if (!sampler) return;
        if (sampler.filterMode != null) texture.filterMode = sampler.filterMode;
        if (sampler.wrapModeU != null) texture.wrapModeU = sampler.wrapModeU;
        if (sampler.wrapModeV != null) texture.wrapModeV = sampler.wrapModeV;
        if (sampler.anisoLevel != null) texture.anisoLevel = sampler.anisoLevel;
    }
}

Loader.registerLoader(["tex2darray"], Texture2DArrayLoader, Loader.TEXTURE2DARRAY);