import { StateGraph, END } from '@langchain/langgraph';
import { agentStateChannels, AgentState } from './state.js';
import { researcherNode, creatorNode, criticNode, moderatorNode, analystNode, schedulerNode } from './nodes.js';
import { supervisorNode } from './supervisor.js';

const workflow = new StateGraph<AgentState>({
  channels: agentStateChannels,
})
  .addNode('supervisor', supervisorNode)
  .addNode('Researcher', researcherNode)
  .addNode('Creator', creatorNode)
  .addNode('Critic', criticNode)
  .addNode('Moderator', moderatorNode)
  .addNode('Analyst', analystNode)
  .addNode('Scheduler', schedulerNode);

// Define edges
workflow.addEdge('Researcher', 'supervisor');
workflow.addEdge('Creator', 'supervisor');
workflow.addEdge('Critic', 'supervisor');
workflow.addEdge('Moderator', 'supervisor');
workflow.addEdge('Analyst', 'supervisor');
workflow.addEdge('Scheduler', 'supervisor');

workflow.addConditionalEdges('supervisor', (x: AgentState) => x.next, {
  Researcher: 'Researcher',
  Creator: 'Creator',
  Critic: 'Critic',
  Moderator: 'Moderator',
  Analyst: 'Analyst',
  Scheduler: 'Scheduler',
  FINISH: END,
});

workflow.setEntryPoint('supervisor');

export const graph = workflow.compile();
