import React, { useState } from "react";
import { api } from "./remote";
import { Eye, EyeOff } from "./Icons";

const cabinet = (employer) =>
  employer ? "Кабинет работодателя" : "Кабинет соискателя";

export function RequestLink({ employer, email, setEmail, back }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setResult(
        await api("forgot-password", { employer, email: email.trim() }),
      );
    } catch (e) {
      setError(
        e.status
          ? e.message
          : "Не удалось отправить запрос. Проверьте соединение.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth recovery">
      <form className="emailAuth" onSubmit={submit} aria-busy={busy}>
        <h2 tabIndex={-1} autoFocus>
          {result
            ? result.preview
              ? "Тестовая почта"
              : "Проверьте почту"
            : "Восстановление пароля"}
        </h2>
        {result ? (
          <div role="status">
            <p>
              {result.preview ? (
                "Реальная отправка отключена. Если аккаунт найден, письмо сохранено в тестовом ящике на сервере."
              ) : (
                <>
                  Если для адреса <strong>{email}</strong> есть аккаунт с этой
                  ролью, на него придёт ссылка. Проверьте также папку «Спам».
                </>
              )}
            </p>
            <p>{cabinet(employer)} · Ссылка действует 15 минут.</p>
          </div>
        ) : (
          <>
            <p>
              {cabinet(employer)}. Укажите почту, с которой вы входите в этот
              кабинет.
            </p>
            <label>
              Почта для входа
              <input
                required
                type="email"
                name="email"
                autoComplete="username"
                maxLength={254}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError("");
                }}
                placeholder="name@example.ru"
              />
            </label>
            <p className="danger authError" role="alert">
              {error}
            </p>
            <button className="lime" disabled={busy}>
              {busy ? "Отправляем…" : "Получить ссылку"}
            </button>
          </>
        )}
        <button
          className={result ? "lime" : "soft"}
          type="button"
          disabled={busy}
          onClick={back}
        >
          Вернуться ко входу
        </button>
        {result && (
          <button
            type="button"
            className="soft"
            onClick={() => setResult(null)}
          >
            Запросить ещё раз
          </button>
        )}
      </form>
    </div>
  );
}

export function ResetPassword({ token, employer }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, reveal] = useState(false);
  const [done, finish] = useState(false);
  const [expired, expire] = useState(!token);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { password, repeat } = event.currentTarget.elements;
    if (password.value.length < 8 || !password.value.trim()) {
      password.focus();
      return setError("Введите пароль от 8 до 128 символов.");
    }
    if (password.value !== repeat.value) {
      repeat.focus();
      return setError("Пароли не совпадают.");
    }
    setBusy(true);
    try {
      await api("reset-password", {
        employer,
        token,
        password: password.value,
      });
      finish(true);
    } catch (e) {
      if (e.status === 400) expire(true);
      else
        setError(
          e.status ? e.message : "Проверьте соединение и попробуйте снова.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="loginPage" id="content">
      <div className="dialog">
        <div className="authBrand">
          <img className="hrLogo" src="/hrmeet.svg" alt="HRmeet" />
        </div>
        <h1 className="loginHeading" aria-live="polite">
          {done
            ? "Пароль изменён"
            : expired
              ? "Ссылка недействительна"
              : "Новый пароль"}
        </h1>
        <div className="auth recovery">
          {done || expired ? (
            <>
              <p>
                {done
                  ? "Все сеансы этого аккаунта завершены. Войдите с новым паролем."
                  : "Откройте последнюю ссылку из письма или нажмите «Забыли пароль?» на странице входа."}
              </p>
              <a
                className="lime"
                href={employer ? "/#/login/employer" : "/#/login"}
              >
                {done ? "Войти" : "Перейти ко входу"}
              </a>
            </>
          ) : (
            <form
              className="emailAuth"
              onSubmit={submit}
              onInput={() => setError("")}
            >
              <p>
                {cabinet(employer)}. После смены пароля потребуется снова войти
                на всех устройствах.
              </p>
              <div>
                <label htmlFor="new-password">Новый пароль</label>
                <div className="authPassword">
                  <input
                    required
                    id="new-password"
                    type={visible ? "text" : "password"}
                    name="password"
                    autoComplete="new-password"
                    maxLength={128}
                    placeholder="Минимум 8 символов"
                    spellCheck={false}
                  />
                  <button
                    type="button"
                    aria-label={visible ? "Скрыть пароль" : "Показать пароль"}
                    onClick={() => reveal(!visible)}
                  >
                    {visible ? <EyeOff size={21} /> : <Eye size={21} />}
                  </button>
                </div>
              </div>
              <label>
                Повторите пароль
                <input
                  required
                  type={visible ? "text" : "password"}
                  name="repeat"
                  autoComplete="new-password"
                  maxLength={128}
                  spellCheck={false}
                />
              </label>
              <p className="danger authError" role="alert">
                {error}
              </p>
              <button className="lime" disabled={busy}>
                {busy ? "Сохраняем…" : "Сохранить пароль"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
