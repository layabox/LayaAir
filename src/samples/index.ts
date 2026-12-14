import "./engine";

import { Resource } from "laya/resource/Resource";
import { Main } from "./Main";
import { Laya3D } from "Laya3D";
import { btPhysicsCreateUtil } from "laya/Physics3D/Bullet/btPhysicsCreateUtil";
import { Physics2D } from "laya/physics/Physics2D";
import { physics2DwasmFactory } from "laya/physics/factory/physics2DwasmFactory"
import "laya/platform/BrowserAdapter";
import "laya/platform/DeviceAdapter";
import "laya/platform/FontAdapter";
import "laya/platform/MediaAdapter";
import "laya/platform/PlatformAdapters";
import "laya/platform/StorageAdapter";
import "laya/platform/TextInputAdapter";
import { TextureDemo } from "./3d/LayaAir3D_Texture/TextureDemo";
import { Shader_TranslationWorker } from "./3d/LayaAir3D_Shader/Shader_TranslationWorker";
import { Browser } from "laya/utils/Browser";
import { IDE_entrySceneLoad } from "./3d/LayaAir3D_Scene3D/LoadIDEExport/IDE_entrySceneLoad";
import { IDE_anySceneLoad } from "./3d/LayaAir3D_Scene3D/LoadIDEExport/IDE_anySceneLoad";

Resource.DEBUG = false;
Physics2D.I._factory = new physics2DwasmFactory();
Laya3D.PhysicsCreateUtil = new btPhysicsCreateUtil();
/** 是否使用 WebGPU，使用的话需要设置为true */
var useWebGPU = false;
async function start() {
    const shaderWorkerDemo = Browser.getQueryString("sample") === "shaderWorker";
    if (useWebGPU || (shaderWorkerDemo && navigator.gpu)) {
        var webGPUFile = './importWebGPU';//使用变量，避免tsc检查，因为有时候没有webgpu源码
        await import(webGPUFile)
    } else {
        await import("./importWebGL")
    }
    //初始化入口，如果需要默认访问某个指定DEMO，填入第三个参数
    new Main(true, false, shaderWorkerDemo ? Shader_TranslationWorker : TextureDemo);
}

start();
//启动后，可以在bin目录下启动anywhere等web服务访问
//
// new IDE_entrySceneLoad();
// new IDE_anySceneLoad();
