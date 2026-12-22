export const online = !!window.HR_SERVER;
export let remote = {};
let queue = Promise.resolve(),
  pending = 0,
  generation = 0,
  stopped = false;
let etag;
export async function api(path, body, conditional = false) {
  const res = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      ...(conditional && etag ? { "If-None-Match": etag } : {}),
      "Content-Type": "application/json",
      "X-HRmeet": "1",
    },
    body: body ? JSON.stringify({ ...body, uid: remote.uid }) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 304) return null;
  const data = await res.json().catch(() => null);
  if (!data)
    throw Object.assign(Error("Сервер не подтвердил операцию."), {
      status: res.ok ? undefined : res.status,
    });
  if (path === "state" && res.ok)
    Object.defineProperty(data, "etag", { value: res.headers.get("etag") });
  if (!res.ok)
    throw Object.assign(Error(data.error || "Ошибка сервера"), {
      status: res.status,
    });
  return data;
}
export function problem(error) {
  let box = document.getElementById("syncError");
  if (!box) {
    box = document.createElement("div");
    box.id = "syncError";
    box.role = "alert";
    const btn = document.createElement("button");
    btn.textContent = "Обновить страницу";
    btn.className = "lime";
    btn.onclick = () => location.reload();
    box.append(document.createElement("div"), btn);
    document.body.append(box);
  }
  box.firstChild.textContent =
    "Не удалось синхронизировать данные. " +
    (error instanceof TypeError || error.name === "TimeoutError"
      ? "Проверьте соединение и обновите страницу."
      : error.message);
}
export async function bootstrap() {
  generation++;
  remote = await api("state");
  etag = remote.etag;
  return remote;
}
export function send(path, body, { handled = false } = {}) {
  const uid = remote.uid;
  pending++;
  generation++;
  const task = queue
    .then(async () => {
      if ((!handled && stopped) || uid !== remote.uid)
        throw Error("Проверьте аккаунт и обновите страницу.");
      const payload = typeof body === "function" ? body(remote.db) : body;
      const message = path === "application" && payload.action === "message";
      const request = path === "profile" ? { ...payload, rev: remote.rev }
        : message ? { ...payload, operationId: payload.operationId || crypto.randomUUID() } : payload;
      let data;
      try {
        data = await api(path, request);
      } catch (error) {
        const disconnected = error instanceof TypeError || error.name === "TimeoutError";
        if (!message || !disconnected || uid !== remote.uid) throw error;
        data = await api(path, request);
      }
      if (path === "profile") {
        remote.rev = data.rev;
        remote.db = {
          ...payload.data,
          officeId: remote.db.officeId,
          ratings: remote.db.ratings,
        };
      }
      return data;
    })
    .finally(() => pending--);
  queue = task.catch((e) => {
    if (
      handled ||
      (["jobs", "application"].includes(path) &&
        [400, 409, 422].includes(e.status))
    )
      return;
    stopped = true;
    problem(e);
  });
  return task;
}
export const uncertainWrite = (e) =>
  e instanceof TypeError ||
  e.name === "TimeoutError" ||
  e.status >= 500 ||
  !e.status;

export function writeError(e) {
  if (e.status === 401) return "Сессия истекла. Войдите снова.";
  if (!navigator.onLine || e instanceof TypeError)
    return "Нет связи с сервером. Проверьте подключение и повторите.";
  if (e.name === "TimeoutError" || e.status >= 500)
    return "Сервер не подтвердил операцию. Попробуйте ещё раз.";
  return e.message;
}

export async function flush() {
  await queue;
  if (stopped) throw Error("Обновите страницу");
}
export function subscribe(callback) {
  let busy = false;
  async function sync() {
    if (busy || pending || stopped || document.hidden || !navigator.onLine)
      return;
    const start = generation;
    busy = true;
    try {
      const value = await api("state", undefined, true);
      if (!value || start !== generation || pending) return;
      etag = value.etag;
      if (value.uid !== remote.uid) {
        location.reload();
        return;
      }
      const profile = value.rev !== remote.rev;
      const changed =
        profile ||
        ["catalog", "listings", "threads", "views"].some(
          (k) => JSON.stringify(value[k]) !== JSON.stringify(remote[k]),
        );
      remote = value;
      if (changed) callback(profile);
    } catch {
      // Background reads retry on reconnect and at the next poll. Writes use problem().
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(sync, 3500);
  window.addEventListener("focus", sync);
  window.addEventListener("hrsync", sync);
  return () => {
    clearInterval(timer);
    window.removeEventListener("hrsync", sync);
    window.removeEventListener("focus", sync);
  };
}
if (online)
  window.addEventListener("beforeunload", (e) => {
    if (pending) {
      e.preventDefault();
      e.returnValue = true;
    }
  });
