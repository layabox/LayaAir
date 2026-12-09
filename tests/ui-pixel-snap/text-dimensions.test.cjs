const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '../../src/layaAir/laya');
const pipeline = 'display/Scene2DSpecial/GraphicsRenderPipeline/';
const cache = new Map();
const mocks = new Map();
function mock(file, value) { mocks.set(path.resolve(root, file) + '.ts', value); }
function load(file) {
    const filename = path.resolve(root, file.endsWith('.ts') ? file : file + '.ts');
    if (mocks.has(filename)) return mocks.get(filename);
    if (cache.has(filename)) return cache.get(filename);
    const exports = {};
    cache.set(filename, exports);
    const code = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: {target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS}
    }).outputText;
    vm.runInNewContext(code, {exports, require(name) {
        return load(path.resolve(path.dirname(filename), name));
    }}, {filename});
    return exports;
}

// Keep rendering-device dependencies out of Node; use real command, compiler,
// retained command stream, matrix helpers and material lifecycle implementations.
mock('utils/Utils', {Utils: {}});
mock('utils/Browser', {Browser: {}});
mock('../Config', {Config: {uvClipMode: 'gpu'}});
mock('webgl/shader/d2/Shader2D', {Shader2D: {}});
mock('webgl/shader/d2/ShaderDefines2D', {ShaderDefines2D: {}});
mock('RenderEngine/RenderShader/Shader3D', {Shader3D: {}, ShaderFeatureType: {D2_BaseRenderNode2D: 2}});
mock('utils/ColorUtils', {ColorUtils: {create(value) { assert.equal(typeof value, 'number'); return {numColor: value}; }}});
mock('webgl/utils/UVClippingUtils', {});
mock('webgl/utils/TextureArrayRegistry2D', {});
mock('display/mesh/MeshFactory', {});
mock('resource/Texture', {Texture: class Texture {}});
const GraphicsDefines = {_factory: null, GRAPHICS_MAX_VERTEX: 65536, GRAPHICS_INDEX_ARRAY_TYPE: Uint16Array};
mock('webgl/shader/d2/GraphicsDefines', {GraphicsDefines});
const LayaGL = {render2DRenderPassFactory: {
    createGraphicsCommandStreamDataHandle() { return {setGraphicsHandleUpdateBuffer() {}}; },
    createMesh2DRenderDataHandle() { return {destroy() {}}; }
}};
mock('layagl/LayaGL', {LayaGL});
const processor = {};
mock('display/Render2DProcessor', {Render2DProcessor: processor});

const {GraphicsCompileContext} = load(pipeline + 'GraphicsCompileContext');
const {Matrix} = load('maths/Matrix');
processor.compileContext = new GraphicsCompileContext();

const context = processor.compileContext;
const texture = {destroyed:false};
const uv = [0,0,1,0,1,1,0,1];
context._mode = {};
context._resolveBaseTextureResource = t => t;
context._opAlpha = a => a;
context._opBlend = () => 0;
let quad;
context._writeTextureQuad = (...args) => quad=args;
for (const snap of [false,true]) for (const matrix of [null,new Matrix(1,0,0,1,0.25,0.5),new Matrix(1.25,0,0,1.5,0.25,0.5)]) {
    context._matrixState = () => matrix;
    context._appendTextTexture(texture,0.25,0.5,78.5,13.5,uv,0xffffffff,0,snap);
    assert.equal(quad[0],0.25);assert.equal(quad[1],0.5);
    assert.equal(quad[2]*2,157);assert.equal(quad[3],13.5);
    assert.equal(quad[12],matrix);
}
const {GraphicsGeometryHelper} = load(pipeline+'GraphicsPipelineHelpers');
const points=[], texcoords=[];
GraphicsGeometryHelper.writeTextQuad(points,texcoords,0.25,0.5,78.5,13.5,uv,13,true,null,false);
assert.equal(points[2]-points[0],78.5);
assert.equal(points[7]-points[1],13.5);
console.log('Text dimensions: 157 texels stay 78.5 logical units in both switch modes; italic geometry retains exact extents');
