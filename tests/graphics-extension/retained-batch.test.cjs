const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');
const ts = require('typescript');

// Use the working tree's batch, pool, vector and WebGPU ShaderData implementations.
// The device double allocates geometry metadata only. No browser or prebuilt engine is required.
const root = path.resolve(__dirname, '../../src/layaAir/laya');
const web = 'RenderDriver/RenderModuleData/WebModuleData/';
const shader = {};
const engine = {isWebGPU: true, _texGammaDefine: {}, _framePassCount: 0};
let nowMs = 0;
const shared = {
    Shader2D: {graphicsShader: {getSubShaderAt: () => shader}},
    WebGPURenderEngine: {_instance: engine}, Stat: {loopCount: 0},
    LayaGL: {renderEngine: engine}, DepthStencilParam: class {},
    Resource: class {}, WebGPUDeviceBuffer: class {}, WebGPUInternalTex: class {
        shaderDatas = new Map();
    },
    Matrix3x3: class {}, Matrix4x4: class {}, Color: class {},
    GraphicsDefines: {GRAPHICS_INDEX_BYTE_SIZE: 2, GRAPHICS_INDEX_FORMAT: 0},
    Web2DGraphicsIndexBatchBuffer: class {clearBufferViews() {} destroy() {}},
    GRAPHICS_INFO_VERTEX_BLOCK_SIZE: 256
};
function load(file, bindings = shared) {
    const filename = path.join(root, file + '.ts');
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: {target: ts.ScriptTarget.ES2021, module: ts.ModuleKind.CommonJS}
    });
    const exports = {};
    vm.runInNewContext(compiled.outputText, {exports, require: () => bindings, performance: {now: () => nowMs}}, {filename});
    Object.assign(bindings, exports);
}
for (const file of ['maths/MathUtils3D', 'maths/Vector2', 'maths/Vector4', 'maths/Vector3',
    'Const', 'maths/Matrix', 'webgl/canvas/BlendMode',
    'RenderEngine/RenderEnum/BufferTargetType', 'RenderEngine/RenderEnum/RenderPologyMode',
    'RenderEngine/RenderEnum/DrawType', 'utils/Pool', 'utils/SingletonList',
    'RenderDriver/DriverDesign/RenderDevice/ShaderData', 'webgl/shader/d2/ShaderDefines2D',
    web + 'WebDefineDatas', 'RenderDriver/WebGPUDriver/RenderDevice/WebGPUShaderData',
    web + '2D/WebGraphicsOp2DRuntimeBuffers', web + '2D/WebRenderStruct2D', web + '2D/WebGraphicsBatch']) load(file);

const {WebGraphicsBatch, WebGraphicsRenderUnit, WebGraphicsRenderUnitPool, WebGPUShaderData,
    ShaderDefines2D: defs, Vector4} = shared;
// Give the standard texture uniforms distinct slots as the engine initializer does.
Object.assign(defs, {UNIFORM_SPRITETEXTURE: 1, UNIFORM_SPRITETEXTURE_ARRAY: 2, UNIFORM_TEXRANGE: 3});
const buffer = {};
// 合批、缓冲区和视图使用引擎的实际实现，只模拟 GPU 对象。
function spineFixture(backend) {
    const resource = () => ({destroy() { this.destroyed = true; }, setData() {}, setDataLength() {}, _setIndexDataLength() {}});
    const dirty = new Set();
    const local = {
        ...shared, SpineConst: {VERTEX_TWOCOLOR: 8, NORMAL_VERTEX_LENGTH: 64}, SpineShaderInit: {},
        WebRender2DPass: {setBuffer: b => dirty.add(b)},
        LayaGL: {
            renderEngine: backend === 'webgpu' ? {isWebGPU: true} : backend === 'webgl' ? {gl: {}} : {getDevice() {}},
            renderDeviceFactory: {
                createVertexBuffer: resource, createIndexBuffer: resource,
                createBufferState: () => ({...resource(), applyState() {}}),
                createRenderGeometryElement: geometry
            },
            render2DRenderPassFactory: {createRenderElement2D: () => {
                // 统计会触发后端重建绘制元素缓存的赋值次数。
                const values = {}, element = {rebuilds: 0};
                for (const key of ['materialShaderData', 'subShader', 'value2DShaderData']) {
                    Object.defineProperty(element, key, {
                        get: () => values[key],
                        set(value) { if (values[key] !== value) { values[key] = value; element.rebuilds++; } }
                    });
                }
                Object.defineProperty(element, 'nodeCommonMap', {
                    get: () => values.names,
                    set(names) { values.names = [...names]; element.rebuilds++; }
                });
                return element;
            }}
        }
    };
    load('RenderEngine/RenderEnum/IndexFormat', local);
    for (const name of ['SpineWholeBuffer', 'SpineBufferDataView', 'SpineNormalBatch'])
        load('spine/web/base/2d/batch/' + name, local);
    const provider = new local.SpineNormalBatch();

    function element(binding) {
        const view = new local.SpineBufferView(32, 6);
        Object.assign(view, {vertexCount: 4, vertexBufferLength: 32, indexCount: 6, indexBufferLength: 6, geometry: geometry()});
        const normalUpdater = {getViewForGeometry: value => value === view.geometry ? view : undefined};
        return {
            owner: {renderDataHandler: {normalUpdater}, globalRenderData: null}, subShader: shader, value2DShaderData: {},
            renderStateIsBySprite: true, stencilClipState: null, nodeCommonMap: ['Sprite2D'],
            geometry: Object.assign(view.geometry, {indexFormat: 0}), view, ...binding
        };
    }
    // 此处共用材质的元素会合并成一个批次。
    const group = (count = 2) => {
        const binding = {materialShaderData: {}};
        return Array.from({length: count}, () => element(binding));
    };
    function frame(groups) {
        provider.reset();
        const elements = groups.flat(), output = [];
        if (elements.length)
            provider.batch({elements, add: e => output.push(e)}, 0, elements.length - 1);
        for (const buffer of dirty) buffer._upload();
        dirty.clear();
        return output;
    }
    return {provider, group, frame};
}

