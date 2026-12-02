import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyProviderMcpSelection,requireSelectedMcpForPrompt,requiresMcpForProjectPrompt,inspectProviderMcpComposerSelection,inspectProviderMcpAddContextTrigger,activateProviderMcpAddContextTrigger,prepareProviderMcpMentionSearch,inspectProviderMcpMentionOption,activateProviderMcpMentionOption,inspectProviderMcpPickerOption,activateProviderMcpPickerOption,placeProviderComposerCaretAtEnd,isStandaloneMcpSelection,providerMcpAppSpec,PROVIDER_MCP_OPTION_OBSERVATION,PROVIDER_MCP_TOKEN_CONFIRMATION,classifyProviderMcpMentionFailure} from '../src/provider-mcp-selection.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

test('a visible plugin name never constitutes an MCP invocation receipt',()=>{
  const selected=classifyProviderMcpSelection({
    composerPresent:true,exactNamedControl:true,exactSelectedControl:true
  });
  assert.equal(selected.state,'selection_visible');
  assert.equal(selected.selectionObserved,true);
  assert.equal(selected.invocationVerified,false);
  const ordax=classifyProviderMcpSelection({
    composerPresent:true,exactNamedControl:true,exactSelectedControl:true,
    selectedIntegration:'ordax'
  });
  assert.equal(ordax.integration,'ordax');
  assert.equal(ordax.invocationVerified,false);
  const retiredForge=classifyProviderMcpSelection({
    composerPresent:true,exactSelectedControl:true,selectedIntegration:'forge'
  });
  assert.equal(retiredForge.integration,null,'the retired Forge MCP app never becomes OrdaX authority');
  assert.equal(classifyProviderMcpSelection({composerPresent:true,exactNamedControl:true}).selectionObserved,false);
  assert.equal(classifyProviderMcpSelection({composerPresent:true}).state,'not_observed');
  assert.equal(classifyProviderMcpSelection(null).state,'unavailable');
});

test('MCP work must not be sent when the composer only contains a literal mention',()=>{
  const prompt='Crie um site para minha cafeteria\n\n@ordax-mcp';
  assert.throws(()=>requireSelectedMcpForPrompt(prompt,classifyProviderMcpSelection({composerPresent:true})),/provider_mcp_selection_required/);
  assert.throws(()=>requireSelectedMcpForPrompt(prompt,classifyProviderMcpSelection({composerPresent:true,exactNamedControl:true})),/provider_mcp_selection_required/);
  assert.equal(requireSelectedMcpForPrompt(prompt,classifyProviderMcpSelection({composerPresent:true,exactNamedControl:true,exactSelectedControl:true})),true);
  assert.equal(requireSelectedMcpForPrompt('Quanto e 2 + 2?',classifyProviderMcpSelection(null)),false);
});

test('natural project building requests require MCP even without a mention',()=>{
  for(const request of [
    'Crie um site para minha cafeteria com cafés, bolos e doces.',
    'Faça uma página HTML para celular.',
    'Desenvolva um aplicativo para meu negócio.',
    'Corrija o layout do projeto.',
    'Teste o site localmente.',
    'Adicione um arquivo README no projeto.',
    'Remova o arquivo temporário.',
    'Renomeie a branch do Git.',
    'Rode os testes do projeto.',
    'Execute o build do frontend.',
    'Salve o arquivo HTML.',
    'Verifique o status do Git.',
    'Faça commit no repositório.',
    'Delete the file in this project.',
    'Run tests for the repository.'
  ]) {
    assert.equal(requiresMcpForProjectPrompt(request),true,request);
    assert.throws(()=>requireSelectedMcpForPrompt(request,
      classifyProviderMcpSelection({composerPresent:true}),{requiresMcp:true}),
      /provider_mcp_selection_required/);
  }
  for(const request of [
    'Como criar um site para minha cafeteria?',
    'Explique como corrigir layout.',
    'Quanto é 2 + 2?',
    'Escreva uma mensagem de agradecimento.',
    'Resuma o objetivo do projeto.',
    'Faça uma poesia.',
    'oi?',
    'Olá, o que você consegue fazer?',
    'Explique o funcionamento do Forge.'
  ]) assert.equal(requiresMcpForProjectPrompt(request),false,request);
  assert.equal(requireSelectedMcpForPrompt('Crie um site para minha cafeteria',
    classifyProviderMcpSelection({composerPresent:true,exactSelectedControl:true}),
    {requiresMcp:true}),true);
});

