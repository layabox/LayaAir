(async () => {
    const cases = [], errors = [];
    const consoleError = console.error.bind(console);
    console.error = (...args) => { errors.push(args.map(String).join(' ')); consoleError(...args); };
    window.addEventListener('error', e => errors.push(e.message));
    window.addEventListener('unhandledrejection', e => errors.push(String(e.reason)));
    try {
        await Laya.init(64, 32);
        const {Shader3D, ShaderDataType, Texture2D, VertexMesh, RenderState} = Laya;
        const device = Laya.LayaGL.renderEngine.getDevice();
        device.addEventListener('uncapturederror', e => errors.push(e.error.message));
        const red = [255, 0, 0, 255], blue = [0, 0, 255, 255];
        function solid(color) {
            const texture = new Texture2D(1, 1, Laya.TextureFormat.R8G8B8A8, false, false);
            texture.setPixelsData(Uint8Array.from(color), false, false);
            return texture;
        }
        const target = new Laya.RenderTexture(8, 2, Laya.RenderTargetFormat.R8G8B8A8, Laya.RenderTargetFormat.None);
        const context = Laya.RenderContext3D._instance;
        context._contextOBJ.sceneData = Laya.LayaGL.renderDeviceFactory.createShaderData(null);
        context._contextOBJ.cameraData = Laya.LayaGL.renderDeviceFactory.createShaderData(null);
        const vertex = `varying vec2 uv;
            void main() { gl_Position = vec4(a_PositionTexcoord.xy, 0.0, 1.0); uv = a_PositionTexcoord.zw; }`;
        const helpers = `vec4 sampleLeaf(in sampler2D source, vec2 xy) { return texture2D(source, xy); }
            vec4 forwardSample(in sampler2D source, vec2 xy) { return sampleLeaf(source, xy); }`;
        for (const name of ['direct', 'forwarded-and-direct', 'forwarded-only']) {
            const before = errors.length;
            const check = {name, pixels: [], passed: false};
            cases.push(check);
            device.pushErrorScope('validation');
            try {
                const shader = Shader3D.add('SamplerParams_' + name);
                shader.shaderType = Laya.ShaderFeatureType.PostProcess;
                const sub = new Laya.SubShader({
                    a_PositionTexcoord: [VertexMesh.MESH_POSITION0, ShaderDataType.Vector4]
                }, {u_First: ShaderDataType.Texture2D, u_Second: ShaderDataType.Texture2D});
                shader.addSubShader(sub);
                function sample(uniform) {
                    const direct = `texture2D(${uniform}, uv)`, forwarded = `forwardSample(${uniform}, uv)`;
                    if (name === 'direct') return direct;
                    // Direct references keep both bindings live even on the original compiler.
                    return name === 'forwarded-and-direct' ? `mix(${direct}, ${forwarded}, 0.5)` : forwarded;
                }
                const fragment = `varying vec2 uv;
                    ${name === 'direct' ? '' : helpers}
                    void main() { gl_FragColor = mix(${sample('u_First')}, ${sample('u_Second')}, step(0.5, uv.x)); }`;
                const pass = sub.addShaderPass(vertex, fragment);
                pass.statefirst = true;
                Object.assign(pass.renderState, {depthTest: RenderState.DEPTHTEST_ALWAYS, depthWrite: false,
                    cull: RenderState.CULL_NONE, blend: RenderState.BLEND_DISABLE});
                context._contextOBJ.pipelineMode = pass.moduleData.pipelineMode;
                const material = new Laya.Material();
                material.setShaderName(shader.name);
                // Material destruction can release its last references to these textures.
                const redTex = solid(red), blueTex = solid(blue);
                for (const swapped of [false, true]) {
                    material.setTextureByIndex(Shader3D.propertyNameToID('u_First'), swapped ? blueTex : redTex);
                    material.setTextureByIndex(Shader3D.propertyNameToID('u_Second'), swapped ? redTex : blueTex);
                    const cmd = new Laya.CommandBuffer('Sampler parameters');
                    cmd.context = context;
                    cmd.blitScreenQuad(Texture2D.whiteTexture, target, null, shader, material.shaderData);
                    cmd._apply(true);
                    const pixels = new Uint8Array(8 * 2 * 4);
                    await target.getDataAsync(0, 0, 8, 2, pixels);
                    cmd.clear();
                    check.pixels.push([Array.from(pixels.slice(4, 8)), Array.from(pixels.slice(24, 28))]);
                    const left = swapped ? blue : red, right = swapped ? red : blue;
                    for (let i = 0; i < pixels.length; i += 4) {
                        const x = (i / 4) % target.width;
                        const expected = x < target.width / 2 ? left : right;
                        if (expected.some((channel, j) => pixels[i + j] !== channel)) {
                            throw new Error(`Unexpected pixel at x=${x}, byte offset ${i}, swapped=${swapped}`);
                        }
                    }
                }
                material.destroy();
            } catch (error) {
                check.error = String(error);
            } finally {
                await device.queue.onSubmittedWorkDone();
                const validation = await device.popErrorScope();
                if (validation) errors.push(validation.message);
                check.passed = !check.error && errors.length === before;
            }
        }
    } catch (error) {
        errors.push(String(error.stack || error));
    }
    await fetch('/results', {method: 'POST', body: JSON.stringify({
        passed: cases.length === 3 && cases.every(c => c.passed) && errors.length === 0,
        version: window.Laya?.LayaEnv?.version, cases, errors
    })});
})();
