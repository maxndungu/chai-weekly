#!/bin/bash
# Makes the year-end clip (42 s), square (1080) and story (1080x1920), as MP4s with the chosen music track.
#   tools/year_clip/make.sh 2026 <output folder> [music folder]
# Figures come from tools/year_review.py's data (run after the last sale of the year is final).
# Uses the first MP3 in the music folder (there is one chosen track). Needs python3, node + playwright, ffmpeg.
set -euo pipefail
year=$1; out=$2; music=${3:-}
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp "$here/stage.html" "$work/"; cp "$root/assets/lib/d3-7.9.0.min.js" "$work/d3.min.js"
(cd "$root" && printf 'window.DATA=' && python3 tools/year_clip/data.py "$year") > "$work/data.js"
mkdir -p "$out"
track=""; [ -n "$music" ] && track=$(ls "$music"/*.mp3 2>/dev/null | sort | head -1 || true)
for mode in square tall; do
  name=$([ $mode = square ] && echo square-1080 || echo story-1080x1920)
  dest="$out/chai-weekly-$year-in-review-$name.mp4"
  (cd "$root" && node "$root/tools/weekly_clip/render.js" "$work" $mode "$work/f-$mode")
  ffmpeg -v error -y -framerate 30 -i "$work/f-$mode/f%04d.png" -c:v libx264 -crf 18 -pix_fmt yuv420p -movflags +faststart "$work/silent-$mode.mp4"
  if [ -n "$track" ]; then
    d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$work/silent-$mode.mp4"); fo=$(python3 -c "print($d-3)")
    ffmpeg -v error -y -i "$work/silent-$mode.mp4" -i "$track" -filter_complex \
      "[1:a]silenceremove=start_periods=1:start_threshold=-35dB,afade=t=in:d=0.3,loudnorm=I=-16:TP=-1.5:LRA=11,apad,atrim=0:$d,asetpts=N/SR/TB,afade=t=out:st=$fo:d=3[a]" \
      -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -movflags +faststart "$dest"
  else
    cp "$work/silent-$mode.mp4" "$dest"
  fi
  echo "Saved $dest${track:+ (music: $(basename "$track"))}"
done
