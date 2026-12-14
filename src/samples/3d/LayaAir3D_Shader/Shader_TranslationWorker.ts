import { Config } from "Config";
import { Laya } from "Laya";
import { Camera, CameraClearFlags } from "laya/d3/core/Camera";
import { MeshSprite3D } from "laya/d3/core/MeshSprite3D";
import { Scene3D } from "laya/d3/core/scene/Scene3D";
import { PrimitiveMesh } from "laya/d3/resource/models/PrimitiveMesh";
import { Stage } from "laya/display/Stage";
import { Text } from "laya/display/Text";
import { Event } from "laya/events/Event";
import { Color } from "laya/maths/Color";
import { Vector3 } from "laya/maths/Vector3";
import { Shader3D, ShaderFeatureType } from "laya/RenderEngine/RenderShader/Shader3D";
import { SubShader } from "laya/RenderEngine/RenderShader/SubShader";
import { Material } from "laya/resource/Material";
import { Browser } from "laya/utils/Browser";
import SimpleShaderVS from "./customShader/simpleShader.vs";

/** ?sample=shaderWorker 开启 Worker，加 &worker=0 对比主线程同步转译。 */
export class Shader_TranslationWorker {
    constructor() {
        Laya.init(0, 0).then(() => this.start());
    }

    private start(): void {
        Laya.stage.scaleMode = Stage.SCALE_FULL;
        Laya.stage.screenMode = Stage.SCREEN_NONE;
        const useWorker = Browser.getQueryString("worker") !== "0";
        const button = Laya.stage.addChild(new Text());
        button.size(320, 42);
        button.align = "center";
        button.valign = "middle";
        button.fontSize = 16;
        button.color = "#ecf6ff";
        button.bgColor = "#203858";
        button.text = useWorker ? "Worker 开关已打开  ·  点击关闭" : "Worker 开关已关闭  ·  点击打开";
        button.on(Event.CLICK, this, () => {
            // 重新加载，保证两种模式都从空的 Shader 缓存开始。
            const url = new URL(location.href);
            url.searchParams.set("sample", "shaderWorker");
            url.searchParams.set("worker", useWorker ? "0" : "1");
            location.href = url.href;
        });

        const scene = Laya.stage.addChildAt(new Scene3D(), 0);
        const camera = scene.addChild(new Camera(0, 0.1, 20));
        camera.transform.position = new Vector3(0, 0, 5);
        camera.clearFlag = CameraClearFlags.SolidColor;
        camera.clearColor = new Color(0.005, 0.01, 0.025, 1);
        camera.orthographic = true;
        const resize = () => {
            button.pos((Laya.stage.width - button.width) / 2, 20);
            camera.orthographicVerticalSize = Math.max(5.6, 4.4 / camera.aspectRatio);
        };
        Laya.stage.on(Event.RESIZE, this, resize);
        resize();

        const previous = Config.shaderTranslationWorker;
        scene.once(Event.UNDISPLAY, this, () => {
            Config.shaderTranslationWorker = previous;
            Laya.stage.off(Event.RESIZE, this, resize);
            Laya.timer.clearAll(this);
        });
        // 先画出按钮，再让球体首次绘制触发转译。Shader 就绪后由正常渲染流程画出。
        Laya.timer.frameOnce(2, this, () => {
            Config.shaderTranslationWorker = useWorker;
            this.createSpheres(scene);
        });
    }

    private createSpheres(scene: Scene3D): void {
        const name = "Sample.ShaderTranslationWorker";
        if (!Shader3D.find(name)) {
            const shader = Shader3D.add(name);
            shader.shaderType = ShaderFeatureType.D3;
            const subShader = new SubShader();
            shader.addSubShader(subShader);
            subShader.addShaderPass(SimpleShaderVS, fragmentShader);
        }

        // 四个宏组合出 16 个变体。列决定条纹密度，行决定颜色。
        const defines = ["BAND_A", "BAND_B", "TINT_A", "TINT_B"].map(key => Shader3D.getDefineByName(key));
        const mesh = PrimitiveMesh.createSphere(0.45, 40, 48);
        for (let i = 0; i < 16; i++) {
            const material = new Material();
            material.setShaderName(name);
            for (let bit = 0; bit < defines.length; bit++) {
                if (i & (1 << bit)) material.addDefine(defines[bit]);
            }
            const sphere = scene.addChild(new MeshSprite3D(mesh));
            sphere.transform.position = new Vector3(i % 4 - 1.5, 1.5 - Math.floor(i / 4), 0);
            sphere.meshRenderer.sharedMaterial = material;
        }
    }
}

const fragmentShader = `
#include "Scene.glsl";
#include "Color.glsl";
varying vec3 v_Normal;

void main() {
    float bands = 4.0;
    float tint = 0.0;
#ifdef BAND_A
    bands += 4.0;
#endif
#ifdef BAND_B
    bands += 8.0;
#endif
#ifdef TINT_A
    tint += 1.1;
#endif
#ifdef TINT_B
    tint += 2.2;
#endif
    vec3 n = normalize(v_Normal);
    float wave = sin(bands * (n.y + 0.25 * n.x) + 2.0 * u_Time);
    vec3 color = 0.52 + 0.46 * cos(vec3(3.0, 1.2, 0.0) + tint + 0.6 * wave);
    float light = max(dot(n, normalize(vec3(-0.5, 0.8, 0.7))), 0.0);
    gl_FragColor = outputTransform(vec4(color * (0.18 + 0.82 * light), 1.0));
}`;
