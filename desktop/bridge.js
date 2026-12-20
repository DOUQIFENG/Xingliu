// App events go over stdin/stdout. There is no server and no remote endpoint.
const Xing = module.exports;
const {createInterface}=require('node:readline');
const pipe=createInterface({input:process.stdin,crlfDelay:Infinity});
let vm,src;
pipe.on('line',line=>{
  try{
    const msg=JSON.parse(line);
    if(msg.init){
      src=msg.source;
      vm=Xing.run(src,{state:msg.state,params:msg.params,view:'app'});
      if(vm.views.length!==1)throw Error('桌面导出只支持单独的软件入口。');
    }else{
      for(const [id,value] of Object.entries(msg.inputs||{}))vm.dispatch(Number(id),value);
      vm.dispatch(msg.id);
    }
    process.stdout.write(JSON.stringify({title:vm.current.name,ui:vm.ui,state:vm.snapshot(),rev:vm.rev})+'\n');
  }catch(e){
    process.stdout.write(JSON.stringify({error:e.format?e.format(src):e.message})+'\n');
  }
});
