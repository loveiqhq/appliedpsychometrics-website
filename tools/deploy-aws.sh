#!/usr/bin/env bash
# Puts public/ live on AWS (since 6 Dec 2026; Vercel before): uploads every file to the site's S3
# bucket with the Content-Type and Cache-Control Vercel served, removes files that left public/,
# then clears CloudFront's copies and waits until they are gone. Run by .github/workflows/deploy.yml.
# Env: BUCKET, DISTRIBUTION_ID, and AWS credentials (the workflow signs in through GitHub OIDC).
# The CDN, headers and redirects are in loveiq's infra/lib/sites-stack.ts, copied from vercel.json.
set -euo pipefail
: "${BUCKET:?}" "${DISTRIBUTION_ID:?}"
cd "$(dirname "$0")/../public"

type_of() {
  case "${1##*.}" in
    html) echo "text/html; charset=utf-8" ;;
    css) echo "text/css; charset=utf-8" ;;
    js | mjs) echo "application/javascript; charset=utf-8" ;;
    txt) echo "text/plain; charset=utf-8" ;;
    xml) echo "application/xml" ;;
    json) echo "application/json" ;;
    webmanifest) echo "application/manifest+json" ;;
    svg) echo "image/svg+xml" ;;
    png) echo "image/png" ;;
    jpg | jpeg) echo "image/jpeg" ;;
    gif) echo "image/gif" ;;
    webp) echo "image/webp" ;;
    avif) echo "image/avif" ;;
    ico) echo "image/vnd.microsoft.icon" ;;
    woff2) echo "font/woff2" ;;
    woff) echo "font/woff" ;;
    ttf) echo "font/ttf" ;;
    otf) echo "font/otf" ;;
    mp4) echo "video/mp4" ;;
    webm) echo "video/webm" ;;
    pdf) echo "application/pdf" ;;
    *) echo "application/octet-stream" ;;
  esac
}
# vercel.json: fonts are immutable; everything else is checked again on every visit.
cache_of() {
  case "$1" in
    fonts/*) echo "public, max-age=31536000, immutable" ;;
    *) echo "public, max-age=0, must-revalidate" ;;
  esac
}

files=()
while IFS= read -r f; do files+=("$f"); done < <(find . -type f ! -name '.DS_Store' | sed 's#^\./##' | sort)
for f in "${files[@]}"; do
  aws s3 cp "$f" "s3://$BUCKET/$f" --content-type "$(type_of "$f")" \
    --cache-control "$(cache_of "$f")" --only-show-errors
done

removed=0
while IFS= read -r key; do
  [[ -z $key || $key == None ]] && continue
  [[ $key == review-*/* ]] && continue # drafts put on the staging copy by hand, for their reviewer
  if ! printf '%s\n' "${files[@]}" | grep -qxF -- "$key"; then
    aws s3 rm "s3://$BUCKET/$key" --only-show-errors
    removed=$((removed + 1))
  fi
done < <(aws s3api list-objects-v2 --bucket "$BUCKET" --query 'Contents[].Key' --output text | tr '\t' '\n')

id=$(aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths '/*' \
  --query Invalidation.Id --output text)
aws cloudfront wait invalidation-completed --distribution-id "$DISTRIBUTION_ID" --id "$id"
echo "Uploaded ${#files[@]} files, removed $removed, cleared CloudFront ($id)."
