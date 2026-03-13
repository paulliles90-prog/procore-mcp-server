/**
 * Procore MCP Server — Comprehensive Edition
 * Deploy to Railway, Render, Vercel, or any Node.js host.
 * Env: PROCORE_CLIENT_ID, PROCORE_CLIENT_SECRET, PROCORE_REDIRECT_URI, PROCORE_BASE_URL, PORT
 */
import express from "express";
import crypto from "crypto";
const app = express();
app.use(express.json());
const PORT = process.env.PORT || 3000;
const CID = process.env.PROCORE_CLIENT_ID;
const CSEC = process.env.PROCORE_CLIENT_SECRET;
const RURI = process.env.PROCORE_REDIRECT_URI;
const BASE = process.env.PROCORE_BASE_URL || "https://api.procore.com";
const AUTH_URL = "https://login.procore.com/oauth/authorize";
const TOK_URL = "https://login.procore.com/oauth/token";
const tokenStore = new Map();
async function api(token, method, path, body, companyId) {
  const h = { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" };
  if (companyId) h["Procore-Company-Id"] = String(companyId);
  const o = { method, headers: h };
  if (body && method !== "GET") o.body = JSON.stringify(body);
  const r = await fetch(`${BASE}${path}`, o);
  if (!r.ok) throw new Error(`Procore ${r.status}: ${await r.text()}`);
  if (r.status === 204) return { success: true };
  return r.json();
}
async function getToken(sid) {
  const t = tokenStore.get(sid);
  if (!t) throw new Error("Not authenticated");
  if (Date.now() >= t.expires_at - 60000) {
    const r = await fetch(TOK_URL, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: t.refresh_token, client_id: CID, client_secret: CSEC }),
    });
    if (!r.ok) throw new Error("Token refresh failed");
    const d = await r.json();
    tokenStore.set(sid, { access_token: d.access_token, refresh_token: d.refresh_token || t.refresh_token, expires_at: Date.now() + d.expires_in * 1000 });
    return d.access_token;
  }
  return t.access_token;
                          }
