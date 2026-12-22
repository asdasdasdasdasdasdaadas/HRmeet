import React, { useEffect, useRef, useState } from "react";
import { readDraft, writeDraft, dropDraft } from "./browserData";
import { ResumeChoice } from "./Cv";
import { PrivacyLink } from "./Privacy";
import { Consent } from "./Standard";
import { snapshot } from "./fairness";
import { taskTerms } from "./data";
import {
  api,
  online,
  remote,
  send,
  uncertainWrite,
  writeError,
} from "./remote";

export const applyDraftPrefix = (scope) =>
  "hrmeet-application-draft:" + scope + ":";

export default function ApplyForm({
  job,
  cvs,
  preferred,
  head,
  isClosed,
  scope,
  mode,
  busy,
  sync,
  done,
}) {
  const key = applyDraftPrefix(scope) + job.id;
  const [draft, setDraft] = useState(() => readDraft(key, {}));
  const [error, warn] = useState("");
  const [saving, wait] = useState(false);
  const [stored, markStored] = useState(true);
  const [lost, setLost] = useState(online && !navigator.onLine);
  const inFlight = useRef(false);
  const errorId = React.useId();
  const confirmId = React.useId();
  const confirmChanged = useRef(false);
  const formRef = useRef(null);
  const cv = draft.cv
    ? cvs.find((c) => c.key === draft.cv)
    : cvs.find((c) => c.key === preferred?.key) || cvs[0];
  const unavailable = isClosed || !!job.funnel?.pause;
  const pay = (n) => (n * 1000).toLocaleString("ru-RU");

  useEffect(() => {
    if (!online) return;
    const update = () => setLost(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  React.useLayoutEffect(() => {
    if (!confirmChanged.current || saving) return;
    confirmChanged.current = false;
    formRef.current?.elements.confirmed?.focus();
  }, [saving, error]);

  function remember(changes) {
    const next = { ...draft, ...changes };
    setDraft(next);
    const saved = writeDraft(key, next);
    markStored(saved);
    return saved;
  }

  async function submit(event) {
    event.preventDefault();
    if (inFlight.current || unavailable || !cv || lost) return;
    const form = event.currentTarget;
    const { confirmed, blind } = form.elements;
    const sent = {
      id: job.id,
      sent: Date.now(),
      cv,
      terms: snapshot(job),
      dueAt: Date.now() + job.days * 86400000,
      searchMode: mode || "Активно ищу работу",
      letter: draft.letter || "",
    };
    if (!online) {
      dropDraft(key);
      done(sent, false);
      return;
    }
    const thread = draft.thread || crypto.randomUUID();
    const savedDraft = remember({ cv: cv.key, thread });
    inFlight.current = true;
    busy(true);
    wait(true);
    warn("");
    try {
      const saved = await send(
        "application",
        {
          action: "apply",
          job: job.id,
          thread,
          cv: cv.key,
          letter: sent.letter,
          confirmed: form.elements.confirmed.checked,
          blind: blind.checked,
          revision: job.revision || 0,
        },
        { handled: true },
      );
      dropDraft(key);
      done(saved, false);
    } catch (error) {
      if (uncertainWrite(error) || error.status === 409) {
        const state = await api("state").catch(() => null);
        if (state && state.uid === remote.uid) {
          const existing = Object.values(state.threads || {}).find(
            (a) => a.id === job.id,
          );
          if (existing) {
            dropDraft(key);
            done(existing, existing.thread !== thread);
            return;
          }
          if (error.status === 409) {
            sync(state);
            confirmed.checked = false;
            if (
              state.listings.find((x) => x.id === job.id)?.revision !==
              job.revision
            ) {
              confirmChanged.current = true;
              warn(
                "Условия вакансии изменились. Проверьте карточку и подтвердите новые условия. Письмо сохранено.",
              );
              return;
            }
          }
        }
      }
      warn(
        writeError(error) +
          (savedDraft
            ? " Письмо осталось в черновике."
            : " Письмо сейчас остаётся в форме."),
      );
    } finally {
      inFlight.current = false;
      busy(false);
      wait(false);
    }
  }

  return (
    <form ref={formRef} className="applyForm" onSubmit={submit}>
      {head}
      <div className="jobConditions">
        <strong>
          {pay(job.min)} – {pay(job.max)} ₽ на руки
        </strong>
        <span>
          {job.city} · {job.format} · {job.contract}
        </span>
        <span>
          {[job.passport?.schedule, taskTerms(job)].filter(Boolean).join(" · ")}
        </span>
      </div>
      {cv ? (
        <ResumeChoice
          cvs={cvs}
          cv={cv}
          disabled={saving}
          choose={(value) => remember({ cv: value.key })}
        />
      ) : cvs.length ? (
        <label className="cvChoice">
          Выбранное резюме удалено. Выберите другое.
          <select
            className="currentCv"
            aria-label="Другое резюме"
            value=""
            onChange={(e) => remember({ cv: e.target.value })}
          >
            <option value="" disabled>
              Выберите резюме
            </option>
            {cvs.map((item) => (
              <option value={item.key} key={item.key}>
                {item.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p role="status">Нет сохранённых резюме. Создайте новое в профиле.</p>
      )}
      <label className="applyLetter">
        <span>
          Сопроводительное письмо <small>необязательно</small>
        </span>
        <textarea
          name="letter"
          maxLength={5000}
          value={draft.letter || ""}
          placeholder="Почему вам подходит эта вакансия?"
          disabled={saving}
          onChange={(e) => remember({ letter: e.target.value })}
        />
      </label>
      {!!draft.letter && !saving && (
        <small className="applyDraftNote">
          {stored
            ? "Письмо сохранено в этой вкладке."
            : "Черновик не сохранится, если закрыть форму."}
        </small>
      )}
      {online && (
        <p className="privacyLinkRow">
          Работодатель получит копию выбранного резюме и письмо. <PrivacyLink newTab />
        </p>
      )}
      {online && (
        <Consent
          key={job.revision || 0}
          j={job}
          cv={cv}
          disabled={saving || unavailable}
          describedBy={error ? errorId : undefined}
          confirmationHintId={confirmId}
        />
      )}
      <p className="workflowError" id={errorId} role="alert" aria-atomic="true">
        {error}
      </p>
      <p className={lost ? "workflowError" : "srOnly"} role="status" aria-atomic="true">
        {lost ? "Нет связи. Отправка станет доступна после подключения." :
          saving ? "Отправляем отклик…" : ""}
      </p>
      {unavailable && (
        <p role="status">
          {isClosed
            ? "Набор закрыт. Отправить отклик нельзя."
            : job.funnel.pause}
        </p>
      )}
      <button
        className="lime"
        disabled={unavailable || lost || !cv}
        aria-disabled={saving || undefined}
        type="submit"
      >
        {saving
          ? "Отправляем отклик…"
          : error && !unavailable
            ? "Повторить отправку"
            : "Откликнуться"}
      </button>
    </form>
  );
}
