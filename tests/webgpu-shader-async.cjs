// Run with node --test tests/webgpu-shader-async.cjs. No browser or GPU required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const ts = require('typescript');

const src = path.resolve(__dirname, '../src/layaAir');
const driver = 'laya/RenderDriver/WebGPUDriver';
const web = 'laya/RenderDriver/RenderModuleData/WebModuleData';
const compiled = new Map();

function load(relative, deps, globals = {}) {
    const file = path.join(src, relative + '.ts');
    if (!compiled.has(file)) {
        const source = fs.readFileSync(file, 'utf8');
        compiled.set(file, ts.transpileModule(source, {
            compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS }
        }).outputText);
    }
    const exports = {};
    vm.runInNewContext(compiled.get(file), {
        exports, require: () => deps, console, ...globals
    }, { filename: file });
    Object.assign(deps, exports);
    return exports;
}

function fixture(translate) {
    const modules = [], local = [], requests = [], errors = [];
    const device = {
        createShaderModule({ code }) {
            modules.push(code);
            return { code };
        }
    };
    const shaderCompiler = {
        glslang: {
            glsl450_to_spirv(code) {
                local.push(code);
                return { success: true, spirv: Buffer.from(code) };
            }
        },
        naga: { spirv_to_wgsl: bytes => Buffer.from(bytes).toString() }
    };
    const engine = { shaderCompiler, getDevice: () => device, propertyNameToID: () => 1 };
    const deps = {
        Laya: { addBeforeInitCallback() {} },
        LayaGL: { renderEngine: engine }, WebGPURenderEngine: { _instance: engine },
        Shader3D: { getDefineByName: () => ({ _index: 0, _value: 1 }), _getNamesByDefineData() {} },
        ShaderMRT: { defineName: 'LAYA_MRT' },
        ShaderCompileDefineBase: class {}, RenderState: class { setNull() {} },
        WebGPURenderContext3D: { _instance: { preDrawUniformMaps: [] } },
        WebGPUBindGroupHelper: { createBindPropertyInfoArrayByCommandMap: () => [] },
        isWebGEGLSLSupportEnabled: () => false,
        WebGPUShaderTranslationWorker: {
            forDevice(requestedDevice) {
                assert.equal(requestedDevice, device);
                assert.ok(translate, 'Worker translation is disabled');
                return { translate(source) { requests.push(source); return translate(); } };
            }
        },
        GLSLForVulkanGenerator: {
            process(names, attributes, sets) {
                sets.set(3, []);
                return { vertex: 'vs', fragment: 'fs' };
            }
        }
    };
    load('Config', deps);
    load(web + '/WebDefineDatas', deps);
    load(web + '/WebShaderPass', deps);
    load('laya/RenderEngine/RenderShader/ShaderPass', deps);
    const quiet = { ...console, error: (...args) => errors.push(args), warn: (...args) => errors.push(args) };
    load(driver + '/RenderDevice/WebGPUShaderInstance', deps, { console: quiet });
    load(driver + '/RenderDevice/WebGPURenderDeviceFactory', deps);
    const factory = deps.LayaGL.renderDeviceFactory = new deps.WebGPURenderDeviceFactory();
    factory.createGlobalUniformMap = () => ({ _idata: new Map(), _textureCount: 0 });

    const pass = Object.create(deps.ShaderPass.prototype);
    pass.name = 'Forward';
    pass._owner = { _owner: { name: 'example' }, _attributeMap: {}, _uniformMap: new Map() };
    pass.moduleData = new deps.WebShaderPass(pass);
    pass.moduleData.attributeLocations = new Set();
    pass.moduleData.validDefine = new deps.WebDefineDatas();
    pass.nodeCommonMap = [];
    pass.additionShaderData = [];
    const variant = () => pass.withCompile(new deps.WebDefineDatas(), false, 0);
    if (translate) deps.Config.shaderTranslationWorker = true;
    return { config: deps.Config, variant, modules, local, requests, errors };
}

const settle = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

