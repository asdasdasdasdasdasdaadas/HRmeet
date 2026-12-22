#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -f .env && ! -L .env ]] || { echo 'Сначала установите HRmeet'; exit 1; }
[[ $# -ge 1 ]] || { echo 'Укажите публичный IP или off'; exit 1; }
unset ADMIN_IPS ADMIN_KEY ADMIN_URL
python3 - "$@" <<'PY'
import os, ipaddress, secrets, sys, tempfile
from pathlib import Path
ips = []
if sys.argv[1:] != ['off']:
    for raw in sys.argv[1:]:
        ip = ipaddress.ip_address(raw)
        if not ip.is_global or ip.is_multicast or '%' in raw:
            sys.exit('Требуется публичный IP компьютера, с которого открывается сайт')
        ips.append(str(ip))
path = Path('.env')
lines = path.read_text().splitlines()
def get(key):
    found = [s.split('=',1)[1].strip() for s in lines if s.startswith(key+'=')]
    if len(found)>1: sys.exit('Повторяющийся параметр '+key)
    return found[0] if found else ''
if get('ADMIN_URL'): sys.exit('Для доступа через основной домен оставьте ADMIN_URL пустым')
key = get('ADMIN_KEY')
if key and (len(key)!=64 or any(c not in 'abcdefABCDEF0123456789' for c in key)):
    sys.exit('Проверьте ADMIN_KEY. Существующий ключ не изменён.')
get('ADMIN_IPS')
lines = [line for line in lines if not line.startswith(('ADMIN_IPS=','ADMIN_KEY='))]
lines += ['ADMIN_IPS="'+' '.join(dict.fromkeys(ips))+'"','ADMIN_KEY='+(key or secrets.token_hex(32))]
with tempfile.NamedTemporaryFile('w',dir='.',delete=False) as tmp:
    tmp.write('\n'.join(lines)+'\n')
os.replace(tmp.name,path)
print('Разрешённые IP:', ' '.join(ips) or 'доступ закрыт')
PY
docker compose config --quiet
docker compose run --rm -T --no-deps caddy caddy validate --config /etc/caddy/Caddyfile
docker compose up -d --build --force-recreate --wait --wait-timeout 180
if [[ "$1" != off ]]; then
  admins=$(docker compose exec -T hrmeet node --input-type=module -e '
    import {DatabaseSync} from "node:sqlite";
    const db=new DatabaseSync(process.env.DB_FILE,{readOnly:true});
    console.log(db.prepare("SELECT count(*) AS n FROM staff WHERE active=1 AND role=?").get("admin").n)
  ')
  if [[ $admins == 0 ]]; then
    docker compose exec hrmeet node server/staff.mjs add owner admin
  else
    echo 'При наличии учётной записи используйте действующие пароль и TOTP.'
  fi
  echo 'Панель доступна по пути /admin/'
fi
