import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const assets=new URL('../assets/',import.meta.url);
const clients=[{client_id:'client-a',client_name:'OrdaX MCP'}];
const grant=(id,client_id,profile_key='app-intelligence-read')=>({
  grant_group_id:id,client_id,profile_key,valid_until:'2099-01-01T00:00:00Z',
});

function harness({grants=[]}={}){
  const nodes=new Map(),calls=[],statuses=[];
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{innerHTML:'',value:'',checked:false,dataset:{},querySelectorAll:()=>[]});
    return nodes.get(id);
  };
  const state={
    view:'computer',
    remoteAppIntelligenceGrants:{clients,grant_groups:grants},
    remoteAppIntelligenceGrantStatus:{ok:true},
  };
  const context=vm.createContext({
    state,$:node,
    document:{getElementById:node,addEventListener:()=>{}},
    window:{addEventListener:()=>{},confirm:()=>true},
    setStatus:value=>statuses.push(String(value||'')),
    escapeHtml:value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
    call:async(...args)=>{calls.push(args);return{ok:true,data:{clients,grant_groups:grants}};},
  });
  vm.runInContext(readFileSync(new URL('computer_access.js',assets),'utf8'),context);
  return{state,node,calls,statuses,run:code=>vm.runInContext(code,context)};
}

test('computer access follows the connected online device, without Owner Dev or local permission screens',()=>{
  const h=harness();
  h.run('renderComputerAccessCanvas()');
  const html=h.node('computerCanvas').innerHTML;
  assert.match(html,/CONEXÃO DO DISPOSITIVO/);
  assert.match(html,/conexão ativa da Conta OrdaX/);
  assert.match(html,/Quando o computador está online/);
  assert.match(html,/sem perfil adicional/);
  assert.match(html,/UAC/);
  for(const obsolete of [
    'Owner Dev','full-computer-control','computer-observe',
    'authorize_remote_computer_grant','revoke_remote_computer_grant',
    'Full Access local','Salvar política local','Pastas permitidas',
    'Aplicativos permitidos','computerFullAccess','computerEnabled',
  ]) assert.equal(html.includes(obsolete),false,obsolete);
  assert.equal(h.calls.length,0);
});

test('the remaining app intelligence grant is read-only and separate from computer control',()=>{
  const h=harness({grants:[grant('app-read','client-a')]});
  h.run('renderComputerAccessCanvas()');
  const html=h.node('computerCanvas').innerHTML;
  assert.match(html,/INTELIGÊNCIA DE APLICATIVOS/);
  assert.match(html,/Somente leitura/);
  assert.match(html,/Revogar/);
  assert.doesNotMatch(html,/Owner Dev|full-computer-control|Acesso total remoto/);
});

test('app intelligence authorization remains an independent read-only operation',async()=>{
  const h=harness();
  await h.run('authorizeRemoteAppIntelligence()');
  assert.deepEqual(h.calls[0],['authorize_remote_app_intelligence_grant','client-a',30]);
  assert.equal(h.calls.some(call=>String(call[0]).includes('computer')),false);
});

test('browser workspace grants remain separate and project-scoped',()=>{
  const source=readFileSync(new URL('browser_access.js',assets),'utf8');
  assert.match(source,/selectedBrowserClientId/);
  assert.match(source,/client_id \+ space_id \+ project_id/);
  assert.match(source,/String\(group\.space_id\|\|'\'\)===scope\.space_id/);
  assert.match(source,/String\(group\.project_id\|\|'\'\)===scope\.project_id/);
});

test('portable app text is valid UTF-8 and computer UI contains no legacy permission surface',()=>{
  const computer=readFileSync(new URL('computer_access.js',assets),'utf8');
  const safety=readFileSync(new URL('computer_safety.js',assets),'utf8');
  new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(computer));
  new TextDecoder('utf-8',{fatal:true}).decode(Buffer.from(safety));
  assert.doesNotMatch(computer,/authorize_remote_computer_grant|revoke_remote_computer_grant|REMOTE_COMPUTER_PROFILES|Owner Dev/);
  assert.doesNotMatch(safety,/remote_computer_grants|revoke_remote_computer_grant|takeBackComputerControl/);
});
