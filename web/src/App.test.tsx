import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';

describe('TasKing Web App Functional Component Flow', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('requires sign-in, isolates tasks between accounts, supports categories, 3 task types, widgets, and API keys', async () => {
    const user = userEvent.setup();
    render(<App />);

    // 1. Auth gate is shown initially
    expect(screen.getByText('Se connecter avec Google')).toBeInTheDocument();
    await user.click(screen.getByText('Se connecter avec Google'));

    // 2. Create a category
    await user.click(screen.getByTitle('Gérer les catégories'));
    await user.type(
      screen.getByPlaceholderText('Nouvelle catégorie (ex. Travail, Études...)'),
      'Travail'
    );
    await user.click(screen.getByRole('button', { name: /Créer/i }));
    expect(screen.getAllByText('Travail').length).toBeGreaterThan(0);
    await user.click(screen.getByLabelText('Fermer'));

    // 3. Create a deadline task with subtasks
    await user.click(screen.getByRole('button', { name: /Nouvelle tâche/i }));
    await user.type(screen.getByPlaceholderText('Ex. Rendre le dossier client...'), 'Lancer TasKing');
    await user.type(screen.getByPlaceholderText('Ajouter une sous-tâche...'), 'Tests E2E');
    await user.click(screen.getByRole('button', { name: 'Ajouter' }));
    await user.click(screen.getByRole('button', { name: 'Créer la tâche' }));

    expect(screen.getByText('Lancer TasKing')).toBeInTheDocument();

    // 4. Create a customizable widget and verify task appears inside
    await user.click(screen.getByRole('button', { name: /Mes Widgets/i }));
    await user.click(screen.getByRole('button', { name: /Créer un widget/i }));
    await user.click(screen.getByRole('button', { name: /Enregistrer le widget/i }));
    expect(screen.getByText('Mes tâches prioritaires')).toBeInTheDocument();
    expect(screen.getByText('Lancer TasKing')).toBeInTheDocument();

    // 5. Generate a Personal API key in Settings
    await user.click(screen.getByRole('button', { name: /Paramètres & API/i }));
    await user.type(
      screen.getByPlaceholderText('Nom de la clé (ex. Assistant Gemini, n8n...)'),
      'Mon Agent IA'
    );
    await user.click(screen.getByRole('button', { name: /Générer une clé/i }));
    expect(screen.getAllByText(/tk_live_/).length).toBeGreaterThanOrEqual(2);

    // 6. Log out and sign in with another account -> data must be strictly isolated
    await user.click(screen.getByLabelText('Se déconnecter'));
    const emailInput = screen.getByLabelText("Adresse e-mail du compte");
    await user.clear(emailInput);
    await user.type(emailInput, 'autre.compte@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Ouvrir' }));

    expect(screen.queryByText('Lancer TasKing')).not.toBeInTheDocument();
    expect(screen.getByText('Aucune tâche trouvée')).toBeInTheDocument();
  });
});
