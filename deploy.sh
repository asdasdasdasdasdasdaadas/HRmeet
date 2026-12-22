#!/usr/bin/env bash
# Run on the target VPS. The final call reads no stdin so piping the script is safe.
set -euo pipefail

fail() { printf 'HRmeet: %s\n' "$*" >&2; exit 1; }

normalize_domain() {
  local name label LC_ALL=C
  name=$(printf '%s' "$1" | LC_ALL=C tr 'A-Z' 'a-z')
  [[ "$1" != *$'\n'* ]] || fail "Некорректный домен"
  [[ ${#name} -le 253 && "$name" != .* && "$name" == *.* && "$name" != *. && "$name" != *..* &&
     "$name" != *[!a-z0-9.-]* && "${name##*.}" == *[a-z]* ]] ||
    fail "Укажите только домен, например jobs.example.org. Для кириллицы используйте Punycode."
  local IFS=.
  for label in $name; do
    [[ -n "$label" && ${#label} -le 63 && "$label" != -* && "$label" != *- ]] ||
      fail "Некорректное имя домена"
  done
  printf '%s' "$name"
}

prepare_host() {
  local ID='' VERSION_CODENAME='' repo
  [[ -r /etc/os-release ]] || fail "Нужна Ubuntu или Debian с systemd"
  . /etc/os-release
  [[ "$ID" == ubuntu || "$ID" == debian ]] || fail "Нужна Ubuntu или Debian"
  [[ -n "$VERSION_CODENAME" && -d /run/systemd/system ]] || fail "Нужен сервер с systemd"
  export DEBIAN_FRONTEND=noninteractive
  if ! command -v git >/dev/null || ! command -v ss >/dev/null || ! command -v docker >/dev/null; then
    apt-get update
    apt-get install -y --no-remove ca-certificates curl git iproute2
  fi
  if ! command -v docker >/dev/null; then
    repo="https://download.docker.com/linux/$ID"
    install -d -m 0755 /etc/apt/keyrings
    curl -fsSL "$repo/gpg" -o /etc/apt/keyrings/hrmeet-docker.asc
    chmod 0644 /etc/apt/keyrings/hrmeet-docker.asc
    cat >/etc/apt/sources.list.d/hrmeet-docker.sources <<SOURCES
Types: deb
URIs: $repo
Suites: $VERSION_CODENAME
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/hrmeet-docker.asc
SOURCES
    apt-get update
    apt-get install -y --no-remove docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    systemctl enable --now docker
  fi
  docker info >/dev/null || fail "Запустите службу Docker и повторите команду"
  if ! docker compose version >/dev/null 2>&1 || ! docker buildx version >/dev/null 2>&1; then
    apt-get update
    if apt-cache show docker-compose-plugin >/dev/null 2>&1; then
      apt-get install -y --no-remove docker-compose-plugin docker-buildx-plugin
    else
      apt-get install -y --no-remove docker-compose-v2 docker-buildx
    fi
  fi
  docker compose version
}

configure_site() {
  if [[ -e .env || -L .env ]]; then
    [[ -f .env && ! -L .env ]] || fail "Проверьте файл .env"
    [[ "$(grep '^SITE_URL=' .env)" == "SITE_URL=https://$1" ]] ||
      fail "В .env указан другой SITE_URL. Проверьте домен перед обновлением."
  else
    (umask 077; sed "s|^SITE_URL=.*|SITE_URL=https://$1|" .env.example > .env)
  fi
  chmod 600 .env
}

main() {
  [[ $# == 1 ]] || fail "Использование: sudo bash deploy.sh jobs.example.org"
  local domain repo=https://github.com/asdasdasdasdasdasdaadas/HRmeet.git root=/opt/hrmeet
  domain=$(normalize_domain "$1")
  [[ $EUID == 0 ]] || fail "Запустите установку через sudo"
  umask 022
  cd /
  unset SITE_URL COMPOSE_FILE COMPOSE_PROJECT_NAME DOCKER_HOST DOCKER_CONTEXT
  exec 9>/run/hrmeet-deploy.lock
  flock -n 9 || fail "Установка уже запущена"
  prepare_host
  if [[ -d "$root/.git" && ! -L "$root" ]]; then
    cd "$root"
    [[ "$(git remote get-url origin)" == "$repo" && "$(git branch --show-current)" == main ]] ||
      fail "В /opt/hrmeet другой репозиторий или ветка"
    [[ -z "$(git status --porcelain --untracked-files=no)" ]] ||
      fail "В /opt/hrmeet есть локальные правки. Сохраните их перед обновлением."
    configure_site "$domain"
    git pull --ff-only origin main
  else
    [[ ! -e "$root" && ! -L "$root" ]] || fail "Каталог /opt/hrmeet уже занят"
    git clone --branch main --single-branch "$repo" "$root"
    cd "$root"
    configure_site "$domain"
  fi
  export SITE_URL="https://$domain"
  docker compose config --quiet
  if [[ -z "$(docker compose ps -q caddy)" ]] && [[ -n "$(ss -Hltn 'sport = :80 or sport = :443')" ]]; then
    fail "TCP-порт 80 или 443 уже занят. Работающий веб-сервер оставлен без изменений."
  fi
  docker compose pull caddy
  docker compose run -T --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
  docker compose build hrmeet
  local mode=--ensure
  if [[ -f .git/hrmeet-initialized ]]; then mode=--existing; fi
  docker compose run -T --rm --no-deps hrmeet node server/init-storage.mjs "$mode"
  docker compose up -d --wait --wait-timeout 180
  touch .git/hrmeet-initialized
  printf 'Проверяем HTTPS для %s\n' "$domain"
  local deadline=$((SECONDS + 120))
  while (( SECONDS < deadline )); do
    if curl -fs --max-time 5 --resolve "$domain:443:127.0.0.1" "$SITE_URL/api/ready" | grep -q '"ready":true'; then
      printf 'HRmeet готов: %s\n' "$SITE_URL"
      return 0
    fi
    sleep 4
  done
  docker compose logs --tail=20 caddy >&2
  fail "HTTPS пока недоступен. Проверьте записи A и AAAA и доступность TCP 80 и 443. Caddy продолжит попытки."
}

main "$@" </dev/null