/** 将各个绘制范围按 [偏移量, 索引数] 的顺序展开为一维数组。 */
function drawRanges(element) {
    return Array.from(element.geometry.drawParams.elements).slice(0, element.geometry.drawParams.length);
}

test('every WebGPU Spine batch keeps its output element, however many a frame draws', () => {
    for (const count of [1, 2, 3, 4, 5, 8]) {
        const {provider, group, frame} = spineFixture('webgpu');
        const groups = Array.from({length: count}, () => group());
        const first = frame(groups), rebuilds = first.map(e => e.rebuilds);
        assert.equal(new Set(first).size, count);
        let previous = first.map(e => e.geometry.bufferState);
        for (let i = 0; i < 8; i++) {
            const output = frame(groups);
            const buffers = output.map(e => e.geometry.bufferState);
            assert.deepEqual(output.map(e => first.indexOf(e)), first.map((_, k) => k), `${count} batches`);
            assert.deepEqual(output.map(e => e.rebuilds), rebuilds, `${count} batches`);
            assert.equal(new Set(buffers).size, count, 'each batch draws from a buffer of its own');
            buffers.forEach(b => assert.equal(previous.includes(b), false, 'a buffer still holding views is not reused'));
            output.forEach(e => assert.deepEqual(drawRanges(e), [0, 12]));
            previous = buffers;
        }
        provider.destroy();
    }
});

for (const backend of ['webgl', 'other']) test(`${backend} recycles Spine outputs on reset`, () => {
    const {provider, group, frame} = spineFixture(backend);
    const pair = group(), [out] = frame([pair]), rebuilds = out.rebuilds;
    provider.reset();
    assert.equal(out.owner, null);
    assert.equal(out.value2DShaderData, null);
    assert.equal(out.geometry.bufferState, null);
    assert.equal(provider.clearRenderElementCache(), false);
    assert.equal(frame([pair])[0], out);
    assert.ok(out.rebuilds > rebuilds);
    assert.deepEqual(drawRanges(out), [0, 12]);
    provider.destroy();
    assert.equal(out.owner, null);
});

test('Spine output elements survive batches that appear, disappear or change order', () => {
    const {provider, group, frame} = spineFixture('webgpu');
    const [a, b, c, d] = Array.from({length: 4}, () => group());
    const [A, B, C] = frame([a, b, c]);
    const rebuilds = [A, B, C].map(e => e.rebuilds);
    assert.deepEqual(frame([c, a, b]), [C, A, B]);
    const [, D] = frame([a, d, b, c]);
    assert.deepEqual(frame([a, d, b, c]), [A, D, B, C]);
    assert.deepEqual(frame([a, c]), [A, C]);
    assert.deepEqual(frame([b, a, c]), [B, A, C]);
    assert.deepEqual([A, B, C].map(e => e.rebuilds), rebuilds);
    provider.destroy();
});

test('a Spine batch picks up changed geometry and every changed binding', () => {
    const {provider, group, frame} = spineFixture('webgpu');
    const pair = group(), [out] = frame([pair]);
    pair[1].view.indexCount = pair[1].view.indexBufferLength = 4;
    assert.deepEqual(drawRanges(frame([pair])[0]), [0, 10]);

    const changes = {
        materialShaderData: {}, subShader: {}, value2DShaderData: {}, renderStateIsBySprite: false, stencilClipState: {enabled: true},
        owner: {...pair[0].owner}, nodeCommonMap: ['Sprite2D', 'Extra']
    };
    for (const [key, value] of Object.entries(changes)) {
        if (key === 'owner') pair[0].owner = value;
        else pair.forEach(e => { e[key] = value; });
        assert.deepEqual(frame([pair]), [out]);
        assert.deepEqual(out[key], value, key);
    }
    // 直接修改原数组中的名称，验证引用不变时也能识别绑定变化。
    const rebuilds = out.rebuilds;
    frame([pair]);
    assert.equal(out.rebuilds, rebuilds);
    pair[0].nodeCommonMap.push('Third');
    frame([pair]);
    assert.deepEqual(out.nodeCommonMap, ['Sprite2D', 'Extra', 'Third']);
    pair.forEach(e => { e.stencilClipState = null; });
    assert.equal(frame([pair])[0].stencilClipState, null);
    provider.destroy();
});

test('Spine output elements release their references once unused, cleared or destroyed', () => {
    const {provider, group, frame} = spineFixture('webgpu');
    const released = element => element.owner === null && element.value2DShaderData === null
        && element.materialShaderData === null && element.geometry.bufferState === null;
    const gone = group(), kept = group();
    const [unused] = frame([gone, kept]);
    for (let i = 0; i < 2; i++) {
        frame([kept]);
        assert.equal(released(unused), false);
    }
    const [live] = frame([kept]);
    assert.equal(released(unused), true);
    assert.equal(released(live), false);

    assert.equal(provider.clearRenderElementCache(), true);
    assert.equal(released(live), true);
    assert.equal(provider.clearRenderElementCache(), false);
    const [last] = frame([kept]);
    assert.deepEqual(drawRanges(last), [0, 12]);
    provider.destroy();
    assert.equal(released(last), true);
});

