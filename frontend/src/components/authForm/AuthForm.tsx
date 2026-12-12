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
  const [showPassword, setShowPassword] = useState(false);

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
      <div className={styles.container}>
        <div className={styles.brandPill}>
          <span className={styles.dotGreen} />
          <span className={styles.dotRed} />
          <span className={styles.brandText}>Moment Tracker</span>
        </div>

        <form className={styles.card} action={formAction}>
          <div className={styles.header}>
            <h1 className={styles.title}>
              {mode === 'login' ? 'Вход' : 'Регистрация'}
            </h1>
            <p className={styles.subtitle}>
              {mode === 'login'
                ? 'Продължи към своя дневник с моменти.'
                : 'Създай свой личен дневник с моменти.'}
            </p>
          </div>

          <label className={styles.label}>
            Имейл
            <input
              name="email"
              type="email"
              required
              defaultValue={state.email}
              className={styles.input}
              placeholder="ime@abv.bg"
            />
          </label>

          <label className={styles.label}>
            Парола
            <div className={styles.passwordWrapper}>
              <input
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                className={styles.passwordInput}
                placeholder="Минимум 6 символа"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className={styles.eyeBtn}
                aria-label={showPassword ? 'Скрий паролата' : 'Покажи паролата'}
              >
                {showPassword ? '🙈' : '👁'}
              </button>
            </div>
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
            className={styles.switchLink}
            onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login'
              ? 'Нямаш акаунт? Регистрирай се'
              : 'Вече имаш акаунт? Влез'}
          </button>
        </form>
      </div>
    </div>
  );
}