import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const source=readFileSync(new URL('../assets/computer_safety.js',import.meta.url),'utf8');
const idle={ok:true,data:{telemetry_version:1,active:false,active_count:0,active_operations:[],last_completed:null}};
const live={ok:true,data:{telemetry_version:1,active:true,active_count:1,active_operations:[
  {operation_id:'op-1',action:'computer.click',source:'product_remote',request_id:'req-1',device_id:'device'}
],last_completed:null}};

function harness({activityHost=false,activityResult=idle}={}){
  const nodes=new Map();
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{
      id,textContent:'',title:'',className:'',parentNode:null,
      classList:{toggle:()=>{}},remove(){nodes.delete(id);},
    });
    return nodes.get(id);
  };
  const appbar={children:[],appendChild(item){item.parentNode=this;this.children.push(item);},insertBefore(item){item.parentNode=this;this.children.unshift(item);}};
  const runtime=node('runtimePill');runtime.parentNode=appbar;appbar.children.push(runtime);
  const windowObject={addEventListener:()=>{}};
  if(activityHost)windowObject.ordaxStudioHost={computerActivityStatus:async()=>activityResult};
  const document={
    readyState:'complete',visibilityState:'visible',
    getElementById:id=>node(id),
    querySelector:selector=>selector==='.appbar'?appbar:null,
    createElement:()=>({id:'',type:'',className:'',textContent:'',title:'',parentNode:null,classList:{toggle:()=>{}},remove(){}}),
    addEventListener:()=>{},
  };
  const context=vm.createContext({state:{},window:windowObject,document,setInterval:()=>0,MutationObserver:undefined});
  vm.runInContext(source,context);
  return{context,nodes,appbar,run:code=>vm.runInContext(code,context)};
}

test('live indicator appears only while Runtime reports a real active computer action',async()=>{
  const h=harness({activityHost:true,activityResult:live});
  await h.run('refreshComputerActivityStatus()');
  assert.equal(h.run('computerActivitySnapshot().active'),true);
  const indicator=h.nodes.get('computerControlIndicator');
  assert.ok(indicator);
  assert.equal(indicator.textContent,'● Computer Control em uso');
  assert.match(indicator.title,/computer\.click/);
  assert.match(indicator.title,/OrdaX MCP/);
});

test('idle device has no permanent permission or Owner status indicator',async()=>{
  const h=harness({activityHost:true,activityResult:idle});
  await h.run('refreshComputerActivityStatus()');
  assert.equal(h.run('computerActivitySnapshot().available'),true);
  assert.equal(h.run('computerActivitySnapshot().active'),false);
  assert.equal(h.nodes.has('computerControlIndicator'),false);
});

test('older Runtime without telemetry shows no invented authorization state',async()=>{
  const h=harness();
  await h.run('refreshComputerActivityStatus()');
  assert.equal(h.run('computerActivitySnapshot().available'),false);
  assert.equal(h.run('computerActivitySnapshot().active'),false);
  assert.equal(h.nodes.has('computerControlIndicator'),false);
});

test('Studio safety surface has no Owner grant revocation or second local access toggle',()=>{
  for(const forbidden of [
    'takeBackComputerControl','activeComputerSafetyGrantGroups','remoteComputerGrants',
    'revoke_remote_computer_grant','save_computer_access_settings','full_access','computerAccess',
  ]) assert.equal(source.includes(forbidden),false,forbidden);
  assert.match(source,/computerActivityStatus/);
});
