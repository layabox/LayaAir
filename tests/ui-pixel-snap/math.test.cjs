const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
class Matrix {
    constructor(a=1,b=0,c=0,d=1,tx=0,ty=0) { Object.assign(this,{a,b,c,d,tx,ty}); }
    copyTo(out) { for (const k of ['a','b','c','d','tx','ty']) out[k]=this[k]; return out; }
}
class Vector4 { setValue(x,y,z,w) { Object.assign(this,{x,y,z,w}); } }
const defines = Object.fromEntries(['RENDERTEXTURE','UNIFORM_INVERTMAT_0','UNIFORM_INVERTMAT_1','UNIFORM_SIZE','SHADERDEFINE_CAMERA2D','VIEW2D','UNIFORMCLIP','UNIFORM_CLIPOFFSET'].map(k=>[k,k]));
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/layaAir/laya/RenderDriver/RenderModuleData/WebModuleData/2D/WebPixelSnap.ts','utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,
    {exports:exportsObject,require(name) { if(name.endsWith('/Matrix'))return{Matrix}; if(name.endsWith('/Vector4'))return{Vector4}; return{ShaderDefines2D:defines}; }});
const {WebPixelSnap} = exportsObject;
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-5, `${a} != ${b}`);
let checks=0;
for (const scale of [1,1.25,1.5,2,3]) for (const camera of [false,true]) for (const invert of [false,true]) {
    const pass = {hasDefine:k=>k===defines.RENDERTEXTURE&&invert,
        getVector2:()=>({x:160,y:120}),getVector3:k=>k===defines.UNIFORM_INVERTMAT_0?{x:scale,y:0,z:0.25}:{x:0,y:scale,z:-0.3}};
    const e=[0.8,0.2,0,-0.2,0.8,0,0.3,-0.4,1];
    const owner={globalRenderData:{globalShaderData:{hasDefine:()=>camera,getMatrix3x3:()=>({elements:e})}}};
    const context={passData:pass,getOffscreenView:out=>out.setValue(0,0,200,150),getRenderTarget:()=>null};
    const project=(mat,x,y)=>{
        let px=mat.a*x+mat.c*y+mat.tx, py=mat.b*x+mat.d*y+mat.ty;
        if(invert){px=px*scale+0.25;py=py*scale-0.3;}
        if(camera){const ox=px;px=e[0]*px+e[3]*py+e[6]+80;py=e[1]*ox+e[4]*py+e[7]+60;}
        return[px*1.25,py*1.25];
    };
    const snap=new WebPixelSnap(), source=new Matrix(1.3,0.4,-0.2,0.9,10.25,-3.75);
    const before={...source}, result=snap.update(owner,context,source,-0.5,0.25,true);
    const p=project(result,-0.5,0.25);near(p[0],Math.round(p[0]));near(p[1],Math.round(p[1]));
    for(const k of ['a','b','c','d'])near(result[k],source[k]);
    assert.deepEqual({...source},before);
    assert.equal(snap.update(owner,context,source,-0.5,0.25,true),result);assert.equal(snap.changed,false);
    const off=snap.update(owner,context,source,-0.5,0.25,false);near(off.tx,source.tx);near(off.ty,source.ty);
    checks++;
}
{
 const snap=new WebPixelSnap(), source=new Matrix(1,0,0,1,16,24);
 const context={passData:{hasDefine:()=>false,getVector2:()=>({x:100,y:100})},getOffscreenView:o=>o.setValue(0,0,100,100),getRenderTarget:()=>null};
 const matrix=snap.update({},context,source,0,0,true);near(matrix.tx,16);near(matrix.ty,24);assert.equal(snap.changed,false);
 // Physical target dimensions take precedence over the logical/offscreen view.
 context.getRenderTarget=()=>({_textures:[{width:200,height:200}]});source.tx=10.25;
 near(snap.update({},context,source,0,0,true).tx,10.5);
 // Scrolling is a later shader translation and must be included before pixel rounding.
 const owner={spriteShaderData:{hasDefine:()=>true,getVector2:()=>({x:0.25,y:0.125})}};
 const clipped=snap.update(owner,context,source,0,0,true);near((clipped.tx+0.25)*2,Math.round((clipped.tx+0.25)*2));
 // Singular pass transforms safely leave the submitted shape untouched.
 context.passData.hasDefine=()=>true;context.passData.getVector3=()=>({x:0,y:0,z:0});
 near(snap.update({},context,source,0,0,true).tx,10.25);
}
console.log(`UI pixel alignment: ${checks} pass/camera/viewport cases; precision, reuse, disabled and singular paths passed`);

{
 const snap=new WebPixelSnap(),source=new Matrix(1,0,0,1,10.25,20.25);
 const pass={hasDefine:()=>false,getVector2:()=>({x:100,y:100})};
 const context={passData:pass,getOffscreenView:o=>o.setValue(0,0,100,100),getRenderTarget:()=>null};
 const elements=[1,0,0,0,1,0,0.25,0.5,1];
 const owner={globalRenderData:{globalShaderData:{hasDefine:()=>true,getMatrix3x3:()=>({elements})}}};
 const output=snap.update(owner,context,source,0,0,true);near(output.tx,10.75);
 // Camera mutations and camera-area switches are observed directly, without invalidation hooks.
 elements[6]=0.75;assert.equal(snap.update(owner,context,source,0,0,true),output);near(output.tx,10.25);
 near(snap.update({},context,source,0,0,true).tx,10);
 const rtContext={...context,passData:{...pass},getRenderTarget:()=>({_textures:[{width:200,height:200}]})};
 near(snap.update({},rtContext,source,0,0,true).tx,10.5);
 near(snap.update(owner,context,source,0,0,true).tx,10.25);
 console.log('Direct transforms: camera changes, area switches and render-target switches need no cache invalidation hooks');
}
