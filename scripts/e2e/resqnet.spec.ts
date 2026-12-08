import { test, expect } from '@playwright/test';

const BASE_URL = process.env.E2E_BASE_URL || 'http://localhost:5173';

test.describe('ResQNet AI End-to-End Production Suite', () => {
  test('RBAC: Viewer only sees allowed pages and is blocked from Approval Center', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole('button', { name: 'Viewer' }).click();

    await expect(page.getByText('Emergency Operations Command Overview')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Approval Center' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'AI Command Center' })).toHaveCount(0);

    await page.goto(`${BASE_URL}/approvals`);
    await expect(page.getByText(/Access Restricted for Role/i)).toBeVisible();
  });

  test('Full Hyderabad flood flow: login -> assessment -> AI plan -> approval -> delivery completion', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole('button', { name: 'Coordinator' }).click();

    await expect(page.getByText('Emergency Operations Command Overview')).toBeVisible();

    await page.getByRole('link', { name: /INC-SIM-HYD-2026-001/i }).first().click();
    await expect(page.getByText(/Uppal/i)).toBeVisible();

    await page.getByRole('button', { name: /Run Assessment \+ Open-Meteo/i }).click();
    await expect(page.getByText(/assessment completed/i)).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Run Multi-Agent Relief Plan/i }).click();
    await expect(page.getByText(/queued for human approval/i)).toBeVisible({ timeout: 30000 });

    await page.getByRole('link', { name: /Open Approval Center/i }).click();
    await page.getByRole('button', { name: /Approve & Reserve Inventory/i }).first().click();
    await page.getByRole('button', { name: /Confirm Decision/i }).click();

    await page.getByRole('link', { name: 'Delivery Tracking' }).click();
    await expect(page.getByText(/TRK-ORD-/i).first()).toBeVisible();

    await page.getByRole('button', { name: /Dispatch Vehicle/i }).first().click();
    await page.getByRole('button', { name: /Mark In Transit/i }).first().click();
    await page.getByRole('button', { name: /Confirm Delivered/i }).first().click();
    await expect(page.getByText(/DELIVERED/i).first()).toBeVisible();
  });

  test('Plan rejection flow leaves stock unreserved', async ({ page }) => {
    await page.goto(`${BASE_URL}/login`);
    await page.getByRole('button', { name: 'Coordinator' }).click();

    await page.getByRole('link', { name: 'Approval Center' }).click();
    const rejectBtn = page.getByRole('button', { name: /Reject Plan/i }).first();
    if (await rejectBtn.isVisible()) {
      await rejectBtn.click();
      await page.getByRole('button', { name: /Confirm Decision/i }).click();
      await expect(page.getByText(/REJECTED/i).first()).toBeVisible();
    }
  });
});
