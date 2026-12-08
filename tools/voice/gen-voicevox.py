# 用本機 VOICEVOX 引擎（http://127.0.0.1:50021）把 tools/voice/lines.json 生成 mp3：audio/voice/<id>/<雜湊>.mp3，清單 data/voice/<id>.json
# 用法：python gen-voicevox.py <voice id> <speaker style id> [--limit N]
import json, sys, os, io, wave, urllib.request, urllib.parse, lameenc
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
vid, spk = sys.argv[1], int(sys.argv[2]); limit = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else None
lines = json.load(open(os.path.join(ROOT, 'tools/voice/lines.json'), encoding='utf-8'))[:limit]
out = os.path.join(ROOT, 'audio/voice', vid); os.makedirs(out, exist_ok=True)
API = 'http://127.0.0.1:50021'
def post(path, body=None):
    req = urllib.request.Request(API + path, data=body, method='POST', headers={'Content-Type': 'application/json'})
    return urllib.request.urlopen(req, timeout=600).read()
def mp3(wav):
    w = wave.open(io.BytesIO(wav)); enc = lameenc.Encoder(); enc.set_bit_rate(40); enc.set_in_sample_rate(w.getframerate()); enc.set_channels(w.getnchannels()); enc.set_quality(2)
    return enc.encode(w.readframes(w.getnframes())) + enc.flush()
done, fail = [], []
for i, x in enumerate(lines):
    f = os.path.join(out, x['h'] + '.mp3')
    if os.path.exists(f) and os.path.getsize(f) > 0: done.append(x['h']); continue
    try:
        q = json.loads(post('/audio_query?' + urllib.parse.urlencode({'text': x['jp'], 'speaker': spk})))
        q['outputSamplingRate'] = 24000; q['outputStereo'] = False; q['prePhonemeLength'] = 0.05; q['postPhonemeLength'] = 0.1
        open(f, 'wb').write(mp3(post('/synthesis?speaker=%d' % spk, json.dumps(q).encode())))
        done.append(x['h'])
    except Exception as e:
        fail.append([x['jp'], str(e)[:80]])
    if i % 200 == 0: print(vid, i, len(lines), flush=True)
os.makedirs(os.path.join(ROOT, 'data/voice'), exist_ok=True)
json.dump(sorted(done), open(os.path.join(ROOT, 'data/voice', vid + '.json'), 'w'), separators=(',', ':'))
print('done', vid, len(done), 'fail', len(fail), fail[:5])