function geometry(offset = 0) {
    const drawParams = new shared.FastSinglelist();
    const result = {
        bufferState: buffer, drawParams, destroy() { this.destroyed = true; },
        clearRenderParams() { drawParams.length = 0; },
        setDrawElemenParams(count, start) { drawParams.add(start); drawParams.add(count); }
    };
    result.setDrawElemenParams(6, offset);
    return result;
}
shared.LayaGL.renderDeviceFactory = {
    createIndexBuffer: () => ({destroy() {}}), createRenderGeometryElement: geometry,
    createShaderData: () => new WebGPUShaderData()
};
shared.LayaGL.render2DRenderPassFactory = {createPrimitiveRenderElement2D: () => ({destroy() {}})};
let nextTexture = 1;
function texture() {
    return {id: nextTexture++, _texture: new shared.WebGPUInternalTex(), destroyed: false, refs: 0,
        _addReference() { this.refs++; }, _removeReference() { this.refs--; }};
}
const white = texture();
function makeOwner() {
    return {spriteShaderData: new WebGPUShaderData(), globalAlpha: 1, globalRenderData: null, getClipInfo: () => null};
}
function writeTexture(element, value) {
    element.textureKey = value?.id ?? 0;
    const slot = element.typeKey & defs.DEFINE_BIT_USE_TEX_ARRAY ? defs.UNIFORM_SPRITETEXTURE_ARRAY : defs.UNIFORM_SPRITETEXTURE;
    element.primitiveShaderData.setTexture(slot, value ?? white);
}
function source(owner, value, {range, material = null, subShader = shader, offset = 0, arrayTexture = false} = {}) {
    const unit = new WebGraphicsRenderUnit();
    const element = {
        owner, subShader, materialShaderData: material, value2DShaderData: owner.spriteShaderData,
        primitiveShaderData: new WebGPUShaderData(), geometry: geometry(offset), _graphicsBatchEntry: unit,
        typeKey: defs.DEFINE_BIT_TEXTURESHADER | defs.DEFINE_BIT_VERTEXALPHA,
        renderStateIsBySprite: !material, stencilClipState: null
    };
    unit.element = element;
    unit.primitiveShaderData = element.primitiveShaderData;
    unit.vertexBlocks = [0];
    unit.sourceIndexView = {length: 6};
    if (arrayTexture) element.typeKey |= defs.DEFINE_BIT_USE_TEX_ARRAY;
    if (range) {
        element.typeKey |= defs.DEFINE_BIT_FILLTEXTURE;
        element.primitiveShaderData.setVector(defs.UNIFORM_TEXRANGE, new Vector4(...range));
    }
    if (material) element.typeKey |= defs.TYPEKEY_CUSTOM_MATERIAL;
    writeTexture(element, value);
    return element;
}
function group(provider, members) {
    const list = new shared.FastSinglelist();
    for (const element of members) list.add(element);
    list.length = 0; // WebRender2DPass rewrites the backing array in place.
    provider.batch(list, 0, members.length - 1, false);
    assert.equal(list.length, 1, 'fixture must form one batch');
    return list.elements[0];
}
function frame(provider, ...groups) {
    provider.reset();
    const outputs = groups.map(members => group(provider, members));
    return outputs;
}

test('a textureless head adopts the current texture and keeps a stable output across source reuse', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner();
    const a = texture(), b = texture();
    const head = source(owner, null), donor = source(owner, a);
    const [first] = frame(provider, [head, donor]);
    const binding = first.primitiveShaderData;
    assert.equal(binding.getTexture(defs.UNIFORM_SPRITETEXTURE), a);
    writeTexture(donor, b);
    assert.equal(first.primitiveShaderData.getTexture(defs.UNIFORM_SPRITETEXTURE), a,
        'repurposing a render unit must not mutate retained sampler state');
    WebGraphicsRenderUnitPool.recover(donor._graphicsBatchEntry);
    assert.equal(b.refs, 0);
    assert.equal(binding.getTexture(defs.UNIFORM_SPRITETEXTURE), a, 'recycling the donor clears only its own samplers');
    const reused = WebGraphicsRenderUnitPool.take(4, 6, makeOwner(), shader, null);
    assert.equal(reused.element, donor);
    reused.primitiveShaderData.destroy();
    const replacement = source(owner, a, {offset: 40});
    const [second] = frame(provider, [head, replacement]);
    assert.equal(second, first, 'a different donor with equivalent GPU state can reuse the batch');
    assert.equal(second.primitiveShaderData, binding, 'a cache hit keeps the original binding');
    assert.deepEqual(Array.from(second.geometry.drawParams.elements).slice(0, second.geometry.drawParams.length),
        [0, 6, 40, 6], 'only current draw ranges are submitted');

    a._texture = new shared.WebGPUInternalTex();
    writeTexture(replacement, a);
    const [reloaded] = frame(provider, [head, replacement]);
    assert.equal(reloaded.primitiveShaderData.getData()[defs.UNIFORM_SPRITETEXTURE], a._texture,
        'a wrapper with the same ID can acquire a different GPU texture');
    const refsBeforeEmptyFrame = a.refs;
    frame(provider);
    assert.equal(a.refs, refsBeforeEmptyFrame, 'repaint without submissions preserves retained bindings');
    provider.destroy();
    assert.equal(a.refs, 1, 'destroy releases retained bindings for both versions of the GPU texture');
    replacement.primitiveShaderData.destroy();
    head.primitiveShaderData.destroy();
    assert.equal(a.refs, 0);
});

