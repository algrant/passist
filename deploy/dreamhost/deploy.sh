#!/bin/sh
# deploy passist to a dreamhost-style host over ssh
#
#   deploy/dreamhost/deploy.sh <ssh-host> [site-dir]
#   e.g. deploy/dreamhost/deploy.sh dev.algrant.ca pass.algrant.ca
#
# NOTE: <ssh-host> is the machine you ssh into (your shell server /
# ~/.ssh/config alias) - NOT the site's domain, which often points at
# a web frontend that silently swallows ssh connections.
#
# builds the static spa, uploads it, installs the cgi backend and the
# .htaccess, and prepares the data dir (outside the web root)
set -e

HOST=$1
SITE=${2:-pass.algrant.ca}
if [ -z "$HOST" ]; then
	echo "usage: $0 ssh-host [site-dir]" >&2
	exit 1
fi

# fail fast and loud instead of hanging on a wrong host or missing key
SSH="ssh -o BatchMode=yes -o ConnectTimeout=10"

cd "$(dirname "$0")/../.."

echo "== checking ssh to $HOST"
$SSH "$HOST" 'echo "connected as $(whoami)@$(hostname)"' || {
	echo "cannot reach $HOST non-interactively - is it the ssh server (not the site domain)?" >&2
	exit 1
}

echo "== building static site"
PASSIST_STATIC=1 npm run build

echo "== uploading to $HOST:~/$SITE"
$SSH "$HOST" "mkdir -p ~/$SITE/cgi-bin ~/passist-sync-data && chmod 700 ~/passist-sync-data"
rsync -azvP --timeout=60 -e "$SSH" --delete --exclude .htaccess --exclude cgi-bin build/ "$HOST:~/$SITE/"
rsync -az --timeout=60 -e "$SSH" deploy/dreamhost/htaccess "$HOST:~/$SITE/.htaccess"
rsync -az --timeout=60 -e "$SSH" deploy/dreamhost/sync.py "$HOST:~/$SITE/cgi-bin/sync.py"
$SSH "$HOST" "chmod 755 ~/$SITE/cgi-bin/sync.py"

# echo "== smoke test"
# curl -sf -X POST -H 'content-type: application/json' \
# 	-d '{"action":"fetch","code":"smoke-test-code"}' "https://$SITE/api/sync" \
# 	&& echo "unexpected: smoke code exists" \
# 	|| echo "api answers (404 for an unknown code is correct)"

# echo "deployed: https://$SITE"
