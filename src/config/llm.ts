import { AzureChatOpenAI, ChatOpenAI } from '@langchain/openai';
import dotenv from 'dotenv';
import logger from './logger.js';

dotenv.config();

let model: any;

const endpoint = process.env.AZURE_OPENAI_ENDPOINT || '';
const hasAzure = !!(process.env.AZURE_OPENAI_API_KEY && endpoint);

if (hasAzure) {
  logger.info('Initializing Azure OpenAI Chat Model (gpt-4o)...');

  // Parse instance name dynamically from Azure Endpoint URL
  const match = endpoint.match(/https?:\/\/([^.]+)\.cognitiveservices\.azure\.com/);
  const instanceName = match ? match[1] : 'myagenticapppro-resource';

  model = new AzureChatOpenAI({
    azureOpenAIApiKey: process.env.AZURE_OPENAI_API_KEY,
    azureOpenAIApiInstanceName: instanceName,
    azureOpenAIApiDeploymentName: process.env.AZURE_OPENAI_DEPLOYMENT || 'gpt-4o',
    azureOpenAIApiVersion: process.env.AZURE_OPENAI_API_VERSION || '2025-01-01-preview',
    temperature: 0,
  });
} else {
  logger.warn('Azure OpenAI configuration not found. Falling back to standard OpenAI (gpt-4-turbo-preview)...');
  model = new ChatOpenAI({
    openAIApiKey: process.env.OPENAI_API_KEY,
    modelName: 'gpt-4-turbo-preview',
    temperature: 0,
  });
}

export default model;
