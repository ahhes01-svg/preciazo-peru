# Genera los archivos de la marca Preciazo (ícono con degradado y nombre con la z flecha).
# Letra: Sora (npm @fontsource/sora; los .woff de 500 y 800 en /tmp/font/sora/package/files).
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
import os
OUT=os.path.join(os.path.dirname(__file__), '..', 'public', 'marca') + '/'
F800=TTFont('/tmp/font/sora/package/files/sora-latin-800-normal.woff')
F500=TTFont('/tmp/font/sora/package/files/sora-latin-500-normal.woff')
INK='#1d1d1f'; GREEN='#248a3d'; GREEN_D='#30d158'; GRAY='#6e6e73'; GRAY_D='#a1a1a6'
EM=100.0
def run(font, text, x, track):
    upm=font['head'].unitsPerEm; s=EM/upm; cmap=font.getBestCmap(); gs=font.getGlyphSet(); hmtx=font['hmtx']
    d=''
    for ch in text:
        g=cmap[ord(ch)]
        pen=SVGPathPen(gs)
        gs[g].draw(TransformPen(pen,(s,0,0,-s,x,0)))
        d+=pen.getCommands()
        x+=hmtx[g][0]*s+track
    return d,x
XH=F800['OS/2'].sxHeight*EM/F800['head'].unitsPerEm
print('x-height',XH)
SW=19.5
# La z del nombre es la misma del ícono (mismo dibujo y proporciones), escalada a la altura x.
ZK=XH/33.0   # en el ícono la z mide 33 unidades de alto (de 15.5 a 48.5)
def zglyph(x):
    t=f'translate({x-14.5*ZK:.2f} {-XH-15.5*ZK:.2f}) scale({ZK:.4f})'
    return t, x+40.5*ZK
def wordmark(ink, z, gray, peru=True):
    T=-2
    d1,x=run(F800,'precia',0,T)
    zt,x=zglyph(x+2)
    d2,x=run(F800,'o',x+3,T)
    # La z lleva el degradado del ícono (azul a verde); z = (color inicial, color final).
    grad=(f'<defs><linearGradient id="pz-zg" gradientUnits="userSpaceOnUse" x1="14" y1="15" x2="55" y2="54">'
          f'<stop offset="0" stop-color="{z[0]}"/><stop offset="1" stop-color="{z[1]}"/></linearGradient></defs>')
    z='url(#pz-zg)'
    parts=[grad, f'<path d="{d1}{d2}" fill="{ink}"/>',
           f'<g transform="{zt}"><path d="M18 19h26L21 45h26" fill="none" stroke="{z}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>'
           f'<path d="M44 37.5 54 45l-10 7.5Z" fill="{z}" stroke="{z}" stroke-width="2" stroke-linejoin="round"/></g>']
    if peru:
        d3,x=run(F500,'Perú',x+22,-1.5)
        parts.append(f'<path d="{d3}" fill="{gray}"/>')
    return parts,x
def write_word(name, ink, z, gray, peru):
    parts,w=wordmark(ink,z,gray,peru)
    top=-102; h=134  # ascendente (acento de Perú) y descendente (p)
    svg=f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 {top} {w+10:.0f} {h}" width="{(w+10)/h*40:.0f}" height="40" role="img" aria-label="Preciazo Perú"><title>Preciazo Perú</title>{"".join(parts)}</svg>'
    open(OUT+name,'w').write(svg)
write_word('nombre.svg',INK,('#0071e3','#22a06b'),GRAY,True)
write_word('nombre-oscuro.svg','#f5f5f7',('#2997ff','#30d158'),GRAY_D,True)
write_word('nombre-corto.svg',INK,('#0071e3','#22a06b'),GRAY,False)
# Ícono: cuadro con degradado azul a verde y la z flecha blanca.
Z='<g transform="translate(-2.8 -2.5)"><path d="M18 19h26L21 45h26" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M44 37.5 54 45l-10 7.5Z" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></g>'
GRAD='<defs><linearGradient id="pz-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0071e3"/><stop offset="1" stop-color="#22a06b"/></linearGradient></defs>'
def icon(rx=15):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">{GRAD}<rect width="64" height="64" rx="{rx}" fill="url(#pz-g)"/>{Z}</svg>'
open(OUT+'icono.svg','w').write(icon())
open(OUT+'icono-cuadrado.svg','w').write(icon(0))
open(OUT + '../favicon.svg','w').write(icon())
