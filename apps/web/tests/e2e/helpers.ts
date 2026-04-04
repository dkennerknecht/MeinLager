import { APIRequestContext, Page, expect } from "@playwright/test";

const apiBaseUrl = process.env.PLAYWRIGHT_API_BASE_URL ?? "http://localhost:8000";
const adminEmail = process.env.ADMIN_EMAIL ?? "admin@meinlager.local";
const adminPassword = process.env.ADMIN_PASSWORD ?? "meinlager-admin";

function extractCookieValue(setCookie: string | undefined, name: string): string {
  const match = setCookie?.match(new RegExp(`${name}=([^;]+)`));
  if (!match) {
    throw new Error(`Cookie '${name}' not found in response.`);
  }
  return match[1];
}

export async function loginAsAdmin(page: Page, request: APIRequestContext): Promise<string> {
  const response = await request.post(`${apiBaseUrl}/api/v1/auth/login`, {
    data: { email: adminEmail, password: adminPassword }
  });
  expect(response.ok()).toBeTruthy();
  const cookieValue = extractCookieValue(response.headers()["set-cookie"], "meinlager_session");
  await page.context().addCookies([
    {
      name: "meinlager_session",
      value: cookieValue,
      url: apiBaseUrl,
      httpOnly: true,
      sameSite: "Lax"
    }
  ]);
  return `meinlager_session=${cookieValue}`;
}

export async function getMeta(
  request: APIRequestContext,
  cookieHeader: string
): Promise<{ categories: Array<{ id: string; name: string }>; item_types: Array<{ id: string; name: string }> }> {
  const response = await request.get(`${apiBaseUrl}/api/v1/meta`, {
    headers: { Cookie: cookieHeader }
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

export async function createItemViaApi(
  request: APIRequestContext,
  cookieHeader: string,
  payload: { name: string; manufacturer?: string; description?: string; category_id?: string; item_type_id?: string }
): Promise<{ id: string }> {
  const response = await request.post(`${apiBaseUrl}/api/v1/items`, {
    data: payload,
    headers: { Cookie: cookieHeader }
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

export async function createMovementViaApi(
  request: APIRequestContext,
  cookieHeader: string,
  itemId: string,
  quantity: number
): Promise<void> {
  const response = await request.post(`${apiBaseUrl}/api/v1/items/${itemId}/movements`, {
    data: { quantity, movement_type: "IN", reason: "DELIVERY" },
    headers: { Cookie: cookieHeader }
  });
  expect(response.ok()).toBeTruthy();
}

export async function fetchItemViaApi(
  request: APIRequestContext,
  cookieHeader: string,
  itemId: string
): Promise<{ current_stock: number }> {
  const response = await request.get(`${apiBaseUrl}/api/v1/items/${itemId}`, {
    headers: { Cookie: cookieHeader }
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}
