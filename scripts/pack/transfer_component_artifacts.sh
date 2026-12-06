#!/usr/bin/env bash
# Rehearse and publish the same immutable object keys from a signed release.
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "Usage: $0 <rehearse|upload|readback> <release-root>" >&2
  exit 2
fi
mode=$1
root=${2%/}
case "$mode" in
  rehearse) ;;
  upload|readback) : "${OSS_BUCKET:?OSS_BUCKET is required}" ;;
  *) echo "Expected rehearse, upload or readback" >&2; exit 2 ;;
esac
cd -- "$root"
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
# Materialize the plan so find errors cannot silently truncate the upload.
find artifacts ! -type d -print0 > "$scratch/plan"
if [[ ! -s "$scratch/plan" ]]; then
  echo "The component artifact plan is empty" >&2
  exit 1
fi

while IFS= read -r -d '' key; do
  if [[ ! -f "$key" || -L "$key" || ! -s "$key" ]]; then
    echo "Invalid component artifact: $key" >&2
    exit 1
  fi
  dest="$scratch/readback/$key"
  mkdir -p -- "$(dirname "$dest")"
  if [[ -e "$dest" ]]; then
    echo "Readback destination already used: $key" >&2
    exit 1
  fi
  case "$mode" in
    rehearse) cp --reflink=auto -- "$key" "$dest" ;;
    upload)
      uri="oss://$OSS_BUCKET/$key"
      if status=$(ossutil stat "$uri" </dev/null 2>&1); then
        ossutil cp "$uri" "$dest" </dev/null >/dev/null
      elif grep -Eqi 'StatusCode.?[:=]? ?404|NoSuchKey|ObjectNotExist' <<< "$status"; then
        ossutil cp "$key" "$uri" --acl public-read \
          --meta "x-oss-forbid-overwrite:true#Cache-Control:public, max-age=31536000, immutable" </dev/null
        continue
      else
        echo "$status" >&2
        exit 1
      fi
      ;;
    readback) ossutil cp "oss://$OSS_BUCKET/$key" "$dest" </dev/null >/dev/null ;;
  esac
  cmp -- "$key" "$dest"
  # Retain the occupied pathname but bound temporary space to one package.
  : > "$dest"
done < "$scratch/plan"
