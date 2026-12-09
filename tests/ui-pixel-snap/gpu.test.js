(async () => {
    const checks = [], errors = window.__bootstrapErrors || [];
    const backend = new URLSearchParams(location.search).get('backend') || 'webgl';
    window.addEventListener('error', e => errors.push(e.message));
    window.addEventListener('unhandledrejection', e => errors.push(String(e.reason?.stack || e.reason)));
    const check = (passed, name, detail) => checks.push({name, passed: !!passed, detail});
    const near = (a,b) => Math.abs(a-b)<0.0002;
    const aligned = x => near(x,Math.round(x));
    const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    try {
        Laya.PlayerConfig.UI = {alwaysIncludeDefaultSkin:false};
        await Laya.init(320, 240);
        if (backend === 'webgpu') Laya.LayaGL.renderEngine.getDevice().addEventListener('uncapturederror', e=>errors.push(e.error.message));
        Laya.stage.bgColor = '#303030';
        const root = Laya.stage.addChild(new Laya.Sprite());root.size(320,240);
        let rt = new Laya.RenderTexture2D(320,240,Laya.RenderTargetFormat.R8G8B8A8,Laya.RenderTargetFormat.DEPTHSTENCIL_24_8);
        const canvas=document.createElement('canvas');canvas.width=32;canvas.height=16;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,32,16);
        ctx.fillStyle='#000000';for(let x=1;x<32;x+=2)ctx.fillRect(x,0,1,16);
        const texture=await Laya.loader.load(canvas.toDataURL());
        const vertices=node=>{
            const h=node._struct.renderDataHandler;
            const units=h?._opRuntime?._renderUnits || (h?._singleQuadData?._unit?[h._singleQuadData._unit]:[]);
            return units.flatMap(u=>u.vertexViews.flatMap(v=>{
                const d=v._getData(), out=[];for(let i=0;i<d.length;i+=16)out.push([d[i],d[i+1]]);return out;
            }));
        };
        async function capture(scale=1, nodes=[]) {
            await frames();
            rt=root.drawToRenderTexture2D(320,240,0,0,rt,false,false,Laya.Color.CLEAR,scale,scale);
            const result=nodes.map(vertices);
            const pixels=new Uint8Array(320*240*4);await rt.getDataAsync(0,0,320,240,pixels);
            return {result,pixels};
        }
        const parent=root.addChild(new Laya.GWidget());parent.pos(16.5,12.25);
        const image=parent.addChild(new Laya.GImage());image.texture=texture;image.size(16,8);image.pos(0.25,0.5);
        const text=parent.addChild(new Laya.GTextField());text.text='UI pixel 157 中文';text.fontSize=16;text.pos(0.25,18.5);text.size(130,24);
        const label=text.textIns;
        const grid=parent.addChild(new Laya.Sprite());grid.pos(0.25,48.5);grid.graphics.draw9Grid(texture,0,0,45.5,21.5,[3,4,3,4,0]);
        const {PixelSnapMode} = Laya;
        check(PixelSnapMode.Inherit===0 && PixelSnapMode.On===1 && PixelSnapMode.Off===2,
            'exported PixelSnapMode constants match serialized node values');
        const decoded = new Laya.Sprite();
        for (const mode of [1, 2, 0]) {
            Laya.SerializeUtil.decodeObj({pixelSnap: mode}, decoded);
            check(decoded.pixelSnap===mode && decoded._resolvedPixelSnap===(mode===1),
                `serialized node reads numeric pixelSnap ${mode}`);
        }
        decoded.destroy();
        check(Laya.Config.pixelSnap===false && parent.pixelSnap===PixelSnapMode.Inherit && !label._resolvedPixelSnap,'defaults: project off and UI2 internal Text inherits');
        const disabled=await capture(1,[image,label,grid]);
        check(!aligned(disabled.result[0][0][0]),'disabled: fractional image positions are retained',disabled.result[0][0]);
        parent.pixelSnap=PixelSnapMode.On;
        for(const scale of [1,1.25,1.5,2,3]) {
            const on=await capture(scale,[image,label,grid]);
            for(let i=0;i<3;i++) {
                const v=on.result[i];check(v.length>0&&aligned(v[0][0]*scale)&&aligned(v[0][1]*scale),`scale ${scale}: ${['UI2 image','UI2 text','nine-grid'][i]} anchor aligns`,v[0]);
            }
            parent.pixelSnap=PixelSnapMode.Off;const off=await capture(scale,[image,label,grid]);parent.pixelSnap=PixelSnapMode.On;
            for(let i=0;i<3;i++) {
                const a=on.result[i],b=off.result[i],dx=a[0][0]-b[0][0],dy=a[0][1]-b[0][1];
                check(a.length===b.length&&a.every((v,k)=>near(v[0]-b[k][0],dx)&&near(v[1]-b[k][1],dy)),`scale ${scale}: ${['image extent','whole-text spacing','nine-grid seams'][i]} preserved`);
            }
        }
        // Parent-only changes exercise retained geometry without recompiling commands.
        const originalOps=label._struct.renderDataHandler._opRuntime._ops;
        for(const x of [16,16.1,16.25,16.5,16.75,17.1]) {
            parent.x=x;const state=await capture(2,[label]);
            check(aligned(state.result[0][0][0]*2),`parent-only transform ${x}: retained text aligns at 2x`);
        }
        check(label._struct.renderDataHandler._opRuntime._ops===originalOps,'parent motion retains command stream identity');
        image.pixelSnap=PixelSnapMode.Off;const override=await capture(2,[image,label]);
        check(!aligned(override.result[0][0][0]*2)&&aligned(override.result[1][0][0]*2),'explicit child off overrides on container');
        parent.pixelSnap=PixelSnapMode.Off;image.pixelSnap=PixelSnapMode.On;check(!label._resolvedPixelSnap&&image._resolvedPixelSnap,'explicit child on overrides animation container off');
        image.pixelSnap=PixelSnapMode.Inherit;
        const smooth=[];for(const x of [16.1,16.2,16.3]){parent.x=x;smooth.push((await capture(1,[image])).result[0][0][0]);}
        check(near(smooth[1]-smooth[0],0.1)&&near(smooth[2]-smooth[1],0.1),'animation container off restores fractional motion',smooth);
        parent.pixelSnap=PixelSnapMode.Inherit;Laya.Config.pixelSnap=true;
        check(label._resolvedPixelSnap&&image._resolvedPixelSnap,'project default applies when all ancestors inherit');
        Laya.Config.pixelSnap=false;parent.pixelSnap=PixelSnapMode.On;
        const other=root.addChild(new Laya.Sprite());other.pixelSnap=PixelSnapMode.Off;other.addChild(image);check(!image._resolvedPixelSnap,'reparent invalidates inherited mode');parent.addChild(image);check(image._resolvedPixelSnap,'reparent back restores inherited mode');
        image.pos(0,0);parent.pos(16,12);const already=(await capture(1,[image])).result[0][0];check(near(already[0],16)&&near(already[1],12),'already aligned image has no extra movement',already);
        image.anchor(0.5,0.5);image.pos(20.25,10.25);const centered=(await capture(1.5,[image])).result[0][0];check(aligned(centered[0]*1.5)&&aligned(centered[1]*1.5),'centered fractional layout aligns without changing layout values');check(image.x===20.25&&image.anchorX===0.5,'layout coordinates and anchor retained');
        for(const rotation of [0,17,-23]) {
            parent.rotation=rotation;parent.scale(1.25,0.9);
            parent.pixelSnap=PixelSnapMode.Off;const a=(await capture(1.25,[image,label,grid])).result;
            parent.pixelSnap=PixelSnapMode.On;const b=(await capture(1.25,[image,label,grid])).result;
            check(a.every((v,j)=>v.every((p,k)=>near(b[j][k][0]-b[j][0][0],p[0]-v[0][0])&&near(b[j][k][1]-b[j][0][1],p[1]-v[0][1]))),`rotation ${rotation} and noninteger scale preserve all edges`);
        }
        parent.rotation=0;parent.scale(1,1);parent.pos(16.5,12.5);
        text.text='updated 中文';const updated=(await capture(1.25,[label])).result[0];check(aligned(updated[0][0]*1.25),'text update realigns new geometry');
        const frame=Laya.Texture.create(texture,1,0,29,16);image.texture=frame;const changed=(await capture(1.5,[image])).result[0];check(aligned(changed[0][0]*1.5),'image frame replacement realigns without transform change');
        const swappingImage = root.addChild(new Laya.Sprite());
        swappingImage.pos(15.25, 112);
        swappingImage.texture = texture;
        await frames();
        const quad = swappingImage._struct.renderDataHandler._singleQuadData;
        const view = quad._unit.vertexViews[0];
        const markDirty = view._modify;
        let writes = 0;
        view._modify = function () { writes++; return markDirty.call(this); };
        swappingImage.texture = frame;
        await frames();
        check(writes === 1 && near(vertices(swappingImage)[0][0], 15.25),
            'Default-off single-quad texture replacement writes vertices once', { writes });
        swappingImage.pixelSnap = PixelSnapMode.On;
        await frames();
        const beforeSwap = vertices(swappingImage)[0][0];
        swappingImage.texture = texture;
        await frames();
        check(aligned(beforeSwap) && near(vertices(swappingImage)[0][0], beforeSwap),
            'Texture replacement reapplies the same alignment offset when enabled');

        const snap = swappingImage._struct.renderDataHandler._pixelSnap;
        const updateSnap = snap.update;
        let snapUpdates = 0;
        snap.update = function (...args) { snapUpdates++; return updateSnap.apply(this, args); };
        writes = 0;
        swappingImage.pixelSnap = PixelSnapMode.Off;
        await frames();
        await frames();
        check(snapUpdates === 1 && writes === 1 && near(vertices(swappingImage)[0][0], 15.25)
            && !snap.hasOffset && !snap.changed,
            'Disabling pixel alignment clears the existing offset once and skips later submissions', { snapUpdates, writes });

        swappingImage.pixelSnap = PixelSnapMode.On;
        await frames();
        check(swappingImage._struct.renderDataHandler._pixelSnap === snap
            && near(vertices(swappingImage)[0][0], beforeSwap), 'Re-enabling pixel alignment reuses its state and restores the offset');

        writes = snapUpdates = 0;
        swappingImage.pixelSnap = PixelSnapMode.Off;
        swappingImage.texture = frame;
        await frames();
        check(snapUpdates === 0 && writes === 1 && near(vertices(swappingImage)[0][0], 15.25)
            && !snap.hasOffset && !snap.changed,
            'Disabling pixel alignment skips cleanup when a simultaneous texture swap already clears the offset', { snapUpdates, writes });

        snap.update = updateSnap;
        view._modify = markDirty;
        swappingImage.destroy();
        const streamImage = root.addChild(new Laya.Sprite());
        streamImage.pos(20.25, 112);
        streamImage.texture = texture;
        streamImage.graphics.drawRect(0, 0, 1, 1, '#ffffff');
        await frames();
        const runtime = streamImage._struct.renderDataHandler._opRuntime;
        const updateTransform = runtime.updateTransform;
        let transformUpdates = 0;
        runtime.updateTransform = function (...args) {
            transformUpdates++;
            return updateTransform.apply(this, args);
        };
        streamImage.texture = frame;
        await frames();
        check(transformUpdates === 0 && near(vertices(streamImage)[0][0], 20.25),
            'Default-off texture replacement does not retransform the retained command stream', { transformUpdates });
        runtime.updateTransform = updateTransform;
        streamImage.destroy();
        const solid = root.addChild(new Laya.Sprite());
        solid.pixelSnap = PixelSnapMode.On;
        solid.pos(20.25, 90.25);
        solid.graphics.drawRect(0.25, 0.25, 8, 8, '#ff0000');
        await frames();
        const singleQuad = vertices(solid);
        const extraRect = solid.graphics.drawRect(60, 30, 8, 8, '#00ff00');
        await frames();
        const commandStream = vertices(solid);
        solid.graphics.removeCmd(extraRect, true);
        await frames();
        const restoredQuad = vertices(solid);
        check(singleQuad.length === 4 && commandStream.length === 8 && restoredQuad.length === 4
            && [singleQuad, commandStream, restoredQuad].every(points => near(points[0][0], 20.25) && near(points[0][1], 90.25)),
            'solid rectangle keeps the same node-origin snap when a second command is added and removed',
            { singleQuad: singleQuad[0], commandStream: commandStream[0], restoredQuad: restoredQuad[0] });
        solid.destroy();
        const indexedMesh = root.addChild(new Laya.Sprite());
        indexedMesh.pos(30.25, 90);
        indexedMesh.pixelSnap = PixelSnapMode.On;
        const positions = new Float32Array([0.5, 0, 0, 0, 16, 0, 16, 16, 0, 16]);
        const uvs = new Float32Array([0, 0, 0, 0, 1, 0, 1, 1, 0, 1]);
        for (const IndexArray of [Uint16Array, Uint32Array]) {
            indexedMesh.graphics.clear();
            indexedMesh.graphics.drawTriangles(texture, 0, 0, positions, uvs, new IndexArray([3, 1, 2, 1, 3, 4]));
            await frames();
            const points = vertices(indexedMesh);
            check(near(points[1][0], 30) && near(points[2][0] - points[1][0], 16),
                `indexed mesh snaps a referenced vertex with ${IndexArray.name}`, points.slice(0, 3));
        }
        indexedMesh.destroy();
        // Synthetic text texture makes the 157-texel regression deterministic on every OS/font.
        const precise=parent.addChild(new Laya.Sprite());precise.pos(0,78);
        precise.graphics.addCmd({cmdID:'PrecisionText',run(c){c._appendTextTexture(texture.bitmap,0.25,0.5,78.5,12.5,texture.uv,0xffffffff,0,true);},recover(){}});
        parent.pixelSnap=PixelSnapMode.Off;const exactOff=(await capture(2,[precise])).result[0];
        parent.pixelSnap=PixelSnapMode.On;const exactOn=(await capture(2,[precise])).result[0];
        check(near((exactOff[1][0]-exactOff[0][0])*2,157)&&near((exactOn[1][0]-exactOn[0][0])*2,157),'text precision: 78.5 logical units remain exactly 157 physical pixels with switch off and on',{off:exactOff.slice(0,2),on:exactOn.slice(0,2)});
        // Character mode and rich text share one offset across all commands/atlas records.
        text.text='A B C';label.letterSpacing=1.25;
        parent.pixelSnap=PixelSnapMode.Off;const charsOff=(await capture(1.5,[label])).result[0];
        parent.pixelSnap=PixelSnapMode.On;const charsOn=(await capture(1.5,[label])).result[0];
        check(charsOn.length>4&&charsOn.every((p,i)=>near(p[0]-charsOff[i][0],charsOn[0][0]-charsOff[0][0])),'character text preserves fractional advances with one offset');
        label.html=true;text.text='<font color="#ff0000">Rich</font> <b>Text</b>';
        check((await capture(1.25,[label])).result[0].length>4,'rich text renders multiple runs under the same node');
        parent.scrollRect=new Laya.Rectangle(0,0,110,110);
        const clipped=await capture(1.5,[image,label,grid]);check(clipped.pixels.some(v=>v!==0)&&aligned(clipped.result[2][0][0]*1.5),'scrollRect clipping remains active with snapped nine-grid');
        parent.scrollRect=new Laya.Rectangle(0.25,0.5,110,110);
        const scrolled=(await capture(1.5,[image,label,grid])).result;
        const clipOffset=grid._struct.spriteShaderData.getVector2(Laya.Shader3D.propertyNameToID('u_clipOffset'));
        check(aligned((scrolled[2][0][0]+clipOffset.x)*1.5)&&aligned((scrolled[2][0][1]+clipOffset.y)*1.5),'fractional scrollRect offset is included after the node transform');
        parent.scrollRect=null;
        // Cached subtree pixels and the final composite are aligned in their own targets.
        parent.cacheAs='bitmap';await capture(1.5);const cacheHandle=parent._struct.subStruct?.renderDataHandler;
        check(!!cacheHandle?._pixelSnap,'bitmap cache composite uses target-aware alignment');
        parent.x+=0.25;await capture(1.5);check(Number.isFinite(cacheHandle?._pixelSnap?.matrix.tx),'cached composite responds to fractional motion');
        parent.pixelSnap=PixelSnapMode.Off;await capture(1.5);check(!label._resolvedPixelSnap&&near(cacheHandle?._pixelSnap?.matrix.tx,parent._struct.subStruct.renderMatrix.tx),'turning off cache container removes composite snap');
        parent.cacheAs='none';parent.pixelSnap=PixelSnapMode.On;
        parent.filters=[new Laya.BlurFilter(2)];await capture(1.25);check(!!parent._struct.subStruct?.renderDataHandler?._pixelSnap,'filter composite follows the same alignment path');parent.filters=null;
        const defaultCache = root.addChild(new Laya.Sprite());
        defaultCache.graphics.drawRect(0, 0, 64, 64, '#303030');
        defaultCache.cacheAs = 'bitmap';
        const defaultChild = defaultCache.addChild(new Laya.Sprite());
        defaultChild.pos(10.25, 10.25);
        defaultChild.texture = texture;
        await frames();
        for (const enabled of [true, false]) {
            const beforeChange = vertices(defaultChild)[0][0];
            Laya.Config.pixelSnap = enabled;
            await frames();
            const afterChange = vertices(defaultChild)[0][0];
            defaultChild.repaint();
            await frames();
            const afterRedraw = vertices(defaultChild)[0][0];
            check(near(beforeChange, enabled ? 10.25 : 10) && near(afterChange, beforeChange)
                && near(afterRedraw, enabled ? 10 : 10.25),
                `project default ${enabled} takes effect on the next bitmap cache redraw`,
                { beforeChange, afterChange, afterRedraw });
        }
        defaultCache.destroy(true);
        // Bitmap glyph quads also use one offset for the complete Text node.
        const bitmap=new Laya.BitmapFont();bitmap.fontSize=16;bitmap.lineHeight=16;bitmap.maxWidth=8;
        bitmap.dict[65]={x:0,y:0,width:8,height:16,advance:8.25,texture:Laya.Texture.create(texture,0,0,8,16)};
        Laya.Text.registerBitmapFont('PixelSnapBitmap',bitmap);
        const bitmapText=parent.addChild(new Laya.Text());bitmapText.font='PixelSnapBitmap';bitmapText.text='AAA';bitmapText.pos(0.25,105.5);
        parent.pixelSnap=PixelSnapMode.Off;const bitmapOff=(await capture(1.25,[bitmapText])).result[0];
        parent.pixelSnap=PixelSnapMode.On;const bitmapOn=(await capture(1.25,[bitmapText])).result[0];
        check(bitmapOn.length>=12&&aligned(bitmapOn[0][0]*1.25)&&bitmapOn.every((p,i)=>near(p[0]-bitmapOff[i][0],bitmapOn[0][0]-bitmapOff[0][0])),'bitmap font preserves fractional glyph spacing');
        // Pixel readback proves the sampling effect, rather than only checking CPU vertices.
        parent.visible=false;other.visible=false;
        const probe=root.addChild(new Laya.Sprite());
        const evidence=[];
        for(const scale of [1,1.25,1.5,2,3]) {
            probe.graphics.clear();probe.graphics.drawTexture(texture,0,0,32/scale,16/scale);probe.pos(20/scale,20/scale);probe.pixelSnap=PixelSnapMode.Off;
            const baseline=(await capture(scale)).pixels;
            probe.pos(20.25/scale,20.25/scale);const off=(await capture(scale)).pixels;
            probe.pixelSnap=PixelSnapMode.On;const on=(await capture(scale)).pixels;
            let deltaOff=0,maxOn=0;for(let i=0;i<on.length;i++){deltaOff+=Math.abs(off[i]-baseline[i]);maxOn=Math.max(maxOn,Math.abs(on[i]-baseline[i]));}
            check(deltaOff>1000&&maxOn<=1,`scale ${scale}: GPU samples match the aligned baseline only when enabled`,{deltaOff,maxOn});
            evidence.push({scale,off,on});
        }
        // A negative matrix version denotes pending store writes; it cannot serve as a clean cache key.
        const matrixVersion=probe._struct.getRenderMatrixVersion;
        probe._struct.getRenderMatrixVersion=()=>-1;
        probe.graphics.clear();probe.graphics.drawTexture(texture,0,0,11.5,16/3);
        const pending=(await capture(3,[probe])).result[0];
        check(aligned(pending[0][0]*3)&&aligned(pending[0][1]*3),'pending transform version reapplies alignment after geometry refresh');
        probe._struct.getRenderMatrixVersion=matrixVersion;
        probe.destroy();
        // Camera-only motion must recompute the correction even when the node matrix is unchanged.
        const scene=root.addChild(new Laya.Scene());const area=scene.addChild(new Laya.Area2D());const camera=area.addChild(new Laya.Camera2D());camera.isMain=true;camera.pos(0.25,0.5);
        const cameraImage=area.addChild(new Laya.Sprite());cameraImage.texture=texture;cameraImage.size(32,16);cameraImage.pos(3.25,4.5);cameraImage.pixelSnap=PixelSnapMode.On;
        const areaB=scene.addChild(new Laya.Area2D());const cameraB=areaB.addChild(new Laya.Camera2D());cameraB.isMain=true;cameraB.pos(8.75,2.25);
        const imageB=areaB.addChild(new Laya.Sprite());imageB.texture=texture;imageB.size(32,16);imageB.pos(3.25,4.5);imageB.pixelSnap=PixelSnapMode.On;
        for(const x of [0.25,0.5,0.75]) {
            camera.x=x;await frames();const v=vertices(cameraImage)[0];
            const sd=cameraImage._struct.globalRenderData.globalShaderData;
            const e=sd.getMatrix3x3(Laya.Shader3D.propertyNameToID('u_view2D')).elements;
            const size=cameraImage._struct.pass.shaderData.getVector2(Laya.Shader3D.propertyNameToID('u_size'));
            const px=e[0]*v[0]+e[3]*v[1]+e[6]+size.x/2,py=e[1]*v[0]+e[4]*v[1]+e[7]+size.y/2;
            check(aligned(px)&&aligned(py),`camera-only motion ${x}: final pixel anchor is aligned`,{px,py});
            const vb=vertices(imageB)[0],sdb=imageB._struct.globalRenderData.globalShaderData;
            const eb=sdb.getMatrix3x3(Laya.Shader3D.propertyNameToID('u_view2D')).elements;
            const bx=eb[0]*vb[0]+eb[3]*vb[1]+eb[6]+size.x/2,by=eb[1]*vb[0]+eb[4]*vb[1]+eb[7]+size.y/2;
            check(cameraImage._struct.pass===imageB._struct.pass&&aligned(bx)&&aligned(by),`two camera areas share a pass without sharing their camera projection ${x}`,{bx,by});

        }
        scene.destroy(true);
        // Both modes keep compatible adjacent images in the same batch.
        parent.visible=false;other.visible=false;
        const group=root.addChild(new Laya.Sprite());
        for(let i=0;i<32;i++){const s=group.addChild(new Laya.Sprite());s.texture=texture;s.pos((i%8)*18+0.25,Math.floor(i/8)*20+0.25);s.size(16,8);}
        const measure=async mode=>{group.pixelSnap=mode;await frames();const pass=Laya.stage._struct.pass;await capture();return pass._renderElements.length;};
        const offCalls=await measure(PixelSnapMode.Off),onCalls=await measure(PixelSnapMode.On);check(offCalls===onCalls,'alignment does not add render elements / draw batches',{offCalls,onCalls});
        for(let i=0;i<group.numChildren;i++)group.getChildAt(i).pixelSnap=i%2?PixelSnapMode.Off:PixelSnapMode.On;
        await frames();check(Laya.stage._struct.pass._renderElements.length===onCalls,'mixed per-node on/off modes keep the same batch');
        const handles=Array.from({length:group.numChildren},(_,i)=>group.getChildAt(i)._struct.renderDataHandler);
        const views=handles.map(h=>h._singleQuadData._unit.vertexViews[0]);
        const scratches=handles.map(h=>[h._pixelSnap,h._pixelSnap?.matrix]);
        const originals=views.map(v=>v._modify);let modified=0;
        views.forEach((v,i)=>v._modify=function(){modified++;return originals[i].call(this);});
        for(let i=0;i<4;i++)await frames();
        views.forEach((v,i)=>v._modify=originals[i]);
        check(modified===0&&handles.every((h,i)=>h._pixelSnap===scratches[i][0]&&h._pixelSnap?.matrix===scratches[i][1]),'steady frames reuse snap scratch objects and do not rewrite static vertices',{modified});
        // Changing a mode updates only inheriting branches and invalidates flattened passes.
        group.visible=false;
        const scope=root.addChild(new Laya.Sprite());scope.pixelSnap=PixelSnapMode.Off;
        const live=scope.addChild(new Laya.Sprite());live.texture=texture;live.pos(0.25,0.5);
        const cache=scope.addChild(new Laya.Sprite());cache.cacheAs='bitmap';cache.graphics.drawRect(0,0,90,90,'#303030');
        const nested=cache.addChild(new Laya.Sprite());nested.cacheAs='bitmap';nested.graphics.drawRect(0,0,80,80,'#303030');
        const cachedImage=nested.addChild(new Laya.Sprite());cachedImage.texture=texture;cachedImage.pos(10.25,10.5);
        const shield=scope.addChild(new Laya.Sprite());shield.pixelSnap=PixelSnapMode.Off;shield.cacheAs='bitmap';shield.graphics.drawRect(0,0,80,80,'#303030');
        const shieldImage=shield.addChild(new Laya.Sprite());shieldImage.texture=texture;shieldImage.pos(10.25,10.5);
        const unrelated=root.addChild(new Laya.Sprite());unrelated.texture=texture;
        await frames();
        const nodes=[scope,live,cache,nested,cachedImage,shield,shieldImage,unrelated];
        const repaintMethods=nodes.map(n=>n.repaint);let repaintCalls=0;
        nodes.forEach(n=>n.repaint=function(...args){repaintCalls++;return Laya.Sprite.prototype.repaint.apply(this,args);});
        let protectedVisits=0,unrelatedVisits=0;
        const shieldUpdate=shield._updatePixelSnapInherited,unrelatedUpdate=unrelated._updatePixelSnapInherited;
        shield._updatePixelSnapInherited=function(...args){protectedVisits++;return shieldUpdate.apply(this,args);};
        unrelated._updatePixelSnapInherited=function(...args){unrelatedVisits++;return unrelatedUpdate.apply(this,args);};
        const passes=[cache._oriRenderPass,nested._oriRenderPass,shield._oriRenderPass];
        const forward=passes.map(p=>p.fowardRender),renders=[0,0,0];
        passes.forEach((p,i)=>p.fowardRender=function(...args){renders[i]++;return forward[i].apply(this,args);});
        const stagePass=Laya.stage._struct.pass;
        scope.pixelSnap=PixelSnapMode.On;
        check(repaintCalls===0&&!stagePass.repaint,'mode change does not broadcast repaint or rebuild the live pass',{repaintCalls});
        check(passes[0].repaint&&passes[1].repaint&&!passes[2].repaint,'mode change dirties nested inherited caches and preserves explicit override cache');
        check(protectedVisits===0&&unrelatedVisits===0&&cachedImage._resolvedPixelSnap&&!shieldImage._resolvedPixelSnap,'mode propagation stops at explicit overrides and leaves unrelated trees untouched',{protectedVisits,unrelatedVisits});
        await frames();
        check(renders[0]>0&&renders[1]>0&&renders[2]===0,'only affected flattened passes actually redraw after the mode change',{renders});
        const cachedHandle=cachedImage._struct.renderDataHandler;
        check(!!cachedHandle._pixelSnap,'nested cached image refreshes its render-only alignment');
        const beforeVisits=protectedVisits;
        cache.pixelSnap=PixelSnapMode.On; // Same effective value: no invalidation or traversal is needed.
        check(!passes[0].repaint&&!passes[1].repaint&&protectedVisits===beforeVisits,'equivalent explicit mode does not invalidate caches');
        shield.addChild(live);
        check(!live._resolvedPixelSnap&&cachedImage._resolvedPixelSnap,'reparent changes only the moved inherited branch');
        let removedMode,addedMode;
        live.once(Laya.Event.REMOVED,null,()=>removedMode=live._resolvedPixelSnap);
        live.once(Laya.Event.ADDED,null,()=>addedMode=live._resolvedPixelSnap);
        scope.addChild(live);
        check(removedMode===false&&addedMode===true,'reparent lifecycle callbacks observe the correct old/new inherited mode',{removedMode,addedMode});

        scope.pixelSnap=PixelSnapMode.Off;
        check(cachedImage._resolvedPixelSnap&&unrelatedVisits===0,'ancestor change stops at the new equivalent explicit override');
        const masked=scope.addChild(new Laya.Sprite());masked.graphics.drawTexture(texture,0,0,60,30);
        const maskNode=new Laya.Sprite();maskNode.graphics.drawRect(0,0,40,40,'#ffffff');masked.mask=maskNode;
        await frames();maskNode.pixelSnap=PixelSnapMode.On;
        check(masked._oriRenderPass.repaint,'changing a detached mask mode invalidates its consuming cache');
        await frames();
        check(!!maskNode._struct.renderDataHandler?._pixelSnap,'mask submission uses the updated mode after cache invalidation');
        nodes.forEach((n,i)=>n.repaint=repaintMethods[i]);
        passes.forEach((p,i)=>p.fowardRender=forward[i]);
        shield._updatePixelSnapInherited=shieldUpdate;unrelated._updatePixelSnapInherited=unrelatedUpdate;
        scope.destroy(true);unrelated.destroy(true);
        group.visible=false;parent.visible=true;parent.pixelSnap=PixelSnapMode.On;parent.pos(16.5,12.5);image.texture=texture;
        await capture(1);
        const panel=document.createElement('div');panel.style.cssText='position:fixed;inset:0;z-index:10000;background:#252525;color:white;font:14px sans-serif;padding:20px';
        panel.innerHTML='<h2>UI pixel alignment — '+backend+'</h2><p>GPU readback: fractional position off / on (same texture and size)</p>';
        for(const {scale,off,on} of evidence){
            const row=document.createElement('div');row.style.cssText='display:flex;align-items:center;gap:20px;margin:12px 0';row.textContent=scale+'×';
            for(const [name,pixels] of [['Off',off],['On',on]]){
                const box=document.createElement('div');box.textContent=name+' ';
                const c=document.createElement('canvas');c.width=80;c.height=28;c.style.cssText='width:240px;height:56px;background:#000;image-rendering:pixelated';
                const data=new ImageData(80,28);for(let y=0;y<28;y++)for(let x=0;x<80;x++){
                    const src=((239-(y+14))*320+x+12)*4,dst=(y*80+x)*4;data.data.set(pixels.subarray(src,src+4),dst);
                }
                c.getContext('2d').putImageData(data,0,0);box.appendChild(c);row.appendChild(box);
            }
            panel.appendChild(row);
        }
        document.body.appendChild(panel);
        check(errors.length===0,'no runtime or GPU validation errors',errors);
        window.__gpuReport={passed:checks.every(x=>x.passed),backend,platform:navigator.userAgent,checks,errors};
    }catch(e){errors.push(String(e.stack||e));window.__gpuReport={passed:false,backend,checks,errors};}
})();
