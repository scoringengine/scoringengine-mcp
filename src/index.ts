#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";

// Configuration from environment variables
const SCORING_ENGINE_URL = process.env.SCORING_ENGINE_URL || "http://localhost";
const SCORING_ENGINE_SESSION = process.env.SCORING_ENGINE_SESSION || "";

// HTTP client for Scoring Engine API
class ScoringEngineClient {
  private baseUrl: string;
  private sessionCookie: string;

  constructor(baseUrl: string, sessionCookie: string) {
    this.baseUrl = baseUrl.replace(/\/$/, "");
    this.sessionCookie = sessionCookie;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: Record<string, unknown>
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`;
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };

    if (this.sessionCookie) {
      headers["Cookie"] = `session=${this.sessionCookie}`;
    }

    const options: RequestInit = {
      method,
      headers,
    };

    if (body && (method === "POST" || method === "PUT")) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `HTTP ${response.status}: ${response.statusText} - ${errorText}`
      );
    }

    const contentType = response.headers.get("content-type");
    if (contentType?.includes("application/json")) {
      return response.json() as Promise<T>;
    }

    return response.text() as unknown as T;
  }

  async get<T>(path: string): Promise<T> {
    return this.request<T>("GET", path);
  }

  async post<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    return this.request<T>("POST", path, body);
  }

  async put<T>(path: string, body?: Record<string, unknown>): Promise<T> {
    return this.request<T>("PUT", path, body);
  }

  async delete<T>(path: string): Promise<T> {
    return this.request<T>("DELETE", path);
  }
}

// Tool definitions
const tools: Tool[] = [
  // Scoreboard Tools
  {
    name: "scoreboard_get_bar_data",
    description:
      "Get team bar chart data including labels and scores. Returns team names, service scores, and inject scores for visualization.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "scoreboard_get_line_data",
    description:
      "Get team line chart data showing score progression over rounds. Returns round labels and cumulative scores per team with colors.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  // Overview Tools
  {
    name: "overview_get_round_data",
    description:
      "Get current round number and start time of the competition.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "overview_get_data",
    description:
      "Get overview data mapping team names to services with host, port, and passing status.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "overview_get_columns",
    description:
      "Get column headers for the overview including blue team names.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "overview_get_detailed_data",
    description:
      "Get detailed overview data including current scores, team rankings, service up/down ratios, and per-service status.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  // Team Tools
  {
    name: "team_get_stats",
    description:
      "Get team statistics including placement and current score. Requires authentication and team membership.",
    inputSchema: {
      type: "object",
      properties: {
        team_id: {
          type: "number",
          description: "The ID of the team",
        },
      },
      required: ["team_id"],
    },
  },
  {
    name: "team_get_services",
    description:
      "Get all services for a team with details including host, port, status, ranking, scores, and last ten check results.",
    inputSchema: {
      type: "object",
      properties: {
        team_id: {
          type: "number",
          description: "The ID of the team",
        },
      },
      required: ["team_id"],
    },
  },
  {
    name: "team_get_services_status",
    description:
      "Get current service status for a team mapping service names to their check results for the most recent round.",
    inputSchema: {
      type: "object",
      properties: {
        team_id: {
          type: "number",
          description: "The ID of the team",
        },
      },
      required: ["team_id"],
    },
  },

  // Service Tools
  {
    name: "service_get_checks",
    description:
      "Get check history for a service including round number, result, timestamp, reason, output, and command.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "The ID of the service",
        },
      },
      required: ["service_id"],
    },
  },
  {
    name: "service_update_account",
    description:
      "Update username or password for a service account. Requires blue team edit permissions.",
    inputSchema: {
      type: "object",
      properties: {
        account_id: {
          type: "number",
          description: "The ID of the account to update",
        },
        username: {
          type: "string",
          description: "New username (optional)",
        },
        password: {
          type: "string",
          description: "New password (optional)",
        },
      },
      required: ["account_id"],
    },
  },
  {
    name: "service_update_host",
    description:
      "Update hostname for a service. Requires blue team edit permissions.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "The ID of the service",
        },
        host: {
          type: "string",
          description: "New hostname",
        },
      },
      required: ["service_id", "host"],
    },
  },
  {
    name: "service_update_port",
    description: "Update port for a service. Requires blue team edit permissions.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "The ID of the service",
        },
        port: {
          type: "number",
          description: "New port number",
        },
      },
      required: ["service_id", "port"],
    },
  },

  // Stats Tools
  {
    name: "stats_get_rounds",
    description:
      "Get round statistics including start/end times, duration, and up/down service counts. Blue team sees only their stats, white team sees all.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  // Flags Tools (Red/White team only)
  {
    name: "flags_get_active",
    description:
      "Get all active flags including type, platform, permissions, path, and content. Requires red or white team membership.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "flags_get_solves",
    description:
      "Get flag solve status showing user and root level solves per team/service. Requires red or white team membership.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "flags_get_totals",
    description:
      "Get flag scoring totals per team including Windows score, NIX score, and combined total. Requires red or white team membership.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  // Injects Tools
  {
    name: "injects_list",
    description:
      "List all injects for the current user's team including id, title, score, max_score, status, and times.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "inject_get",
    description:
      "Get detailed inject information including score, status, comments, and files.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "The ID of the inject",
        },
      },
      required: ["inject_id"],
    },
  },
  {
    name: "inject_submit",
    description:
      "Submit an inject, marking it as submitted with timestamp.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "The ID of the inject to submit",
        },
      },
      required: ["inject_id"],
    },
  },
  {
    name: "inject_get_comments",
    description: "Get all comments for an inject.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "The ID of the inject",
        },
      },
      required: ["inject_id"],
    },
  },
  {
    name: "inject_add_comment",
    description: "Add a comment to an inject.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "The ID of the inject",
        },
        comment: {
          type: "string",
          description: "The comment text",
        },
      },
      required: ["inject_id", "comment"],
    },
  },
  {
    name: "inject_get_files",
    description: "Get list of files attached to an inject.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "The ID of the inject",
        },
      },
      required: ["inject_id"],
    },
  },

  // Notifications Tools
  {
    name: "notifications_list",
    description:
      "Get all notifications for the current user's team including read status.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "notifications_unread",
    description: "Get unread notifications for the current user's team.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  // Admin Tools (White team only)
  {
    name: "admin_get_teams",
    description:
      "Get all teams with associated users and credentials. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_add_user",
    description: "Create a new user account. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        username: {
          type: "string",
          description: "Username for the new user",
        },
        password: {
          type: "string",
          description: "Password for the new user",
        },
        team_id: {
          type: "number",
          description: "Team ID to assign the user to",
        },
      },
      required: ["username", "password", "team_id"],
    },
  },
  {
    name: "admin_add_team",
    description: "Create a new team. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Name for the new team",
        },
        color: {
          type: "string",
          description: "Color for the team (e.g., 'blue', 'red')",
        },
      },
      required: ["name", "color"],
    },
  },
  {
    name: "admin_update_password",
    description: "Change a user's password. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        user_id: {
          type: "number",
          description: "ID of the user",
        },
        password: {
          type: "string",
          description: "New password",
        },
      },
      required: ["user_id", "password"],
    },
  },
  {
    name: "admin_toggle_engine",
    description: "Pause or resume the scoring engine. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_get_engine_status",
    description:
      "Get whether the scoring engine is paused. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_get_engine_stats",
    description:
      "Get engine statistics including round number and check counts. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_get_worker_stats",
    description: "Get Celery worker statistics. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_get_queue_stats",
    description: "Get Celery queue statistics. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_get_round_progress",
    description:
      "Get task completion percentages per team for current round. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_update_check",
    description:
      "Modify check results and reasons. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        check_id: {
          type: "number",
          description: "ID of the check to update",
        },
        result: {
          type: "boolean",
          description: "New result (true for pass, false for fail)",
        },
        reason: {
          type: "string",
          description: "Reason for the result",
        },
      },
      required: ["check_id", "result", "reason"],
    },
  },
  {
    name: "admin_update_host",
    description: "Change service hostname. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "ID of the service",
        },
        host: {
          type: "string",
          description: "New hostname",
        },
      },
      required: ["service_id", "host"],
    },
  },
  {
    name: "admin_update_port",
    description: "Change service port. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "ID of the service",
        },
        port: {
          type: "number",
          description: "New port number",
        },
      },
      required: ["service_id", "port"],
    },
  },
  {
    name: "admin_update_points",
    description: "Update service point values. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "ID of the service",
        },
        points: {
          type: "number",
          description: "New point value",
        },
      },
      required: ["service_id", "points"],
    },
  },
  {
    name: "admin_update_worker_queue",
    description: "Assign worker queue to service. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        service_id: {
          type: "number",
          description: "ID of the service",
        },
        worker_queue: {
          type: "string",
          description: "Worker queue name",
        },
      },
      required: ["service_id", "worker_queue"],
    },
  },
  {
    name: "admin_update_target_round_time",
    description: "Set round duration. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        time: {
          type: "number",
          description: "Round duration in seconds",
        },
      },
      required: ["time"],
    },
  },
  {
    name: "admin_update_worker_refresh_time",
    description: "Configure worker refresh intervals. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        time: {
          type: "number",
          description: "Refresh interval in seconds",
        },
      },
      required: ["time"],
    },
  },
  {
    name: "admin_injects_get_templates",
    description: "Get all inject templates with team assignments. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_injects_get_template",
    description: "Get specific inject template details. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        template_id: {
          type: "number",
          description: "ID of the template",
        },
      },
      required: ["template_id"],
    },
  },
  {
    name: "admin_injects_create_template",
    description: "Create a new inject template. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "Template title",
        },
        content: {
          type: "string",
          description: "Template content/description",
        },
        max_score: {
          type: "number",
          description: "Maximum score for this inject",
        },
      },
      required: ["title", "content", "max_score"],
    },
  },
  {
    name: "admin_injects_update_template",
    description: "Update inject template properties. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        template_id: {
          type: "number",
          description: "ID of the template",
        },
        title: {
          type: "string",
          description: "New title",
        },
        content: {
          type: "string",
          description: "New content",
        },
        max_score: {
          type: "number",
          description: "New maximum score",
        },
      },
      required: ["template_id"],
    },
  },
  {
    name: "admin_injects_delete_template",
    description: "Delete an inject template. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        template_id: {
          type: "number",
          description: "ID of the template to delete",
        },
      },
      required: ["template_id"],
    },
  },
  {
    name: "admin_inject_grade",
    description: "Record inject grade and timestamp. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        inject_id: {
          type: "number",
          description: "ID of the inject",
        },
        score: {
          type: "number",
          description: "Score to assign",
        },
      },
      required: ["inject_id", "score"],
    },
  },
  {
    name: "admin_injects_get_scores",
    description:
      "Get inject scores organized by template and team. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_injects_get_bar_chart",
    description: "Get summed inject scores per blue team. White team only.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "admin_update_setting",
    description:
      "Update various settings like blue team permissions, about page content, etc. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        setting: {
          type: "string",
          description:
            "Setting name (e.g., 'blueteam_edit_hostname', 'blueteam_edit_port', 'blueteam_edit_account_usernames', 'blueteam_edit_account_passwords', 'blueteam_view_check_output', 'about_page_content', 'welcome_page_content')",
        },
        value: {
          type: "string",
          description: "New value for the setting",
        },
      },
      required: ["setting", "value"],
    },
  },
  {
    name: "admin_update_environment_info",
    description: "Update environment matching content. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        environment_id: {
          type: "number",
          description: "ID of the environment",
        },
        matching_content: {
          type: "string",
          description: "New matching content",
        },
      },
      required: ["environment_id", "matching_content"],
    },
  },
  {
    name: "admin_update_property",
    description: "Modify property name/value pairs. White team only.",
    inputSchema: {
      type: "object",
      properties: {
        property_id: {
          type: "number",
          description: "ID of the property",
        },
        name: {
          type: "string",
          description: "Property name",
        },
        value: {
          type: "string",
          description: "Property value",
        },
      },
      required: ["property_id", "name", "value"],
    },
  },
];

// Tool handler implementation
async function handleToolCall(
  client: ScoringEngineClient,
  name: string,
  args: Record<string, unknown>
): Promise<string> {
  switch (name) {
    // Scoreboard
    case "scoreboard_get_bar_data":
      return JSON.stringify(await client.get("/api/scoreboard/get_bar_data"));
    case "scoreboard_get_line_data":
      return JSON.stringify(await client.get("/api/scoreboard/get_line_data"));

    // Overview
    case "overview_get_round_data":
      return JSON.stringify(await client.get("/api/overview/get_round_data"));
    case "overview_get_data":
      return JSON.stringify(await client.get("/api/overview/data"));
    case "overview_get_columns":
      return JSON.stringify(await client.get("/api/overview/get_columns"));
    case "overview_get_detailed_data":
      return JSON.stringify(await client.get("/api/overview/get_data"));

    // Team
    case "team_get_stats":
      return JSON.stringify(
        await client.get(`/api/team/${args.team_id}/stats`)
      );
    case "team_get_services":
      return JSON.stringify(
        await client.get(`/api/team/${args.team_id}/services`)
      );
    case "team_get_services_status":
      return JSON.stringify(
        await client.get(`/api/team/${args.team_id}/services/status`)
      );

    // Service
    case "service_get_checks":
      return JSON.stringify(
        await client.get(`/api/service/${args.service_id}/checks`)
      );
    case "service_update_account": {
      const accountData: Record<string, unknown> = {
        account_id: args.account_id,
      };
      if (args.username) accountData.username = args.username;
      if (args.password) accountData.password = args.password;
      return JSON.stringify(
        await client.post("/api/service/update_account", accountData)
      );
    }
    case "service_update_host":
      return JSON.stringify(
        await client.post("/api/service/update_host", {
          service_id: args.service_id,
          host: args.host,
        })
      );
    case "service_update_port":
      return JSON.stringify(
        await client.post("/api/service/update_port", {
          service_id: args.service_id,
          port: args.port,
        })
      );

    // Stats
    case "stats_get_rounds":
      return JSON.stringify(await client.get("/api/stats"));

    // Flags
    case "flags_get_active":
      return JSON.stringify(await client.get("/api/flags"));
    case "flags_get_solves":
      return JSON.stringify(await client.get("/api/flags/solves"));
    case "flags_get_totals":
      return JSON.stringify(await client.get("/api/flags/totals"));

    // Injects
    case "injects_list":
      return JSON.stringify(await client.get("/api/injects"));
    case "inject_get":
      return JSON.stringify(await client.get(`/api/inject/${args.inject_id}`));
    case "inject_submit":
      return JSON.stringify(
        await client.post(`/api/inject/${args.inject_id}/submit`)
      );
    case "inject_get_comments":
      return JSON.stringify(
        await client.get(`/api/inject/${args.inject_id}/comments`)
      );
    case "inject_add_comment":
      return JSON.stringify(
        await client.post(`/api/inject/${args.inject_id}/comment`, {
          comment: args.comment,
        })
      );
    case "inject_get_files":
      return JSON.stringify(
        await client.get(`/api/inject/${args.inject_id}/files`)
      );

    // Notifications
    case "notifications_list":
      return JSON.stringify(await client.get("/api/notifications"));
    case "notifications_unread":
      return JSON.stringify(await client.get("/api/notifications/unread"));

    // Admin - Teams/Users
    case "admin_get_teams":
      return JSON.stringify(await client.get("/api/admin/get_teams"));
    case "admin_add_user":
      return JSON.stringify(
        await client.post("/api/admin/add_user", {
          username: args.username,
          password: args.password,
          team_id: args.team_id,
        })
      );
    case "admin_add_team":
      return JSON.stringify(
        await client.post("/api/admin/add_team", {
          name: args.name,
          color: args.color,
        })
      );
    case "admin_update_password":
      return JSON.stringify(
        await client.post("/api/admin/update_password", {
          user_id: args.user_id,
          password: args.password,
        })
      );

    // Admin - Engine Control
    case "admin_toggle_engine":
      return JSON.stringify(await client.post("/api/admin/toggle_engine"));
    case "admin_get_engine_status":
      return JSON.stringify(await client.get("/api/admin/get_engine_paused"));
    case "admin_get_engine_stats":
      return JSON.stringify(await client.get("/api/admin/get_engine_stats"));
    case "admin_get_worker_stats":
      return JSON.stringify(await client.get("/api/admin/get_worker_stats"));
    case "admin_get_queue_stats":
      return JSON.stringify(await client.get("/api/admin/get_queue_stats"));
    case "admin_get_round_progress":
      return JSON.stringify(await client.get("/api/admin/get_round_progress"));

    // Admin - Service Management
    case "admin_update_check":
      return JSON.stringify(
        await client.post("/api/admin/update_check", {
          check_id: args.check_id,
          result: args.result,
          reason: args.reason,
        })
      );
    case "admin_update_host":
      return JSON.stringify(
        await client.post("/api/admin/update_host", {
          service_id: args.service_id,
          host: args.host,
        })
      );
    case "admin_update_port":
      return JSON.stringify(
        await client.post("/api/admin/update_port", {
          service_id: args.service_id,
          port: args.port,
        })
      );
    case "admin_update_points":
      return JSON.stringify(
        await client.post("/api/admin/update_points", {
          service_id: args.service_id,
          points: args.points,
        })
      );
    case "admin_update_worker_queue":
      return JSON.stringify(
        await client.post("/api/admin/update_worker_queue", {
          service_id: args.service_id,
          worker_queue: args.worker_queue,
        })
      );
    case "admin_update_target_round_time":
      return JSON.stringify(
        await client.post("/api/admin/update_target_round_time", {
          time: args.time,
        })
      );
    case "admin_update_worker_refresh_time":
      return JSON.stringify(
        await client.post("/api/admin/update_worker_refresh_time", {
          time: args.time,
        })
      );

    // Admin - Inject Templates
    case "admin_injects_get_templates":
      return JSON.stringify(await client.get("/api/admin/injects/templates"));
    case "admin_injects_get_template":
      return JSON.stringify(
        await client.get(`/api/admin/injects/templates/${args.template_id}`)
      );
    case "admin_injects_create_template":
      return JSON.stringify(
        await client.post("/api/admin/injects/templates", {
          title: args.title,
          content: args.content,
          max_score: args.max_score,
        })
      );
    case "admin_injects_update_template": {
      const templateData: Record<string, unknown> = {};
      if (args.title) templateData.title = args.title;
      if (args.content) templateData.content = args.content;
      if (args.max_score) templateData.max_score = args.max_score;
      return JSON.stringify(
        await client.put(
          `/api/admin/injects/templates/${args.template_id}`,
          templateData
        )
      );
    }
    case "admin_injects_delete_template":
      return JSON.stringify(
        await client.delete(`/api/admin/injects/templates/${args.template_id}`)
      );
    case "admin_inject_grade":
      return JSON.stringify(
        await client.post(`/api/admin/inject/${args.inject_id}/grade`, {
          score: args.score,
        })
      );
    case "admin_injects_get_scores":
      return JSON.stringify(await client.get("/api/admin/injects/scores"));
    case "admin_injects_get_bar_chart":
      return JSON.stringify(
        await client.get("/api/admin/injects/get_bar_chart")
      );

    // Admin - Settings
    case "admin_update_setting": {
      const settingMap: Record<string, string> = {
        blueteam_edit_hostname: "update_blueteam_edit_hostname",
        blueteam_edit_port: "update_blueteam_edit_port",
        blueteam_edit_account_usernames: "update_blueteam_edit_account_usernames",
        blueteam_edit_account_passwords: "update_blueteam_edit_account_passwords",
        blueteam_view_check_output: "update_blueteam_view_check_output",
        about_page_content: "update_about_page_content",
        welcome_page_content: "update_welcome_page_content",
      };
      const endpoint = settingMap[args.setting as string];
      if (!endpoint) {
        throw new Error(`Unknown setting: ${args.setting}`);
      }
      return JSON.stringify(
        await client.post(`/api/admin/${endpoint}`, { value: args.value })
      );
    }
    case "admin_update_environment_info":
      return JSON.stringify(
        await client.post("/api/admin/update_environment_info", {
          environment_id: args.environment_id,
          matching_content: args.matching_content,
        })
      );
    case "admin_update_property":
      return JSON.stringify(
        await client.post("/api/admin/update_property", {
          property_id: args.property_id,
          name: args.name,
          value: args.value,
        })
      );

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

// Main server setup
async function main() {
  const client = new ScoringEngineClient(
    SCORING_ENGINE_URL,
    SCORING_ENGINE_SESSION
  );

  const server = new Server(
    {
      name: "scoringengine-mcp",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // List tools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return { tools };
  });

  // Call tool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    try {
      const result = await handleToolCall(
        client,
        name,
        (args as Record<string, unknown>) || {}
      );
      return {
        content: [{ type: "text", text: result }],
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return {
        content: [{ type: "text", text: `Error: ${errorMessage}` }],
        isError: true,
      };
    }
  });

  // Start server with stdio transport
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("Scoring Engine MCP server started");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
