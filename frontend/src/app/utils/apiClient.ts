import type { Health, ImportMode, ImportPreview, ImportSummary, LogEntry, PartGroup, PartMaster } from '../types/part';

const BASE = import.meta.env.BASE_URL;

// ---------- login token ----------
// เก็บในเบราว์เซอร์ (ต่อเครื่อง) — ส่งเป็น Authorization: Bearer กับทุก request
const TOKEN_KEY = 'pastmaster:token';
let authToken: string | null = (() => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
})();
let onUnauthorized: (() => void) | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage ใช้ไม่ได้ — ใช้ได้จนปิดหน้า */
  }
}
export const getAuthToken = () => authToken;
/** เรียกเมื่อ server ตอบ 401 ขณะมี token (หมดอายุ / ถูกปิดบัญชี / เปลี่ยนรหัส) */
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (authToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${authToken}`);
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    if (res.status === 401 && authToken && onUnauthorized) onUnauthorized();
    throw new Error(body?.error || `${init?.method || 'GET'} ${path} failed: ${res.status}`);
  }
  return res.json();
}

// ---------- auth / users ----------
export type Role = 'admin' | 'editor';
export interface AuthUser {
  id: string;
  username: string;
  display_name: string;
  employee_id: string | null;
  role: Role;
  disabled: boolean;
  last_login: string | null;
  created_at: string | null;
}
export interface AuthState {
  user: AuthUser | null;
  needsSetup: boolean;
  setupNeedsSecret: boolean;
  open: boolean;
}
const JSON_HEADERS = { 'Content-Type': 'application/json' };

export async function getAuthState(): Promise<AuthState> {
  return request<AuthState>('api/auth/me');
}
export async function login(username: string, password: string): Promise<{ token: string; user: AuthUser }> {
  return request('api/auth/login', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify({ username, password }) });
}
export async function setupFirstAdmin(data: {
  username: string; password: string; display_name: string; employee_id?: string; admin_secret?: string;
}): Promise<{ token: string; user: AuthUser }> {
  return request('api/auth/setup', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(data) });
}

export interface UserPayload {
  username?: string;
  password?: string;
  display_name?: string;
  employee_id?: string | null;
  role?: Role;
  disabled?: boolean;
}

/** รายชื่อผู้ใช้ทั้งหมด (Admin เท่านั้น) */
export async function getUsers(): Promise<AuthUser[]> {
  return request<AuthUser[]>('api/users');
}

/** เพิ่มผู้ใช้ (Admin เท่านั้น) */
export async function createUser(data: {
  username: string; password: string; display_name: string; employee_id?: string; role?: Role;
}): Promise<AuthUser> {
  return request('api/users', { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(data) });
}

/** แก้ผู้ใช้ (Admin เท่านั้น) — ไม่ส่ง password = ไม่เปลี่ยนรหัส */
export async function updateUser(id: string, data: UserPayload): Promise<AuthUser> {
  return request(`api/users/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify(data),
  });
}

