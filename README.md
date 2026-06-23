# Agentic AI Facebook Backend API

A production-ready Node.js + Express + TypeScript backend that automates Facebook Page management using a multi-agent system built with LangGraph.js and MongoDB.

## Features
- **Multi-Agent Orchestration**: Specialized agents for research, content creation, moderation, analytics, and scheduling.
- **Meta Graph API Integration**: Automated posting, insight pulling, and comment replies.
- **Background Jobs**: BullMQ + Redis for scheduled posts and periodic data synchronization.
- **Stateful Workflows**: LangGraph.js maintains context across agent interactions.
- **Real-time Engagement**: Webhook support for instant reaction to page events.
- **Security**: JWT and API Key-based authentication.

## Tech Stack
- **Node.js 20+**
- **Express.js**
- **TypeScript**
- **LangGraph.js + LangChain.js**
- **MongoDB + Prisma ORM**
- **BullMQ + Redis**
- **Pino** for high-performance logging

## Setup Instructions

### 1. Prerequisites
- Node.js (v20+)
- MongoDB (Atlas or local instance)
- Redis server
- Meta Developer App (for Graph API credentials)

### 2. Installation
```bash
npm install
```

### 3. Environment Variables
Copy `.env.example` to `.env` and fill in the values:
```env
PORT=3000
DATABASE_URL="mongodb+srv://..."
REDIS_HOST=localhost
REDIS_PORT=6379
OPENAI_API_KEY=sk-...
TAVILY_API_KEY=tvly-...
META_APP_ID=...
META_APP_SECRET=...
META_VERIFY_TOKEN=...
JWT_SECRET=...
API_KEY=...
```

### 4. Database Setup
```bash
npx prisma generate
```

### 5. Running the Application
**Development Mode:**
```bash
npm run dev
```

**Production Mode:**
```bash
npm run build
npm start
```

## Agentic Workflow Examples

### Post Generation & Scheduling
1. User sends a request: "Research trending topics in AI and prepare 3 Facebook posts for next week."
2. **Supervisor** routes to **Researcher**.
3. **Researcher** finds trends via Tavily.
4. **Creator** generates captions based on research.
5. **Critic** reviews and approves the content.
6. **Scheduler** calculates optimal times and queues the jobs in BullMQ.

### Community Management
1. **Webhook** receives a new comment.
2. **Interaction** is saved to MongoDB.
3. **Moderator Agent** performs sentiment analysis.
4. If positive/neutral, **Moderator** replies using the `reply_to_comment` tool.
5. If negative or a lead, it flags for human intervention.

## API Documentation

For a comprehensive, high-fidelity specification of all REST API endpoints including query schemas, payload definitions, headers, and mock JSON success/error responses, refer to the complete **[API Reference Manual](file:///f:/Projects/SunnyVai/Agent%20APIs/fb-agent-api/api_reference.md)** located in the root of this project.

### 🗺️ API Route Overview

| Module | Route Prefix | Auth Type | Description |
| :--- | :--- | :--- | :--- |
| **Authentication** | `/api/auth` | Public / Private | Sign Up, Login, API Key Rotation |
| **Facebook Syncing** | `/api/facebook` | Private (JWT/Key) | OAuth authorizations, connected Pages sync |
| **Agent Configuration** | `/api/config` | Private (JWT/Key) | Brand voice guidelines, active Specialist maps, custom keyword Rules |
| **Unified Inbox CRM** | `/api/conversations` | Private (JWT/Key) | Message histories, manual operator replies, and human hand-off escalations |
| **Content Studio** | `/api/content` | Private (JWT/Key) | Multi-agent trend research suggestions, post scheduling and approvals |
| **Vector RAG KB** | `/api/knowledge` | Private (JWT/Key) | Recursive splitting, text chunk embedding, and semantic similarity search |
| **Analytics & Logs** | `/api/analytics` | Private (JWT/Key) | Auditing logs, automated insights, real-time sync |
| **System Webhooks** | `/webhooks` | Public / Facebook | Facebook Graph API webhook subscription channels |

### Compatibility Agent Task Endpoint
*   **POST** `/api/agents/task`
*   **Auth**: Bearer Token or `x-api-key`
*   **Payload**:
    ```json
    {
      "prompt": "Analyze my page performance from last month and suggest 3 improvements.",
      "pageId": "your_mongo_page_id"
    }
    ```

### Facebook webhook Subscription
*   **GET/POST** `/webhooks/fb`
*   Receives real-time comments, message triggers, and handles verification challenges automatically. Use the `META_VERIFY_TOKEN` variable in your `.env`.

## License
MIT
