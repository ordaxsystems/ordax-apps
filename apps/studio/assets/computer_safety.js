const COMPUTER_ACTIVITY_POLL_MS=1000;
let computerActivityPollInFlight=false;
let computerActivityPollStarted=false;

function computerActivityHostMethod(){
  const method=window.ordaxStudioHost?.computerActivityStatus;
  return typeof method==='function'?method.bind(window.ordaxStudioHost):null;
}
function computerActivitySnapshot(){
  const available=state.computerActivityTelemetryAvailable===true;
  const data=available&&state.computerActivityStatus&&typeof state.computerActivityStatus==='object'
    ?state.computerActivityStatus:null;
  const operations=Array.isArray(data?.active_operations)
    ?data.active_operations.filter(item=>item&&typeof item==='object'&&typeof item.action==='string')
    :[];
  return {
    available,
    active:available&&operations.length>0,
    active_count:available?operations.length:0,
    operations,
    last_completed:available&&data?.last_completed&&typeof data.last_completed==='object'?data.last_completed:null,
  };
}
function computerActivitySourceLabel(operation){
  if(operation?.source==='product_remote')return'OrdaX MCP';
  if(operation?.source==='local_runtime')return'Runtime local';
  return'origem não identificada';
}
function computerActivityStatusText(activity=computerActivitySnapshot()){
  if(!activity.available)return'Atividade em tempo real indisponível neste Runtime.';
  if(!activity.active)return'Nenhuma ação de computador está em execução.';
  const first=activity.operations[0];
  const extra=activity.active_count>1?' +'+(activity.active_count-1)+' ação(ões)':'';
  return first.action+extra+' · '+computerActivitySourceLabel(first);
}
async function refreshComputerActivityStatus(){
  if(computerActivityPollInFlight)return;
  const method=computerActivityHostMethod();
  if(!method){
    state.computerActivityTelemetryAvailable=false;
    state.computerActivityStatus=null;
    renderComputerSafetyIndicator();
    return;
  }
  computerActivityPollInFlight=true;
  try{
    const result=await method();
    if(result?.ok&&result.data&&typeof result.data==='object'){
      state.computerActivityTelemetryAvailable=true;
      state.computerActivityStatus=result.data;
    }else{
      state.computerActivityTelemetryAvailable=false;
      state.computerActivityStatus=null;
    }
  }catch(_error){
    state.computerActivityTelemetryAvailable=false;
    state.computerActivityStatus=null;
  }finally{
    computerActivityPollInFlight=false;
    renderComputerSafetyIndicator();
  }
}
function renderComputerSafetyIndicator(){
  const appbar=document.querySelector?.('.appbar');
  if(!appbar)return;
  const activity=computerActivitySnapshot();
  let indicator=document.getElementById('computerControlIndicator');
  if(!activity.active){indicator?.remove?.();return}
  if(!indicator){
    indicator=document.createElement('span');
    indicator.id='computerControlIndicator';
    indicator.className='statusPill computerControlIndicator live';
    const runtime=document.getElementById('runtimePill');
    if(runtime?.parentNode===appbar)appbar.insertBefore(indicator,runtime);else appbar.appendChild(indicator);
  }
  indicator.textContent='● Computer Control em uso';
  indicator.title='Atividade real: '+computerActivityStatusText(activity);
}
function startComputerActivityPolling(){
  if(computerActivityPollStarted)return;
  computerActivityPollStarted=true;
  void refreshComputerActivityStatus();
  if(typeof setInterval==='function')setInterval(()=>{
    if(document.visibilityState==='hidden')return;
    void refreshComputerActivityStatus();
  },COMPUTER_ACTIVITY_POLL_MS);
  document.addEventListener?.('visibilitychange',()=>{
    if(document.visibilityState!=='hidden')void refreshComputerActivityStatus();
  });
}
function startComputerSafetyObserver(){
  renderComputerSafetyIndicator();
  startComputerActivityPolling();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startComputerSafetyObserver);
else startComputerSafetyObserver();
window.addEventListener('ordax:product-account-connected',()=>{void refreshComputerActivityStatus()});
