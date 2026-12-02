const APP_INTELLIGENCE_PROFILE='app-intelligence-read';

function remoteGrantIsActive(grant){
  if(!grant||grant.revoked_at)return false;
  if(!grant.valid_until)return true;
  const expires=Date.parse(grant.valid_until);return Number.isFinite(expires)&&expires>Date.now();
}
function remoteGrantExpiry(grant){
  if(!grant?.valid_until)return'Sem expiração';
  const date=new Date(grant.valid_until);return Number.isNaN(date.getTime())?'Validade desconhecida':'Válido até '+date.toLocaleString('pt-BR');
}
function ownerClients(data){return Array.isArray(data?.clients)?data.clients:[]}
function ownerGrantGroups(data){return Array.isArray(data?.grant_groups)?data.grant_groups:[]}
function selectedOwnerClient(data,key){
  const clients=ownerClients(data),saved=String(state[key]||'').toLowerCase();
  const explicit=clients.find(client=>String(client.client_id||'').toLowerCase()===saved)||null;
  if(explicit){state[key]=explicit.client_id;return explicit}
  if(clients.length===1){state[key]=clients[0].client_id||null;return clients[0]}
  state[key]=null;return null;
}
function selectedAppIntelligenceClientId(){return selectedOwnerClient(state.remoteAppIntelligenceGrants,'remoteAppIntelligenceClientId')?.client_id||''}
function activeAppIntelligenceGrant(){
  const clientId=selectedAppIntelligenceClientId();
  if(!clientId)return null;
  return ownerGrantGroups(state.remoteAppIntelligenceGrants).find(group=>
    group.profile_key===APP_INTELLIGENCE_PROFILE&&String(group.client_id||'')===clientId&&remoteGrantIsActive(group)
  )||null;
}
function clientPicker(data,key,id,label){
  const clients=ownerClients(data),selected=selectedOwnerClient(data,key);
  if(!clients.length)return '<div class="accessWarning"><strong>Nenhum cliente MCP conectado</strong><span>Conecte a Conta OrdaX para disponibilizar a leitura semântica dos aplicativos.</span></div>';
  if(clients.length===1)return '<div class="sideMeta">Cliente MCP: <strong>'+escapeHtml(clients[0].client_name||'ChatGPT')+'</strong></div>';
  const placeholder=selected?'':'<option value="" selected disabled>Selecione um cliente MCP</option>';
  const options=clients.map(client=>'<option value="'+escapeHtml(client.client_id||'')+'" '+(client.client_id===selected?.client_id?'selected':'')+'>'+escapeHtml(client.client_name||client.client_id||'cliente')+'</option>').join('');
  return '<label class="accessHeading"><span><strong>'+escapeHtml(label)+'</strong><small>Selecione o cliente MCP para a leitura semântica dos aplicativos.</small></span><select id="'+id+'">'+placeholder+options+'</select></label>';
}
async function loadRemoteAppIntelligenceGrants(){
  const result=await call('remote_app_intelligence_grants');
  state.remoteAppIntelligenceGrantStatus=result||null;
  state.remoteAppIntelligenceGrants=result?.ok?(result.data||null):null;
  return result;
}
async function loadComputerAccess(){
  await loadRemoteAppIntelligenceGrants();
  renderComputerAccessCanvas();
}
function renderAppIntelligenceAuthorization(){
  const result=state.remoteAppIntelligenceGrantStatus,data=state.remoteAppIntelligenceGrants;
  if(!result?.ok){
    const needsAccount=result?.code==='product_auth_session_required';
    const message=needsAccount?'Conecte sua Conta OrdaX para permitir a leitura semântica dos aplicativos.':(result?.summary||'Leitura semântica indisponível.');
    return '<div class="infoCard"><h4>INTELIGÊNCIA DE APLICATIVOS</h4><div class="sideMeta">'+escapeHtml(message)+'</div></div>';
  }
  const clients=ownerClients(data),selectedClientId=selectedAppIntelligenceClientId(),grant=activeAppIntelligenceGrant();
  const action=grant
    ?'<button type="button" id="revokeRemoteAppIntelligence" data-grant-id="'+escapeHtml(grant.grant_group_id||'')+'">Revogar</button>'
    :'<button type="button" id="authorizeRemoteAppIntelligence" class="primary" '+(selectedClientId?'':'disabled')+'>Autorizar leitura por 30 dias</button>';
  const ambiguity=clients.length>1&&!selectedClientId
    ?'<div class="accessWarning"><strong>Seleção necessária</strong><span>Escolha o cliente MCP que fará somente a leitura da inteligência dos aplicativos.</span></div>':'';
  return '<div class="infoCard"><div class="accessHeading"><div><h4>INTELIGÊNCIA DE APLICATIVOS</h4><div class="sideMeta">Leitura declarativa de <code>intelligence.app_catalog</code> e <code>intelligence.app_detail</code>; não controla o computador.</div></div></div>'
    +clientPicker(data,'remoteAppIntelligenceClientId','remoteAppIntelligenceClient','Cliente MCP')
    +ambiguity
    +'<div class="accessItem remoteGrantItem"><span><strong>Leitura semântica dos aplicativos</strong><span class="managedBadge">Somente leitura</span><small>'
    +(grant?escapeHtml(remoteGrantExpiry(grant)):'Leitura ainda não autorizada')
    +'</small></span>'+action+'</div></div>';
}
async function authorizeRemoteAppIntelligence(){
  const clientId=selectedAppIntelligenceClientId();
  if(!clientId){setStatus('Selecione um cliente MCP para a leitura semântica');return}
  if(!window.confirm('Autorizar somente a leitura da inteligência declarativa dos aplicativos por 30 dias?'))return;
  setStatus('Autorizando leitura semântica...');
  const result=await call('authorize_remote_app_intelligence_grant',clientId,30);
  if(!result?.ok){setStatus(result?.summary||'Falha ao autorizar');await loadRemoteAppIntelligenceGrants();renderComputerAccessCanvas();return}
  await loadRemoteAppIntelligenceGrants();renderComputerAccessCanvas();setStatus('Leitura semântica autorizada');
}
async function revokeRemoteAppIntelligence(grantId){
  if(!grantId||!window.confirm('Revogar esta autorização de leitura agora?'))return;
  const result=await call('revoke_remote_app_intelligence_grant',grantId);
  await loadRemoteAppIntelligenceGrants();renderComputerAccessCanvas();
  setStatus(result?.ok?'Autorização de leitura revogada':(result?.summary||'Falha ao revogar'));
}
function bindComputerAccessActions(){
  const appClient=document.getElementById('remoteAppIntelligenceClient');
  if(appClient)appClient.onchange=()=>{state.remoteAppIntelligenceClientId=appClient.value||null;renderComputerAccessCanvas()};
  const appAuthorize=document.getElementById('authorizeRemoteAppIntelligence');
  if(appAuthorize)appAuthorize.onclick=authorizeRemoteAppIntelligence;
  const appRevoke=document.getElementById('revokeRemoteAppIntelligence');
  if(appRevoke)appRevoke.onclick=()=>revokeRemoteAppIntelligence(appRevoke.dataset.grantId);
}
function renderComputerAccessCanvas(){
  const root=$('computerCanvas');if(!root)return;
  root.innerHTML='<div class="panelContent accessPanel">'
    +'<section class="agentWelcome computerAccessHero"><div class="agentWelcomeTop"><span class="orb"></span><div><div class="eyebrow">CONEXÃO DO DISPOSITIVO</div><h2>Acesso ao computador</h2></div></div>'
    +'<p>O acesso do OrdaX MCP acompanha a conexão ativa da Conta OrdaX com este dispositivo. Quando o computador está online, as capacidades de computador do Runtime ficam disponíveis automaticamente, sem perfil adicional, aprovação Full Access ou autorização por ferramenta.</p>'
    +'<p class="sideMeta">A execução continua sob o usuário Windows atual, o UAC e as proteções internas do Runtime.</p></section>'
    +renderAppIntelligenceAuthorization()+'</div>';
  bindComputerAccessActions();
}
window.addEventListener('ordax:product-account-connected',()=>{if(state.view==='computer')void loadComputerAccess()});