test('ordinary repaints retain unused keys, absent owners, and extra slots for a repeated key', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner(), other = makeOwner();
    const a = texture(), b = texture();
    const pair = (node, image, offset) => [source(node, image, {offset}), source(node, image, {offset: offset + 12})];
    const first = pair(owner, a, 0), second = pair(owner, a, 40);
    const changed = pair(owner, b, 80), otherPair = pair(other, a, 120);
    const [firstDraw, secondDraw, otherDraw] = frame(provider, first, second, otherPair);
    assert.notEqual(firstDraw, secondDraw);
    const [changedDraw] = frame(provider, changed);
    assert.notEqual(changedDraw, firstDraw);
    const [backToA] = frame(provider, first);
    assert([firstDraw, secondDraw].includes(backToA), 'A/B/A reuses an A draw even after all A groups disappeared');
    for (let i = 0; i < 12; i++) frame(provider);

    const [nextFirst, nextOther, nextSecond] = frame(provider, first, otherPair, second);
    assert.equal(nextOther, otherDraw, 'an owner missing from several repaints keeps its outputs');
    assert.notEqual(nextFirst, nextSecond);
    const originalDraws = new Set([firstDraw, secondDraw]);
    assert(originalDraws.has(nextFirst) && originalDraws.has(nextSecond), 'both original wrappers survived');
    for (const [out, offset] of [[nextFirst, 0], [nextSecond, 40], [nextOther, 120]]) {
        const params = out.geometry.drawParams;
        assert.deepEqual(Array.from(params.elements).slice(0, params.length), [offset, 12]);
    }
    assert.equal(b.refs, 3, 'two source textures plus the long-unused B output survive ordinary repaint');
    provider.destroy();
    assert.equal(a.refs, 6);
    assert.equal(b.refs, 2);
    for (const item of [...first, ...second, ...changed, ...otherPair]) item.primitiveShaderData.destroy();
    assert.equal(a.refs, 0);
    assert.equal(b.refs, 0);
});

test('FillTexture retains range values independently of later writes and does not mix draw ranges', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner(), image = texture();
    const left = [0, 0, 0.5, 1], right = [0.5, 0, 0.5, 1];
    const makePair = range => [source(owner, image, {range}), source(owner, image, {range})];
    const original = makePair(left);
    const [first] = frame(provider, original);
    for (const item of original) item.primitiveShaderData.setVector(defs.UNIFORM_TEXRANGE, new Vector4(...right));
    assert(first.primitiveShaderData.getVector(defs.UNIFORM_TEXRANGE).equal(new Vector4(...left)));
    const [again, distinct, duplicate] = frame(provider, makePair(left), original, makePair(left));
    assert.equal(first, again);
    assert.notEqual(distinct, again);
    assert.notEqual(duplicate, again, 'two same-key groups in one frame own distinct geometry');
    assert(distinct.primitiveShaderData.getVector(defs.UNIFORM_TEXRANGE).equal(new Vector4(...right)));
    provider.destroy();
});

test('solid and array batches keep their effective sampler when the owner replaces its node data', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner(), image = texture();
    const solid = [source(owner, null), source(owner, null)];
    const mixed = [source(owner, null), source(owner, image, {arrayTexture: true})];
    const [whiteDraw, arrayDraw] = frame(provider, solid, mixed);
    assert.equal(whiteDraw.textureKey, 0);
    assert.equal(whiteDraw.primitiveShaderData.getTexture(defs.UNIFORM_SPRITETEXTURE), white);
    assert.equal(arrayDraw.textureKey, image.id);
    assert.equal(arrayDraw.typeKey, mixed[1].typeKey, 'textureless head adopts the array variant');
    assert.equal(arrayDraw.primitiveShaderData.getTexture(defs.UNIFORM_SPRITETEXTURE_ARRAY), image);
    assert.notEqual(arrayDraw.primitiveShaderData, mixed[1].primitiveShaderData, 'the array binding is owned');

    owner.spriteShaderData = new WebGPUShaderData();
    for (const element of [...solid, ...mixed])
        element._graphicsBatchEntry.reactivate(owner, shader, null);
    const [againArray, againWhite] = frame(provider, mixed, solid);
    assert.equal(againArray, arrayDraw);
    assert.equal(againWhite, whiteDraw);
    assert.equal(againArray.value2DShaderData, owner.spriteShaderData);
    assert.equal(againWhite.value2DShaderData, owner.spriteShaderData);
    provider.destroy();
    for (const element of [...solid, ...mixed]) element.primitiveShaderData.destroy();
    assert.equal(image.refs, 0);
});

test('custom shader and custom material keep their source bindings', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner(), image = texture();
    const material = new WebGPUShaderData(), otherMaterial = new WebGPUShaderData();
    for (const options of [{subShader: {}}, {material}]) {
        const draw = extra => {
            const pair = [source(owner, image, {...options, ...extra}), source(owner, image, {...options, ...extra})];
            const [out] = frame(provider, pair);
            assert.equal(out.primitiveShaderData, pair[0].primitiveShaderData);
            assert.equal(out.materialShaderData, pair[0].materialShaderData);
            return out;
        };
        const initial = draw();
        assert.notEqual(draw(), initial, 'independent custom per-node data cannot be treated as equivalent');
        if (options.material) assert.notEqual(draw({material: otherMaterial}), initial);
    }
    const pair = [source(owner, image, {material}), source(owner, image, {material})];
    const [before] = frame(provider, pair);
    for (const item of pair) item.materialShaderData = otherMaterial;
    const [after] = frame(provider, pair);
    assert.equal(after.materialShaderData, otherMaterial, 'material replacement with identical primitive state');
    assert.notEqual(after, before);
    provider.destroy();
});

