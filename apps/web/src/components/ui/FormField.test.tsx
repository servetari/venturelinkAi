import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FormField } from './FormField';
import { Input } from './Input';

describe('<FormField />', () => {
  it('binds label htmlFor to the rendered input id', () => {
    render(
      <FormField label="E-posta">
        {(props) => <Input {...props} type="email" />}
      </FormField>,
    );
    const input = screen.getByLabelText('E-posta');
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveAttribute('id');
  });

  it('marks the input aria-required when required is set', () => {
    render(
      <FormField label="Şifre" required>
        {(props) => <Input {...props} />}
      </FormField>,
    );
    const input = screen.getByLabelText(/Şifre/);
    expect(input).toHaveAttribute('aria-required', 'true');
    // Visible asterisk + SR-only "(zorunlu)" text
    expect(screen.getByText(/zorunlu/i)).toBeInTheDocument();
  });

  it('renders an error message with role="alert" and links it via aria-describedby', () => {
    render(
      <FormField label="E-posta" error="Geçersiz e-posta">
        {(props) => <Input {...props} />}
      </FormField>,
    );
    const input = screen.getByLabelText('E-posta');
    const err = screen.getByRole('alert');
    expect(err).toHaveTextContent('Geçersiz e-posta');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain(err.id);
  });

  it('shows the hint text when no error is present', () => {
    render(
      <FormField label="Şifre" hint="En az 8 karakter">
        {(props) => <Input {...props} />}
      </FormField>,
    );
    expect(screen.getByText('En az 8 karakter')).toBeInTheDocument();
    // Hint must not be announced as an alert
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hides the hint when an error is present (error takes precedence)', () => {
    render(
      <FormField label="Şifre" hint="Hint kalmalı mı?" error="Yanlış">
        {(props) => <Input {...props} />}
      </FormField>,
    );
    expect(screen.queryByText('Hint kalmalı mı?')).not.toBeInTheDocument();
    expect(screen.getByText('Yanlış')).toBeInTheDocument();
  });
});
