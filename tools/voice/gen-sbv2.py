# 用 Style-Bert-VITS2 JVNV 男聲模型（CC BY-SA 4.0）把 tools/voice/lines.json 生成 mp3：audio/voice/<id>/<雜湊>.mp3，清單 data/voice/<id>.json
# 用法（在 D:/Tools/sbv2 的 venv）：python gen-sbv2.py <voice id> <model 資料夾名> [--limit N] [--reverse]
# --reverse：從最後一句往前做（可和正向同時跑兩個程序加速；已有的檔案會跳過，清單在結束時依檔案重新掃描）
import json, sys, os, glob, numpy as np, lameenc
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')); SB = 'D:/Tools/sbv2'
vid, mname = sys.argv[1], sys.argv[2]; limit = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else None
from style_bert_vits2.nlp import bert_models
from style_bert_vits2.constants import Languages
from style_bert_vits2.tts_model import TTSModel
bert = SB + '/bert/deberta-v2-large-japanese-char-wwm'
bert_models.load_model(Languages.JP, bert); bert_models.load_tokenizer(Languages.JP, bert)
md = SB + '/models/' + mname
model = TTSModel(model_path=glob.glob(md + '/*.safetensors')[0], config_path=md + '/config.json', style_vec_path=md + '/style_vectors.npy', device='cpu')
lines = json.load(open(os.path.join(ROOT, 'tools/voice/lines.json'), encoding='utf-8'))[:limit]
out = os.path.join(ROOT, 'audio/voice', vid); os.makedirs(out, exist_ok=True)
if '--reverse' in sys.argv: lines = lines[::-1]
done, fail = [], []
for i, x in enumerate(lines):
    f = os.path.join(out, x['h'] + '.mp3')
    if os.path.exists(f) and os.path.getsize(f) > 0: done.append(x['h']); continue
    try:
        sr, audio = model.infer(text=x['jp'], language=Languages.JP, style='Neutral', style_weight=0.5)
        a = np.asarray(audio)
        if a.dtype != np.int16: a = (np.clip(a, -1, 1) * 32767).astype(np.int16) if a.dtype.kind == 'f' else a.astype(np.int16)
        enc = lameenc.Encoder(); enc.set_bit_rate(40); enc.set_in_sample_rate(int(sr)); enc.set_channels(1); enc.set_quality(2)
        open(f, 'wb').write(enc.encode(a.tobytes()) + enc.flush()); done.append(x['h'])
    except Exception as e:
        fail.append([x['jp'], str(e)[:80]])
    if i % 200 == 0: print(vid, i, len(lines), flush=True)
os.makedirs(os.path.join(ROOT, 'data/voice'), exist_ok=True)
done = [x['h'] for x in json.load(open(os.path.join(ROOT, 'tools/voice/lines.json'), encoding='utf-8')) if os.path.exists(os.path.join(out, x['h'] + '.mp3')) and os.path.getsize(os.path.join(out, x['h'] + '.mp3')) > 0]
json.dump(sorted(done), open(os.path.join(ROOT, 'data/voice', vid + '.json'), 'w'), separators=(',', ':'))
print('done', vid, len(done), 'fail', len(fail), fail[:5])
