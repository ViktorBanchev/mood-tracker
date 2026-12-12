import { useActionState, useState } from 'react';
import { api } from '../../api/client';
import type { User } from '../../types/models';
import styles from './AuthForm.module.css';

interface AuthFormProps {
  onSuccess: (user: User) => void;
}

interface FormState {
  error: string | null;
  email: string;
}

export function AuthForm({ onSuccess }: AuthFormProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    async (_prevState, formData) => {
      const email = String(formData.get('email') ?? '');
      const password = String(formData.get('password') ?? '');
      const confirmPassword = String(formData.get('confirmPassword') ?? '');

      if (mode === 'register' && password !== confirmPassword) {
        return { error: 'Паролите не съвпадат', email };
      }

      try {
        const { user } =
          mode === 'login'
            ? await api.login(email, password)
            : await api.register(email, password);

        onSuccess(user);
        return { error: null, email: '' };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : 'Възникна грешка',
          email,
        };
      }
    },
    { error: null, email: '' }
  );

  return (
    <div className={styles.wrapper}>
      <form className={styles.card} action={formAction}>
        <h1 className={styles.title}>
          {mode === 'login' ? 'Вход' : 'Регистрация'}
        </h1>

        <label className={styles.label}>
          Имейл
          <input
            name="email"
            type="email"
            required
            defaultValue={state.email}
            className={styles.input}
            placeholder="name@example.com"
          />
        </label>

        <label className={styles.label}>
          Парола
          <input
            name="password"
            type="password"
            required
            minLength={6}
            className={styles.input}
            placeholder="Минимум 6 символа"
          />
        </label>

        {mode === 'register' && (
          <label className={styles.label}>
            Потвърди паролата
            <input
              name="confirmPassword"
              type="password"
              required
              minLength={6}
              className={styles.input}
              placeholder="Въведи паролата отново"
            />
          </label>
        )}

        {state.error && <p className={styles.error}>{state.error}</p>}

        <button type="submit" disabled={isPending} className={styles.submitBtn}>
          {isPending ? 'Зареждане...' : mode === 'login' ? 'Влез' : 'Създай акаунт'}
        </button>

        <button
          type="button"
          className={styles.switchBtn}
          onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
        >
          {mode === 'login'
            ? 'Нямаш акаунт? Регистрирай се'
            : 'Вече имаш акаунт? Влез'}
        </button>
      </form>
    </div>
  );
}