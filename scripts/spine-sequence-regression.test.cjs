// Run after npm run build. GPU allocation is stubbed; Spine parsing and proxy selection are real.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const engine = process.env.SPINE_ENGINE_ROOT || path.resolve(__dirname, '..');
const warnings = [];
const context = { console: { ...console, warn: (...args) => warnings.push(args.join(" ")) }, performance, document: {} };
context.window = context;
vm.createContext(context);
for (const file of ['laya.core.js', 'spine-core-4.1.js', 'laya.spine.js'])
    vm.runInContext(fs.readFileSync(path.join(engine, 'build/libs', file), 'utf8'), context);
const L = context.Laya;
L.VertexElementFormat._elementInfos = { vector2: [2, 5126, 0], vector4: [4, 5126, 0], single: [1, 5126, 0] };
L.LayaGL.renderEngine = { getCapable: () => true };
L.SpineMeshUtils.createMesh = () => ({});
L.SpineConst.VersionFirst = 4;
const atlas = `a.png
size: 64, 64
filter: Linear, Linear
wing01
bounds: 0, 0, 16, 16
static
bounds: 16, 0, 16, 16

b.png
size: 64, 64
filter: Linear, Linear
wing02
bounds: 0, 0, 32, 32
`;
function parse({ sequence = true, mesh = false, inactive = false, inherited = false } = {}) {
    const attachment = { type: mesh ? 'mesh' : 'region', path: sequence ? 'wing' : 'static', width: 16, height: 16 };
    if (sequence) attachment.sequence = { count: 2, digits: 2 };
    if (mesh) Object.assign(attachment, { uvs: [0, 0, 1, 0, 1, 1, 0, 1], triangles: [0, 1, 2, 2, 3, 0], vertices: [0, 0, 16, 0, 16, 16, 0, 16], hull: 4 });
    const data = { skeleton: { spine: '4.1.23', x: 0, y: 0, width: 16, height: 16 }, bones: [{ name: 'root' }],
        slots: [{ name: 'slot', bone: 'root', attachment: inactive ? 'static' : 'wing' }],
        skins: [{ name: 'default', attachments: { slot: { wing: attachment, static: { path: 'static', width: 16, height: 16 } } } }],
        animations: { idle: {} } };
    if (inherited) data.skins.push({ name: 'inherited', attachments: {} });
    const parser = new L.WebSpineTempletParser();
    const urls = parser.collectTextures(atlas, { url: 'assets/test.json' });
    return parser.create(JSON.stringify(data), urls.map(u => ({ url: u.url, _premultiplyAlpha: true, _addReference() {} })));
}
function assertValidBatches(templet) {
    for (const skin of templet.optimize.skinAttachArray) {
        for (const data of skin.mainIB.outRenderData.renderData)
            assert.ok(templet.getTexture(data.textureName), `Missing texture for ${data.attachment}`);
    }
}
function makeRenderer(templet, index = 0, mode = L.ESpineRenderMode.Optimize) {
    const normal = { change() {}, leave() {} };
    return { _curAnimationName: 'idle', updater: { reset() {} }, _skinAttach: templet.optimize.skinAttachArray[index],
        _optimize: templet.optimize, mode, renderProxyMap: new Map([[0, normal]]), _sequenceFallbackWarnings: new Set() };
}
function assertNormalProxy(templet, index = 0) {
    const renderer = makeRenderer(templet, index);
    L.BaseOptimizeRender.prototype._updateRenderProxy.call(renderer);
    assert.equal(renderer.renderProxy, renderer.renderProxyMap.get(0));
}
for (const mesh of [false, true]) {
    test(`sequence ${mesh ? 'mesh' : 'region'} initializes atlas page and falls back from fast render`, () => {
        const templet = parse({ mesh });
        assertValidBatches(templet);
        assertNormalProxy(templet);
        const attachment = templet.optimize.skinAttachArray[0].slotAttachMap.get(0).get('wing').sourceData;
        assert.equal(attachment.region.page.name, 'a.png');
        attachment.sequence.apply({ sequenceIndex: 1 }, attachment);
        assert.equal(attachment.region.page.name, 'b.png');
    });
}
test('inactive sequences and inherited attachments also require normal rendering', () => {
    const templet = parse({ inactive: true, inherited: true });
    assertValidBatches(templet);
    assertNormalProxy(templet);
    assertNormalProxy(templet, 1);
});
test('ordinary attachments remain eligible for fast rendering', () => {
    const templet = parse({ sequence: false });
    assertValidBatches(templet);
    assert.ok(!templet.optimize.skinAttachArray[0].isNormalRender);
});

for (const mode of [L.ESpineRenderMode.Optimize, L.ESpineRenderMode.Bake]) {
    test(`sequence fallback warns once per skin in mode ${mode}`, () => {
        const templet = parse({ inherited: true });
        const renderer = makeRenderer(templet, 0, mode);
        const start = warnings.length;
        const update = () => L.BaseOptimizeRender.prototype._updateRenderProxy.call(renderer);
        update();
        update();
        assert.equal(warnings.length, start + 1);
        assert.match(warnings[start], /^Spine: skin "default" contains Sequence attachments; falling back to CPU rendering\.$/);
        renderer._skinAttach = templet.optimize.skinAttachArray[1];
        update();
        assert.equal(warnings.length, start + 2);
        assert.match(warnings[start + 1], /skin "inherited"/);
        renderer._skinAttach = templet.optimize.skinAttachArray[0];
        update();
        assert.equal(warnings.length, start + 2);
    });
}
test('explicit normal mode and unrelated CPU fallback do not warn about sequences', () => {
    const start = warnings.length;
    const sequence = makeRenderer(parse(), 0, L.ESpineRenderMode.Normal);
    L.BaseOptimizeRender.prototype._updateRenderProxy.call(sequence);
    const ordinary = parse({ sequence: false });
    ordinary.optimize.skinAttachArray[0].isNormalRender = true;
    L.BaseOptimizeRender.prototype._updateRenderProxy.call(makeRenderer(ordinary));
    assert.equal(warnings.length, start);
});
