import { MemoryRouter } from 'react-router-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '@/lib/appVersion';
import { AppFooter } from './AppFooter';

describe('AppFooter', () => {
  it('shows the version on all viewports and hides legal links below lg', () => {
    render(
      <MemoryRouter>
        <AppFooter />
      </MemoryRouter>,
    );

    expect(screen.getByText(`Cypher Log v${APP_VERSION}`)).toBeInTheDocument();

    const labels = ['FAQ', 'Privacy Policy', 'Terms of Use', 'MIT License'];
    const links = labels.map((label) => screen.getByRole('link', { name: label }));
    const linkContainer = links[0].parentElement;

    expect(linkContainer).not.toBeNull();
    expect(linkContainer).toHaveClass('hidden', 'lg:flex');
    for (const link of links) {
      expect(link.parentElement).toBe(linkContainer);
    }
  });
});
