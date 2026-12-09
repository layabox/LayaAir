(async()=>{
 const errors=window.__bootstrapErrors||[],backend=new URLSearchParams(location.search).get('backend')||'webgl';
 window.addEventListener('error',e=>errors.push(e.message));
 try{
  Laya.PlayerConfig.UI={alwaysIncludeDefaultSkin:false};await Laya.init(320,240);
  const frames=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const scene=Laya.stage.addChild(new Laya.Scene());
  const area=scene.addChild(new Laya.Area2D());const camera=area.addChild(new Laya.Camera2D());camera.isMain=true;camera.pos(0.25,0.5);
  const {PixelSnapMode}=Laya;
  const root=area.addChild(new Laya.Sprite());root.pixelSnap=PixelSnapMode.On;
  const sprites=[],white=new Laya.Texture(Laya.Texture2D.whiteTexture);
  for(let group=0;group<10;group++){
   let parent=root;for(let depth=0;depth<5;depth++)parent=parent.addChild(new Laya.Sprite());
   for(let i=0;i<100;i++){
    const image=parent.addChild(new Laya.Sprite());image.texture=white;
    image.pos((i%20)*12+0.25,Math.floor(i/20)*18+0.5);sprites.push(image);
   }
   for(let i=0;i<10;i++){
    const text=parent.addChild(new Laya.Text());text.text='UI pixel '+i;text.fontSize=14;text.pos(4.25,i*16+0.5);sprites.push(text);
   }
  }
  await frames();
  let context;const first=sprites[0]._struct.renderDataHandler,inherit=first.inheriteRenderData;
  first.inheriteRenderData=function(c){context=c;return inherit.call(this,c);};await frames();first.inheriteRenderData=inherit;
  const handles=sprites.map(s=>s._struct.renderDataHandler);
  const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
  const run=(iterations)=>{const start=performance.now();for(let i=0;i<iterations;i++){for(const h of handles)h.inheriteRenderData(context);}return performance.now()-start;};
  const cases=[];
  for(const active of [false,true]){
   camera.isMain=active;await frames();run(20);
   const times=[];for(let i=0;i<7;i++)times.push(run(100));
   cases.push({camera:active,nodes:handles.length,submissions:handles.length*100,medianMs:median(times),samplesMs:times});
  }
  // Complete mode changes include the inherited-state reads in each draw handle.
  const switches=[];for(let round=0;round<7;round++){
   const start=performance.now();
   for(let i=0;i<20;i++){root.pixelSnap=i%2?PixelSnapMode.On:PixelSnapMode.Off;for(const h of handles)h.inheriteRenderData(context);}
   switches.push(performance.now()-start);
  }
  const report={passed:errors.length===0,backend,platform:navigator.userAgent,cases,modeChanges:{count:20,nodes:handles.length,medianMs:median(switches),samplesMs:switches},errors};
  document.body.innerHTML='<pre>'+JSON.stringify(report,null,2)+'</pre>';window.__gpuReport=report;
 }catch(e){window.__gpuReport={passed:false,backend,errors:[...errors,String(e.stack||e)]};}
})();