function t(name, desc, props, req) {
  return { name, description: desc, inputSchema: { type: "object", properties: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, typeof v === "string" ? { type: "number", description: v } : v])), required: req } };
}
const cid = "The Procore company ID";
const pid = "The Procore project ID";
const cp = { company_id: cid, project_id: pid };
const cpReq = ["company_id", "project_id"];
const str = (d) => ({ type: "string", description: d });
const num = (d) => ({ type: "number", description: d });
const optStr = (d) => ({ type: "string", description: d + " (optional)" });
const optNum = (d) => ({ type: "number", description: d + " (optional)" });
const bool = (d) => ({ type: "boolean", description: d });
const pg = { page: optNum("Page number"), per_page: optNum("Results per page max 100") };
const TOOLS = [
  t("list_companies", "List all companies", {}, []),
  t("get_company", "Get company details", { company_id: cid }, ["company_id"]),
  t("list_projects", "List projects for a company", { company_id: cid, ...pg }, ["company_id"]),
  t("get_project", "Get project details", { ...cp }, cpReq),
  t("create_project", "Create a new project", { company_id: cid, name: str("Project name"), project_number: optStr("Project number"), address: optStr("Address"), city: optStr("City"), state_code: optStr("State"), zip: optStr("ZIP"), start_date: optStr("Start YYYY-MM-DD"), estimated_completion_date: optStr("End YYYY-MM-DD"), description: optStr("Description") }, ["company_id", "name"]),
  t("update_project", "Update a project", { ...cp, name: optStr("Name"), address: optStr("Address"), city: optStr("City"), start_date: optStr("Start date"), description: optStr("Description") }, cpReq),
  t("search_projects", "Search projects by name", { company_id: cid, query: str("Search term") }, ["company_id", "query"]),
  t("list_project_directory", "List people in project directory", { ...cp, ...pg }, cpReq),
  t("list_company_directory", "List people in company directory", { company_id: cid, ...pg }, ["company_id"]),
  t("list_vendors", "List vendors", { company_id: cid, ...pg }, ["company_id"]),
  t("get_vendor", "Get vendor details", { company_id: cid, vendor_id: num("Vendor ID") }, ["company_id", "vendor_id"]),
  t("create_vendor", "Create a vendor", { company_id: cid, name: str("Vendor name"), email_address: optStr("Email"), business_phone: optStr("Phone") }, ["company_id", "name"]),
  t("list_rfis", "List RFIs", { ...cp, ...pg }, cpReq),
  t("get_rfi", "Get RFI details", { ...cp, rfi_id: num("RFI ID") }, [...cpReq, "rfi_id"]),
  t("create_rfi", "Create an RFI", { ...cp, subject: str("Subject"), assignee_id: num("Assignee ID"), question: optStr("Question"), due_date: optStr("Due YYYY-MM-DD"), priority: optStr("Priority") }, [...cpReq, "subject", "assignee_id"]),
  t("update_rfi", "Update an RFI", { ...cp, rfi_id: num("RFI ID"), subject: optStr("Subject"), status: optStr("Status"), due_date: optStr("Due date") }, [...cpReq, "rfi_id"]),
  t("list_submittals", "List submittals", { ...cp, ...pg }, cpReq),
  t("get_submittal", "Get submittal details", { ...cp, submittal_id: num("Submittal ID") }, [...cpReq, "submittal_id"]),
  t("create_submittal", "Create a submittal", { ...cp, title: str("Title"), due_date: optStr("Due date"), description: optStr("Description") }, [...cpReq, "title"]),
  t("list_drawings", "List drawings", { ...cp, ...pg }, cpReq),
  t("get_drawing", "Get drawing details", { ...cp, drawing_id: num("Drawing ID") }, [...cpReq, "drawing_id"]),
  t("list_drawing_revisions", "List drawing revisions", { ...cp, drawing_id: num("Drawing ID") }, [...cpReq, "drawing_id"]),
  t("list_documents", "List documents", { ...cp, folder_id: optNum("Folder ID"), ...pg }, cpReq),
  t("create_folder", "Create a folder", { ...cp, name: str("Folder name"), parent_id: optNum("Parent folder ID") }, [...cpReq, "name"]),
  t("list_punch_items", "List punch items", { ...cp, ...pg }, cpReq),
  t("get_punch_item", "Get punch item", { ...cp, punch_item_id: num("Punch item ID") }, [...cpReq, "punch_item_id"]),
  t("create_punch_item", "Create punch item", { ...cp, name: str("Description"), assignee_id: optNum("Assignee ID"), due_date: optStr("Due date"), priority: optStr("Priority") }, [...cpReq, "name"]),
  t("update_punch_item", "Update punch item", { ...cp, punch_item_id: num("Punch item ID"), status: optStr("Status"), assignee_id: optNum("Assignee") }, [...cpReq, "punch_item_id"]),
  t("list_observations", "List observations", { ...cp, ...pg }, cpReq),
  t("create_observation", "Create observation", { ...cp, name: str("Title"), type_id: num("Type ID"), assignee_id: optNum("Assignee"), due_date: optStr("Due date") }, [...cpReq, "name", "type_id"]),
  t("list_inspections", "List inspections", { ...cp, ...pg }, cpReq),
  t("get_inspection", "Get inspection", { ...cp, inspection_id: num("Inspection ID") }, [...cpReq, "inspection_id"]),
  t("list_incidents", "List incidents", { ...cp, ...pg }, cpReq),
  t("get_incident", "Get incident", { ...cp, incident_id: num("Incident ID") }, [...cpReq, "incident_id"]),
  t("create_incident", "Create incident", { ...cp, title: str("Title"), event_date: str("Date YYYY-MM-DD"), description: optStr("Description") }, [...cpReq, "title", "event_date"]),
  t("list_daily_logs", "List daily logs", { ...cp, log_date: optStr("Date YYYY-MM-DD"), ...pg }, cpReq),
  t("list_daily_log_weather", "Get daily log weather", { ...cp, log_date: optStr("Date") }, cpReq),
  t("list_daily_log_manpower", "Get daily log manpower", { ...cp, log_date: optStr("Date") }, cpReq),
  t("list_daily_log_notes", "Get daily log notes", { ...cp, log_date: optStr("Date") }, cpReq),
  t("create_daily_log_note", "Create daily log note", { ...cp, log_date: str("Date YYYY-MM-DD"), notes: str("Note text") }, [...cpReq, "log_date", "notes"]),
  t("list_schedule_tasks", "List schedule tasks", { ...cp, ...pg }, cpReq),
  t("list_budget_line_items", "List budget line items", { ...cp, ...pg }, cpReq),
  t("get_budget_snapshot", "Get budget snapshot", { ...cp }, cpReq),
  t("list_prime_change_orders", "List prime change orders", { ...cp, ...pg }, cpReq),
  t("list_commitment_change_orders", "List commitment change orders", { ...cp, ...pg }, cpReq),
  t("list_change_order_requests", "List change order requests", { ...cp, ...pg }, cpReq),
  t("create_change_order_request", "Create change order request", { ...cp, title: str("Title"), description: optStr("Description") }, [...cpReq, "title"]),
  t("list_prime_contracts", "List prime contracts", { ...cp }, cpReq),
  t("list_commitments", "List commitments/subcontracts", { ...cp, ...pg }, cpReq),
  t("get_commitment", "Get commitment details", { ...cp, commitment_id: num("Commitment ID") }, [...cpReq, "commitment_id"]),
  t("list_owner_invoices", "List owner invoices", { ...cp, ...pg }, cpReq),
  t("list_subcontractor_invoices", "List sub invoices", { ...cp, commitment_id: num("Commitment ID"), ...pg }, [...cpReq, "commitment_id"]),
  t("list_direct_costs", "List direct costs", { ...cp, ...pg }, cpReq),
  t("create_direct_cost", "Create direct cost", { ...cp, description: str("Description"), direct_cost_date: str("Date YYYY-MM-DD") }, [...cpReq, "description", "direct_cost_date"]),
  t("list_cost_codes", "List cost codes", { ...cp }, cpReq),
  t("list_locations", "List locations", { ...cp }, cpReq),
  t("create_location", "Create location", { ...cp, name: str("Name"), parent_id: optNum("Parent ID") }, [...cpReq, "name"]),
  t("list_meetings", "List meetings", { ...cp, ...pg }, cpReq),
  t("list_photos", "List photos", { ...cp, ...pg }, cpReq),
  t("list_timecards", "List timecards", { ...cp, start_date: optStr("Start"), end_date: optStr("End"), ...pg }, cpReq),
  t("list_action_plans", "List action plans", { ...cp, ...pg }, cpReq),
  t("list_todos", "List to-dos", { ...cp, ...pg }, cpReq),
  t("create_todo", "Create to-do", { ...cp, title: str("Title"), assignee_id: num("Assignee ID"), due_date: optStr("Due date") }, [...cpReq, "title", "assignee_id"]),
  t("list_coordination_issues", "List BIM coordination issues", { ...cp, ...pg }, cpReq),
  t("list_managed_equipment", "List equipment", { ...cp, ...pg }, cpReq),
  t("list_correspondence", "List correspondence", { ...cp, ...pg }, cpReq),
  t("list_transmittals", "List transmittals", { ...cp, ...pg }, cpReq),
  t("list_tm_tickets", "List T and M tickets", { ...cp, ...pg }, cpReq),
  t("list_specification_sections", "List spec sections", { ...cp }, cpReq),
  t("list_project_stages", "List project stages", { company_id: cid }, ["company_id"]),
  t("list_project_types", "List project types", { company_id: cid }, ["company_id"]),
  t("list_webhooks", "List webhooks", { company_id: cid }, ["company_id"]),
];
async function exec(name, a, tk) {
  const c = a.company_id, p = a.project_id;
  const qs = (extra = {}) => { const params = new URLSearchParams(); if (a.page) params.set("page", a.page); if (a.per_page) params.set("per_page", a.per_page); Object.entries(extra).forEach(([k, v]) => { if (v !== undefined && v !== null) params.set(k, v); }); const s = params.toString(); return s ? "?" + s : ""; };
  const routes = {
    list_companies: () => api(tk, "GET", "/rest/v1.0/companies"),
    get_company: () => api(tk, "GET", "/rest/v1.0/companies/" + c),
    list_projects: () => api(tk, "GET", "/rest/v1.0/projects" + qs({ company_id: c }), null, c),
    get_project: () => api(tk, "GET", "/rest/v1.0/projects/" + p + qs({ company_id: c }), null, c),
    create_project: () => api(tk, "POST", "/rest/v1.0/projects?company_id=" + c, { project: { name: a.name, project_number: a.project_number, address: a.address, city: a.city, state_code: a.state_code, zip: a.zip, start_date: a.start_date, estimated_completion_date: a.estimated_completion_date, description: a.description } }, c),
    update_project: () => api(tk, "PATCH", "/rest/v1.0/projects/" + p + "?company_id=" + c, { project: { name: a.name, address: a.address, city: a.city, start_date: a.start_date, description: a.description } }, c),
    search_projects: async () => { const all = await api(tk, "GET", "/rest/v1.0/projects?company_id=" + c, null, c); return all.filter(x => x.name.toLowerCase().includes(a.query.toLowerCase())); },
    list_project_directory: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/directory" + qs(), null, c),
    list_company_directory: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/directory" + qs(), null, c),
    list_vendors: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/vendors" + qs(), null, c),
    get_vendor: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/vendors/" + a.vendor_id, null, c),
    create_vendor: () => api(tk, "POST", "/rest/v1.0/companies/" + c + "/vendors", { vendor: { name: a.name, email_address: a.email_address, business_phone: a.business_phone } }, c),
    list_rfis: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/rfis" + qs(), null, c),
    get_rfi: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/rfis/" + a.rfi_id, null, c),
    create_rfi: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/rfis", { rfi: { subject: a.subject, assignee_id: a.assignee_id, question_body: a.question, due_date: a.due_date, priority: a.priority } }, c),
    update_rfi: () => api(tk, "PATCH", "/rest/v1.0/projects/" + p + "/rfis/" + a.rfi_id, { rfi: { subject: a.subject, status: a.status, due_date: a.due_date } }, c),
    list_submittals: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/submittals" + qs(), null, c),
    get_submittal: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/submittals/" + a.submittal_id, null, c),
    create_submittal: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/submittals", { submittal: { title: a.title, due_date: a.due_date, description: a.description } }, c),
    list_drawings: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/drawings" + qs(), null, c),
    get_drawing: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/drawings/" + a.drawing_id, null, c),
    list_drawing_revisions: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/drawings/" + a.drawing_id + "/revisions", null, c),
    list_documents: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/documents" + (a.folder_id ? "/folders/" + a.folder_id : "") + qs(), null, c),
    create_folder: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/folders", { folder: { name: a.name, parent_id: a.parent_id } }, c),
    list_punch_items: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/punch_items" + qs(), null, c),
    get_punch_item: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/punch_items/" + a.punch_item_id, null, c),
    create_punch_item: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/punch_items", { punch_item: { name: a.name, assignee_id: a.assignee_id, due_date: a.due_date, priority: a.priority } }, c),
    update_punch_item: () => api(tk, "PATCH", "/rest/v1.0/projects/" + p + "/punch_items/" + a.punch_item_id, { punch_item: { status: a.status, assignee_id: a.assignee_id } }, c),
    list_observations: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/observations/items" + qs(), null, c),
    create_observation: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/observations/items", { item: { name: a.name, type_id: a.type_id, assignee_id: a.assignee_id, due_date: a.due_date } }, c),
    list_inspections: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/inspections/checklists" + qs(), null, c),
    get_inspection: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/inspections/checklists/" + a.inspection_id, null, c),
    list_incidents: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/incidents" + qs(), null, c),
    get_incident: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/incidents/" + a.incident_id, null, c),
    create_incident: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/incidents", { incident: { title: a.title, event_date: a.event_date, description: a.description } }, c),
    list_daily_logs: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/daily_logs" + qs({ log_date: a.log_date }), null, c),
    list_daily_log_weather: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/daily_logs/weather_logs" + qs({ log_date: a.log_date }), null, c),
    list_daily_log_manpower: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/daily_logs/manpower_logs" + qs({ log_date: a.log_date }), null, c),
    list_daily_log_notes: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/daily_logs/notes_logs" + qs({ log_date: a.log_date }), null, c),
    create_daily_log_note: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/daily_logs/notes_logs", { notes_log: { log_date: a.log_date, notes: a.notes } }, c),
    list_schedule_tasks: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/schedule/tasks" + qs(), null, c),
    list_budget_line_items: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/budget/line_items" + qs(), null, c),
    get_budget_snapshot: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/budget/snapshot", null, c),
    list_prime_change_orders: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/change_order/change_order_packages" + qs(), null, c),
    list_commitment_change_orders: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/change_order/commitment_change_order_packages" + qs(), null, c),
    list_change_order_requests: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/change_order/potential_change_orders" + qs(), null, c),
    create_change_order_request: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/change_order/potential_change_orders", { potential_change_order: { title: a.title, description: a.description } }, c),
    list_prime_contracts: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/prime_contract", null, c),
    list_commitments: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/work_order_contracts" + qs(), null, c),
    get_commitment: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/work_order_contracts/" + a.commitment_id, null, c),
    list_owner_invoices: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/payment_applications" + qs(), null, c),
    list_subcontractor_invoices: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/work_order_contracts/" + a.commitment_id + "/requisitions" + qs(), null, c),
    list_direct_costs: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/direct_costs" + qs(), null, c),
    create_direct_cost: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/direct_costs", { direct_cost: { description: a.description, direct_cost_date: a.direct_cost_date } }, c),
    list_cost_codes: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/cost_codes", null, c),
    list_locations: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/locations", null, c),
    create_location: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/locations", { location: { name: a.name, parent_id: a.parent_id } }, c),
    list_meetings: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/meetings" + qs(), null, c),
    list_photos: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/images" + qs(), null, c),
    list_timecards: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/timecards" + qs({ start_date: a.start_date, end_date: a.end_date }), null, c),
    list_action_plans: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/action_plans/plans" + qs(), null, c),
    list_todos: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/todos" + qs(), null, c),
    create_todo: () => api(tk, "POST", "/rest/v1.0/projects/" + p + "/todos", { todo: { title: a.title, assignee_id: a.assignee_id, due_date: a.due_date } }, c),
    list_coordination_issues: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/coordination_issues" + qs(), null, c),
    list_managed_equipment: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/managed_equipment" + qs(), null, c),
    list_correspondence: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/correspondence" + qs(), null, c),
    list_transmittals: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/transmittals" + qs(), null, c),
    list_tm_tickets: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/time_and_material_entries" + qs(), null, c),
    list_specification_sections: () => api(tk, "GET", "/rest/v1.0/projects/" + p + "/specification_sections", null, c),
    list_project_stages: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/project_stages", null, c),
    list_project_types: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/project_types", null, c),
    list_webhooks: () => api(tk, "GET", "/rest/v1.0/companies/" + c + "/webhooks/hooks", null, c),
  };
  const fn = routes[name];
  if (!fn) throw new Error("Unknown tool: " + name);
  return fn();
}
app.get("/oauth/authorize", (req, res) => { const state = crypto.randomUUID(); res.redirect(AUTH_URL + "?response_type=code&client_id=" + CID + "&redirect_uri=" + encodeURIComponent(RURI) + "&state=" + state); });
app.get("/oauth/callback", async (req, res) => { const { code } = req.query; if (!code) return res.status(400).json({ error: "Missing code" }); try { const r = await fetch(TOK_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ grant_type: "authorization_code", code, client_id: CID, client_secret: CSEC, redirect_uri: RURI }) }); const d = await r.json(); if (!r.ok) return res.status(400).json({ error: d }); const sid = crypto.randomUUID(); tokenStore.set(sid, { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: Date.now() + d.expires_in * 1000 }); res.json({ message: "Authenticated", session_id: sid }); } catch (e) { res.status(500).json({ error: e.message }); } });
app.get("/sse", (req, res) => { res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" }); const sid = req.query.session_id || "default"; res.write("event: endpoint\ndata: /messages?session_id=" + sid + "\n\n"); const ka = setInterval(() => res.write(": ping\n\n"), 30000); req.on("close", () => clearInterval(ka)); });
app.post("/messages", async (req, res) => { const sid = req.query.session_id || "default"; const { id, method, params } = req.body; try { let result; switch (method) { case "initialize": result = { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "procore-mcp-server", version: "2.0.0" } }; break; case "notifications/initialized": return res.json({ jsonrpc: "2.0", id }); case "tools/list": result = { tools: TOOLS }; break; case "tools/call": { try { const tk = await getToken(sid); const data = await exec(params.name, params.arguments || {}, tk); result = { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] }; } catch (e) { result = { content: [{ type: "text", text: "Error: " + e.message }], isError: true }; } break; } default: result = { error: { code: -32601, message: "Unknown method: " + method } }; } res.json({ jsonrpc: "2.0", id, result }); } catch (e) { res.json({ jsonrpc: "2.0", id, error: { code: -32603, message: e.message } }); } });
app.get("/", (req, res) => res.json({ name: "Procore MCP Server", version: "2.0.0", status: "running", tools: TOOLS.length }));
app.listen(PORT, () => { console.log("Procore MCP Server v2.0 — " + TOOLS.length + " tools on port " + PORT); });
