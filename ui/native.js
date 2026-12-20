(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../engine'));
  else root.XingNative=factory(root.Xingliu);
})(globalThis,function(L){
  function b64(s){
    if(typeof Buffer!=='undefined')return Buffer.from(s).toString('base64');
    const bytes=new TextEncoder().encode(s);
    let data='';for(let i=0;i<bytes.length;i+=8192)data+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(data);
  }
  return (name,source,params,files)=>{
    const vm=L.run(source,{params});
    if(vm.views.length!==1||vm.current.kind!=='app')throw Error('桌面导出需要独立的软件入口。多入口项目请导出 HTML。');
    const legacyKey='app-'+Array.from(name+'\n'+source).reduce((n,c)=>Math.imul(16777619,n^c.codePointAt(0)),2166136261).toString(36);
    const id=L.storageIdentity(name,source,vm.program);
    const slug=seed=>(Array.from(id).reduce((n,c)=>Math.imul(16777619,n^c.codePointAt(0)),seed)>>>0).toString(36);
    const data={source,params,key:'app-05-'+slug(2166136261)+'-'+slug(2246822519),legacyKey};
    return files.shell.replace('@@ENGINE@@',b64(files.engine+'\n'+files.bridge)).replace('@@BUNDLE@@',b64(JSON.stringify(data)));
  };
});
