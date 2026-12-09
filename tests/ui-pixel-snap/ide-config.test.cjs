const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
const ide=process.argv[2]||path.resolve(__dirname,'../../../LayaAirIDE-3.4');
function descriptor(file) {
    const exports={};
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(ide,'src/editor/types',file),'utf8'),
        {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports,require:()=>({typeRegistry:{}})});
    return exports.types;
}
const settings=descriptor('PlayerSettings.ts');
const project=settings.find(t=>t.name==='PlayerSettings.2D').properties.filter(p=>p.name==='pixelSnap');
assert.equal(project.length,1);assert.equal(project[0].type,'boolean');assert.equal(project[0].default,false);
assert.equal(project[0].caption,'Pixel Snap');
const node=descriptor('D2.ts').find(t=>t.name==='Sprite').properties.find(p=>p.name==='pixelSnap');
assert.equal(node.type,'number');assert.equal(node.default,0);
assert.equal(node.caption,'Pixel Snap');
assert.deepEqual(Array.from(node.enumSource,e=>e.value),[0,1,2]);

const spriteType={name:'Sprite'};
const encoderExports={};
const encoderFile=path.join(ide,'src/engine/tool/ObjEncoder.ts');
vm.runInNewContext(ts.transpileModule(fs.readFileSync(encoderFile,'utf8'),
    {compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{
    exports:encoderExports,
    require(id) {
        if(id==='laya') return {RenderableSprite3D:class {}};
        if(id.endsWith('/ITypeRegistry')) return {TypedArrayClasses:{}};
        if(id.endsWith('/TypeRegistry')) return {typeRegistry:{
            types:{Sprite:spriteType},
            getAllPropsOfType:()=>({pixelSnap:node}),
            getDefaultValueComparators:()=>({pixelSnap:value=>value===node.default}),
            getPropSerializableTestFunction:()=>null,
        }};
        throw new Error(`Unexpected ObjEncoder dependency: ${id}`);
    },
});
const encoder=new encoderExports.ObjEncoder();
for(const mode of [0,1,2]) {
    const saved=JSON.parse(JSON.stringify(encoder.encodeObj({pixelSnap:mode},null,'Sprite')));
    assert.equal(saved.pixelSnap,mode===0?undefined:mode);
}

const file=ts.createSourceFile('NodeExt.ts',fs.readFileSync(path.join(ide,'src/engine/NodeExt.ts'),'utf8'),ts.ScriptTarget.Latest,true);
const fn=file.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='applyPlayerSettings');
for(const setting of [undefined,false,true]) {
    const Config={defaultFont:'Arial'},exports={};
    const values={'2D.defaultFont':'Arial','2D.defaultFontSize':20,'UI.horizontalScrollBar':'','UI.verticalScrollBar':''};
    if(setting!==undefined)values['2D.pixelSnap']=setting;
    vm.runInNewContext(ts.transpileModule(fn.getText(file),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{
        exports,Config,UIConfig2:{horizontalScrollBar:null,verticalScrollBar:null},
        EditorEnv:{playerSettings:{data:{get:k=>values[k],getBool:k=>!!values[k]}}}
    });
    exports.applyPlayerSettings();assert.equal(Config.pixelSnap,!!setting);
}
for(const lang of ['zh-CN','en']) {
    const locale=filename=>JSON.parse(fs.readFileSync(path.join(ide,'bin/locales',lang,filename),'utf8'));
    const labels=locale('code.json');
    for(const entry of node.enumSource) {
        const key=entry.name.slice('i18n:'.length);
        const label=key.split('.').reduce((group,part)=>group?.[part],labels);
        assert.equal(typeof label,'string');
    }
    const tips=locale('typesTips.json');
    for(const type of ['Sprite','PlayerSettings.2D']) assert.equal(typeof tips[type]?.pixelSnap,'string');
    assert.equal(tips.Sprite.pixelSnap.split('\n').length, node.enumSource.length);
    if(lang==='zh-CN') {
        const captions=locale('typesCaption.json');
        for(const type of ['Sprite','PlayerSettings.2D']) assert.equal(captions[type]?.pixelSnap,'像素对齐');
    }
}
console.log('IDE configuration: default-off project switch, numeric node modes, scene encoding and preview settings passed');
