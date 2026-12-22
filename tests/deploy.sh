#!/usr/bin/env bash
set -euo pipefail
project=$(cd "$(dirname "$0")/.." && pwd)
bash -n "$project/deploy.sh"
testdir=$(mktemp -d)
trap 'rm -rf "$testdir"' EXIT
# Exercise only the input and config functions. Never install host packages in tests.
sed '/^main "\$@"/,$d' "$project/deploy.sh" > "$testdir/functions.sh"
source "$testdir/functions.sh"
cd "$testdir"
for domain in '' 'local' '.host.test' 'a..b' '-a.test' 'a-.test' 'https://bad.test' 'host:80' '127.0.0.1' 'x.test/abc' 'a b.test' '$HOME.test' 'a.test&b' $'a.test\n'; do
  if (normalize_domain "$domain") 2>/dev/null; then echo "Accepted invalid domain: $domain"; exit 1; fi
done
[[ "$(normalize_domain Jobs.Example.org)" == jobs.example.org ]]
cp "$project/.env.example" .
configure_site jobs.example.org
grep -Fxq SITE_URL=https://jobs.example.org .env
echo '# Saved configuration' >>.env
cp .env original
configure_site jobs.example.org
if (configure_site other.example.org) 2>/dev/null; then exit 1; fi
cmp original .env
echo 'Domain validation and repeat configuration OK'
