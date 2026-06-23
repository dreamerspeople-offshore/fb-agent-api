# Autonomous AI Facebook Page Manager: API Reference Manual

This document provides a comprehensive specification of all REST API endpoints for the **Autonomous AI Facebook Page Manager** backend.

---

## 🔐 Authentication & Security

All private endpoints in the system are protected by a dual-security layer. You can authenticate requests using **either** of the following methods:

### 1. JSON Web Token (JWT)
Ideal for standard client-side web application frontends.
- **Header**: `Authorization`
- **Value**: `Bearer <your_jwt_token>`

### 2. Internal API Key
Ideal for background services, developer testing, CLI utilities, or external servers.
- **Header**: `x-api-key`
- **Value**: `<your_api_key>`

---

## 🗺️ API Route Overview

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

---

## 1. Authentication Module (`/api/auth`)

### 1.1 Administrator Registration
Registers a new Administrator and automatically allocates a unique API Key.
* **Method**: `POST`
* **URL**: `/api/auth/signup`
* **Auth Required**: No (Public)
* **Request Body (JSON)**:
  ```json
  {
    "email": "admin@yourdomain.com",
    "password": "secure_password_123"
  }
  ```
* **Success Response (`201 Created`)**:
  ```json
  {
    "message": "User registered successfully",
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "apiKey": "fb28a9b3dcd3e410f9ba98...",
    "user": {
      "id": "66487e6fa16b08001d24c0a5",
      "email": "admin@yourdomain.com"
    }
  }
  ```

### 1.2 Administrator Login
Authenticates credentials and issues a fresh JWT.
* **Method**: `POST`
* **URL**: `/api/auth/login`
* **Auth Required**: No (Public)
* **Request Body (JSON)**:
  ```json
  {
    "email": "admin@yourdomain.com",
    "password": "secure_password_123"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
    "apiKey": "fb28a9b3dcd3e410f9ba98...",
    "user": {
      "id": "66487e6fa16b08001d24c0a5",
      "email": "admin@yourdomain.com"
    }
  }
  ```

### 1.3 Retrieve Current API Key
Fetches the active API Key for the authenticated Administrator session.
* **Method**: `GET`
* **URL**: `/api/auth/api-key`
* **Auth Required**: Yes (JWT)
* **Success Response (`200 OK`)**:
  ```json
  {
    "apiKey": "fb28a9b3dcd3e410f9ba98..."
  }
  ```

### 1.4 Regenerate API Key
Rotates and updates the Administrator's API Key. All older integrations using the former key will immediately be revoked.
* **Method**: `POST`
* **URL**: `/api/auth/api-key/regenerate`
* **Auth Required**: Yes (JWT)
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "API Key regenerated successfully",
    "apiKey": "c3a9d4e5f67b8c9d0e1f2..."
  }
  ```

---

## 2. Facebook Syncing Module (`/api/facebook`)

### 2.1 Get Meta OAuth Consent Link
Generates the URL redirecting to Facebook for user login and app permission authorization.
* **Method**: `GET`
* **URL**: `/api/facebook/oauth/url`
* **Auth Required**: Yes (JWT/Key)
* **Query Parameters**:
  - `redirectUri` (String, Required): The frontend URL Facebook should redirect back to.
* **Success Response (`200 OK`)**:
  ```json
  {
    "oauthUrl": "https://www.facebook.com/v19.0/dialog/oauth?client_id=12345&redirect_uri=..."
  }
  ```

### 2.2 Handle OAuth Callback
Receives OAuth authorization code, fetches user page accounts and access tokens from Facebook, and registers/syncs the pages in our MongoDB.
* **Method**: `POST`
* **URL**: `/api/facebook/oauth/callback`
* **Auth Required**: Yes (JWT/Key)
* **Request Body (JSON)**:
  ```json
  {
    "code": "AQB_facebook_oauth_code_here...",
    "redirectUri": "https://frontend.com/oauth-callback"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Facebook Pages synced successfully",
    "pages": [
      {
        "id": "664883f3a16b08001d24c0c1",
        "name": "My Business Page",
        "fbPageId": "10837592758190"
      }
    ]
  }
  ```

### 2.3 List Synced Pages
Retrieves all Facebook Pages currently managed by the active user, including active configurations.
* **Method**: `GET`
* **URL**: `/api/facebook/pages`
* **Auth Required**: Yes (JWT/Key)
* **Success Response (`200 OK`)**:
  ```json
  [
    {
      "id": "664883f3a16b08001d24c0c1",
      "fbPageId": "10837592758190",
      "name": "My Business Page",
      "category": "E-Commerce",
      "createdAt": "2026-05-18T16:00:00.000Z",
      "agentConfig": {
        "brandVoice": "Helpful and professional customer representative for My Business Page.",
        "humanApproval": true,
        "modelName": "gpt-4-turbo-preview"
      }
    }
  ]
  ```

### 2.4 Disconnect Page
Disconnects the Facebook Page and purges all configurations, rules, and conversation transcript caches from our DB.
* **Method**: `DELETE`
* **URL**: `/api/facebook/pages/:pageId`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): The internal page ID in our MongoDB (e.g., `664883f3a16b08001d24c0c1`).
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Facebook Page disconnected successfully"
  }
  ```