test('only the exact installed OrdaX MCP app identity attests selection',()=>{
  const spec=providerMcpAppSpec('ordax-mcp');
  const appPath='app://'+spec.providerAppId;
  const canonical={
    'app-mention-name':'ordax-mcp','app-mention-display-name':'Ordax mcp',
    'app-mention-path':appPath,'data-prompt-link-href':appPath,
    'data-prompt-link-label':'$ordax-mcp','data-appearance':'inline-mention',
    'contenteditable':'false'
  };
  const mention=(overrides={})=>({
    getAttribute:name=>({...canonical,...overrides})[name]??null,
    getClientRects:()=>[{}]
  });
  const selection=nodes=>classifyProviderMcpSelection(
    inspectProviderMcpComposerSelection({querySelectorAll:()=>nodes},spec));
  assert.equal(selection([mention()]).state,'selection_visible');
  assert.equal(selection([]).selectionObserved,false);
  assert.equal(selection([mention({'app-mention-display-name':'Forge MCP'})]).selectionObserved,false);
  assert.equal(selection([mention({'contenteditable':'true'})]).state,'name_visible_unverified');
  assert.equal(selection([mention({'app-mention-path':'app://asdk_app_6af8d30d21388191a9673484150a8b4a',
    'data-prompt-link-href':'app://asdk_app_6af8d30d21388191a9673484150a8b4a',
    'app-mention-display-name':'Forge MCP'})]).selectionObserved,false);
  assert.equal(selection([mention(),mention()]).selectionObserved,false);
  assert.equal(inspectProviderMcpComposerSelection(null,spec).composerPresent,false);
});

