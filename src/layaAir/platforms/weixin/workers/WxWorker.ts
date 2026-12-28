// Compiled separately from the main-thread adapter. Each worker has its own scope.
export {};

declare const worker: WechatMinigame.Worker & Pick<WechatMinigame.Wx, "downloadFile">;

function downloadImage(url: string): void {
    const done = (path: string) => worker.postMessage({ type: "Image", url, path });
    try {
        worker.downloadFile({
            url,
            success: res => done(res.statusCode == null || res.statusCode === 200 ? res.tempFilePath : null),
            fail: () => done(null)
        });
    } catch {
        done(null);
    }
}

let compiler: Promise<any>;

async function initCompiler({ glslangWasm, nagaWasm }: { glslangWasm: string, nagaWasm: string }) {
    if (typeof WXWebAssembly === "undefined") throw new Error("WXWebAssembly unavailable");

    // The compiler bindings use window and Laya.WasmAdapter. Only the shader worker loads them.
    const scope = globalThis as any;
    const paths: Record<string, string> = { "shader_compiler_web.wasm": glslangWasm, "nagabind_bg.wasm": nagaWasm };
    const instantiateWasm = (file: string, imports: WXWebAssembly.Imports) => WXWebAssembly.instantiate(paths[file], imports);
    scope.window = {};
    scope.Laya = {
        WasmAdapter: {
            instantiateWasm,
            create: (factory: Function, file: string) => () => new Promise((resolve, reject) => {
                factory({
                    instantiateWasm(imports: WXWebAssembly.Imports, receive: Function) {
                        // Emscripten does not propagate failures of this async hook.
                        instantiateWasm(file, imports).then((result: any) => receive(result.instance)).catch(reject);
                    }
                }).then(resolve, reject);
            })
        }
    };
    if (typeof TextDecoder === "undefined" || typeof TextEncoder === "undefined")
        require("./polyfill.js");
    require("./shader_compiler_web.js");
    require("./nagabind.js");
    const [glslang] = await Promise.all([scope.window.ShaderCompiler(), scope.window.wasm_bindgen()]);
    worker.postMessage({ ready: true });
    return glslang;
}

worker.onMessage(async ({ url, init, id, source, nativeGLSL, useSPIRV }: any) => {
    if (url != null) return downloadImage(url);
    if (init) {
        compiler = initCompiler(init).catch(() => worker.postMessage({ unavailable: true }));
        return;
    }
    const glslang = await compiler;
    if (!glslang) return;
    function translate(stage: "vertex" | "fragment", splitSamplers: boolean) {
        if (nativeGLSL && !splitSamplers) return null;
        const result = splitSamplers
            ? glslang.glsl450_combine_to_spirv(source[stage], stage, true)
            : glslang.glsl450_to_spirv(source[stage], stage);
        if (!result.success) throw new Error(stage + ": " + result.info_log);
        const { buffer, byteOffset, byteLength } = result.spirv;
        if (useSPIRV) return buffer.slice(byteOffset, byteOffset + byteLength);
        return (window as any).wasm_bindgen.spirv_to_wgsl(new Uint8Array(buffer, byteOffset, byteLength), false);
    }
    try {
        const vertex = translate("vertex", source.vertexSamplerParams);
        const fragment = translate("fragment", source.fragmentSamplerParams);
        worker.postMessage({ id, vertex, fragment });
    } catch (error) {
        worker.postMessage({ id, error: String(error) });
    }
});