---

## 3. Agent Configuration & Rules Module (`/api/config`)

### 3.1 Get Page Agent Config
Retrieves active AI settings (model name, brand voice prompts, active agents checklist) for a page.
* **Method**: `GET`
* **URL**: `/api/config/pages/:pageId/config`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Success Response (`200 OK`)**:
  ```json
  {
    "id": "664884aba16b08001d24c0cb",
    "pageId": "664883f3a16b08001d24c0c1",
    "brandVoice": "Helpful and professional customer representative for My Business Page.",
    "modelName": "gpt-4-turbo-preview",
    "temperature": 0.7,
    "enabledAgents": ["Researcher", "Creator", "Critic", "Moderator", "Analyst", "Scheduler"],
    "humanApproval": true,
    "rulesEnabled": true,
    "createdAt": "2026-05-18T16:01:00.000Z"
  }
  ```

### 3.2 Update Page Agent Config
Updates the active LLM parameters, brand style prompts, or toggles specific specialist agent nodes.
* **Method**: `PUT`
* **URL**: `/api/config/pages/:pageId/config`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON, All properties optional)**:
  ```json
  {
    "brandVoice": "Vibrant, friendly, using emojis and casual business tone.",
    "modelName": "gpt-4-turbo-preview",
    "temperature": 0.5,
    "enabledAgents": ["Creator", "Critic", "Moderator", "Scheduler"],
    "humanApproval": false,
    "rulesEnabled": true
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Agent configuration updated successfully",
    "config": {
      "id": "664884aba16b08001d24c0cb",
      "pageId": "664883f3a16b08001d24c0c1",
      "brandVoice": "Vibrant, friendly, using emojis and casual business tone.",
      "modelName": "gpt-4-turbo-preview",
      "temperature": 0.5,
      "enabledAgents": ["Creator", "Critic", "Moderator", "Scheduler"],
      "humanApproval": false,
      "rulesEnabled": true
    }
  }
  ```

### 3.3 List Custom Rules
Lists all predefined keyword trigger rules for auto-replies, direct-to-human escalation, or comment tagging.
* **Method**: `GET`
* **URL**: `/api/config/pages/:pageId/rules`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Success Response (`200 OK`)**:
  ```json
  [
    {
      "id": "664886aaa16b08001d24c0d5",
      "pageId": "664883f3a16b08001d24c0c1",
      "trigger": "refund",
      "type": "ESCALATE",
      "response": "Understood, forwarding you to a human operator for transaction review.",
      "isActive": true,
      "createdAt": "2026-05-18T16:05:00.000Z"
    }
  ]
  ```

