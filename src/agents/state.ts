import { BaseMessage } from '@langchain/core/messages';
import { StateGraphArgs } from '@langchain/langgraph';

export interface AgentState {
  messages: BaseMessage[];
  next: string;
  pageId: string;
  conversationId: string;
  escalated: boolean;
  context: Record<string, any>;
  reasoning: string[];
}

export const agentStateChannels: StateGraphArgs<AgentState>['channels'] = {
  messages: {
    value: (x: BaseMessage[], y: BaseMessage[]) => x.concat(y),
    default: () => [],
  },
  next: {
    value: (x: string, y: string) => y ?? x,
    default: () => 'supervisor',
  },
  pageId: {
    value: (x: string, y: string) => y ?? x,
    default: () => '',
  },
  conversationId: {
    value: (x: string, y: string) => y ?? x,
    default: () => '',
  },
  escalated: {
    value: (x: boolean, y: boolean) => y ?? x,
    default: () => false,
  },
  context: {
    value: (x: Record<string, any>, y: Record<string, any>) => ({ ...x, ...y }),
    default: () => ({}),
  },
  reasoning: {
    value: (x: string[], y: string[]) => x.concat(y),
    default: () => [],
  },
};