test('clearing one pass releases only its owned state, even when the owner participates in both passes', () => {
    const passA = new WebGraphicsBatch(), passB = new WebGraphicsBatch();
    const owner = makeOwner(), image = texture();
    const pair = [source(owner, image), source(owner, image)];
    const [a] = frame(passA, pair), [b] = frame(passB, pair);
    assert.notEqual(a, b);
    for (let i = 0; i < 12; i++) {
        frame(passA);
        frame(passB);
    }
    assert.equal(image.refs, 4);
    assert.equal(passA.clearRenderElementCache(), true);
    assert.equal(passA.clearRenderElementCache(), false);
    assert.equal(image.refs, 3);
    assert.equal(frame(passB, pair)[0], b);
    passA.destroy();
    frame(passB);
    passB.destroy();
    assert.equal(image.refs, 2);
    for (const item of pair) item.primitiveShaderData.destroy();
    assert.equal(image.refs, 0);
});

test('destroying one owner releases its draws once each participating pass is safe', () => {
    const passA = new WebGraphicsBatch(), passB = new WebGraphicsBatch();
    const removed = {...makeOwner(), children: []}, survivor = makeOwner();
    const a = texture(), b = texture();
    const removedPair = [source(removed, a), source(removed, a)];
    const survivorPair = [source(survivor, b), source(survivor, b)];
    const [, survivorA] = frame(passA, removedPair, survivorPair);
    const [, survivorB] = frame(passB, removedPair, survivorPair);
    shared.WebRenderStruct2D.prototype.destroy.call(removed);
    assert.equal(a.refs, 4, 'both submitted lists still own their bindings until their next reset');
    passA.reset();
    assert.equal(a.refs, 3, 'only pass A has relinquished its old list');
    assert.equal(group(passA, survivorPair), survivorA);
    passB.reset();
    assert.equal(a.refs, 2, 'both removed-owner draws are gone, leaving only the sources');
    assert.equal(group(passB, survivorPair), survivorB);
    assert.equal(b.refs, 4, 'both live-owner draws are retained');
    passA.destroy();
    passB.destroy();
    for (const element of [...removedPair, ...survivorPair]) element.primitiveShaderData.destroy();
    assert.equal(a.refs, 0);
    assert.equal(b.refs, 0);
});

test('each pass periodically releases only destroyed textures in its owned batch slots', () => {
    const passA = new WebGraphicsBatch(), passB = new WebGraphicsBatch(), owner = makeOwner();
    const gone = texture(), later = texture(), live = texture(), custom = texture();
    const material = new WebGPUShaderData();
    const pair = (image, options) => [source(owner, image, options), source(owner, image, options)];
    const livePair = pair(live), gonePair = pair(gone), laterPair = pair(later), customPair = pair(custom, {material});
    const sources = [...livePair, ...gonePair, ...laterPair, ...customPair];
    try {
        nowMs = 1000;
        const [liveA, goneA, goneA2, laterA, customA] = frame(passA, livePair, gonePair, gonePair, laterPair, customPair);
        const [goneB] = frame(passB, gonePair);
        gone.destroyed = custom.destroyed = true;
        live._texture.resource = null;
        live._texture.resourceVersion = 1;
        nowMs = 4999;
        frame(passA);
        assert.equal(gone.refs, 5, 'repaints before the interval keep all three cached references');
        nowMs = 5000;
        passA.reset();
        assert.equal(gone.refs, 3);
        assert.equal(goneA.geometry.destroyed, true);
        assert.equal(goneA2.geometry.destroyed, true, 'adjacent dead slots are both removed');
        assert.notEqual(goneB.geometry.destroyed, true, 'one pass must not invalidate another submitted list');
        assert.equal(group(passA, livePair), liveA, 'a live texture may temporarily lack its GPU resource');
        assert.equal(group(passA, laterPair), laterA, 'cleanup preserves a live slot after the removed slot');
        assert.equal(group(passA, customPair), customA, 'custom borrowed bindings stay under their owner lifetime');
        assert.equal(custom.refs, 2);

        later.destroyed = true;
        nowMs = 9000;
        frame(passA);
        assert.equal(later.refs, 3, 'a second scan waits five seconds from the previous scan');
        passB.reset();
        assert.equal(gone.refs, 2, 'the other pass independently cleans up at its own safe reset');
        assert.equal(goneB.geometry.destroyed, true);
        nowMs = 10000;
        frame(passA);
        assert.equal(later.refs, 2);
        assert.equal(laterA.geometry.destroyed, true);
        assert.equal(passA.clearRenderElementCache(), true);
        assert.equal(live.refs, 2);
        assert.equal(customA.geometry.destroyed, true);
    } finally {
        passA.destroy();
        passB.destroy();
        for (const item of sources) item.primitiveShaderData.destroy();
        nowMs = 0;
    }
    for (const image of [gone, later, live, custom]) assert.equal(image.refs, 0);
});

test('submitting a destroyed standard texture uses a temporary element until the next reset', () => {
    const provider = new WebGraphicsBatch(), owner = makeOwner(), image = texture(), next = texture();
    const pair = [source(owner, image), source(owner, image)];
    try {
        nowMs = 1000;
        frame(provider, pair);
        image._texture = new shared.WebGPUInternalTex(); // source still records the previous GPU handle
        image.destroyed = true;
        nowMs = 5001;
        const [temporary] = frame(provider, pair);
        assert.equal(image.refs, 2, 'resubmitting cannot reacquire a retained reference to the destroyed texture');
        assert.equal(temporary.primitiveShaderData, pair[0].primitiveShaderData);
        frame(provider);
        assert.equal(temporary.primitiveShaderData, null, 'a temporary draw returns to the pool at the next reset');
        assert.equal(provider.clearRenderElementCache(), false);

        // Explicit cleanup is effective before another periodic scan becomes due.
        for (const item of pair) writeTexture(item, next);
        frame(provider, pair);
        next.destroyed = true;
        assert.equal(provider.clearRenderElementCache(), true);
        assert.equal(next.refs, 2);
    } finally {
        provider.destroy();
        for (const item of pair) item.primitiveShaderData.destroy();
        nowMs = 0;
    }
    assert.equal(image.refs, 0);
    assert.equal(next.refs, 0);
});

