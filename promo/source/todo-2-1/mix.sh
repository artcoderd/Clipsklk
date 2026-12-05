#!/bin/bash
# Mixes Tony's voice (0.25 s in, like the captions) over the music bed, ducking the music under
# the voice, and joins it to the frames: promo/clipeo-todo-en-uno.mp4
set -e
cd "$(dirname "$0")"
ffmpeg -y -loglevel error -i bed.wav -i vo.mp3 -filter_complex \
 "[1:a]adelay=250|250,volume=1.6,apad=whole_dur=39,asplit=2[vo][sc];[0:a]volume=0.55[m];[m][sc]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=300[md];[md][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5[a]" \
 -map "[a]" -ar 44100 -t 39 audio.wav
ffmpeg -y -loglevel error -framerate 30 -i frames/f%04d.jpg -i audio.wav -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p \
 -c:a aac -b:a 192k -shortest -movflags +faststart ../../clipeo-todo-en-uno.mp4
