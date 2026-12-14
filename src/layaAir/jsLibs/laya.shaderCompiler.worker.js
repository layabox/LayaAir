let initialized;

async function initialize({ glslang, glslangWasm, naga }) {
    // The unmodified browser glue exports its factories on window.
    self.window = self;
    self.Laya = {
        WasmAdapter: {
            create: factory => () => factory({ locateFile: () => glslangWasm })
        }
    };
    importScripts(glslang, naga);
    const [compiler] = await Promise.all([
        self.ShaderCompiler(),
        self.wasm_bindgen({ module_or_path: new URL("nagabind_bg.wasm", naga).href })
    ]);
    self.postMessage({ ready: true });
    return compiler;
}

function translateStage(compiler, glsl, stage, splitSamplers, nativeGLSL, useSPIRV) {
    if (nativeGLSL && !splitSamplers) return null;
    const result = splitSamplers
        ? compiler.glsl450_combine_to_spirv(glsl, stage, true)
        : compiler.glsl450_to_spirv(glsl, stage);
    if (!result.success) throw new Error(stage + ": " + result.info_log);
    const { buffer, byteOffset, byteLength } = result.spirv;
    if (useSPIRV) return buffer.slice(byteOffset, byteOffset + byteLength);
    return self.wasm_bindgen.spirv_to_wgsl(new Uint8Array(buffer, byteOffset, byteLength), false);
}

async function translate({ id, source, nativeGLSL, useSPIRV }) {
    const compiler = await initialized;
    if (!compiler) return;
    const vertex = translateStage(compiler, source.vertex, "vertex", source.vertexSamplerParams, nativeGLSL, useSPIRV);
    const fragment = translateStage(compiler, source.fragment, "fragment", source.fragmentSamplerParams, nativeGLSL, useSPIRV);
    const transfers = [vertex, fragment].filter(value => value instanceof ArrayBuffer);
    self.postMessage({ id, vertex, fragment }, transfers);
}

function unavailable() {
    self.postMessage({ unavailable: true });
}

self.onmessage = ({ data }) => {
    if (data.init)
        initialized = initialize(data.init).then(undefined, unavailable);
    else
        translate(data).then(undefined, error => self.postMessage({ id: data.id, error: String(error) }));
};
self.onmessageerror = unavailable;
