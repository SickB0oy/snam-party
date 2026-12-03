import base64, sys
from playwright.sync_api import sync_playwright
music = open("tools/music/music.js").read()
DUR = float(sys.argv[1]) if len(sys.argv) > 1 else 72
js = """
async (dur) => {
  const sr = 44100;
  const ac = new OfflineAudioContext(2, Math.floor(sr*dur), sr);
  const out = ac.createGain(); out.gain.value = 0.6; out.connect(ac.destination);
  const m = SPMusic.create(ac, out, { startBar: 47 });
  m.setMood('lobby');
  m.scheduleUntil(dur);
  const buf = await ac.startRendering();
  const BAR = 60/SPMusic.BPM*4;
  const a = Math.round(1*BAR*sr), b = Math.round(41*BAR*sr);  // mesures 48 à 88 : boucle sans couture
  const L = buf.getChannelData(0).subarray(a,b), R = buf.getChannelData(1).subarray(a,b);
  let peak = 0, sum = 0;
  for (let i=0;i<L.length;i++){ const v=Math.max(Math.abs(L[i]),Math.abs(R[i])); if(v>peak)peak=v; sum+=L[i]*L[i]; }
  // WAV 16 bits
  const n = L.length, ab = new ArrayBuffer(44 + n*4), dv = new DataView(ab);
  const w = (o,s)=>{for(let i=0;i<s.length;i++)dv.setUint8(o+i,s.charCodeAt(i));};
  w(0,'RIFF'); dv.setUint32(4,36+n*4,true); w(8,'WAVE'); w(12,'fmt '); dv.setUint32(16,16,true);
  dv.setUint16(20,1,true); dv.setUint16(22,2,true); dv.setUint32(24,sr,true); dv.setUint32(28,sr*4,true);
  dv.setUint16(32,4,true); dv.setUint16(34,16,true); w(36,'data'); dv.setUint32(40,n*4,true);
  let o=44; for(let i=0;i<n;i++){ for (const c of [L,R]) { let v=Math.max(-1,Math.min(1,c[i])); dv.setInt16(o, v*32767, true); o+=2; } }
  let bin=''; const u8=new Uint8Array(ab); for(let i=0;i<u8.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));
  return {peak, rms: Math.sqrt(sum/n), wav: btoa(bin)};
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    pg = b.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.set_content("<html><body></body></html>")
    pg.add_script_tag(content=music)
    r = pg.evaluate(js, DUR)
    print("peak", round(r["peak"], 3), "rms", round(r["rms"], 3), "errors", errs)
    open("/tmp/loop.wav", "wb").write(base64.b64decode(r["wav"]))
    b.close()
