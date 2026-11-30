#!/bin/sh
# Renders the PNG icons and favicon.ico from the SVG sources.
# Needs rsvg-convert (librsvg) and ImageMagick 7 (magick).
set -eu
cd "$(dirname "$0")/.."
pub=public
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

rsvg-convert -w 192 -h 192 "$pub/icon.svg" -o "$pub/icon-192.png"
rsvg-convert -w 512 -h 512 "$pub/icon.svg" -o "$pub/icon-512.png"
rsvg-convert -w 512 -h 512 scripts/icon-full.svg -o "$pub/icon-maskable-512.png"
rsvg-convert -w 180 -h 180 scripts/icon-full.svg -o "$pub/apple-touch-icon.png"

# favicon.ico: classic BMP entries for 16/32/48 (read by every client, e.g. KeePassXC).
for s in 16 32 48; do
  rsvg-convert -w $s -h $s "$pub/icon.svg" -o "$tmp/$s.png"
done
magick "$tmp/16.png" "$tmp/32.png" "$tmp/48.png" -define icon:format=bmp "$pub/favicon.ico"

# Opaque PNGs need no alpha channel (smaller, and iOS shows transparency as black).
magick "$pub/apple-touch-icon.png" -background '#c62828' -alpha remove -alpha off "$pub/apple-touch-icon.png"
magick "$pub/icon-maskable-512.png" -background '#c62828' -alpha remove -alpha off "$pub/icon-maskable-512.png"
echo "Icons written to $pub/"