test('只有显式声明 WebGPU 的后端才启用 Graphics 复用和连续索引合批', () => {
    for (const backend of [{getDevice() {}}, {isWebGPU: false}, {isWebGPU: true, gl: {}}]) {
        const local = {...shared, LayaGL: {...shared.LayaGL, renderEngine: backend}};
        load(web + '2D/WebGraphicsBatch', local);
        const batch = new local.WebGraphicsBatch();
        assert.equal(batch._retainElements, backend.isWebGPU === true);
        batch.destroy();
    }
});

test('WebGL keeps its borrowed primitive and returns the wrapper to the pool', () => {
    engine.isWebGPU = false;
    try {
        const provider = new WebGraphicsBatch(), owner = makeOwner(), image = texture();
        const pair = [source(owner, image), source(owner, image)];
        const [out] = frame(provider, pair);
        assert.equal(out.primitiveShaderData, pair[0].primitiveShaderData);
        assert.equal(image.refs, 2);
        frame(provider);
        assert.equal(out.primitiveShaderData, null);
        provider.destroy();
        for (const item of pair) item.primitiveShaderData.destroy();
        assert.equal(image.refs, 0);
    } finally {
        engine.isWebGPU = true;
    }
});

function loadReleaseAPI() {
    const local = {ILaya: {}, DefaultStaticsContext: class {}};
    for (const name of ['utils/Delegate', 'layagl/LayaGL', '../Laya']) load(name, local);
    return local;
}

test('WebGPU layout keys assign texture mask bits in shader binding order', () => {
    const local = {...shared, LayaGL: {renderDeviceFactory: {
        createGlobalUniformMap: () => ({_textureExits: 1, _textureCount: 1})
    }}};
    load('RenderDriver/WebGPUDriver/RenderDevice/WebGPUBindGroupCache', local);
    const cache = new local.WebGPUBindGroupCache();
    const state = (name, bit) => ({textureStatesMap: new Map([[name, bit]])});
    const blocks = [['Sprite2DGlobal', state('Sprite2DGlobal', 1)], ['Sprite2DGraphics', state('Sprite2DGraphics', 0)]];
    const layout = blocks => cache.getLayoutInfo([], null, new Map(blocks), [], 1);
    const first = layout(blocks);
    assert.equal(layout([...blocks].reverse()), first);
    assert.notEqual(layout([['Sprite2DGlobal', state('Sprite2DGlobal', 0)], blocks[1]]), first);
});

test('WebGPU 3D shaders compile additional blocks in layout order', () => {
    const local = {...shared, WebBaseRenderNode: class {}};
    load('RenderDriver/WebGPUDriver/3DRenderPass/WebGPUBaseRenderNode', local);
    const data = {addBindGroupChangeFlag() {}, _defineDatas: {addChangeFlagInfo() {}}};
    const node = new local.WebGPUBaseRenderNode();
    const blocks = new Map([['Second', data], ['First', data]]);
    node.additionShaderData = blocks;
    assert.deepEqual(Array.from(node._additionShaderDataKeys), ['First', 'Second']);
    assert.deepEqual(Array.from(blocks.keys()), ['Second', 'First']);
});

test('growing a WebGPU graphics store keeps live vertex views writable before the next upload', () => {
    const vertexBuffer = {setDataLength() {}, setData(data) { this.upload = new Float32Array(data).slice(); }};
    const local = {
        ...shared, GraphicsDefines: {...shared.GraphicsDefines, stride: 1}, GRAPHICS_INFO_INDEX_BLOCK_SIZE: 256,
        LayaGL: {renderEngine: {isWebGPU: true}, renderDeviceFactory: {
            createVertexBuffer: () => vertexBuffer, createIndexBuffer: () => ({_setIndexDataLength() {}}),
            createBufferState: () => ({applyState() {}})
        }},
        WebRender2DPass: {setBuffer() {}}
    };
    for (const source of ['Web2DGraphic2DBufferDataView', 'Web2DGraphic2DBuffer', 'WebGraphicsOp2DRuntimeBuffers'])
        load(web + '2D/' + source, local);
    const store = new local.WebGraphicsOpVIStore(1);
    const oldViews = [], newViews = [], oldBlocks = [];
    assert.ok(store.checkVertexInto(1, oldViews, oldBlocks));
    const oldBacking = oldViews[0]._getData();
    oldBacking[0] = 17;
    assert.ok(store.checkVertexInto(1, newViews, []));
    assert.notEqual(oldViews[0]._getData().buffer, oldBacking.buffer);
    assert.equal(oldViews[0]._getData()[0], 17);
    oldViews[0]._getData()[0] = 27;
    newViews[0]._getData()[0] = 32;
    store._wholeVertex._upload();
    assert.equal(vertexBuffer.upload[0], 27);
    assert.equal(vertexBuffer.upload[local.GRAPHICS_INFO_VERTEX_BLOCK_SIZE], 32);
    assert.equal(store.checkVertexInto(16385, [], []), false);
    store.releaseVertexBlocks(oldBlocks);
    assert.ok(store.checkVertexInto(1, newViews, []));
    assert.equal(newViews[0], oldViews[0]);

    // WebGPU 的默认顶点页用满后才扩容，WebGL 保持原有页容量。
    const slots = 4096 / local.GRAPHICS_INFO_VERTEX_BLOCK_SIZE;
    const capacities = [];
    vertexBuffer.setDataLength = bytes => capacities.push(bytes / Float32Array.BYTES_PER_ELEMENT);
    const gpu = new local.WebGraphicsOpVIStore(slots);
    for (const n of [4096, 1, 4096, 8192 - local.GRAPHICS_INFO_VERTEX_BLOCK_SIZE])
        assert.equal(gpu.checkVertexInto(n, [], []), true);
    assert.equal(gpu.checkVertexInto(1, [], []), false);
    assert.deepEqual(capacities, [4096, 8192, 16384]);
    // 其他后端即使提供 getDevice，也不能开启 WebGPU 的顶点扩容。
    for (const backend of [{gl: {}}, {getDevice() {}}]) {
        capacities.length = 0;
        local.LayaGL.renderEngine = backend;
        const fixed = new local.WebGraphicsOpVIStore(slots);
        assert.equal(fixed.checkVertexInto(4096, [], []), true);
        assert.equal(fixed.checkVertexInto(1, [], []), false);
        assert.deepEqual(capacities, [4096]);
    }
});