### 3.4 Create Custom Rule
Registers a new brand trigger keyword rule in the DB.
* **Method**: `POST`
* **URL**: `/api/config/pages/:pageId/rules`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON)**:
  ```json
  {
    "trigger": "discount coupon",
    "type": "AUTO_REPLY",
    "response": "Use code AI50 for 50% off!",
    "isActive": true
  }
  ```
* **Success Response (`201 Created`)**:
  ```json
  {
    "message": "Rule created successfully",
    "rule": {
      "id": "6648873ba16b08001d24c0df",
      "pageId": "664883f3a16b08001d24c0c1",
      "trigger": "discount coupon",
      "type": "AUTO_REPLY",
      "response": "Use code AI50 for 50% off!",
      "isActive": true
    }
  }
  ```

### 3.5 Edit Custom Rule
Modifies properties of a custom rule or toggles it active/inactive.
* **Method**: `PUT`
* **URL**: `/api/config/pages/:pageId/rules/:ruleId`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
  - `ruleId` (String): Rule MongoDB entry ID.
* **Request Body (JSON, All properties optional)**:
  ```json
  {
    "trigger": "coupon code",
    "isActive": false
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Rule updated successfully",
    "rule": {
      "id": "6648873ba16b08001d24c0df",
      "isActive": false
    }
  }
  ```

