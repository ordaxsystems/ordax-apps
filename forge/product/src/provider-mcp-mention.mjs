// ChatGPT app mentions select an installed integration; they never grant access
// or prove tool execution. Forge remains the App-owned project/task authority,
// while its live tools are exposed inside the selected OrdaX MCP session.
const RETIRED_FORGE_MCP_PATTERN=/(^|[^\\w])@forge-mcp(?=$|[^\\w-])/i;
export const ORDAX_MCP_MENTION='@ordax-mcp';
export const FORJADOR_MCP_MENTION=ORDAX_MCP_MENTION;

export function providerMcpMention(app='ordax-mcp') {
  if(app==='ordax-mcp')return ORDAX_MCP_MENTION;
  throw new Error('provider_mcp_app_invalid');
}

export function withProviderMcpMention(prompt,{app='ordax-mcp'}={}) {
  const text=String(prompt??'');
  if(!text.trim())return text;
  const mention=providerMcpMention(app);
  if(RETIRED_FORGE_MCP_PATTERN.test(text))throw Error('provider_mcp_app_conflict');
  if(mentionWasRequested(text,app))return text;
  return text.trimEnd()+'\\n\\n'+mention;
}

export function withForjadorMcpMention(prompt,{authorSource='human',app='ordax-mcp'}={}) {
  const text=String(prompt??'');
  providerMcpMention(app);
  if(RETIRED_FORGE_MCP_PATTERN.test(text))throw Error('provider_mcp_app_conflict');
  // The provider-owned picker selects OrdaX MCP. Never fabricate selection,
  // a grant, or an invocation by inserting text into the prompt.
  return text;
}

export function mentionWasRequested(prompt,app=null) {
  const text=String(prompt??'');
  if(app!==null&&app!=='ordax-mcp')throw new Error('provider_mcp_app_invalid');
  return /(^|[^\\w])@ordax-mcp(?=$|[^\\w-])/i.test(text);
}
