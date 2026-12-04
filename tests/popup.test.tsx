import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from '../src/pages/popup/App';

describe('Popup App', () => {
  it('renders modules, toggles switches, and applies presets', async () => {
    render(<App />);

    expect(screen.getByText('SQA Hub')).toBeInTheDocument();

    const locatorToggle = await screen.findByTestId('module-toggle-locator-inspector');
    expect(locatorToggle).toHaveAttribute('aria-checked', 'false');

    fireEvent.click(locatorToggle);
    await waitFor(() => {
      expect(screen.getByTestId('module-toggle-locator-inspector')).toHaveAttribute(
        'aria-checked',
        'true'
      );
    });

    fireEvent.click(screen.getByTestId('preset-btn-api-mode'));
    await waitFor(() => {
      expect(screen.getByTestId('module-toggle-api-mocker')).toHaveAttribute(
        'aria-checked',
        'true'
      );
      expect(screen.getByTestId('module-toggle-locator-inspector')).toHaveAttribute(
        'aria-checked',
        'false'
      );
    });
  });
});