test('WebGPU bone uniform copies preserve bytes, padding, aliases and dirty marks', () => {
    const local = {...shared};
    const dir = 'RenderDriver/DriverDesign/RenderDevice/UniformBufferManager/';
    load(dir + 'UniformBufferWriter', local);
    load(dir + 'UniformBufferBlock', local);
    load('RenderDriver/WebGPUDriver/RenderDevice/WebGPUUniform/WebGPUSubUniformBuffer', local);
    const writer = local.UniformBufferWriter.prototype;
    const gpu = local.WebGPUSubUniformBuffer.prototype;
    for (const [size, stride] of [[4, 4], [3, 4]]) {
        for (const length of [0, 3, 12, 19]) {
            for (const aliases of [false, true]) {
                function run(impl) {
                    const data = Float32Array.from({length: 32}, (_, i) => i + 0.25);
                    const src = aliases ? data.subarray(0, length) : Float32Array.from({length}, (_, i) => -i - 0.5);
                    const u = {size, alignStride: stride, arrayLength: 3, view: data.subarray(4, 4 + 3 * stride)};
                    let dirty = 0;
                    impl._writeArrayBuffer.call({_dirty() { dirty++; }}, u, src);
                    assert.equal(dirty, 1);
                    return new Uint8Array(data.buffer);
                }
                assert.deepEqual(run(gpu), run(writer));
            }
        }
    }
});

test('a packed index range preserves draw order and rejects mixed buffers before appending', () => {
    const uploads = [], indices = [];
    const local = {...shared, WebRender2DPass: {setBuffer: value => uploads.push(value)}};
    load(web + '2D/WebGraphicsBatch', local);
    const writer = new local.WebGraphicsBatch()._buffer;
    writer.maxIndexCount = 100;
    writer.indexCount = 6;
    writer.wholeBuffer.appendIndexData = data => indices.push(...data);
    writer.bindBuffer = vb => vb;
    const element = (vb, data) => ({_index: 0, _graphicsBatchEntry: {
        vertexBuffer: vb, sourceIndexView: {length: data.length, _getData: () => data}
    }});
    const source = [element(buffer, [7, 8, 9]), element(buffer, [1, 2, 3])];
    const target = geometry();
    target.clearRenderParams();
    assert.equal(writer.appendRange(source, 0, 1, Int16Array.of(1, 0), target), true);
    assert.deepEqual(indices, [1, 2, 3, 7, 8, 9]);
    assert.deepEqual(Array.from(target.drawParams.elements).slice(0, 2), [12, 6]);
    assert.equal(uploads.length, 1);
    source[1]._graphicsBatchEntry.vertexBuffer = {};
    assert.equal(writer.appendRange(source, 0, 1, undefined, target), false);
    assert.equal(writer.indexCount, 12);
    assert.equal(indices.length, 6);
    assert.equal(uploads.length, 1);
});

test('public cleanup coalesces requests and runs deferred handlers after all subscribers', async () => {
    const {LayaGL, releaseUnusedRenderResources} = loadReleaseAPI();
    const calls = [];
    const defer = afterRelease => afterRelease(() => calls.push('cache'));
    const release = () => calls.push('buffers');
    LayaGL.onReleaseUnusedRenderResources.add(defer);
    LayaGL.onReleaseUnusedRenderResources.add(release);
    const first = releaseUnusedRenderResources();
    assert.equal(releaseUnusedRenderResources(), first);
    assert.deepEqual(calls, []);
    await first;
    assert.deepEqual(calls, ['buffers', 'cache']);
    LayaGL.onReleaseUnusedRenderResources.remove(release);
    await releaseUnusedRenderResources();
    assert.deepEqual(calls, ['buffers', 'cache', 'cache']);
});

