import model from '../config/llm.js';
import { AgentState } from './state.js';
import { searchTool } from '../tools/search.js';
import {
  queryKnowledgeBaseTool,
  checkModerationRulesTool,
  escalateConversationTool,
  replyToCommentTool,
  sendMessengerMessageTool,
  postToFacebookTool,
  getPageInsightsTool,
} from './tools.js';
import { createReactAgent } from '@langchain/langgraph/prebuilt';
import { SystemMessage } from '@langchain/core/messages';
import logger from '../config/logger.js';

/**
 * 1. Researcher Agent Node
 */
export async function researcherNode(state: AgentState) {
  logger.info(`Running Researcher Node for Page: ${state.pageId}`);
  
  const promptModifier = `You are a Researcher Agent. Your job is to research trending topics, industry news, and competitor activities to assist in planning strategic content.
Active Page ID: ${state.pageId}

Use the 'tavily_search_results_json' tool to search the web for fresh, trending information. Focus on providing data-backed, high-impact trends.`;

  const agent = createReactAgent({
    llm: model,
    tools: [searchTool],
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);

  return {
    messages: result.messages,
    reasoning: ['Researcher researched trending topics using Tavily.'],
  };
}

/**
 * 2. Content Creator Agent Node
 */
export async function creatorNode(state: AgentState) {
  logger.info(`Running Content Creator Node for Page: ${state.pageId}`);
  
  const brandVoice = state.context.brandVoice || 'Helpful, professional, and friendly.';
  const promptModifier = `You are a Content Creator Agent. Generate high-quality Facebook captions, post text, and suggests visual content.
Active Page ID: ${state.pageId}
Brand Voice Guidelines: "${brandVoice}"

Create engaging, platform-specific post copy. Make sure it adheres perfectly to the Brand Voice Guidelines. Suggest emojis and formatting.`;

  const agent = createReactAgent({
    llm: model,
    tools: [], // Purely creative text generation, works with researcher context
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);

  return {
    messages: result.messages,
    reasoning: ['Creator generated post caption suggestions.'],
  };
}

/**
 * 3. Critic Agent Node
 */
export async function criticNode(state: AgentState) {
  logger.info(`Running Critic Agent Node for Page: ${state.pageId}`);
  
  const brandVoice = state.context.brandVoice || 'Helpful, professional, and friendly.';
  const promptModifier = `You are a Critic Agent. Your job is to review the captions and posts created by the Creator.
Active Page ID: ${state.pageId}
Brand Voice Guidelines: "${brandVoice}"

Ensure compliance with Facebook's policies, verify brand alignment, and look out for factual errors. Provide constructive suggestions or approve the post if it is premium quality.`;

  const agent = createReactAgent({
    llm: model,
    tools: [],
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);

  return {
    messages: result.messages,
    reasoning: ['Critic reviewed and approved/suggested modifications to content.'],
  };
}

/**
 * 4. Moderator Agent Node (Conversations + Replies + Sentiment Moderation)
 */
export async function moderatorNode(state: AgentState) {
  logger.info(`Running Moderator Node for Page: ${state.pageId}, Conversation: ${state.conversationId}`);
  
  const brandVoice = state.context.brandVoice || 'Helpful, professional, and friendly.';
  const senderId = state.context.senderId || '';
  const channelType = state.context.type || 'MESSENGER'; // MESSENGER or COMMENT

  const promptModifier = `You are a Moderator Agent. You handle incoming user messages and public page comments.
Active Page ID: ${state.pageId}
Active Conversation ID: ${state.conversationId}
Recipient/User ID (PSID/Author): ${senderId}
Channel Source: ${channelType}
Brand Voice Guidelines: "${brandVoice}"

Execution rules:
1. ALWAYS call 'check_moderation_rules' first to check for brand trigger keywords.
   - If a rule triggers, act as specified (e.g., if AUTO_REPLY and response template is returned, you MUST use the correct responder tool to send that exact message, and route to finished).
2. If no custom rules trigger, semantic-search the knowledge base using 'query_knowledge_base' to obtain high-confidence, accurate information.
3. Conduct sentiment analysis. If the user is extremely toxic, abusive, or explicitly requests a human operator, you MUST call 'escalate_conversation' to hand off control and stop.
4. If the message is safe and answerable, draft a helpful response matching the Brand Voice Guidelines.
5. Send the reply using the correct tool:
   - For MESSENGER channel: Call 'send_messenger_message'.
   - For COMMENT channel: Call 'reply_to_comment'.
6. Make sure to call only the necessary tools, and do not repeat tool invocations.`;

  const agent = createReactAgent({
    llm: model,
    tools: [
      queryKnowledgeBaseTool,
      checkModerationRulesTool,
      escalateConversationTool,
      replyToCommentTool,
      sendMessengerMessageTool,
    ],
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);
  
  // Inspect if escalate tool was called
  const escalated = result.messages.some((m: any) => 
    m.content?.includes('successfully escalated') || 
    (m.tool_calls && m.tool_calls.some((tc: any) => tc.name === 'escalate_conversation'))
  );

  return {
    messages: result.messages,
    escalated: escalated || state.escalated,
    reasoning: [`Moderator processed incoming ${channelType} interaction.`],
  };
}

/**
 * 5. Analyst Agent Node
 */
export async function analystNode(state: AgentState) {
  logger.info(`Running Analyst Node for Page: ${state.pageId}`);

  const promptModifier = `You are an Analyst Agent. Your job is to pull page insights and evaluate audience engagements.
Active Page ID: ${state.pageId}

Use 'get_page_insights' to fetch analytics from the Facebook API, parse the results, and summarize page growth, reach, and posting performance suggestions.`;

  const agent = createReactAgent({
    llm: model,
    tools: [getPageInsightsTool],
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);

  return {
    messages: result.messages,
    reasoning: ['Analyst fetched and logged page metrics insights.'],
  };
}

/**
 * 6. Scheduler Agent Node
 */
export async function schedulerNode(state: AgentState) {
  logger.info(`Running Scheduler Node for Page: ${state.pageId}`);

  const promptModifier = `You are a Scheduler Agent. You manage immediate posts to the Facebook feed.
Active Page ID: ${state.pageId}

Use 'post_to_facebook' to publish approved content immediately to the Facebook Page's feed.`;

  const agent = createReactAgent({
    llm: model,
    tools: [postToFacebookTool],
    messageModifier: promptModifier,
  });

  const result = await agent.invoke(state);

  return {
    messages: result.messages,
    reasoning: ['Scheduler executed posting action.'],
  };
}
