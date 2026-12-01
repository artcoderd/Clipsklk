import json, subprocess
D = "."
marks = json.load(open("rec/marks.json")); M = {n: t for n, t in marks}
dur = lambda f: float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], capture_output=True, text=True).stdout)
PLAN = [("hook", "hook", 3.6, 9.6, 3.0), ("create", "create30", M["upload"], M["processing"], 7.0),
        ("processing", "processing30", M["processing"], M["clips"], 3.1), ("clips", "clips30", M["clips"], M["clips"] + 12.25, 7.0),
        ("live", "live30", M["live"], M["publish"], 4.3), ("publish", "publish30", M["publish"], M["plans"], 2.6)]
segs, t = [], 0.0
for n, title, s0, s1, out in PLAN:
    src = s1 - s0; sp = src / out
    segs.append((n, s0, src, sp, 0.0, out, t, title)); t += out
files = []
for n, s0, src, sp, pad, out, _, title in segs:
    f = f"s30_{n}.mp4"; files.append(f)
    vf = (f"[1:v]trim=start={s0}:duration={src},setpts=(PTS-STARTPTS)/{sp},scale=720:1558,tpad=stop_mode=clone:stop_duration={pad:.3f},fps=30[s];"
          f"[0:v][s]overlay=180:262[a];[a][2:v]overlay=0:0[b];[b][3:v]overlay=0:0,format=yuv420p[v]")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", f"{out:.3f}", "-i", "gfx/bg.png", "-i", "rec/raw.mp4",
                    "-loop", "1", "-t", f"{out:.3f}", "-i", "gfx/mask.png", "-loop", "1", "-t", f"{out:.3f}", "-i", f"gfx/t_{title}.png",
                    "-filter_complex", vf, "-map", "[v]", "-t", f"{out:.3f}", "-r", "30", "-c:v", "libx264", "-crf", "18", "-preset", "fast", f], check=True)
end = 3.6
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-loop", "1", "-t", str(end), "-i", "gfx/end.png", "-vf",
                "zoompan=z='1+0.0008*on':d=1:s=1080x1920:fps=30,format=yuv420p", "-t", str(end), "-c:v", "libx264", "-crf", "18", "s30_end.mp4"], check=True)
files.append("s30_end.mp4")
open("concat30.txt", "w").write("".join(f"file '{f}'\n" for f in files))
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", "concat30.txt", "-c", "copy", "video30.mp4"], check=True)
total = t + end
# audio: narration at each segment start (+0.25 s), music bed ducked under it
inputs, parts = [], []
VO = [(n, r[5] + 0.15) for n, *r in [(x[0], *x[1:]) for x in segs]] + [("end", t + 0.3)]
for i, (n, start) in enumerate(VO):
    at = int(start * 1000)
    inputs += ["-i", f"vo30/{n}.mp3"]; parts.append(f"[{i + 1}:a]adelay={at}|{at},volume=1.7[v{i}]")
k = len(VO)
fc = ";".join(parts) + ";" + "".join(f"[v{i}]" for i in range(k)) + f"amix=inputs={k}:normalize=0,apad=whole_dur={total},asplit=2[vo][sc];" \
     f"[0:a]atrim=duration={total},volume=0.4,afade=t=out:st={total - 2}:d=2[m];[m][sc]sidechaincompress=threshold=0.03:ratio=8:attack=20:release=350[md];" \
     f"[md][vo]amix=inputs=2:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5[a]"
music = "/home/user/Clipsklk/api/app/assets/builtin/music/deephouse.mp3"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-stream_loop", "-1", "-i", music] + inputs +
               ["-filter_complex", fc, "-map", "[a]", "-ar", "44100", "-t", f"{total:.2f}", "audio30.wav"], check=True)
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "video30.mp4", "-i", "audio30.wav", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
                "-shortest", "-movflags", "+faststart", "/home/user/Clipsklk/promo/clipeo-recorrido-30s.mp4"], check=True)
print("total", total)
