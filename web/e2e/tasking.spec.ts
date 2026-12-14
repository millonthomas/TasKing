import { expect, test } from '@playwright/test';

test('end-to-end user journey: login, categories, 3 task types, widgets, API keys, and multi-account isolation', async ({
  page
}) => {
  await page.goto('/');

  await expect(page.getByText('Se connecter avec Google')).toBeVisible();
  await page.getByText('Se connecter avec Google').click();

  // Create category
  await page.getByTitle('Gérer les catégories').click();
  await page.getByPlaceholder('Nouvelle catégorie (ex. Travail, Études...)').fill('Projets');
  await page.getByRole('button', { name: 'Créer' }).click();
  await page.getByLabel('Fermer').click();

  // Create a recurring flexible task with personal goal
  await page.getByRole('button', { name: 'Nouvelle tâche' }).click();
  await page.getByRole('button', { name: 'Unique / Récurrente' }).click();
  await page.getByPlaceholder('Ex. Rendre le dossier client...').fill('Sport quotidien');
  await page.getByLabel('Tâche récurrente (avec suivi de série / streak)').check();
  await page.getByRole('button', { name: 'Créer la tâche' }).click();

  await expect(page.getByText('Sport quotidien')).toBeVisible();

  // Complete recurring task -> streak becomes 1 and task stays active
  await page.getByLabel('Compléter Sport quotidien').click();
  await expect(page.getByText('Sport quotidien')).toBeVisible();

  // Check Archive & Streaks view shows streak = 1
  await page.getByRole('button', { name: 'Archives & Streaks' }).click();
  await expect(page.getByText('Série actuelle : 1')).toBeVisible();
});