/** ลบผู้ใช้ (Admin เท่านั้น) */
export async function deleteUser(id: string): Promise<void> {
  await request<{ ok: boolean }>(`api/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

function adminHeaders(secret: string): Record<string, string> {
  return { 'Content-Type': 'application/json', 'x-admin-secret': secret };
}

export async function getAdminMode(): Promise<{ required: boolean }> {
  return request<{ required: boolean }>('api/admin/mode');
}

export async function checkAdmin(adminSecret: string): Promise<boolean> {
  const res = await fetch(`${BASE}api/admin/check`, { headers: { 'x-admin-secret': adminSecret } });
  return res.ok;
}

// ---------- system ----------
export async function getHealth(): Promise<Health> {
  return request<Health>('api/health');
}

// ---------- parts ----------
export interface PartPayload {
  part_no?: string;
  group_no?: string;
  part_name: string;
  machine: string;
  process: string;
  start_date: string;
  expire_date?: string; // ส่งเฉพาะตอนตั้งเอง — ไม่ส่ง = backend คำนวณ Start + 180
  operator_name: string;
  check_by: string;
  items: { item_no: string; spec_text: string; measuring_value: string }[];
}

export async function getParts(group?: string): Promise<PartMaster[]> {
  const q = group && group !== 'all' ? `?group=${encodeURIComponent(group)}` : '';
  return request<PartMaster[]>(`api/parts${q}`);
}

export async function getGroups(): Promise<PartGroup[]> {
  return request<PartGroup[]>('api/groups');
}

export async function getPart(partNo: string): Promise<PartMaster> {
  return request<PartMaster>(`api/parts/${encodeURIComponent(partNo)}`);
}

export async function getNextPartNumber(group = 'G1'): Promise<string> {
  const r = await request<{ part_no: string }>(`api/parts/next-part?group=${encodeURIComponent(group)}`);
  return r.part_no;
}

export async function createPart(data: PartPayload, adminSecret: string): Promise<PartMaster> {
  return request<PartMaster>('api/parts', {
    method: 'POST',
    headers: adminHeaders(adminSecret),
    body: JSON.stringify(data),
  });
}

export async function updatePart(partNo: string, data: PartPayload, adminSecret: string): Promise<PartMaster> {
  return request<PartMaster>(`api/parts/${encodeURIComponent(partNo)}`, {
    method: 'PUT',
    headers: adminHeaders(adminSecret),
    body: JSON.stringify(data),
  });
}

export async function deletePart(partNo: string, adminSecret: string): Promise<void> {
  await request<{ ok: boolean }>(`api/parts/${encodeURIComponent(partNo)}`, {
    method: 'DELETE',
    headers: { 'x-admin-secret': adminSecret },
  });
}

export async function duplicatePart(partNo: string, adminSecret: string): Promise<PartMaster> {
  return request<PartMaster>(`api/parts/${encodeURIComponent(partNo)}/duplicate`, {
    method: 'POST',
    headers: { 'x-admin-secret': adminSecret },
  });
}

/** ลิงก์ดาวน์โหลดไฟล์ backup (ระบุกลุ่มได้) */
export function exportUrl(format: 'csv' | 'json' | 'xlsx', group?: string): string {
  const q = group && group !== 'all' ? `&group=${encodeURIComponent(group)}` : '';
  return `${BASE}api/parts/export?format=${format}${q}`;
}

/** อัปโหลดไฟล์ Excel (.xlsx หลายไฟล์ได้) เพื่อนำเข้าข้อมูล */
export async function importParts(
  files: File[],
  mode: ImportMode,
  adminSecret: string
): Promise<ImportSummary> {
  const form = new FormData();
  for (const f of files) form.append('files', f, f.name);
  form.append('mode', mode);
  // อย่าตั้ง Content-Type เอง — เบราว์เซอร์จะใส่ multipart boundary ให้
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  headers.set('x-admin-secret', adminSecret);
  return request<ImportSummary>('api/parts/import', { method: 'POST', headers, body: form });
}

/** ตัวอย่างเปรียบเทียบก่อนนำเข้า — อ่านไฟล์ + เทียบกับข้อมูลเดิม โดยไม่เขียนอะไร */
export async function previewImport(files: File[], adminSecret: string): Promise<ImportPreview> {
  const form = new FormData();
  for (const f of files) form.append('files', f, f.name);
  const headers = new Headers();
  if (authToken) headers.set('Authorization', `Bearer ${authToken}`);
  headers.set('x-admin-secret', adminSecret);
  return request<ImportPreview>('api/parts/import/preview', { method: 'POST', headers, body: form });
}

// ---------- logs ----------
export async function getLogs(limit = 200, itemId?: string): Promise<LogEntry[]> {
  const q = itemId ? `&item_id=${encodeURIComponent(itemId)}` : '';
  return request<LogEntry[]>(`api/logs?limit=${limit}${q}`);
}
