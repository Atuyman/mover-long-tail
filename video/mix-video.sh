#!/usr/bin/env bash
# Mover demo audio mix + final encode.
# Usage: bash mix-video.sh <raw.webm> <beats.json> <out.mp4>
# Reads segment delays from beats.json, builds narration timeline, mixes with
# Soft Piano bed (looped, low), loudnorms narration to -16 LUFS, encodes
# 1280x720 H.264 + AAC. Video trimmed/padded to narration end + 1.5s tail.
set -euo pipefail
RAW="$1"; BEATS="$2"; OUT="$3"
VIDEODIR="$(dirname "$RAW")"
cd "$VIDEODIR"

# --- narration segment delays (ms) from beats.json -------------------------
# Delays tuned to take-2 beats (video t ≈ beat t + ~0.4s):
# seg1: title card. seg2: TWO result shown + 0.5s.
# seg3: 54.0s (back from GeckoTerminal / re-explain loading).
# seg4: 84.0s (scroll-top + wSOL paste). seg5: 108.5s (architecture card).
read -r D1 D2 D3 D4 D5 <<< "$(python3 - "$BEATS" <<'EOF'
import json, sys
b = {x["name"]: x["t"] for x in json.load(open(sys.argv[1]))["beats"]}
def at(name, default):
    return b.get(name, default)
print(
  1000,
  int((at("explain TWO result shown", 19) + 0.5) * 1000),
  54000,
  84000,
  108500,
)
EOF
)"
echo "delays ms: seg1=$D1 seg2=$D2 seg3=$D3 seg4=$D4 seg5=$D5"

# --- narration durations ----------------------------------------------------
N1=$(ffprobe -v error -show_entries format=duration -of csv=p=0 seg1.mp3)
N2=$(ffprobe -v error -show_entries format=duration -of csv=p=0 seg2.mp3)
N3=$(ffprobe -v error -show_entries format=duration -of csv=p=0 seg3.mp3)
N4=$(ffprobe -v error -show_entries format=duration -of csv=p=0 seg4.mp3)
N5=$(ffprobe -v error -show_entries format=duration -of csv=p=0 seg5.mp3)
AUDIO_END=$(python3 -c "print(max($D1/1000+$N1, $D2/1000+$N2, $D3/1000+$N3, $D4/1000+$N4, $D5/1000+$N5) + 1.5)")
echo "narration durations: $N1 $N2 $N3 $N4 $N5 ; audio end (s): $AUDIO_END"

# --- build narration track (loudnorm -16 LUFS) -----------------------------
ffmpeg -y -v error \
  -i seg1.mp3 -i seg2.mp3 -i seg3.mp3 -i seg4.mp3 -i seg5.mp3 \
  -filter_complex "\
[0:a]adelay=${D1}:all=1[n1];[1:a]adelay=${D2}:all=1[n2];[2:a]adelay=${D3}:all=1[n3];\
[3:a]adelay=${D4}:all=1[n4];[4:a]adelay=${D5}:all=1[n5];\
[n1][n2][n3][n4][n5]amix=inputs=5:normalize=0,apad,atrim=0:${AUDIO_END},loudnorm=I=-16:TP=-1.5:LRA=11[narr]" \
  -map "[narr]" -c:a pcm_s16le narration.wav

# --- music bed: loop piano, low (-36 LUFS under narration ≈ vol 0.06), fade out
ffmpeg -y -v error -stream_loop 1 \
  -i /home/hatch/workspace/user/files/nastelbom-soft-piano-638589_0_7aa1.mp3 \
  -filter_complex "[0:a]atrim=0:${AUDIO_END},volume=0.06,afade=t=out:st=$(python3 -c "print($AUDIO_END-3)"):d=3[mus]" \
  -map "[mus]" -c:a pcm_s16le music.wav

# --- final mix + video encode ------------------------------------------------
# Video: trim to AUDIO_END; if raw is shorter, freeze last frame (tpad clone).
VDUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$RAW")
echo "raw video duration: $VDUR ; target: $AUDIO_END"
if python3 -c "exit(0 if $VDUR >= $AUDIO_END else 1)"; then
  VTRIM="-t $AUDIO_END"
  TPAD=""
else
  VTRIM=""
  TPAD="tpad=stop_mode=clone:stop_duration=$(python3 -c "print($AUDIO_END-$VDUR)"),"
fi
ffmpeg -y -v error $VTRIM -i "$RAW" -i narration.wav -i music.wav \
  -filter_complex "\
[0:v]${TPAD}scale=1280:720,format=yuv420p[v];\
[1:a][2:a]amix=inputs=2:normalize=0,atrim=0:${AUDIO_END}[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset medium -crf 20 -pix_fmt yuv420p \
  -c:a aac -b:a 160k -movflags +faststart "$OUT"
echo "wrote $OUT"
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height,r_frame_rate -of default=noprint_wrappers=1 "$OUT"
