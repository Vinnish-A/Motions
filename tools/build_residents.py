#!/usr/bin/env python3
"""三楼门口的四个死人：把 Microsoft Rocketbox（MIT）的模型合成带贴图的 glb。
脸抹平压黑，头发一律压成黑的，衣服去掉鲜艳的颜色。
用法：build_residents.py <FBX2glTF 转出的 glb 目录> <原始 tga 目录>"""
import io, json, struct, sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

PEOPLE = {   # 名字: (Rocketbox 模型, 衣服饱和度, 衣服亮度)
    'cheese': ('Male_Adult_06', .16, .62),
    'xiaoman': ('Female_Adult_09', .55, .8),
    'yehang': ('Male_Adult_08', .5, .6),
    '27': ('Male_Adult_20', .6, 1.0),
}
glbs, sources = Path(sys.argv[1]), Path(sys.argv[2])
out = Path(__file__).resolve().parent.parent / 'site/models/residents'


def tone(im, sat, light):
    return ImageEnhance.Brightness(ImageEnhance.Color(im).enhance(sat)).enhance(light)


def corpse(im):
    """手和手腕的皮肤压成死人的灰白。"""
    r, g, b = im.split()
    warm = ImageChops.subtract(r, b).point(lambda v: 255 if v > 42 else 0)
    lit = r.point(lambda v: 255 if v > 120 else 0)
    mask = ImageChops.multiply(warm, lit).filter(ImageFilter.GaussianBlur(3))
    return Image.composite(tone(im, .16, .5), im, mask)


def head(im):
    im = im.convert('RGB').resize((512, 512), Image.LANCZOS)
    mask = Image.new('L', im.size, 0)
    ImageDraw.Draw(mask).ellipse((165, 85, 345, 262), fill=255)          # 眉毛到下巴
    im = Image.composite(im.filter(ImageFilter.GaussianBlur(26)), im, mask.filter(ImageFilter.GaussianBlur(12)))
    d = ImageDraw.Draw(im)
    d.rectangle((0, 330, 190, 511), fill=(5, 4, 4))                       # 眼球和口腔
    for x in (217, 291):                                                  # 眼窝只剩两块暗影
        shade = Image.new('L', im.size, 0)
        ImageDraw.Draw(shade).ellipse((x - 26, 126, x + 26, 166), fill=150)
        im = Image.composite(Image.new('RGB', im.size, (12, 11, 12)), im, shade.filter(ImageFilter.GaussianBlur(9)))
    return tone(im, .22, .42)


for name, (model, sat, light) in PEOPLE.items():
    raw = (glbs / f'{model}.glb').read_bytes()
    n = struct.unpack('<I', raw[12:16])[0]
    doc, blob = json.loads(raw[20:20 + n]), bytearray(raw[28 + n:])
    doc['images'], doc['textures'] = [], []
    doc['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}]

    def texture(im, fmt):
        while len(blob) % 4: blob.append(0)
        buf = io.BytesIO(); im.save(buf, fmt, **({'quality': 86} if fmt == 'JPEG' else {'optimize': True}))
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': buf.tell()})
        blob.extend(buf.getvalue())
        doc['images'].append({'bufferView': len(doc['bufferViews']) - 1, 'mimeType': 'image/' + fmt.lower()})
        doc['textures'].append({'source': len(doc['images']) - 1, 'sampler': 0})
        return {'index': len(doc['textures']) - 1}

    def load(part):
        return Image.open(next((sources / model).glob(f'*_{part}.tga')))

    for m in doc['materials']:
        part = m['name'].rsplit('_', 1)[-1]
        pbr = {'metallicFactor': 0, 'roughnessFactor': .92}
        new = {'name': part, 'pbrMetallicRoughness': pbr}
        if part == 'body':
            pbr['baseColorTexture'] = texture(tone(corpse(load('body_color').convert('RGB').resize((1024, 1024), Image.LANCZOS)) if name != 'cheese' else load('body_color').convert('RGB').resize((1024, 1024), Image.LANCZOS), sat, light), 'JPEG')
            new['normalTexture'] = texture(load('body_normal').convert('RGB').resize((1024, 1024), Image.LANCZOS), 'JPEG')
        elif part == 'head':
            pbr['baseColorTexture'] = texture(head(load('head_color')), 'JPEG')
        else:
            hair = load('opacity_color').resize((512, 512), Image.LANCZOS)
            rgb = tone(hair.convert('RGB'), .2, .28); rgb.putalpha(hair.getchannel('A'))
            pbr['baseColorTexture'] = texture(rgb, 'PNG')
            new.update(alphaMode='MASK', alphaCutoff=.42, doubleSided=True)
        m.clear(); m.update(new)
    while len(blob) % 4: blob.append(0)
    doc['buffers'] = [{'byteLength': len(blob)}]
    text = json.dumps(doc, separators=(',', ':')).encode(); text += b' ' * (-len(text) % 4)
    (out / f'{name}.glb').write_bytes(
        struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)) + struct.pack('<I4s', len(text), b'JSON') + text +
        struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    print(name, (out / f'{name}.glb').stat().st_size // 1024, 'KB')
