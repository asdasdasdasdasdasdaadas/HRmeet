# HRmeet

Сервис поиска работы и подбора сотрудников. Соискатели ищут вакансии, создают резюме, скачивают PDF и отслеживают отклики. Работодатели публикуют вакансии, ведут переписку и организуют подбор. В админке доступны модерация, статистика, онлайн и управление рекламой.

React и Vite собирают сайт в `dist/`. Один процесс Node.js 24 обслуживает сайт, API и панель управления. Данные хранятся в SQLite на постоянном диске. Для полной версии нужен сервер с записью на диск и одним экземпляром приложения.

## Локальный запуск

Установите Node.js 24 и npm. В корне проекта выполните

```sh
npm ci
npm run build
npm run sandbox
```

Откройте [главную](http://127.0.0.1:3000/), [вход соискателя](http://127.0.0.1:3000/#/login) или [регистрацию работодателя](http://127.0.0.1:3000/#/register/employer). После изменения сайта повторите сборку. После изменения серверной части перезапустите процесс. Команда `npm run dev` запускает только интерфейс.

Новая тестовая база пустая. Для просмотра писем без внешней отправки запускайте `HR_TEST_MAIL_DIR=var/test-mail npm run sandbox`. Используйте вымышленные данные. Подробности о тестовых данных и серверных функциях есть в [SERVER.md](SERVER.md).

## Первый запуск на сервере

### Docker Compose и автоматический HTTPS

На VPS с [Docker Engine и плагином Compose](https://docs.docker.com/engine/install/ubuntu/) обратный прокси Caddy запускается вместе с HRmeet. Отдельная установка Caddy или Certbot не нужна.

1. Направьте DNS-запись A вашего домена на публичный IPv4 сервера. Укажите AAAA только при рабочем IPv6. Убедитесь, что DNS уже обновился.
2. Откройте входящие TCP-порты 80 и 443 в панели хостинга и на сервере. UDP 443 используется для HTTP/3. Если порты заняты другим веб-сервером, сначала согласуйте схему проксирования. Порт 3000 доступен только в сети Compose.
3. Скачайте проект и задайте адрес в настройках.

```sh
git clone https://github.com/asdasdasdasdasdasdaadas/HRmeet.git
cd HRmeet
cp .env.example .env
chmod 600 .env
nano .env
```

Замените `SITE_URL=https://jobs.example.org` на свой HTTPS-адрес без пути, порта и завершающего слеша. Этот адрес используют Caddy, сборка сайта и ссылки восстановления пароля. Для отправки писем заполните SMTP. Прокси получает только адрес сайта и внутренний адрес приложения.

```sh
docker compose config --quiet
docker compose build hrmeet
# Только для первого запуска с пустыми томами
docker compose run --rm --no-deps hrmeet node server/init-storage.mjs
docker compose up -d
docker compose ps
docker compose logs --tail=60 caddy
```

После готовности приложения Caddy [выпустит и будет продлевать сертификат](https://caddyserver.com/docs/automatic-https/). Вход по HTTP перенаправляется на HTTPS. Проверьте свой домен после выдачи сертификата.

```sh
curl -I http://jobs.example.org
curl -fsS https://jobs.example.org/api/ready
```

Ожидайте перенаправление на HTTPS и ответ `{"ready":true}`. Если сертификат не выдан, проверьте DNS, доступность портов снаружи и логи Caddy. При смене домена обновите DNS и SITE_URL, затем выполните `docker compose up -d --build`. После изменения только Caddyfile выполните `docker compose restart caddy`.

Тома `data` и `erasures` сохраняют базу и журнал удалений, `caddy_data` и `caddy_config` сохраняют сертификаты, приватные ключи и настройки прокси. Сохраняйте имя проекта Compose. Команда `docker compose down -v` удалит тома.

### Linux и systemd

Потребуются Node.js 24 в `/usr/bin/node`, отдельный системный пользователь `hrmeet` и проект в `/opt/hrmeet`. Файл [deploy/hrmeet.service](deploy/hrmeet.service) рассчитан на эти пути. В каталоге проекта выполните сборку под обычным пользователем.

```sh
npm ci --include=dev
SITE_URL=https://jobs.example.org npm run build
npm run test:deploy
sudo install -d -o hrmeet -g hrmeet -m 700 /var/lib/hrmeet
sudo install -m 600 .env.example /etc/hrmeet.env
sudoedit /etc/hrmeet.env
```

Подставьте один и тот же реальный домен при сборке и в настройках. При первом запуске с путями по умолчанию подготовьте хранилище и включите службу.

```sh
sudo -u hrmeet env DB_FILE=/var/lib/hrmeet/data/hrmeet.sqlite \
  HR_ERASURE_JOURNAL_DIR=/var/lib/hrmeet/erasures/journal \
  /usr/bin/node server/init-storage.mjs
sudo install -m 644 deploy/hrmeet.service /etc/systemd/system/hrmeet.service
sudo systemctl daemon-reload
sudo systemctl enable --now hrmeet
curl -fsS http://127.0.0.1:3000/api/ready
```

### HTTPS, почта и администрирование

- Для systemd установите Caddy отдельно, замените `{$SITE_URL}` в [Caddyfile](deploy/Caddyfile) своим HTTPS-адресом и добавьте блок в конфигурацию прокси. В Docker Compose файл уже подключён. Сохраняйте исходные Host и Origin. Исключите кеширование API. Публичный блок закрывает доступ к админке.
- Для восстановления пароля заполните `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` и `SMTP_FROM`. Проверьте получение письма для каждой роли. Без отправителя регистрация и вход работают, восстановление недоступно.
- Для админки задайте отдельный `ADMIN_URL`, ограничьте его сетью VPN и сохраните постоянный `ADMIN_KEY` из 32 случайных байт в hex. При запуске через Compose создайте администратора в личном терминале командой `docker compose exec hrmeet node server/staff.mjs add owner admin`. Пароль и второй фактор храните отдельно. В рабочем режиме первая публикация вакансии требует проверки компании.
- Настройки, права и процедуры описаны в [SERVER.md](SERVER.md). Телефонный вход и тестовая реклама по умолчанию отключены.

## Проверка перед открытием сайта

1. Проверьте `/api/health` и `/api/ready` через HTTPS. Готовый сервер отвечает на второй запрос JSON с полем `ready`, равным `true`.
2. Проверьте главную, `/rabota/`, `/rabotodatelyam/`, регистрацию, отправку письма и доступ в кабинет после перезапуска.
3. Убедитесь, что административная панель недоступна на основном домене. Настройте лимиты запросов на прокси и мониторинг ошибок почты.
4. Утвердите проекты документов в `Legal.jsx` и `Privacy.jsx`, реквизиты, размещение данных, сроки хранения и процедуру удаления. При изменении документов обновите редакцию в `legal.mjs`.
5. Проверьте восстановление резервной копии на отдельной машине.

## Обновление и резервные копии

Перед обновлением остановите запись, сохраните базу по [инструкции офлайн-копирования](QA-OFFLINE-RESTORE.md) и отдельно сохраните актуальный журнал удалений и ключ админки. При восстановлении применяйте действующий журнал. Повторная инициализация хранилища не требуется.

Для обновления выполните `git pull --ff-only` и `docker compose up -d --build`. Для systemd повторите установку зависимостей и сборку с прежним SITE_URL, затем выполните `sudo systemctl restart hrmeet`. Проверьте готовность и вход. Для отката используйте предыдущую проверенную версию, предварительно проверив совместимость базы.

## Тесты

После `npm ci` и `npm run build` выполните

```sh
npm run test:deploy
node tests/auth.mjs
node tests/email-ui.mjs
npm run test:recovery
npm run test:admin
```

Для браузерных проверок задайте `CHROMIUM_PATH` с путём к Chrome или Chromium. Для локальной проверки SMTP нужен OpenSSL. Тест рабочего запуска использует отдельную временную базу и проверяет перезапуск без потери данных.

## Структура

| Путь | Содержимое |
|---|---|
| `src.jsx`, `Home.jsx`, `CompanyOffice.jsx` | Приложение и кабинеты |
| `rabota/`, `rabotodatelyam/` | Посадочные страницы |
| `server/main.mjs` | HTTP-сервер, API и схема SQLite |
| `server/admin.mjs`, `server/staff.mjs` | Админка и управление сотрудниками |
| `server/recovery.mjs` | Письма и смена пароля |
| `deploy/`, `Dockerfile`, `compose.yaml` | Настройки запуска |
| `public/`, `brand/` | Ресурсы сайта и фирменный стиль |
| `tests/` | Проверки приложения |
