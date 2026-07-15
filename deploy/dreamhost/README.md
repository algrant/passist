# Deploying passist to Dreamhost (static site + python cgi sync)

The frontend is a static build; the only server piece is `sync.py`, a
dependency-free python cgi script backing the optional saved-patterns
sync (`POST /api/sync`). List *sharing* needs no server at all — shared
lists travel inside the `/list#...` url fragment.

## 1. build the static frontend

    PASSIST_STATIC=1 npm run build

and upload the contents of `build/` into the domain's web root
(e.g. `~/pass.algrant.ca/`).

## 2. install the cgi script

    mkdir -p ~/pass.algrant.ca/cgi-bin
    cp deploy/dreamhost/sync.py ~/pass.algrant.ca/cgi-bin/
    chmod 755 ~/pass.algrant.ca/cgi-bin/sync.py

Account data goes to `~/passist-sync-data` (change via the
`PASSIST_SYNC_DIR` env var or by editing `DATA_DIR`); it must be
*outside* the web root.

## 3. .htaccess in the web root

Upload `deploy/dreamhost/htaccess` as `~/pass.algrant.ca/.htaccess`
(it wires the api rewrite, cgi handler and spa fallback).

## one command instead of 1-3

    deploy/dreamhost/deploy.sh user@server.dreamhost.com pass.algrant.ca

builds, uploads, installs the cgi script and .htaccess, prepares the
data dir and smoke tests the api.

## notes

- abuse surface is intentionally tiny: no email, no accounts with
  identity, nothing public or browsable. the script enforces per-ip
  rate limits (20 creates/day, 120 fetches and 240 saves per 10
  minutes) and a 200kb size cap, and stores only sha256 hashes of the
  sync codes as filenames.
- local development: `npm run dev` proxies `/api/sync` to a local cgi
  runner, see `deploy/dreamhost/serve-cgi.py`:

      PASSIST_SYNC_DIR=/tmp/passist-sync python3 deploy/dreamhost/serve-cgi.py

- accounts are single json snapshots; deleting one is `rm` on the
  file. a yearly `find ~/passist-sync-data -mtime +365 -delete` cron
  keeps abandoned blobs from accumulating.
- every save rotates the old snapshot to `<hash>.json.prev`, so one
  bad push (say, someone deleting all their lists and syncing) is
  always undoable: find the file with
  `printf 'their-sync-code' | shasum -a 256`, then
  `mv <hash>.json.prev <hash>.json`.

## wishes

The ✨ wish button posts anonymous feedback; each wish lands as one
json line in `~/passist-sync-data/wishes.jsonl`:

    {"at": "2026-07-14T18:00:00Z", "page": "/feed?feeder=777", "message": "I wish ..."}

No ip, account or browser info is stored with a wish (rate limiting
uses separate hashed counters that expire on their own). Reading and
triaging is plain unix:

    jq -r '[.at, .page, .message] | @tsv' wishes.jsonl   # read
    tail -n +6 wishes.jsonl > tmp && mv tmp wishes.jsonl # drop handled

Suggested habit: move handled lines into a `wishes-done.jsonl` so the
inbox stays short. Guards: 1000 chars per wish, 20 wishes per ip per
day, and the box stops accepting at 5 mb so it can never fill the
disk. If wishes ever need structure (status, replies), that's the
point to move them into the app - not before.

## if something 500s

- check the domain has **Passenger disabled** in the dreamhost panel
  (passenger intercepts requests before .htaccess cgi rules run)
- `Options +ExecCGI` can be refused on some configs; if the error log
  says so, delete that line (dreamhost usually has cgi enabled already)
- the script must be executable (`chmod 755 cgi-bin/sync.py`) and owned
  by your user; dreamhost runs cgi as you via suexec
- first aid: `ssh` in and run it by hand:
  `echo '{"action":"fetch","code":"a-b-c"}' | REQUEST_METHOD=POST CONTENT_LENGTH=32 ./sync.py`
