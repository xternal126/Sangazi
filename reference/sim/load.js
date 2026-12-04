const fs=require('fs'),vm=require('vm');
const stub=()=>new Proxy(function(){},{get:(t,k)=>k==='innerHTML'||k==='textContent'?'':stub(),set:()=>true,apply:()=>stub()});
const doc={getElementById:()=>({set innerHTML(v){},style:{},classList:{add(){},remove(){}}}),querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},createElement:()=>stub(),body:{appendChild(){}}};
const ctx={document:doc,window:{scrollTo(){}},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},setTimeout:()=>0,clearTimeout(){},console,Math,JSON,Map,Set,Promise,module:{exports:{}},confirm:()=>true};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname+'/game.js','utf8')+'\n'+fs.readFileSync(__dirname+'/sim_tail.js','utf8'),ctx);
module.exports=ctx.module.exports;
