import type { ReactNode } from 'react';

type FieldProps = {
  label: string;
  htmlFor?: string | undefined;
  error?: string | undefined;
  children: ReactNode;
};

export function Field({ label, htmlFor, error, children }: FieldProps) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? <span className="field__error">{error}</span> : null}
    </div>
  );
}