### 3.6 Delete Custom Rule
Removes a custom rule from the Page configuration.
* **Method**: `DELETE`
* **URL**: `/api/config/pages/:pageId/rules/:ruleId`
* **Auth Required**: Yes (JWT/Key)
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Rule deleted successfully"
  }
  ```

---

## 4. Unified Inbox CRM Module (`/api/conversations`)

### 4.1 List Conversations
Retrieves all Messenger and Comment conversation threads sorted chronologically by most recent message, including a latest message preview.
* **Method**: `GET`
* **URL**: `/api/conversations/pages/:pageId/conversations`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Success Response (`200 OK`)**:
  ```json
  [
    {
      "id": "66488afda16b08001d24c0eb",
      "pageId": "664883f3a16b08001d24c0c1",
      "fbThreadId": "psid_7894561230",
      "senderId": "psid_7894561230",
      "senderName": "John Doe",
      "type": "MESSENGER",
      "status": "ESCALATED",
      "lastMessageAt": "2026-05-18T16:10:00.000Z",
      "messages": [
        {
          "content": "Can I talk to a human operator?",
          "role": "user",
          "createdAt": "2026-05-18T16:10:00.000Z"
        }
      ]
    }
  ]
  ```

### 4.2 Fetch Complete Transcript
Retrieves a detailed chronological sequence of user and AI message exchanges for a specific thread.
* **Method**: `GET`
* **URL**: `/api/conversations/pages/:pageId/conversations/:conversationId`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
  - `conversationId` (String): Conversation MongoDB entry ID.
* **Success Response (`200 OK`)**:
  ```json
  {
    "id": "66488afda16b08001d24c0eb",
    "senderName": "John Doe",
    "type": "MESSENGER",
    "status": "ESCALATED",
    "messages": [
      {
        "id": "66488b8fa16b08001d24c0f1",
        "senderName": "John Doe",
        "content": "Hello, do you sell organic teas?",
        "role": "user",
        "createdAt": "2026-05-18T16:08:00.000Z"
      },
      {
        "id": "66488bb4a16b08001d24c0f5",
        "senderName": "My Business Page (AI)",
        "content": "Yes! We specialize in premium organic loose-leaf green and black teas.",
        "role": "assistant",
        "createdAt": "2026-05-18T16:08:05.000Z"
      },
      {
        "id": "66488bf8a16b08001d24c0f9",
        "senderName": "John Doe",
        "content": "Can I talk to a human operator?",
        "role": "user",
        "createdAt": "2026-05-18T16:10:00.000Z"
      }
    ]
  }
  ```

### 4.3 Manual Operator Override Response
Allows a human administrator to manually reply to a customer. This sends the message directly to Facebook (Messenger DM or Post Comment reply) using the Meta Graph APIs and automatically updates the thread's status to **RESOLVED** (releasing the AI-escalation lock).
* **Method**: `POST`
* **URL**: `/api/conversations/pages/:pageId/conversations/:conversationId/reply`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
  - `conversationId` (String): Conversation MongoDB entry ID.
* **Request Body (JSON)**:
  ```json
  {
    "message": "Hi John, I am a manager. How can I assist you with your order?"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Reply sent successfully, conversation marked as RESOLVED",
    "data": {
      "id": "66488dcca16b08001d24c105",
      "conversationId": "66488afda16b08001d24c0eb",
      "senderId": "page_fb_id_10837592758190",
      "senderName": "My Business Page (Operator)",
      "content": "Hi John, I am a manager. How can I assist you with your order?",
      "role": "assistant",
      "createdAt": "2026-05-18T16:12:00.000Z"
    }
  }
  ```

### 4.4 Manually Toggle Conversation Status
Updates the thread status state (e.g., escalating to human or marking as resolved).
* **Method**: `PUT`
* **URL**: `/api/conversations/pages/:pageId/conversations/:conversationId/status`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
  - `conversationId` (String): Conversation MongoDB entry ID.
* **Request Body (JSON)**:
  ```json
  {
    "status": "ACTIVE"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Conversation status set to ACTIVE successfully",
    "conversation": {
      "id": "66488afda16b08001d24c0eb",
      "status": "ACTIVE"
    }
  }
  ```

---

## 5. Content Studio Module (`/api/content`)

### 5.1 AI-Driven Caption Generation
Triggers the LangGraph multi-agent flow. A **Researcher Agent** searches Tavily for current web trends relative to the topic and passes the context to a **Creator Agent** to write a brand-compliant caption.
* **Method**: `POST`
* **URL**: `/api/content/pages/:pageId/posts/suggest`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON)**:
  ```json
  {
    "topic": "Organic tea benefits"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "caption": "🍵 Did you know drinking organic loose-leaf green tea daily boosts antioxidants by 20%? Try our premium blend today! Link in bio. 🌿",
    "reasoning": [
      "Supervisor routed the task to Researcher.",
      "Researcher researched trending topics using Tavily.",
      "Supervisor routed the task to Creator.",
      "Creator generated post caption suggestions.",
      "Supervisor routed the task to Critic.",
      "Critic reviewed and approved/suggested modifications to content."
    ]
  }
  ```

### 5.2 Create Post Asset
Creates a post draft, immediately publishes it, or schedules it.
* **Method**: `POST`
* **URL**: `/api/content/pages/:pageId/posts`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON)**:
  ```json
  {
    "caption": "🍵 Morning tea rituals are essential for productivity! 🌿",
    "mediaUrls": ["https://images.com/tea.jpg"],
    "status": "SCHEDULED",
    "scheduledAt": "2026-05-20T08:00:00.000Z"
  }
  ```
* **Success Response (`201 Created`)**:
  ```json
  {
    "message": "Post created successfully",
    "post": {
      "id": "664893c5a16b08001d24c11b",
      "pageId": "664883f3a16b08001d24c0c1",
      "caption": "🍵 Morning tea rituals are essential for productivity! 🌿",
      "mediaUrls": ["https://images.com/tea.jpg"],
      "status": "SCHEDULED",
      "scheduledAt": "2026-05-20T08:00:00.000Z",
      "createdAt": "2026-05-18T16:15:00.000Z"
    }
  }
  ```

### 5.3 Edit Post
Edits a post's content, scheduled date, or status. Re-queues the BullMQ background job automatically if the scheduled date changes.
* **Method**: `PUT`
* **URL**: `/api/content/pages/:pageId/posts/:postId`
* **Auth Required**: Yes (JWT/Key)
* **Request Body (JSON, All properties optional)**:
  ```json
  {
    "caption": "🍵 Revamped caption copy!",
    "scheduledAt": "2026-05-21T09:00:00.000Z"
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Post updated successfully",
    "post": {
      "id": "664893c5a16b08001d24c11b",
      "caption": "🍵 Revamped caption copy!",
      "scheduledAt": "2026-05-21T09:00:00.000Z"
    }
  }
  ```

### 5.4 Approve and Publish Post
Approves a draft post. If `scheduledAt` is present, it schedules it for background posting. If no date is set, it publishes immediately to the Facebook feed.
* **Method**: `POST`
* **URL**: `/api/content/pages/:pageId/posts/:postId/approve`
* **Auth Required**: Yes (JWT/Key)
* **Success Response (`200 OK` - Immediate Publication Example)**:
  ```json
  {
    "message": "Post approved and published immediately to Facebook",
    "post": {
      "id": "664893c5a16b08001d24c11b",
      "fbPostId": "10837592758190_9876543210",
      "status": "PUBLISHED",
      "publishedAt": "2026-05-18T16:20:00.000Z"
    }
  }
  ```

---

## 6. Vector RAG Knowledge Base Module (`/api/knowledge`)

### 6.1 Upload Brand Guidelines Document
Splits raw text recursively, generates vector embeddings via OpenAI, and stores the chunks directly in MongoDB.
* **Method**: `POST`
* **URL**: `/api/knowledge/pages/:pageId/knowledge/ingest`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON)**:
  ```json
  {
    "name": "Refund Policy v1.1",
    "description": "Rules regarding refunds, customer guarantees, and return shipping.",
    "content": "Our store offers a 30-day refund guarantee for all organic teas. The items must be unopened. Return shipping is paid by the customer. Customers can contact refunds@tea.com..."
  }
  ```
* **Success Response (`201 Created`)**:
  ```json
  {
    "message": "Document successfully split and ingested into RAG vector repository",
    "knowledgeBase": {
      "id": "66489aaca16b08001d24c13a",
      "pageId": "664883f3a16b08001d24c0c1",
      "name": "Refund Policy v1.1",
      "description": "Rules regarding refunds, customer guarantees, and return shipping."
    }
  }
  ```

### 6.2 Test RAG Query
A preview search endpoint to test the vector similarity cosine coefficient results.
* **Method**: `POST`
* **URL**: `/api/knowledge/pages/:pageId/knowledge/query`
* **Auth Required**: Yes (JWT/Key)
* **URL Parameters**:
  - `pageId` (String): Internal page ID.
* **Request Body (JSON)**:
  ```json
  {
    "query": "Who pays return shipping cost?",
    "limit": 2
  }
  ```
* **Success Response (`200 OK`)**:
  ```json
  {
    "query": "Who pays return shipping cost?",
    "results": [
      {
        "content": "Return shipping is paid by the customer. Customers can contact refunds@tea.com",
        "score": 0.8876
      },
      {
        "content": "Our store offers a 30-day refund guarantee for all organic teas. The items must be unopened.",
        "score": 0.5432
      }
    ]
  }
  ```

---

## 7. Analytics & Audit Log Module (`/api/analytics`)

### 7.1 Fetch Page Performance Metrics
Retrieves Meta Page metric trends from our database.
* **Method**: `GET`
* **URL**: `/api/analytics/pages/:pageId/insights`
* **Auth Required**: Yes (JWT/Key)
* **Query Parameters (Optional)**:
  - `metric` (String): Filter by metric name (e.g., `page_impressions`).
  - `period` (String): Filter by period (e.g., `day`).
* **Success Response (`200 OK`)**:
  ```json
  [
    {
      "id": "6648a12fa16b08001d24c148",
      "metric": "page_impressions",
      "period": "day",
      "value": 1540,
      "date": "2026-05-18T00:00:00.000Z"
    }
  ]
  ```

### 7.2 Trigger Real-time Insights Sync
Enqueues an immediate Meta analytics poll task in the BullMQ worker.
* **Method**: `POST`
* **URL**: `/api/analytics/pages/:pageId/insights/sync`
* **Auth Required**: Yes (JWT/Key)
* **Success Response (`200 OK`)**:
  ```json
  {
    "message": "Insights pull job enqueued successfully in background worker queue",
    "jobId": "job_98451"
  }
  ```

### 7.3 Fetch System Audit Logs
Retrieves the complete decision history and supervisor agent routing steps. This data is ideal for visualizing LLM reasoning streams on the UI dashboard.
* **Method**: `GET`
* **URL**: `/api/analytics/pages/:pageId/audit-logs`
* **Auth Required**: Yes (JWT/Key)
* **Success Response (`200 OK`)**:
  ```json
  [
    {
      "id": "6648a31ea16b08001d24c15b",
      "pageId": "664883f3a16b08001d24c0c1",
      "agentName": "Supervisor",
      "action": "ROUTING",
      "details": "Supervisor routed the task to Moderator.",
      "createdAt": "2026-05-18T16:08:01.000Z"
    },
    {
      "id": "6648a33fa16b08001d24c15f",
      "pageId": "664883f3a16b08001d24c0c1",
      "agentName": "Moderator",
      "action": "AUTO_REPLY_SENT",
      "details": "Triggered refund policy rule auto-reply for John Doe.",
      "createdAt": "2026-05-18T16:08:05.000Z"
    }
  ]
  ```

---

## 8. Webhooks Module (`/webhooks`)

### 8.1 Handshake Verification
Meta calls this endpoint to perform handshake verification when configuring or editing the Webhook subscription in the Meta Developer Console.
* **Method**: `GET`
* **URL**: `/webhooks/fb`
* **Auth Required**: No (Public validation parameter check)
* **Query Parameters**:
  - `hub.mode` (String): Action requested, must be `subscribe`.
  - `hub.verify_token` (String): Shared verification token configured in the dashboard.
  - `hub.challenge` (String): Cryptographic challenge integer/string sent by Meta.
* **Success Response (`200 OK`)**:
  - Returns the exact string sent in `hub.challenge`.
* **Failure Response (`403 Forbidden`)**:
  - Returns `Forbidden` or error code if `hub.verify_token` is invalid.

### 8.2 Real-time Event Ingestion
Meta sends real-time updates of Page events (incoming Direct Messages, Comments, and Posts) to this endpoint.
* **Method**: `POST`
* **URL**: `/webhooks/fb`
* **Auth Required**: Cryptographic Signature Check (Meta verification)
* **Headers**:
  - `x-hub-signature-256` (String): HMAC-SHA256 signature calculated over the raw request payload using the `META_APP_SECRET`. Format: `sha256=<signature_hash>`.
* **Request Body Example (Incoming Comment)**:
  ```json
  {
    "object": "page",
    "entry": [
      {
        "id": "104859203928172",
        "time": 1716048481,
        "changes": [
          {
            "field": "feed",
            "value": {
              "item": "comment",
              "verb": "add",
              "comment_id": "104859203928172_98451203984",
              "parent_id": "104859203928172_104859209849",
              "sender_id": "592810384918239",
              "sender_name": "John Doe",
              "message": "Do you ship organic green tea to Canada?"
            }
          }
        ]
      }
    ]
  }
  ```
* **Success Response (`200 OK`)**:
  - Returns `EVENT_RECEIVED` string after scheduling the event successfully to the BullMQ processing queue.
* **Failure Response (`401 Unauthorized`)**:
  - Returns `{ "error": "Invalid signature" }` if the `x-hub-signature-256` header does not match the computed HMAC value.