test('default translation is synchronous and cached', () => {
    const f = fixture();
    assert.equal(f.config.shaderTranslationWorker, false);
    const shader = f.variant();
    assert.equal(shader.complete, true);
    assert.equal(f.variant(), shader);
    assert.deepEqual(f.local, ['vs', 'fs']);
    assert.deepEqual(f.modules, f.local);
});

test('one pending variant uses one Worker request and publishes both returned stages', async () => {
    const job = deferred();
    const f = fixture(() => job.promise);
    const shader = f.variant();
    assert.equal(f.variant(), shader);
    assert.equal(shader.complete, false);
    assert.deepEqual(f.modules, []);
    assert.equal(f.requests.length, 1);
    assert.equal(f.requests[0].vertex, 'vs');
    assert.equal(f.requests[0].fragment, 'fs');
    job.resolve({ vertex: 'worker-vs', fragment: 'worker-fs' });
    await settle();
    assert.equal(f.variant(), shader);
    assert.equal(shader.complete, true);
    assert.deepEqual(f.modules, ['worker-vs', 'worker-fs']);
    assert.deepEqual(f.local, []);
});

test('unavailable or failed Worker startup falls back to the local compiler once', async () => {
    for (const unavailable of [null, Promise.resolve(null)]) {
        const f = fixture(() => unavailable);
        const shader = f.variant();
        if (unavailable === null) assert.equal(shader.complete, true);
        await settle();
        assert.equal(shader.complete, true);
        assert.equal(f.variant(), shader);
        assert.equal(f.requests.length, 1);
        assert.deepEqual(f.local, ['vs', 'fs']);
        assert.deepEqual(f.modules, f.local);
    }
});

test('a rejected shader or disposal during translation keeps the instance undrawable', async () => {
    for (const dispose of [false, true]) {
        const job = deferred();
        const f = fixture(() => job.promise);
        const shader = f.variant();
        if (dispose) {
            shader._disposeResource();
            job.resolve({ vertex: 'worker-vs', fragment: 'worker-fs' });
        } else {
            job.reject(new Error('invalid fragment source'));
        }
        await settle();
        assert.equal(shader.complete, false);
        assert.deepEqual(f.local, []);
        assert.deepEqual(f.modules, []);
        if (!dispose) assert.ok(f.errors.length > 0);
    }
});

test('one translation Worker per device routes reversed replies and closes on device loss', async () => {
    const lost = deferred();
    const device = { lost: lost.promise };
    const messages = [], workers = [];
    class Worker {
        constructor() { workers.push(this); }
        postMessage(message) { messages.push(message); }
        terminate() { this.terminated = true; }
    }
    const scripts = ['glsl/shader_compiler_web.js', 'naga/nagabind.js'].map(file => ({ src: 'https://example.invalid/' + file }));
    const { WebGPUShaderTranslationWorker } = load(driver + '/RenderDevice/ShaderCompiler/WebGPUShaderTranslationWorker', {
        WasmAdapter: { locateFileDefault: (file, dir) => dir + file }
    }, { Worker, URL, document: { scripts }, setTimeout, clearTimeout });
    const translator = WebGPUShaderTranslationWorker.forDevice(device);
    const translate = name => translator.translate({ vertex: 'vs-' + name, fragment: 'fs-' + name }, false, false);
    const first = translate('first');
    assert.equal(WebGPUShaderTranslationWorker.forDevice(device), translator);
    const second = translate('second');
    assert.equal(workers.length, 1);
    const [worker] = workers;
    worker.onmessage({ data: { ready: true } });
    assert.equal(messages.length, 3);
    assert.equal(messages[0].init.glslang, scripts[0].src);
    assert.equal(messages[0].init.naga, scripts[1].src);
    for (const { id, source } of [messages[2], messages[1]]) {
        worker.onmessage({ data: { id, vertex: source.vertex, fragment: source.fragment } });
    }
    assert.equal((await first).vertex, 'vs-first');
    assert.equal((await second).fragment, 'fs-second');
    const pending = translate('pending');
    lost.resolve();
    await assert.rejects(pending, /device lost/i);
    assert.equal(worker.terminated, true);
});
