import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Store} from '../src/store.mjs';
import {OrchestratorService} from '../src/orchestrator-service.mjs';
import {FORGE_EXECUTOR_PROTOCOL,FORGE_MCP_INSTRUCTIONS,FORGE_SCOPED_MCP_INSTRUCTIONS,FORGE_EXECUTION_DISCIPLINE} from '../src/forge-executor-context.mjs';
import {FORGE_LOCAL_MCP_OPERATIONS} from '../src/forge-loopback-mcp.mjs';
import {ORCHESTRATOR_TOOLS} from '../src/forge-contract.mjs';
import {createOrchestratorMcp} from '../src/orchestrator-mcp.mjs';

test('canonical instructions reference only real typed MCP tool names, never invented names',()=>{
  const catalog=new Map(ORCHESTRATOR_TOOLS.map(tool=>[tool.name,tool.operation]));
  // A diagnostic error code is NOT a callable MCP tool. Keep strict checks
  // for every other forge_* name in the user-facing instructions.
  const diagnosticCodes=new Set(['forge_repository_owner_port_and_grant_required']);
  const mentioned=text=>[...new Set([...text.matchAll(/\bforge_[a-z][a-z0-9_]*\b/g)].map(m=>m[0]))]
    .filter(name=>!diagnosticCodes.has(name));
  const scoped=[...FORGE_EXECUTOR_PROTOCOL.flow,FORGE_SCOPED_MCP_INSTRUCTIONS].join(' ');
  for(const name of mentioned(scoped)){
    assert.ok(catalog.has(name),'scoped instructions refer to missing MCP tool: '+name);
    assert.ok(FORGE_LOCAL_MCP_OPERATIONS.includes(catalog.get(name)),
      'scoped instructions refer to a tool not available to the authorized connection: '+name);
  }
  for(const name of mentioned(FORGE_MCP_INSTRUCTIONS))
    assert.ok(catalog.has(name),'unscoped instructions refer to missing MCP tool: '+name);
  assert.ok(mentioned(scoped).includes('forge_discover'));
  assert.ok(mentioned(scoped).includes('forge_work_messages'));
  assert.ok(mentioned(scoped).includes('forge_project_activity'));
  assert.ok(mentioned(FORGE_MCP_INSTRUCTIONS).includes('forge_projects_list'));
  assert.ok(mentioned(FORGE_MCP_INSTRUCTIONS).includes('forge_project_activity'));
  assert.ok(FORGE_LOCAL_MCP_OPERATIONS.includes('project_activity'));
  assert.doesNotMatch(JSON.stringify(FORGE_EXECUTOR_PROTOCOL),/\bGroq\b/i);
  assert.doesNotMatch(FORGE_MCP_INSTRUCTIONS,/\bGroq\b/i);
  assert.doesNotMatch(FORGE_SCOPED_MCP_INSTRUCTIONS,/\bGroq\b/i);
  assert.match(FORGE_MCP_INSTRUCTIONS,/GPT is the intelligence layer/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/Forge App owns its project tools, Tasks, claims, memory and receipts/);
  assert.match(FORGE_MCP_INSTRUCTIONS,/ChatGPT connects only to OrdaX MCP/);
  assert.match(scoped,/never (?:grants a lease|grants a claim)/);
  assert.match(scoped,/never (?:wakes|wake)/i);
  assert.match(scoped,/never (?:triggers a notification|trigger a notification)/i);
});

test('Forge exposes project context without granting filesystem access or inferring a path',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-context-'));
  const store=new Store(path.join(dir,'data.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const context={actorId:'owner',clientId:'local',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:who})=>who===context});
  const project=await service.invoke(context,'mission_create',{
    name:'Cafeteria',mission:'Crie um site de cafeteria',requestId:'demo_create_1'
  });
  assert.equal(project.status,'succeeded');
  const id=project.result.projectId;
  const result=await service.invoke(context,'project_context',{projectId:id});
  assert.equal(result.schema,'ordax.forge.project-context/1');
  assert.equal(result.project.name,'Cafeteria');
  assert.equal(result.work.registered,1);
  assert.equal(result.workspace.fileWriteAvailable,false);
  assert.equal(result.workspace.projectFolderCreated,false);
  assert.equal(result.project.remoteRepositoryAccessVerified,false);
  assert.equal(result.protocol.version,FORGE_EXECUTOR_PROTOCOL.version);
  assert.equal(result.limitations.physicalFileAccess,'requires_verified_project_binding_and_typed_file_tools');
  assert.equal(JSON.stringify(result).includes('C:\\Users\\'),false);
  await assert.rejects(service.invoke(context,'project_context',{projectId:'project_fake'}),
    /orchestrator_project_unavailable|orchestrator_access_denied/);
  const foreign={...context,actorId:'other'};
  await assert.rejects(service.invoke(foreign,'project_context',{projectId:id}),/orchestrator_access_denied/);
});

test('Forge App protocol is projected through OrdaX MCP discovery, not as a new grant',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'forge-mcp-context-'));
  const store=new Store(path.join(dir,'data.sqlite'));
  t.after(()=>{store.close();fs.rmSync(dir,{recursive:true,force:true});});
  const context={actorId:'owner',clientId:'local',workspaceSessionId:store.getWorkspaceSession().id};
  const service=new OrchestratorService({store,authorize:({context:who})=>who===context});
  assert.equal(ORCHESTRATOR_TOOLS.find(x=>x.name==='forge_project_context')?.readOnly,true);
  const mcp=createOrchestratorMcp({service,getContext:()=>context});
  const hello=await mcp.handle({jsonrpc:'2.0',id:1,method:'initialize',
    params:{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'test',version:'1'}}});
  assert.equal(hello.result.instructions.includes(FORGE_MCP_INSTRUCTIONS),true);
  assert.equal(hello.result.instructions.includes('general computer shell'),true);
  assert.equal(hello.result.instructions.includes('ChatGPT connects only to OrdaX MCP'),true);
  assert.equal(hello.result.instructions.includes('separate Forge MCP registration'),false);
  await mcp.handle({jsonrpc:'2.0',method:'notifications/initialized'});
  const list=await mcp.handle({jsonrpc:'2.0',id:2,method:'tools/list'});
  assert.equal(list.result.tools.some(x=>x.name==='forge_project_context'),true);
  // Typed project file writes are now explicitly supported; this is NOT a
  // blanket computer shell grant and still requires a verified project binding.
  assert.equal(list.result.tools.some(x=>/shell_exec/.test(x.name)),false);
  assert.equal(list.result.tools.some(x=>x.name==='forge_project_file_write'),true);
});


test('all Forge context surfaces share one operational discipline without conferring authority',()=>{
  assert.equal(FORGE_EXECUTOR_PROTOCOL.guidanceOnly,true);
  assert.match(FORGE_EXECUTOR_PROTOCOL.guidanceRevision,/^\d{4}-\d{2}-\d{2}\.\d+$/);
  for(const rule of FORGE_EXECUTION_DISCIPLINE){
    assert.equal(FORGE_EXECUTOR_PROTOCOL.flow.filter(x=>x===rule).length,1);
    assert.equal(FORGE_MCP_INSTRUCTIONS.split(rule).length,2);
    assert.equal(FORGE_SCOPED_MCP_INSTRUCTIONS.split(rule).length,2);
  }
  assert.equal(FORGE_EXECUTOR_PROTOCOL.safety.modelCanCreateGrants,false);
});
