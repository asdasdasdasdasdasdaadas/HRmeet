import { evidence } from "./fairness";
import React, { useState } from "react";
import { contracts, selectionTerms, tests } from "./data";

export function Conditions({ draft, salaryError }) {
  const [test, setTest] = useState(draft.test ? selectionTerms(draft.test) : "");
  return (
    <>
      <div className="payRange">
        <label>
          От, ₽ на руки
          <input
            required
            type="number"
            min="1"
            step="1"
            name="min"
            defaultValue={draft.min}
            placeholder="90 000"
            onChange={(e) =>
              (e.target.form.elements.max.min = e.target.value || 1)
            }
          />
        </label>
        <label>
          До, ₽ на руки
          <input
            required
            type="number"
            min={draft.min || 1}
            name="max"
            defaultValue={draft.max}
            placeholder="120 000"
          />
        </label>
      </div>
      {salaryError}
      {draft.salary && (
        <small>
          Ранее указано — {draft.salary}. Перенесите сумму в поля выше.
        </small>
      )}
      <label>
        Оформление
        <select name="contract" defaultValue={draft.contract || ""} required>
          <option disabled value="">
            Выберите договор
          </option>
          {contracts.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Формат отбора
        <select
          name="test"
          value={test}
          onChange={(e) => setTest(e.target.value)}
          required
        >
          <option disabled value="">
            Выберите условие
          </option>
          {tests.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <small>
        Доход за месяц после налогов. Если сумма фиксированная, укажите её в
        обоих полях.
      </small>
      <label className="pledge">
        <input type="checkbox" required name="active" />
        Набор открыт. Я представляю компанию и подтверждаю условия вакансии.
      </label>
    </>
  );
}
export function FeedbackDecision({
  rejectOnly = false,
  send,
  draft = {},
  remember,
  name,
  job,
  terms,
  checkExplanation,
}) {
  draft = draft || {};
  const [reject, set] = useState(rejectOnly || !!draft.reject);
  const [error, warn] = useState("");
  const [preview, show] = useState(null);
  const prompts = {
    "Опыт работы":
      "Какие задачи требуются на этой позиции и какого опыта вы не увидели в резюме?",
    "Профессиональные навыки":
      "Какой навык важен для работы и что осталось неподтверждённым?",
    "Сведения в резюме": "Каких данных или примеров не хватило для решения?",
    "График или формат работы":
      "Какие условия вакансии расходятся с пожеланиями кандидата?",
    "Условия оплаты":
      "Какой бюджет у команды и как он соотносится с ожиданиями?",
    "Выбрали другого кандидата":
      "Какой опыт оказался решающим? Не раскрывайте чужие данные.",
    "Другая причина": "Какой конкретный факт повлиял на решение?",
  };
  if (preview)
    return (
      <div className="decisionForm rejectionPreview">
        <strong>Так увидит кандидат</strong>
        <small>
          {name} · {job.title} · {job.company}
        </small>
        <div className="rejectionNote">
          <small>Почему отказали</small>
          <strong>{preview.reason}</strong>
          {preview.criterion && <small>В вакансии · {preview.criterion}</small>}
          <p>{preview.explanation}</p>
          {preview.recommendation && (
            <>
              <strong>Рекомендация</strong>
              <p>{preview.recommendation}</p>
            </>
          )}
        </div>
        <small>
          Сообщение появится в откликах и чате. Внутренние заметки и оценки
          останутся у команды.
        </small>
        <button className="lime" onClick={() => send(preview)}>
          Отправить отказ с пояснением
        </button>
        <button className="soft" onClick={() => show(null)}>
          Изменить ответ
        </button>
      </div>
    );
  return (
    <form
      className="decisionForm"
      onChange={(e) =>
        remember({
          ...draft,
          [e.target.name === "note"
            ? reject
              ? "rejectText"
              : "inviteText"
            : e.target.name]: e.target.value,
        })
      }
      onSubmit={(e) => {
        e.preventDefault();
        const { note, reason, meeting, place } = e.currentTarget.elements;
        const message = note.value.trim();
        if (!message || (reject && message.length < 20))
          return warn(
            reject
              ? "Объясните решение кандидату хотя бы в 20 символах."
              : "Укажите следующий шаг.",
          );
        const at = meeting?.value ? new Date(meeting.value).getTime() : null;
        if (place?.value.trim() && !at)
          return warn(
            "Укажите дату встречи или перенесите место в текст приглашения.",
          );
        if (at && (at <= Date.now() || !place.value.trim()))
          return warn("Выберите будущее время и укажите место или ссылку.");
        if (reject) {
          const issue = checkExplanation(message);
          if (issue) return warn(issue);
          const criterion = evidence(reason.value, terms);
          const recommendation =
            e.currentTarget.elements.recommendation.value.trim();
          if (
            message.split(/\s+/).length < 4 ||
            /^(к сожалению,? )?(вы нам не подходите|мы выбрали другого кандидата|спасибо за отклик|не подошли)[.! ]*$/i.test(
              message,
            )
          )
            return warn("Добавьте конкретную причину, связанную с вакансией.");
          show({
            status: "Отказ",
            reason: reason.value,
            explanation: message,
            criterion,
            recommendation,
            note:
              "Отказ · " +
              reason.value +
              (criterion ? "\nВ вакансии — " + criterion : "") +
              "\n" +
              message +
              (recommendation ? "\n\nРекомендация\n" + recommendation : ""),
          });
          return;
        }
        send({
          status: "Приглашение",
          meeting: at,
          place: at ? place.value.trim() : null,
          note: at
            ? message +
              " · " +
              new Date(at).toLocaleString("ru-RU") +
              " · " +
              place.value.trim()
            : message,
        });
      }}
    >
      <div className="actions">
        {["Приглашение", "Отказ"].map((v, i) => (
          <button
            type="button"
            className={reject === !!i ? "lime" : "soft"}
            key={v}
            disabled={rejectOnly && !i}
            aria-pressed={reject === !!i}
            onClick={() => {
              set(!!i);
              remember({ ...draft, reject: !!i });
              warn("");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      {reject && (
        <label>
          Причина отказа
          <select name="reason" required defaultValue={draft.reason || ""}>
            <option disabled value="">
              Выберите причину
            </option>
            {Object.keys(prompts).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      )}
      {reject && draft.reason && (
        <div className="listedTerms">
          В вакансии · {evidence(draft.reason, terms)}
        </div>
      )}
      {reject && (
        <small>
          {prompts[draft.reason] ||
            "Укажите причину, связанную с работой. Если чего-то нет в резюме, не утверждайте, что у человека нет этого навыка."}
        </small>
      )}
      <label>
        {reject ? "Что повлияло на решение?" : "Следующий шаг"}
        <textarea
          key={String(reject)}
          defaultValue={(reject ? draft.rejectText : draft.inviteText) || ""}
          name="note"
          maxLength={1500}
          required
          onChange={() => warn("")}
          placeholder={
            reject
              ? "Например, для этой роли нужен опыт ведения проектов с командой от 10 человек."
              : "Укажите время и формат встречи"
          }
        />
      </label>
      {reject && (
        <label>
          Рекомендация кандидату (необязательно)
          <textarea
            name="recommendation"
            defaultValue={draft.recommendation || ""}
            maxLength={700}
            placeholder="Что можно уточнить в резюме или показать в портфолио?"
          />
        </label>
      )}
      {!reject && (
        <>
          <label>
            Дата и время встречи (необязательно, местное время)
            <input
              type="datetime-local"
              name="meeting"
              defaultValue={draft.meeting || ""}
            />
          </label>
          <label>
            Место или ссылка на встречу
            <input
              name="place"
              defaultValue={draft.place || ""}
              placeholder="Например, офис на Тверской"
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="lime">
        {reject ? "Проверить ответ" : "Пригласить"}
      </button>
    </form>
  );
}
export function Report({ save }) {
  return (
    <form
      className="decisionForm"
      onSubmit={(e) => {
        e.preventDefault();
        save(e.currentTarget.elements.issue.value);
      }}
    >
      <label>
        Что не так с вакансией?
        <select name="issue" required defaultValue="">
          <option disabled value="">
            Выберите причину
          </option>
          {[
            "Вакансия вымышленная",
            "Набор уже закрыт",
            "Просят перевести деньги",
            "Условия не совпадают",
            "Просьба выполнить работу вне описанных условий",
            "Автоматический отказ",
            "Другое",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <p>
        Вакансия исчезнет из вашего поиска.{" "}
        {window.HR_SERVER
          ? "Причина сохранится на сервере."
          : "В деморежиме причина видна только в этом браузере в кабинете демоработодателя. Реальной модерации нет."}
      </p>
      <button className="lime">Отметить и скрыть</button>
    </form>
  );
}
