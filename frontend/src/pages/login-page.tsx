import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router';
import { z } from 'zod';
import { ApiErrorClass } from '../api/client';
import { Button } from '../components/button';
import { Field } from '../components/field';
import { useAuthStore } from '../stores/auth-store';

const loginSchema = z.object({
  username: z.string().min(1, 'Введите логин'),
  password: z.string().min(1, 'Введите пароль'),
});

type LoginForm = z.infer<typeof loginSchema>;

function getRedirectTarget(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'from' in state) {
    const from = (state as Record<string, unknown>)['from'];
    if (typeof from === 'string' && from.length > 0) return from;
  }
  return '/';
}

function mapLoginError(error: unknown): string {
  if (error instanceof ApiErrorClass) {
    if (error.body.error === 'unauthorized') return 'Неверный логин или пароль';
    if (error.body.error === 'user_inactive') return 'Пользователь деактивирован';
    return error.body.message;
  }
  return 'Не удалось войти. Попробуйте ещё раз.';
}

export function LoginPage() {
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();
  const location = useLocation();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: '', password: '' },
  });

  async function onSubmit(values: LoginForm) {
    setFormError(null);
    try {
      await login(values.username, values.password);
      navigate(getRedirectTarget(location.state), { replace: true });
    } catch (error) {
      setFormError(mapLoginError(error));
    }
  }

  return (
    <div className="login-page">
      <div className="login-card">
        <h1>Вход в склад</h1>
        {formError ? <div className="form-error">{formError}</div> : null}
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <Field label="Логин" htmlFor="username" error={errors.username?.message}>
            <input
              id="username"
              className="input"
              autoComplete="username"
              {...register('username')}
            />
          </Field>
          <Field label="Пароль" htmlFor="password" error={errors.password?.message}>
            <input
              id="password"
              className="input"
              type="password"
              autoComplete="current-password"
              {...register('password')}
            />
          </Field>
          <Button type="submit" variant="primary" isLoading={isSubmitting}>
            Войти
          </Button>
        </form>
      </div>
    </div>
  );
}
