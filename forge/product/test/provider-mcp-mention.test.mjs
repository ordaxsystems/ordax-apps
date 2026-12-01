import test from 'node:test';
import assert from 'node:assert/strict';
import {
  withForjadorMcpMention,withProviderMcpMention,mentionWasRequested,
  providerMcpMention,FORJADOR_MCP_MENTION
} from '../src/provider-mcp-mention.mjs';
import {buildProjectContinuationPacket} from '../src/continuation-context.mjs';

test('Forjador and independent GPT Works request OrdaX MCP without fabricating a grant',()=>{
  assert.equal(FORJADOR_MCP_MENTION,'@ordax-mcp');
  for(const authorSource of ['orchestrator','human']){
    assert.equal(withForjadorMcpMention('Crie um site',{authorSource}),'Crie um site');
    assert.equal(withForjadorMcpMention('  Crie um site \\n',{authorSource}),'  Crie um site \\n');
  }
  assert.equal(providerMcpMention(),'@ordax-mcp');
  assert.equal(withProviderMcpMention('Crie um site'),'Crie um site\n\n@forge-mcp');
  assert.equal(withProviderMcpMention('Use @ordax-mcp'),'Use @ordax-mcp');
  assert.equal(mentionWasRequested('Ação @ordax-mcp'),true);
  assert.equal(mentionWasRequested('somente forge-mcp'),false);
  assert.equal(mentionWasRequested('Use @forge-mcp'),false);
  assert.throws(()=>mentionWasRequested('Use @ordax-mcp','forge-mcp'),/provider_mcp_app_invalid/);
});

test('historical retired MCP text remains readable while a new retired MCP request fails closed',()=>{
  const current=withForjadorMcpMention('continue',{app:'ordax-mcp'});
  const packet=buildProjectContinuationPacket({
    title:'Projeto legado',request:current,totalMessageCount:2,
    recentMessages:[
      {id:'m1',role:'user',content:'Use @forge-mcp para inspecionar o projeto.'},
      {id:'m2',role:'assistant',content:'Estado histórico registrado.'}
    ]
  });
  assert.match(packet.prompt,/@forge-mcp/,'historical user content is preserved, not selected as a current app');
  assert.match(packet.prompt,/Pedido atual:\ncontinue/);
  assert.throws(()=>withForjadorMcpMention('continue usando @forge-mcp'),/provider_mcp_app_conflict/);
});

test('OrdaX mention never provides authorization and the retired Forge app token fails closed',()=>{
  const text=withForjadorMcpMention('Use @ordax-mcp para consultar o projeto');
  assert.equal(mentionWasRequested(text),true);
  assert.doesNotMatch(text,/grant=|authorized=true/);
  assert.equal(providerMcpMention('ordax-mcp'),'@ordax-mcp');
  assert.throws(()=>providerMcpMention('forge-mcp'),/provider_mcp_app_invalid/);
  assert.throws(()=>withForjadorMcpMention('Use @forge-mcp'),/provider_mcp_app_conflict/);
  assert.throws(()=>withProviderMcpMention('Use @forge-mcp'),/provider_mcp_app_conflict/);
  assert.throws(()=>withProviderMcpMention('Use @ordax-mcp e @ordax-mcp'),/provider_mcp_app_conflict/);
});