for (const isWebGPU of [false, true]) test(`${isWebGPU ? 'WebGPU' : 'WebGL'} 仅按请求释放空闲顶点页，保留仍在使用的页`, async () => {
    function resource() {
        return {
            writes: 0, destroyed: false,
            destroy() { assert.equal(this.destroyed, false, 'resource destroyed twice'); this.destroyed = true; },
            setData(data, dst, src, size) {
                assert.equal(this.destroyed, false, 'upload to a retired buffer');
                if (this.bytes) this.bytes.set(new Uint8Array(data, src, size), dst);
                this.writes++;
            },
            setDataLength() {}, _setIndexDataLength(n) { this.bytes = new Uint8Array(n); }, applyState() {}
        };
    }
    const releaseApi = loadReleaseAPI();
    const local = {
        ...shared,
        GraphicsDefines: {...shared.GraphicsDefines, stride: 16, GRAPHICS_MAX_VERTEX: 65536, GRAPHICS_INDEX_ARRAY_TYPE: Uint16Array},
        GRAPHICS_INFO_INDEX_BLOCK_SIZE: 1024,
        LayaGL: {...shared.LayaGL, renderEngine: {...engine, isWebGPU}, onReleaseUnusedRenderResources: releaseApi.LayaGL.onReleaseUnusedRenderResources, renderDeviceFactory: {
            createBufferState: resource, createVertexBuffer: resource, createIndexBuffer: resource,
            createShaderData: () => ({...resource(), setTexture() {}, getVector() { return null; }}), createRenderGeometryElement: geometry
        }},
        BatchManager: {registerProvider() {}}, BaseRender2DType: {graphics: 1}, BlendModeHandler: {initBlendMode() {}}
    };
    for (const name of ['Web2DGraphic2DBufferDataView', 'Web2DGraphic2DBuffer', 'WebGraphicsOp2DRuntimeBuffers',
        'WebGraphicsBatch', 'WebRender2DPass']) load(web + '2D/' + name, local);
    const {WebGraphicsRenderUnit: Unit, WebGraphicsRenderUnitPool: pool, WebGraphicsOpVIStorePool: stores,
        WebRender2DPass: pass, WebRender2DPassManager: Manager} = local;
    const owner = makeOwner(), manager = new Manager();
    const create = n => Unit.create(n, 6, owner, shader, null);
    const sibling = create(1024), active = create(1024);
    const activeStore = active.viStore;
    const siblingIndices = sibling.sourceIndexView;
    assert.equal(sibling.viStore, activeStore);
    const liveIB = active.sourceIndexView.owner.buffer;
    function assertLiveIndices(value) {
        const offset = active.sourceGeometry.drawParams.elements[0];
        assert.deepEqual(Array.from(new Uint16Array(liveIB.bytes.buffer, offset, 6)), Array(6).fill(value));
    }
    active.sourceIndexView._getData().fill(17);
    active.sourceIndexView._modify();
    pass.uploadBuffer();
    assertLiveIndices(17);
    assert.ok(local.Web2DGraphicsIndexBuffer._uploadScratch);
    const neverUploaded = create(1024);
    assert.equal(neverUploaded.viStore, activeStore);
    const idle = Array.from({length: 16}, () => create(4096));
    // WebGPU 扩容后，前几个空闲单元可能与仍在绘制的单元共用同一页。
    const retired = idle.find(unit => unit.viStore !== activeStore);
    assert.ok(retired);
    const retiredVertex = retired.vertexViews[0].owner, retiredIndex = retired.sourceIndexView.owner.buffer;
    const vb = retiredVertex.buffer, liveVB = active.vertexViews[0].owner.buffer;
    // Each pass creates its own binding for the same vertex buffer.
    const batchA = new local.WebGraphicsBatch(), batchB = new local.WebGraphicsBatch();
    retired.element._index = 0;
    const vaoA = batchA._buffer.add(retired.element).bufferState;
    const vaoB = batchB._buffer.add(retired.element).bufferState;
    active.element._index = 0;
    const liveVAO = batchB._buffer.add(active.element).bufferState;
    assert.notEqual(vaoA, vaoB);
    pass.uploadBuffer();
    batchA.destroy();
    assert.equal(vaoA.destroyed, true);
    active.vertexViews[0]._getData()[0] = 42;
    active.vertexViews[0]._modify();
    retired.vertexViews[0]._modify();
    pool.recover(sibling);
    pool.recover(neverUploaded);
    for (const unit of idle) pool.recover(unit);
    try {
        nowMs = 60000;
        manager.apply(null, nowMs);
        assert.equal(stores.getStats({}).storeCount, isWebGPU ? 5 : 17, 'ordinary maintenance keeps every store');
        assert.equal(vb.destroyed, false);
        await releaseApi.releaseUnusedRenderResources();
        assert.equal(stores.getStats({}).storeCount, 1);
        assert.equal(retired.viStore, null, 'recycled draw unit released its backing store');
        assert.equal(siblingIndices._getData(), null, 'a partially occupied store releases dormant CPU index arrays');
        assert.equal(vb.destroyed && retiredIndex.destroyed && vaoB.destroyed, true);
        assert.equal(batchB._buffer.bufferStates.has(vb), false, 'live pass drops its reference to the retired vertex buffer');
        assert.equal(batchB._buffer.bindBuffer(liveVB), liveVAO, 'live vertex buffer keeps its original VAO');
        assert.equal(liveVAO.destroyed, false);
        assert.equal(retiredVertex.arrayBuffer, null);
        assert.equal(local.Web2DGraphicsIndexBuffer._uploadScratch, null);
        await releaseApi.releaseUnusedRenderResources();
        pass.uploadBuffer();
        assert.ok(liveVB.writes > 0);
        assert.equal(active.viStore, activeStore);
        assert.equal(active.vertexViews[0]._getData()[0], 42);
        assertLiveIndices(17);
        active.sourceIndexView._getData().fill(23);
        active.sourceIndexView._modify();
        pass.uploadBuffer();
        assertLiveIndices(23);
        pool.recover(active);
        await releaseApi.releaseUnusedRenderResources();
        assert.equal(liveVAO.destroyed, true);
        assert.equal(stores.getStats({}).storeCount, 0);
        const next = create(4096);
        assert.ok(next.viStore && next.viStore !== activeStore, 'a fresh store serves the next draw');
        next.vertexViews[0]._modify();
        pass.uploadBuffer();
        assert.equal(next.vertexViews[0].owner.buffer.writes, 1);
        pool.recover(next);
        await releaseApi.releaseUnusedRenderResources();
    } finally {
        nowMs = 0;
        batchB.destroy();
    }
});
