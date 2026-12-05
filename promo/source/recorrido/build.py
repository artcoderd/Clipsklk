import json, subprocess
D = "."
marks = json.load(open("rec/marks.json")); M = {n: t for n, t in marks}
names = [n for n, _ in marks]
SPEED = dict(landing=2.0, login=1.6, welcome=1.4, create=1.2, processing=7, clips=1.4, editor=2.0, auto=1.4,
             live=1.3, publish=1.2, plans=1.6, store=1.6, account=1.0)
dur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout)
segs, t = [], 0.0
for n in SPEED:
    START = {"create": "upload"}
    s0 = M[START.get(n, n)]
    s1 = M[names[names.index(n) + 1]]
    src = s1 - s0; line = dur(f"vo/{n}.mp3")
    out = max(src / SPEED[n], line + 0.6)
    sp = max(0.75, src / out); pad = max(0.0, out - src / sp)
    segs.append((n, s0, src, sp, pad, out, t)); t += out
    print(f"{n:11s} src {src:5.1f} speed {sp:4.2f} out {out:5.1f} at {segs[-1][6]:5.1f} line {line:4.1f}")
json.dump(segs, open("segs.json", "w"))
files = []
for n, s0, src, sp, pad, out, _ in segs:
    f = f"seg_{n}.mp4"; files.append(f)
    vf = (f"[1:v]trim=start={s0}:duration={src},setpts=(PTS-STARTPTS)/{sp},scale=720:1558,tpad=stop_mode=clone:stop_duration={pad:.3f},fps=30[s];"
          f"[0:v][s]overlay=180:262[a];[a][2:v]overlay=0:0[b];[b][3:v]overlay=0:0,format=yuv420p[v]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", f"{out:.3f}", "-i", "gfx/bg.png", "-i", "rec/raw.mp4",
                    "-loop", "1", "-t", f"{out:.3f}", "-i", "gfx/mask.png", "-loop", "1", "-t", f"{out:.3f}", "-i", f"gfx/t_{n}.png",
                    "-filter_complex", vf, "-map", "[v]", "-t", f"{out:.3f}", "-r", "30", "-c:v", "libx264", "-crf", "18", "-preset", "fast", f], check=True)
end = 3.2
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", str(end), "-i", "gfx/end.png", "-vf",
                "zoompan=z='1+0.0008*on':d=1:s=1080x1920:fps=30,format=yuv420p", "-t", str(end), "-c:v", "libx264", "-crf", "18", "seg_end.mp4"], check=True)
files.append("seg_end.mp4")
open("concat.txt", "w").write("".join(f"file '{f}'\n" for f in files))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "concat.txt", "-c", "copy", "video.mp4"], check=True)
total = t + end
# audio: narration at each segment start (+0.25 s), music bed ducked under it
inputs, parts = [], []
for i, (n, *_r) in enumerate(segs):
    at = int((_r[-1] + 0.25) * 1000)
    inputs += ["-i", f"vo/{n}.mp3"]; parts.append(f"[{i + 1}:a]adelay={at}|{at},volume=1.7[v{i}]")
k = len(segs)
fc = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(k)) + f"amix=inputs={k}:normalize=0,apad=whole_dur={total},asplit=2[vo][sc];" \
     f"[0:a]atrim=duration={total},volume=0.32,afade=t=out:st={total - 2}:d=2[m];[m][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md];" \
     f"[md][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5[a]"
music = "/home/user/Clipsklk/api/app/assets/builtin/music/deephouse.mp3"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "-1", "-i", music] + inputs +
               ["-filter_complex", fc, "-map", "[a]", "-ar", "44100", "-t", f"{total:.2f}", "audio.wav"], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "video.mp4", "-i", "audio.wav", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-shortest", "-movflags", "+faststart", "/home/user/Clipsklk/promo/clipeo-recorrido-real.mp4"], check=True)
print("total", total)
