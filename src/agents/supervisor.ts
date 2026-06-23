import model from '../config/llm.js';
import { AgentState } from './state.js';
import { SystemMessage } from '@langchain/core/messages';
import logger from '../config/logger.js';

const members = ['Researcher', 'Creator', 'Critic', 'Moderator', 'Analyst', 'Scheduler'];

const systemPrompt = `You are a Supervisor Agent orchestrating a team of Facebook Page Management agents.
Your job is to route the task/request to the appropriate agent.
Available agents:
- Researcher: For trends, news, and competitor research.
- Creator: For generating captions and content ideas.
- Critic: For reviewing content and quality control.
- Moderator: For handling customer comments, DMs, sentiment analysis, and safety moderation.
- Analyst: For pulling Meta insights and page performance data.
- Scheduler: For posting and scheduling tasks.

Based on the message history and current context, decide who should act next. If the task is fully complete, or has been replied to/resolved, respond with "FINISH".`;

const options = ['FINISH', ...members];

const functionDef = {
  name: 'route',
  description: 'Select the next role.',
  parameters: {
    type: 'object',
    properties: {
      next: {
        type: 'string',
        enum: options,
      },
    },
    required: ['next'],
  },
};

export async function supervisorNode(state: AgentState) {
  logger.info(`Supervisor assessing next step. Page: ${state.pageId}, Escalated: ${state.escalated}`);

  // Safety Guardrail: If escalated, terminate flow immediately
  if (state.escalated) {
    logger.info('Conversation is marked as escalated. Supervisor terminating AI workflow.');
    return {
      next: 'FINISH',
      reasoning: ['Supervisor stopped agent workflow because conversation is escalated to a human operator.'],
    };
  }

  try {
    // 1. Build messages array passing system prompt and existing state history
    const formattedMessages = [
      new SystemMessage(systemPrompt),
      ...state.messages,
    ];

    // 2. Bind the routing function call
    const modelWithFunctions = (model as any).bind({
      functions: [functionDef],
      function_call: { name: 'route' },
    });

    // 3. Invoke model
    const response = await modelWithFunctions.invoke(formattedMessages);

    // 4. Parse the function arguments natively
    const functionCall = response.additional_kwargs?.function_call;
    if (functionCall && functionCall.arguments) {
      const parsed = JSON.parse(functionCall.arguments) as { next: string };
      logger.info(`Supervisor routed flow to: ${parsed.next}`);
      return {
        next: parsed.next,
        reasoning: [`Supervisor routed the task to ${parsed.next}.`],
      };
    }

    logger.warn('Supervisor model did not trigger routing function. Defaulting to FINISH.');
    return {
      next: 'FINISH',
      reasoning: ['Supervisor did not receive a function call, defaulted to FINISH.'],
    };
  } catch (error: any) {
    logger.error(`Error in supervisor routing: ${error.stack}. Defaulting to FINISH.`);
    return {
      next: 'FINISH',
      reasoning: [`Supervisor failed to route due to error: ${error.message}, defaulted to FINISH.`],
    };
  }
}
