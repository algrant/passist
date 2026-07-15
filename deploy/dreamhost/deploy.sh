#!/bin/sh
# deploy passist to a dreamhost-style host over ssh
#
#   deploy/dreamhost/deploy.sh user@server.dreamhost.com [site-dir]
#   e.g. deploy/dreamhost/deploy.sh algrant@pdx1-shared.dreamhost.com pass.algrant.ca
#
# builds the static spa, uploads it, installs the cgi backend and the
# .htaccess, and prepares the data dir (outside the web root)
set -e

HOST=$1
SITE=${2:-pass.algrant.ca}
if [ -z "$HOST" ]; then
	echo "usage: $0 user@host [site-dir]" >&2
	exit 1
fi

cd "$(dirname "$0")/../.."

echo "== building static site"
PASSIST_STATIC=1 npm run build

echo "== uploading to $HOST:~/$SITE"
ssh "$HOST" "mkdir -p ~/$SITE/cgi-bin ~/passist-sync-data && chmod 700 ~/passist-sync-data"
rsync -azvP --delete --exclude .htaccess --exclude cgi-bin build/ "$HOST:~/$SITE/"
rsync -az deploy/dreamhost/htaccess "$HOST:~/$SITE/.htaccess"
rsync -az deploy/dreamhost/sync.py "$HOST:~/$SITE/cgi-bin/sync.py"
ssh "$HOST" "chmod 755 ~/$SITE/cgi-bin/sync.py"

# echo "== smoke test"
# curl -sf -X POST -H 'content-type: application/json' \
# 	-d '{"action":"fetch","code":"smoke-test-code"}' "https://$SITE/api/sync" \
# 	&& echo "unexpected: smoke code exists" \
# 	|| echo "api answers (404 for an unknown code is correct)"

# echo "deployed: https://$SITE"