test('exact-ID provider app search waits boundedly without authorizing an unverified token',()=>{
  assert.deepEqual(PROVIDER_MCP_OPTION_OBSERVATION,{attempts:40,delayMs:150});
  assert.deepEqual(PROVIDER_MCP_TOKEN_CONFIRMATION,{attempts:50,delayMs:160});
  assert.ok(PROVIDER_MCP_OPTION_OBSERVATION.attempts*PROVIDER_MCP_OPTION_OBSERVATION.delayMs<10_000);
  assert.ok(PROVIDER_MCP_TOKEN_CONFIRMATION.attempts*PROVIDER_MCP_TOKEN_CONFIRMATION.delayMs<10_000);
  assert.equal(classifyProviderMcpMentionFailure({optionCount:0,optionActivated:false}),
    'provider_mcp_app_unavailable');
  assert.equal(classifyProviderMcpMentionFailure({optionCount:1,optionActivated:false}),
    'provider_mcp_search_option_unhittable');
  assert.equal(classifyProviderMcpMentionFailure({optionCount:1,optionActivated:true}),
    'provider_mcp_search_result_unavailable');
  assert.equal(classifyProviderMcpMentionFailure({optionCount:1,optionActivated:true,
    selectionState:'name_visible_unverified'}),'provider_mcp_token_unverified');
  assert.throws(()=>requireSelectedMcpForPrompt('Crie um site',
    classifyProviderMcpSelection({composerPresent:true,exactNamedControl:true}),{requiresMcp:true}),
    /provider_mcp_selection_required/);
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  const worker=fs.readFileSync(path.join(root,'desktop/embedded-worker.mjs'),'utf8');
  const ui=fs.readFileSync(path.join(root,'desktop/ui.js'),'utf8');
  assert.match(worker,/for\(let i=0;i<PROVIDER_MCP_OPTION_OBSERVATION\.attempts;i\+\+\)/);
  assert.match(worker,/for\(let i=0;i<PROVIDER_MCP_TOKEN_CONFIRMATION\.attempts;i\+\+\)/);
  assert.match(worker,/if\(selected\.selectionObserved===true\)break/);
  assert.match(worker,/classifyProviderMcpMentionFailure\(/);
  assert.match(worker,/requireSelectedMcpForPrompt\(observed\.text,/);
  for(const key of ['provider_mcp_app_unavailable','provider_mcp_search_result_unavailable',
    'provider_mcp_token_unverified','provider_mcp_search_option_unhittable',
    'provider_mcp_selection_required','provider_navigation_timeout'])
    assert.match(ui,new RegExp('\\b'+key+':'));
});

test('real app token alone is reusable on a clean composer, not a user draft',()=>{
  const selected=classifyProviderMcpSelection({
    composerPresent:true,exactNamedControl:true,exactSelectedControl:true
  });
  const absent=classifyProviderMcpSelection({composerPresent:true});
  const spec=providerMcpAppSpec('ordax-mcp');
  assert.equal(isStandaloneMcpSelection('OrdaX MCP',selected,spec),true);
  assert.equal(isStandaloneMcpSelection(' @ordax-mcp ',selected,spec),true);
  assert.equal(isStandaloneMcpSelection('Ordax mcp',selected,spec),true);
  assert.equal(isStandaloneMcpSelection('@ordax-mcp',selected,spec),true);
  assert.equal(isStandaloneMcpSelection('OrdaX MCP',absent,spec),false);
  assert.equal(isStandaloneMcpSelection('@ordax-mcp',absent,spec),false);
  assert.equal(isStandaloneMcpSelection('Forge MCP crie um site',selected),false);
  assert.equal(isStandaloneMcpSelection('Crie um site',selected),false);
  assert.equal(isStandaloneMcpSelection('Forge MCP Forge MCP',selected),false);
});

test('real ChatGPT add-context control is uniquely hit-tested before DOM activation',()=>{
  const rect={left:10,top:20,width:36,height:36};
  let expanded='false',clicks=0;
  const trigger={
    disabled:false,getBoundingClientRect:()=>rect,
    getAttribute:name=>name==='aria-expanded'?expanded:null,
    contains:node=>node===trigger,
    click:()=>{clicks++;expanded='true';}
  };
  let buttons=[trigger],hit=trigger;
  const form={querySelectorAll:()=>buttons};
  const composer={closest:name=>name==='form'?form:null};
  const doc={elementFromPoint:()=>hit};
  assert.deepEqual(inspectProviderMcpAddContextTrigger(doc,composer),
    {selectable:true,open:false,x:28,y:38});
  assert.deepEqual(activateProviderMcpAddContextTrigger(doc,composer),
    {activated:true,open:true});
  assert.equal(clicks,1);
  assert.deepEqual(activateProviderMcpAddContextTrigger(doc,composer),
    {activated:false,open:true});
  buttons=[trigger,trigger];
  assert.equal(inspectProviderMcpAddContextTrigger(doc,composer).selectable,false);
  buttons=[trigger];hit={};expanded='false';
  assert.equal(inspectProviderMcpAddContextTrigger(doc,composer).selectable,false);
  assert.equal(activateProviderMcpAddContextTrigger(doc,composer).activated,false);
  assert.equal(inspectProviderMcpAddContextTrigger(doc,null).selectable,false);
});

test('real ChatGPT picker binds only the exact installed OrdaX MCP app ID',()=>{
  const spec=providerMcpAppSpec('ordax-mcp');
  let y=750,scrolled=0,open=true,clicks=0;
  const rect=(width=260)=>({left:40,top:y,width,height:36});
  const option=(id,text,width=260)=>({
    textContent:text,getBoundingClientRect:()=>rect(width),
    getAttribute:name=>name==='data-plugin-impression-id'?id:null,
    scrollIntoView:()=>{scrolled++;y=240;},contains:node=>node===null,
    click:()=>{clicks++;}
  });
  const first=option(spec.providerAppId,'OrdaX MCP OrdaX MCP');
  const another=option('asdk_app_vercel','VercelVercel');
  let values=[first,another],hit=first;
  const openTrigger={getClientRects:()=>[{}]};
  const doc={
    defaultView:{innerWidth:900,innerHeight:700},
    querySelector:()=>open?openTrigger:null,
    querySelectorAll:()=>values,
    elementFromPoint:()=>hit
  };
  const selected=inspectProviderMcpPickerOption(doc,spec);
  assert.equal(selected.optionCount,1);
  assert.equal(selected.selectable,true);
  assert.equal(scrolled,1);
  assert.equal(selected.y,258);
  assert.deepEqual(activateProviderMcpPickerOption(doc,spec),{activated:true,optionCount:1});
  assert.equal(clicks,1);
  values=[first,option(spec.providerAppId,'Ordax mcp')];
  assert.equal(inspectProviderMcpPickerOption(doc,spec).selectable,false);
  values=[option(spec.providerAppId,'OrdaX MCP',0),another];
  assert.equal(inspectProviderMcpPickerOption(doc,spec).optionCount,0);
  values=[first];hit=another;
  assert.equal(inspectProviderMcpPickerOption(doc,spec).selectable,false);
  assert.equal(activateProviderMcpPickerOption(doc,spec).activated,false);
  hit=first;open=false;
  assert.equal(inspectProviderMcpPickerOption(doc,spec).selectable,false);
  assert.equal(inspectProviderMcpPickerOption(null,spec).selectable,false);
  values=[option('asdk_app_6af8d30d21388191a9673484150a8b4a','Forge MCP Forge MCP')];open=true;hit=values[0];
  assert.equal(inspectProviderMcpPickerOption(doc,spec).optionCount,0,
    'the retired Forge app ID must never become OrdaX authority');
});

test('OrdaX MCP mention fallback searches only the canonical provider app ID',()=>{
  const spec=providerMcpAppSpec('ordax-mcp');
  let expanded='true',focused=false,clicks=0,y=180;
  const trigger={
    getAttribute:name=>name==='aria-expanded'?expanded:null,
    click:()=>{clicks++;expanded='false';}
  };
  const form={querySelectorAll:()=>[trigger]};
  const composer={
    innerText:'',
    closest:name=>name==='form'?form:null,
    focus:()=>{focused=true;doc.activeElement=composer;},
    contains:node=>node===composer
  };
  const option={
    getAttribute:name=>name==='data-plugin-impression-id'?spec.providerAppId:null,
    getBoundingClientRect:()=>({left:20,top:y,width:220,height:36}),
    scrollIntoView:()=>{y=140;},
    contains:node=>node===option,
    click:()=>{clicks++;}
  };
  let options=[option],hit=option;
  const doc={
    activeElement:null,
    defaultView:{innerWidth:900,innerHeight:700},
    querySelectorAll:()=>options,
    elementFromPoint:()=>hit
  };
  const prepared=prepareProviderMcpMentionSearch(doc,composer,spec);
  assert.deepEqual(prepared,{ready:true,query:'@Ordax mcp'});
  assert.equal(expanded,'false');
  assert.equal(focused,true);
  const inspected=inspectProviderMcpMentionOption(doc,spec);
  assert.equal(inspected.optionCount,1);
  assert.equal(inspected.selectable,true);
  assert.deepEqual(activateProviderMcpMentionOption(doc,spec),{activated:true,optionCount:1});
  assert.equal(clicks,2);
  options=[{
    ...option,
    getAttribute:name=>name==='data-plugin-impression-id'?'asdk_app_other':null
  }];
  hit=options[0];
  assert.equal(inspectProviderMcpMentionOption(doc,spec).optionCount,0);
  composer.innerText='user draft';
  assert.equal(prepareProviderMcpMentionSearch(doc,composer,spec).ready,false);
});

test('provider composer caret is placed after the selected app token before payload insertion',()=>{
  const calls=[];
  const range={
    selectNodeContents:node=>calls.push(['select',node]),
    collapse:value=>calls.push(['collapse',value])
  };
  const selection={
    removeAllRanges:()=>calls.push(['remove']),
    addRange:value=>calls.push(['add',value])
  };
  const composer={
    focus:()=>{doc.activeElement=composer;},
    contains:node=>node===composer
  };
  const doc={
    activeElement:null,
    createRange:()=>range,
    getSelection:()=>selection
  };
  assert.equal(placeProviderComposerCaretAtEnd(doc,composer),true);
  assert.deepEqual(calls,[['select',composer],['collapse',false],['remove'],['add',range]]);
  assert.equal(placeProviderComposerCaretAtEnd(null,composer),false);
});

test('project continuation intent is classified separately from ordinary text and the worker enforces the selected OrdaX app',()=>{
  for(const prompt of [
    'continue','Continue.', 'prossiga', 'pode continuar', 'retome o trabalho',
    'avance a implementação', 'continue trabalhando', 'continue no projeto',
    'finalize', 'execute o próximo passo', 'Keep going', 'continue working'
  ]) {
    assert.equal(requiresMcpForProjectPrompt(prompt,{projectContinuation:true}),true,prompt);
    assert.equal(requiresMcpForProjectPrompt(prompt),false,prompt);
    assert.throws(()=>requireSelectedMcpForPrompt(prompt,
      classifyProviderMcpSelection({composerPresent:true}),{requiresMcp:true,app:'ordax-mcp'}),
      /provider_mcp_selection_required/);
  }
  for(const prompt of ['continue explicando','continue a história','resuma o projeto']) {
    assert.equal(requiresMcpForProjectPrompt(prompt,{projectContinuation:true}),false,prompt);
  }
  const worker=fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../desktop/embedded-worker.mjs'),'utf8');
  assert.match(worker,/async prepareMcpPrompt\(\{prompt,chatUrl=null,newSession=false,mcpApp='ordax-mcp'/);
  assert.match(worker,/requireSelectedMcpForPrompt\(observed\.text/);
  assert.match(worker,/requireSelectedMcpForPrompt\(prompt,selection/);
  assert.match(worker,/provider_mcp_prepared_prompt_unverified/);
  assert.doesNotMatch(worker,/mcpApp='forge-mcp'|app='forge-mcp'/);
});

test('Forge UI presents one OrdaX MCP connection and keeps selection separate from grants',()=>{
  const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
  const html=fs.readFileSync(path.join(root,'desktop/ui.html'),'utf8');
  const ui=fs.readFileSync(path.join(root,'desktop/ui.js'),'utf8');
  const coordinatorUi=fs.readFileSync(path.join(root,'desktop/orchestrator-ui.mjs'),'utf8');
  const main=fs.readFileSync(path.join(root,'desktop/main.mjs'),'utf8');
  const preload=fs.readFileSync(path.join(root,'desktop/preload.cjs'),'utf8');
  const worker=fs.readFileSync(path.join(root,'desktop/embedded-worker.mjs'),'utf8');
  const spec=providerMcpAppSpec('ordax-mcp');
  assert.equal(spec.providerAppId,'asdk_app_6ad82c252584819192ac71cf3389e4a6');
  assert.equal(spec.mentionName,'ordax-mcp');
  assert.match(html,/GPT Web · OrdaX MCP/);
  assert.match(html,/Uma única conexão ChatGPT/);
  assert.match(html,/A seleção visual de um app não concede permissões/);
  assert.match(html,/Grants do executor nativo continuam separados/);
  assert.match(ui,/providerMcpSelection\?\.\('ordax-mcp'\)/);
  assert.match(ui,/OrdaX MCP/);
  assert.match(main,/registerUiHandler\('ordax:provider:mcp-selection', async \(event,app='ordax-mcp'\)/);
  assert.match(main,/if\(app!=='ordax-mcp'\)throw Error\('provider_mcp_app_invalid'\)/);
  assert.match(main,/invocationVerified:false/);
  assert.match(preload,/ordax:provider:mcp-selection/);
  assert.match(preload,/onProviderMcpObserved/);
  assert.match(worker,/mcpApp='ordax-mcp'/);
  assert.match(worker,/providerMcpAppSpec\(mcpApp\)/);
  assert.match(worker,/inspectMcpSelectionReadOnly\(\{allowDuringRun:true,app:mcpApp\}\)/);
  assert.match(worker,/provider_mcp_prepared_prompt_unverified/);
  assert.match(coordinatorUi,/Conecte e selecione OrdaX MCP/);
  assert.doesNotMatch(coordinatorUi,/Conecte e selecione Forge MCP/);
  assert.doesNotMatch(main,/mcpApp='forge-mcp'|app='forge-mcp'/);
});

test('missing Add Context button permits only exact-ID @ mention search, never a textual Forge claim',()=>{
  const spec=providerMcpAppSpec('ordax-mcp');
  let candidates=[],focused=0,clicked=0;
  const form={querySelectorAll:()=>candidates};
  const doc={activeElement:null,defaultView:{innerWidth:800,innerHeight:600},
    querySelectorAll:()=>[option],elementFromPoint:()=>option};
  const composer={innerText:'',closest:s=>s==='form'?form:null,
    focus(){focused++;doc.activeElement=this;},contains:x=>x===this};
  const option={getAttribute:key=>key==='data-plugin-impression-id'?spec.providerAppId:null,
    getBoundingClientRect:()=>({left:20,top:20,width:180,height:38}),
    scrollIntoView(){},contains:x=>x===this,click(){clicked++}};
  assert.deepEqual(prepareProviderMcpMentionSearch(doc,composer,spec),
    {ready:true,query:'@Ordax mcp'});
  assert.equal(focused,1);
  assert.equal(inspectProviderMcpMentionOption(doc,spec).optionCount,1);
  assert.deepEqual(activateProviderMcpMentionOption(doc,spec),
    {activated:true,optionCount:1});
  assert.equal(clicked,1);
  candidates=[{},{}]; // Ambiguous provider triggers: fail closed.
  assert.equal(prepareProviderMcpMentionSearch(doc,composer,spec).ready,false);
  candidates=[];
  composer.innerText='preserve this existing user draft';
  assert.equal(prepareProviderMcpMentionSearch(doc,composer,spec).ready,false);
  // A different installed app ID is never Forge, even with a matching label.
  const other={...option,getAttribute:key=>key==='data-plugin-impression-id'?
    'asdk_app_6af8d30d21388191a9673484150a8b4a':null};
  doc.querySelectorAll=()=>[other];
  composer.innerText='';
  assert.equal(inspectProviderMcpMentionOption(doc,spec).optionCount,0);
});
