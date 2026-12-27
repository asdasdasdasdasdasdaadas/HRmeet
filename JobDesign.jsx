import React, { useState } from "react";
import { FilePlus2, Undo2 } from "./Icons";
import "./job-design.css";

const palette = [
  "#d5fa43",
  "#ffcf32",
  "#ff936e",
  "#c5b6ff",
  "#99dcff",
  "#163d36",
];
const initial = { color: palette[0], headline: "", image: "", blocks: [] };
function ink(color) {
  const [r, g, b] = color
    .slice(1)
    .match(/../g)
    .map((hex) => parseInt(hex, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? "#101214" : "#fff";
}
export function JobDesign({ value, company, title }) {
  if (!value || !/^#[0-9a-f]{6}$/i.test(value.color)) return null;
  const img = value.image;
  return (
    <section
      className="jobDesign"
      aria-label="О вакансии от работодателя"
      style={{ "--brandTone": value.color, "--brandInk": ink(value.color) }}
    >
      <div className={value.wide ? "brandBanner wideCover" : "brandBanner"}>
        <div>
          <strong>{company}</strong>
          <div>{value.headline || title || "Название вакансии"}</div>
        </div>
        {img &&
          /^(data:image\/jpeg;base64,|\/vacancy-cover\/\d+\/\d+$)/.test(
            img,
          ) && <img src={img} alt="" />}
      </div>
      {value.blocks.map(
        (x, i) =>
          (x.title || x.body) && (
            <div key={i} className="designSection">
              {x.title && <h3>{x.title}</h3>}
              {x.type === "text" ? (
                <div className="designText">{x.body}</div>
              ) : (
                <ul
                  className={x.type === "cards" ? "designCards" : "designList"}
                >
                  {x.body
                    .split("\n")
                    .filter((s) => s.trim())
                    .map((s, k) => (
                      <li key={k}>{s}</li>
                    ))}
                </ul>
              )}
            </div>
          ),
      )}
    </section>
  );
}
async function compress(file) {
  if (
    !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
    file.size > 8000000
  )
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    for (const width of [1200, 900, 640]) {
      const ratio = Math.min(1, width / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = canvas.toDataURL("image/jpeg", 0.79);
      if (image.length <= 250000) return image;
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}
export function DesignEditor({
  value,
  change,
  company,
  title,
  loading,
  setLoading,
}) {
  const [error, err] = useState("");
  const [removed, remember] = useState(null);
  const fileRef = React.useRef(null);
  function removeBlock(index) {
    remember({ index, block: value.blocks[index] });
    set({ blocks: value.blocks.filter((_, k) => k !== index) });
  }
  function restoreBlock() {
    const blocks = value.blocks.slice();
    blocks.splice(removed.index, 0, removed.block);
    set({ blocks });
    remember(null);
  }
  const set = (patch) => {
    if (patch.blocks?.length === 6) remember(null);
    change({ ...value, ...patch });
  };
  function update(i, patch) {
    set({
      blocks: value.blocks.map((b, k) => (i === k ? { ...b, ...patch } : b)),
    });
  }
  function move(i, k) {
    const blocks = [...value.blocks];
    [blocks[i], blocks[k]] = [blocks[k], blocks[i]];
    set({ blocks });
  }
  return (
    <div className="designEditor">
      <div className="designModes">
        {["Обычная", "Фирменная"].map((s, i) => (
          <button
            type="button"
            key={s}
            aria-pressed={!!value === !!i}
            disabled={loading}
            onClick={() => {
              if (!!value !== !!i) change(i ? initial : null);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {!value ? (
        <small>
          В фирменной вакансии можно добавить фото, цвет компании и блоки с
          преимуществами.
        </small>
      ) : (
        <>
          <fieldset disabled={loading}>
            <label>
              Заголовок на обложке
              <input
                value={value.headline}
                maxLength={120}
                placeholder="Например, Собираем команду в Казани"
                onChange={(e) => set({ headline: e.target.value })}
              />
            </label>
            <div className="brandSwatches">
              {palette.map((c) => (
                <button
                  key={c}
                  aria-label={"Цвет " + c}
                  type="button"
                  style={{ background: c, color: ink(c) }}
                  aria-pressed={value.color === c}
                  onClick={() => set({ color: c })}
                >
                  {value.color === c ? "✓" : ""}
                </button>
              ))}
              <input
                aria-label="Свой цвет"
                type="color"
                value={value.color}
                onChange={(e) => set({ color: e.target.value })}
              />
            </div>
            <div className="coverPicker">
              <button
                type="button"
                className="soft"
                onClick={() => fileRef.current.click()}
              >
                <FilePlus2 size={20} />
                {value.image ? "Заменить обложку" : "Добавить обложку"}
              </button>
              <small>JPG, PNG или WebP до 8 МБ</small>
              <input
                hidden
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={async (e) => {
                  const file = e.target.files[0];
                  e.target.value = "";
                  if (!file) return;
                  err("");
                  setLoading(true);
                  try {
                    set({ image: await compress(file) });
                  } catch {
                    err("Выберите JPG, PNG или WebP до 8 МБ.");
                  } finally {
                    setLoading(false);
                  }
                }}
              />
            </div>
            {loading && <small role="status">Подготавливаем фото…</small>}
            {error && <small role="alert">{error}</small>}
            {value.image && (
              <div className="designModes">
                <button
                  type="button"
                  aria-pressed={!value.wide}
                  onClick={() => set({ wide: false })}
                >
                  Фото сбоку
                </button>
                <button
                  type="button"
                  aria-pressed={!!value.wide}
                  onClick={() => set({ wide: true })}
                >
                  Во всю ширину
                </button>
              </div>
            )}
            {value.image && (
              <button
                type="button"
                onClick={() => {
                  err("");
                  set({ image: "", wide: false });
                }}
              >
                Убрать фото
              </button>
            )}
            {value.blocks.map((b, i) => (
              <div className="blockEdit" key={i}>
                <div>
                  <strong>Блок {i + 1}</strong>
                  <button
                    type="button"
                    disabled={!i}
                    aria-label="Поднять блок"
                    onClick={() => move(i, i - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={i === value.blocks.length - 1}
                    aria-label="Опустить блок"
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button type="button" onClick={() => removeBlock(i)}>
                    Удалить
                  </button>
                </div>
                <select
                  aria-label="Вид блока"
                  value={b.type}
                  onChange={(e) => update(i, { type: e.target.value })}
                >
                  <option value="cards">Карточки преимуществ</option>
                  <option value="list">Список</option>
                  <option value="text">Абзац</option>
                </select>
                <input
                  aria-label="Заголовок блока"
                  maxLength={100}
                  placeholder="Заголовок блока"
                  value={b.title}
                  onChange={(e) => update(i, { title: e.target.value })}
                />
                <textarea
                  aria-label="Содержание блока"
                  maxLength={1800}
                  placeholder={
                    b.type === "text"
                      ? "Текст блока"
                      : "Каждый пункт с новой строки"
                  }
                  value={b.body}
                  onChange={(e) => update(i, { body: e.target.value })}
                />
              </div>
            ))}
            {removed && value.blocks.length < 6 && (
              <div className="restoreDesign" role="status">
                <span>Блок {removed.index + 1} удалён</span>
                <button type="button" onClick={restoreBlock}>
                  <Undo2 size={17} />
                  Вернуть
                </button>
              </div>
            )}
            {value.blocks.length < 6 && (
              <button
                className="soft"
                type="button"
                onClick={() =>
                  set({
                    blocks: [
                      ...value.blocks,
                      {
                        title: "",
                        body: "",
                        type: value.blocks.length ? "list" : "cards",
                      },
                    ],
                  })
                }
              >
                + Добавить блок
              </button>
            )}
          </fieldset>
          <small>Так увидят соискатели</small>
          <JobDesign value={value} company={company} title={title} />
        </>
      )}
    </div>
  );
}
